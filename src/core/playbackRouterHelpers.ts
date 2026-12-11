/**
 * 播放路由调度器公共类型与曲目指纹辅助函数
 */
import { normalizeKeyWithZh } from './zhNormalizer';

import type { IConfig } from '@/core/config';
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

export const DEFAULT_NAVIDROME_PLATFORM = 'Navidrome';

/** 按繁简归一曲名与歌手构造跨插件曲目指纹 */
export function buildTrackSignature(
    title?: string,
    artist?: string,
): string | null {
    const normTitle = normalizeKeyWithZh(title);
    if (!normTitle) {
        return null;
    }
    return `${normTitle}::${normalizeKeyWithZh(artist)}`;
}

/** 判断平台标识是否命中自有 Navidrome 插件 */
export function isNavidromePlatformName(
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
export function buildSearchQuery(item: MusicItem): string {
    const title = (item.title ?? '').trim();
    const artist = (item.artist ?? '').trim();
    if (!title) {
        return '';
    }
    return artist ? `${title} ${artist}` : title;
}
