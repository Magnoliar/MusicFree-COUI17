/**
 * 混合播放优先级调度器
 * 支持三种策略：online-first 为线上源优先并由自有 Navidrome 无感兜底，
 * nas-first 为自有库优先并由线上源兜底，source-only 为仅按原来源播放
 */
import { atom, useAtomValue } from 'jotai';

import { config, useConfig, type IConfig } from '@/core/config';
import { withTimeout } from '@/infra/timer';
import { atomStore } from '@/utils/atomStore';
import { isLocalPlatform, mediaKey } from '@/utils/media';

import { normalizeKeyWithZh, pickHighConfidenceMatch } from './zhNormalizer';

import type { IPluginManager, Plugin } from '@/core/plugin';
import type { MediaRef, MusicItem, QualityKey } from '@/types';

/** 播放优先级策略枚举 */
export type PlaybackPriorityStrategy =
    | 'online-first'
    | 'nas-first'
    | 'source-only';

/** 实际生效的播放路径标识 */
export type PlaybackRouteKind = 'online' | 'nas_fallback' | 'nas_direct';

/** 当前曲目的实际播放路线信息，供播放页与迷你胶囊展示 */
export interface PlaybackRouteInfo {
    route: PlaybackRouteKind;
    sourcePlatform: string;
    quality: QualityKey;
    inNasLibrary: boolean;
    originalPlatform: string;
    mediaKey: string;
    updatedAt: number;
    fallbackReason?: string;
}

/** 路由解析依赖的音源尝试回调，由 SourceResolver 注入 */
export interface PlaybackRouteHelpers<
    TCandidate extends { resolved: { quality: QualityKey } },
> {
    tryPluginSource(
        plugin: Plugin,
        item: MusicItem,
        quality: QualityKey,
        deadline: number,
    ): Promise<TCandidate | null>;
    tryEmbedded(item: MusicItem, quality: QualityKey): TCandidate | null;
}

/** 调度器解析返回值 */
export interface PlaybackRouteOutcome<
    TCandidate extends { resolved: { quality: QualityKey } },
> {
    candidate: TCandidate;
    switchedPlatform: boolean;
    routeInfo: PlaybackRouteInfo;
}

/** 播放路由调度器接口 */
export interface IPlaybackRouter {
    getStrategy(): PlaybackPriorityStrategy;
    isNavidromePlatform(platform: string | undefined): boolean;
    resolve<TCandidate extends { resolved: { quality: QualityKey } }>(
        item: MusicItem,
        quality: QualityKey,
        deadline: number,
        helpers: PlaybackRouteHelpers<TCandidate>,
    ): Promise<PlaybackRouteOutcome<TCandidate> | null>;
    syncCurrentTrack(item: MusicItem | null): void;
    getRouteForTrack(ref: MediaRef): PlaybackRouteInfo | null;
    markTrackInNas(
        ref: MediaRef,
        meta?: { title?: string; artist?: string },
    ): void;
    isTrackKnownInNas(
        ref: MediaRef,
        meta?: { title?: string; artist?: string },
    ): boolean;
}

export interface PlaybackRouterDeps {
    config: IConfig;
    pluginManager: IPluginManager;
}

const ROUTE_SEARCH_TIMEOUT_MS = 6000;
const MAX_SEARCH_CANDIDATES = 6;
const MAX_ROUTE_CACHE_SIZE = 500;
const DEFAULT_NAVIDROME_PLATFORM = 'Navidrome';

const currentRouteAtom = atom<PlaybackRouteInfo | null>(null);

/** 按繁简归一曲名与歌手构造跨插件曲目指纹 */
function buildTrackSignature(title?: string, artist?: string): string | null {
    const normTitle = normalizeKeyWithZh(title);
    if (!normTitle) {
        return null;
    }
    return `${normTitle}::${normalizeKeyWithZh(artist)}`;
}

/** 判断平台标识是否命中自有 Navidrome 插件 */
function isNavidromePlatformName(
    platform: string | undefined,
    configuredName?: string,
): boolean {
    if (!platform) {
        return false;
    }
    const normalized = platform.trim().toLowerCase();
    const target = (configuredName || DEFAULT_NAVIDROME_PLATFORM)
        .trim()
        .toLowerCase();
    return Boolean(
        normalized &&
            (normalized === target || normalized.includes('navidrome')),
    );
}

/** 构造跨源搜索词，带歌手提升精确匹配率 */
function buildSearchQuery(item: MusicItem): string {
    const title = (item.title ?? '').trim();
    const artist = (item.artist ?? '').trim();
    if (!title) {
        return '';
    }
    return artist ? `${title} ${artist}` : title;
}

export class PlaybackRouter implements IPlaybackRouter {
    readonly #config: IConfig;
    readonly #plugins: IPluginManager;
    readonly #routeCache = new Map<string, PlaybackRouteInfo>();
    readonly #knownNasMediaKeys = new Set<string>();
    readonly #knownNasSignatures = new Set<string>();
    #activeMediaKey: string | null = null;

    constructor(deps: PlaybackRouterDeps) {
        this.#config = deps.config;
        this.#plugins = deps.pluginManager;
    }

    getStrategy(): PlaybackPriorityStrategy {
        return this.#config.get('nas.playbackStrategy') ?? 'online-first';
    }

    isNavidromePlatform(platform: string | undefined): boolean {
        const configured =
            this.#config.get('nas.navidromePlatform') ??
            DEFAULT_NAVIDROME_PLATFORM;
        return isNavidromePlatformName(platform, configured);
    }

    getRouteForTrack(ref: MediaRef): PlaybackRouteInfo | null {
        return this.#routeCache.get(mediaKey(ref)) ?? null;
    }

    syncCurrentTrack(item: MusicItem | null): void {
        if (!item) {
            this.#activeMediaKey = null;
            atomStore.set(currentRouteAtom, null);
            return;
        }
        const key = mediaKey(item);
        this.#activeMediaKey = key;
        const cached = this.#routeCache.get(key) ?? null;
        if (!cached) {
            atomStore.set(currentRouteAtom, null);
            return;
        }
        const inNas =
            cached.inNasLibrary ||
            this.isTrackKnownInNas(item, {
                title: item.title,
                artist: item.artist,
            });
        atomStore.set(
            currentRouteAtom,
            inNas === cached.inNasLibrary
                ? cached
                : { ...cached, inNasLibrary: inNas },
        );
    }

    markTrackInNas(
        ref: MediaRef,
        meta?: { title?: string; artist?: string },
    ): void {
        const key = mediaKey(ref);
        this.#knownNasMediaKeys.add(key);
        const sig = buildTrackSignature(meta?.title, meta?.artist);
        if (sig) {
            this.#knownNasSignatures.add(sig);
        }
        const existing = this.#routeCache.get(key);
        if (existing && !existing.inNasLibrary) {
            this.#saveRoute({
                ...existing,
                inNasLibrary: true,
                updatedAt: Date.now(),
            });
        }
        const current = atomStore.get(currentRouteAtom);
        if (current && current.mediaKey === key && !current.inNasLibrary) {
            atomStore.set(currentRouteAtom, {
                ...current,
                inNasLibrary: true,
                updatedAt: Date.now(),
            });
        }
    }

    isTrackKnownInNas(
        ref: MediaRef,
        meta?: { title?: string; artist?: string },
    ): boolean {
        if (
            this.isNavidromePlatform(ref.platform) ||
            this.#knownNasMediaKeys.has(mediaKey(ref))
        ) {
            return true;
        }
        const sig = buildTrackSignature(meta?.title, meta?.artist);
        return sig ? this.#knownNasSignatures.has(sig) : false;
    }

    async resolve<TCandidate extends { resolved: { quality: QualityKey } }>(
        item: MusicItem,
        quality: QualityKey,
        deadline: number,
        helpers: PlaybackRouteHelpers<TCandidate>,
    ): Promise<PlaybackRouteOutcome<TCandidate> | null> {
        const strategy = this.getStrategy();
        const originIsNas = this.isNavidromePlatform(item.platform);

        if (strategy === 'source-only') {
            return this.#resolveOriginOnly(
                item,
                quality,
                deadline,
                helpers,
                originIsNas ? 'nas_direct' : 'online',
            );
        }

        if (strategy === 'nas-first') {
            if (originIsNas) {
                return (
                    (await this.#resolveOriginOnly(
                        item,
                        quality,
                        deadline,
                        helpers,
                        'nas_direct',
                    )) ??
                    (await this.#resolveViaOnlinePlugins(
                        item,
                        quality,
                        deadline,
                        helpers,
                        true,
                        'nas_source_unavailable',
                    ))
                );
            }
            return (
                (await this.#resolveViaNavidrome(
                    item,
                    quality,
                    deadline,
                    helpers,
                    'nas_direct',
                )) ??
                (await this.#resolveOriginOnly(
                    item,
                    quality,
                    deadline,
                    helpers,
                    'online',
                ))
            );
        }

        // 默认策略 online-first
        if (originIsNas) {
            return (
                (await this.#resolveViaOnlinePlugins(
                    item,
                    quality,
                    deadline,
                    helpers,
                    true,
                )) ??
                (await this.#resolveOriginOnly(
                    item,
                    quality,
                    deadline,
                    helpers,
                    'nas_direct',
                    'online_no_high_confidence_match',
                ))
            );
        }
        return (
            (await this.#resolveOriginOnly(
                item,
                quality,
                deadline,
                helpers,
                'online',
            )) ??
            (await this.#resolveViaNavidrome(
                item,
                quality,
                deadline,
                helpers,
                'nas_fallback',
                'online_source_failed',
            ))
        );
    }

    async #resolveOriginOnly<
        TCandidate extends { resolved: { quality: QualityKey } },
    >(
        item: MusicItem,
        quality: QualityKey,
        deadline: number,
        helpers: PlaybackRouteHelpers<TCandidate>,
        route: PlaybackRouteKind,
        fallbackReason?: string,
    ): Promise<PlaybackRouteOutcome<TCandidate> | null> {
        const parser = this.#plugins.pickSourcePlugin(item);
        const candidate = parser
            ? await helpers.tryPluginSource(parser, item, quality, deadline)
            : null;
        if (candidate && parser) {
            return this.#commitOutcome(
                item,
                candidate,
                route,
                parser.platform,
                route !== 'online',
                parser.platform !== item.platform,
                fallbackReason,
            );
        }
        const embedded = helpers.tryEmbedded(item, quality);
        if (embedded) {
            return this.#commitOutcome(
                item,
                embedded,
                route,
                item.platform,
                route !== 'online',
                false,
                fallbackReason,
            );
        }
        return null;
    }

    async #resolveViaOnlinePlugins<
        TCandidate extends { resolved: { quality: QualityKey } },
    >(
        item: MusicItem,
        quality: QualityKey,
        deadline: number,
        helpers: PlaybackRouteHelpers<TCandidate>,
        inNasLibrary: boolean,
        fallbackReason?: string,
    ): Promise<PlaybackRouteOutcome<TCandidate> | null> {
        const query = buildSearchQuery(item);
        if (!query) {
            return null;
        }
        for (const plugin of this.#getEnabledOnlinePlugins(item.platform)) {
            if (Date.now() >= deadline) {
                return null;
            }
            const matched = await this.#searchHighConfidence(
                plugin,
                item,
                query,
                deadline,
            );
            if (!matched) {
                continue;
            }
            const candidate = await helpers.tryPluginSource(
                plugin,
                matched,
                quality,
                deadline,
            );
            if (candidate) {
                return this.#commitOutcome(
                    item,
                    candidate,
                    'online',
                    plugin.platform,
                    inNasLibrary,
                    plugin.platform !== item.platform,
                    fallbackReason,
                );
            }
        }
        return null;
    }

    async #resolveViaNavidrome<
        TCandidate extends { resolved: { quality: QualityKey } },
    >(
        item: MusicItem,
        quality: QualityKey,
        deadline: number,
        helpers: PlaybackRouteHelpers<TCandidate>,
        route: 'nas_fallback' | 'nas_direct',
        fallbackReason?: string,
    ): Promise<PlaybackRouteOutcome<TCandidate> | null> {
        const navPlugin = this.#findNavidromePlugin();
        const primaryQuery = buildSearchQuery(item);
        if (!navPlugin || !primaryQuery || Date.now() >= deadline) {
            return null;
        }
        let matched = await this.#searchHighConfidence(
            navPlugin,
            item,
            primaryQuery,
            deadline,
        );
        const titleOnly = (item.title ?? '').trim();
        if (
            !matched &&
            titleOnly &&
            titleOnly !== primaryQuery &&
            Date.now() < deadline
        ) {
            matched = await this.#searchHighConfidence(
                navPlugin,
                item,
                titleOnly,
                deadline,
            );
        }
        if (!matched) {
            return null;
        }
        const candidate = await helpers.tryPluginSource(
            navPlugin,
            matched,
            quality,
            deadline,
        );
        if (!candidate) {
            return null;
        }
        this.markTrackInNas(item, { title: item.title, artist: item.artist });
        return this.#commitOutcome(
            item,
            candidate,
            route,
            navPlugin.platform,
            true,
            navPlugin.platform !== item.platform,
            fallbackReason,
        );
    }

    async #searchHighConfidence(
        plugin: Plugin,
        target: MusicItem,
        query: string,
        deadline: number,
    ): Promise<MusicItem | null> {
        if (
            !plugin.supportedMethods.has('search') ||
            !plugin.supportedMethods.has('getMediaSource')
        ) {
            return null;
        }
        const remaining = deadline - Date.now();
        if (remaining <= 0) {
            return null;
        }
        try {
            const result = await withTimeout(
                plugin.methods.search(query, 1, 'music'),
                Math.min(ROUTE_SEARCH_TIMEOUT_MS, remaining),
            );
            const candidates = (result?.data ?? []).slice(
                0,
                MAX_SEARCH_CANDIDATES,
            );
            return pickHighConfidenceMatch(target, candidates)?.item ?? null;
        } catch {
            return null;
        }
    }

    #getEnabledOnlinePlugins(excludePlatform?: string): Plugin[] {
        const orderIndex = new Map(
            this.#plugins.getOrder().map((p, idx) => [p, idx]),
        );
        return this.#plugins
            .getAll()
            .filter(
                p =>
                    p.platform !== excludePlatform &&
                    !isLocalPlatform(p.platform) &&
                    !this.isNavidromePlatform(p.platform) &&
                    this.#plugins.isEnabled(p.platform) &&
                    p.supportedMethods.has('search') &&
                    p.supportedMethods.has('getMediaSource'),
            )
            .sort(
                (a, b) =>
                    (orderIndex.get(a.platform) ?? Number.MAX_SAFE_INTEGER) -
                    (orderIndex.get(b.platform) ?? Number.MAX_SAFE_INTEGER),
            );
    }

    #findNavidromePlugin(): Plugin | undefined {
        return this.#plugins
            .getAll()
            .find(
                p =>
                    this.isNavidromePlatform(p.platform) &&
                    this.#plugins.isEnabled(p.platform) &&
                    p.supportedMethods.has('search') &&
                    p.supportedMethods.has('getMediaSource'),
            );
    }

    #commitOutcome<TCandidate extends { resolved: { quality: QualityKey } }>(
        item: MusicItem,
        candidate: TCandidate,
        route: PlaybackRouteKind,
        sourcePlatform: string,
        forceInNas: boolean,
        switchedPlatform: boolean,
        fallbackReason?: string,
    ): PlaybackRouteOutcome<TCandidate> {
        const inNasLibrary =
            forceInNas ||
            this.isTrackKnownInNas(item, {
                title: item.title,
                artist: item.artist,
            });
        const routeInfo: PlaybackRouteInfo = {
            route,
            sourcePlatform,
            quality: candidate.resolved.quality,
            inNasLibrary,
            originalPlatform: item.platform,
            mediaKey: mediaKey(item),
            updatedAt: Date.now(),
            ...(fallbackReason ? { fallbackReason } : {}),
        };
        this.#saveRoute(routeInfo);
        return { candidate, switchedPlatform, routeInfo };
    }

    #saveRoute(info: PlaybackRouteInfo): void {
        if (
            this.#routeCache.size >= MAX_ROUTE_CACHE_SIZE &&
            !this.#routeCache.has(info.mediaKey)
        ) {
            const oldest = this.#routeCache.keys().next().value;
            if (oldest !== undefined) {
                this.#routeCache.delete(oldest);
            }
        }
        this.#routeCache.set(info.mediaKey, info);
        if (
            this.#activeMediaKey === null ||
            this.#activeMediaKey === info.mediaKey
        ) {
            atomStore.set(currentRouteAtom, info);
        }
    }
}

let playbackRouter: IPlaybackRouter | undefined;

function providePlaybackRouter(instance: IPlaybackRouter): void {
    playbackRouter = instance;
}

function getPlaybackRouteInfo(): PlaybackRouteInfo | null {
    return atomStore.get(currentRouteAtom);
}

function usePlaybackRouteInfo(): PlaybackRouteInfo | null {
    return useAtomValue(currentRouteAtom);
}

function usePlaybackPriorityStrategy(): PlaybackPriorityStrategy {
    return useConfig('nas.playbackStrategy') ?? 'online-first';
}

function setPlaybackPriorityStrategy(strategy: PlaybackPriorityStrategy): void {
    config?.set('nas.playbackStrategy', strategy);
}

function markTrackInNasLibrary(
    ref: MediaRef,
    meta?: { title?: string; artist?: string },
): void {
    playbackRouter?.markTrackInNas(ref, meta);
}

export {
    buildTrackSignature,
    getPlaybackRouteInfo,
    isNavidromePlatformName,
    markTrackInNasLibrary,
    playbackRouter,
    providePlaybackRouter,
    setPlaybackPriorityStrategy,
    usePlaybackPriorityStrategy,
    usePlaybackRouteInfo,
};
