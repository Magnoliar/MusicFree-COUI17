/**
 * NAS 双路推荐中枢客户端（Embeat 声学协同 + AI 策展 + 自家曲库遗珠）
 * 复用 nasIntakeClient 的内外网双端点自动探测与访问令牌配置
 */
import { config } from '@/core/config';
import {
    normalizeEndpointUrl,
    probeHealthyEndpoint,
} from '@/core/nasIntakeClient';

import type { MusicItem } from '@/types';

export type RecommendOrigin = 'nas_gem' | 'embeat' | 'llm' | 'hybrid';

export interface RecommendedTrack {
    id: string;
    title: string;
    artist: string;
    album?: string;
    artwork?: string;
    duration?: number;
    origin: RecommendOrigin;
    playableSource: 'navidrome' | 'plugin';
    navidromeId?: string;
    pluginPlatform?: string;
    pluginRawItem?: Record<string, unknown>;
    reason: string;
    seedLabel?: string;
}

export interface DailyRecommendResponse {
    ok: boolean;
    dateKey: string;
    generatedAt: string;
    scenarioPrompt: string | null;
    count: number;
    engines: {
        embeat: string;
        llm: string;
        llmError?: string | null;
    };
    quotas: {
        localGems: number;
        embeat: number;
        llm: number;
    };
    breakdown: {
        nas_gem: number;
        embeat: number;
        llm: number;
    };
    planB?: {
        takeoverRandomSongs: boolean;
        playlistName: string;
    };
    tracks: RecommendedTrack[];
}

export interface RecommendConfigDto {
    dailyCount: number;
    ratios: {
        localGems: number;
        embeat: number;
        llm: number;
    };
    tastePrompt: string;
    blockedArtists: string[];
    blockedKeywords: string[];
    maxPerArtist: number;
    dedupDays: number;
    llm: {
        provider: 'openai' | 'gemini';
        baseUrl: string;
        hasApiKey?: boolean;
        model: string;
        temperature: number;
        useProxy: boolean;
    };
    embeat: {
        mode: 'disabled' | 'remote' | 'nas-ondemand';
        apiUrl: string;
    };
    planB: {
        syncPlaylistEnabled: boolean;
        playlistName: string;
        takeoverRandomSongs: boolean;
    };
}

const REQUEST_TIMEOUT_MS = 45_000;

let lastActiveEndpoint: { url: string; token: string } | null = null;

function readNasEndpoints() {
    return {
        lanUrl: config.get('nas.lanUrl') ?? 'http://192.168.50.36:3105',
        wanUrl: config.get('nas.wanUrl') ?? 'https://music6.pigggg.fun:18443',
        wanFallbackUrl:
            config.get('nas.wanFallbackUrl') ?? 'https://music.pigggg.fun',
        token: (config.get('nas.token') ?? '').trim(),
        navidromePlatform:
            (config.get('nas.navidromePlatform') ?? 'Navidrome').trim() ||
            'Navidrome',
    };
}

function getActiveEndpointSync(): { url: string; token: string } {
    const cfg = readNasEndpoints();
    if (lastActiveEndpoint) {
        return {
            url: lastActiveEndpoint.url,
            token: cfg.token || lastActiveEndpoint.token,
        };
    }
    const url =
        normalizeEndpointUrl(cfg.lanUrl) ??
        normalizeEndpointUrl(cfg.wanUrl) ??
        normalizeEndpointUrl(cfg.wanFallbackUrl) ??
        '';
    return { url, token: cfg.token };
}

/** 将 NAS 相对媒体路径拼接为带有效端点与令牌的完整 URL */
export function resolveIntakeAssetUrl(
    rawPath?: string,
    endpoint = getActiveEndpointSync(),
): string {
    const text = (rawPath ?? '').trim();
    if (!text) {
        return '';
    }
    if (/^https?:\/\//i.test(text)) {
        return text;
    }
    if (!endpoint.url) {
        return text;
    }
    const joined = text.startsWith('/')
        ? `${endpoint.url}${text}`
        : `${endpoint.url}/${text}`;
    if (!endpoint.token || /[?&]token=/.test(joined)) {
        return joined;
    }
    const sep = joined.includes('?') ? '&' : '?';
    return `${joined}${sep}token=${encodeURIComponent(endpoint.token)}`;
}

function hydrateTracksAssets(
    tracks: readonly RecommendedTrack[],
    endpoint: { url: string; token: string },
): RecommendedTrack[] {
    return tracks.map(track => {
        const rawArt =
            track.artwork ||
            (track.playableSource === 'navidrome' && track.navidromeId
                ? `/api/intake/cover/${encodeURIComponent(
                      track.navidromeId,
                  )}?size=500`
                : '');
        return {
            ...track,
            artwork: resolveIntakeAssetUrl(rawArt, endpoint),
        };
    });
}

async function resolveEndpoint(): Promise<{ url: string; token: string }> {
    const cfg = readNasEndpoints();
    const probed = await probeHealthyEndpoint(
        fetch,
        {
            lanUrl: cfg.lanUrl,
            wanUrl: cfg.wanUrl,
            wanFallbackUrl: cfg.wanFallbackUrl,
        },
        () => Date.now(),
    );
    if (probed) {
        const resolved = { url: probed.endpoint.url, token: cfg.token };
        lastActiveEndpoint = resolved;
        return resolved;
    }
    const fallback =
        normalizeEndpointUrl(cfg.wanUrl) ??
        normalizeEndpointUrl(cfg.wanFallbackUrl) ??
        normalizeEndpointUrl(cfg.lanUrl);
    if (!fallback) {
        throw new Error('请先在设置中配置 NAS 服务地址');
    }
    const resolved = { url: fallback, token: cfg.token };
    lastActiveEndpoint = resolved;
    return resolved;
}

async function requestRecommendApi<T>(
    path: string,
    init: RequestInit = {},
): Promise<{ data: T; endpoint: { url: string; token: string } }> {
    const endpoint = await resolveEndpoint();
    const { url, token } = endpoint;
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
    try {
        const resp = await fetch(`${url}${path}`, {
            ...init,
            headers: {
                'Content-Type': 'application/json',
                ...(token ? { 'X-Intake-Token': token } : {}),
                ...(init.headers ?? {}),
            },
            signal: controller.signal,
        });
        if (resp.status === 401) {
            throw new Error('NAS 访问令牌未配置或无效');
        }
        const data = (await resp.json()) as T & {
            error?: string;
            message?: string;
        };
        if (!resp.ok) {
            throw new Error(
                data?.message || data?.error || `请求失败 HTTP ${resp.status}`,
            );
        }
        return { data, endpoint };
    } finally {
        clearTimeout(timer);
    }
}

export async function fetchDailyRecommendations(
    forceRefresh = false,
): Promise<DailyRecommendResponse> {
    const { data, endpoint } =
        await requestRecommendApi<DailyRecommendResponse>(
            `/api/intake/recommend/daily${forceRefresh ? '?refresh=1' : ''}`,
            { method: 'GET' },
        );
    return {
        ...data,
        tracks: hydrateTracksAssets(data.tracks ?? [], endpoint),
    };
}

export async function refreshDailyRecommendations(overrides: {
    scenarioPrompt?: string;
    count?: number;
    ratios?: { localGems: number; embeat: number; llm: number };
    engineMode?: 'hybrid' | 'embeat' | 'llm';
    syncPlanB?: boolean;
}): Promise<DailyRecommendResponse> {
    const { data, endpoint } =
        await requestRecommendApi<DailyRecommendResponse>(
            '/api/intake/recommend/refresh',
            {
                method: 'POST',
                body: JSON.stringify(overrides),
            },
        );
    return {
        ...data,
        tracks: hydrateTracksAssets(data.tracks ?? [], endpoint),
    };
}

export async function fetchSimilarRecommendations(seed: {
    title: string;
    artist?: string;
    album?: string;
    navidromeId?: string;
    limit?: number;
}): Promise<{ ok: boolean; count: number; tracks: RecommendedTrack[] }> {
    const { data, endpoint } = await requestRecommendApi<{
        ok: boolean;
        count: number;
        tracks: RecommendedTrack[];
    }>('/api/intake/recommend/similar', {
        method: 'POST',
        body: JSON.stringify(seed),
    });
    return {
        ...data,
        tracks: hydrateTracksAssets(data.tracks ?? [], endpoint),
    };
}

export async function fetchRecommendConfig(): Promise<RecommendConfigDto> {
    const { data } = await requestRecommendApi<{
        ok: boolean;
        config: RecommendConfigDto;
    }>('/api/intake/recommend/config', { method: 'GET' });
    return data.config;
}

export async function updateRecommendConfig(
    patch: Partial<RecommendConfigDto>,
): Promise<RecommendConfigDto> {
    const { data } = await requestRecommendApi<{
        ok: boolean;
        config: RecommendConfigDto;
    }>('/api/intake/recommend/config', {
        method: 'POST',
        body: JSON.stringify(patch),
    });
    return data.config;
}

export async function reportRecommendFeedback(payload: {
    action: 'skip' | 'dislike' | 'like';
    title: string;
    artist?: string;
    album?: string;
    playedSec?: number;
    durationSec?: number;
}): Promise<void> {
    await requestRecommendApi<{ ok: boolean }>(
        '/api/intake/recommend/feedback',
        {
            method: 'POST',
            body: JSON.stringify(payload),
        },
    );
}

/**
 * 将 NAS 推荐曲目映射为 MusicFree 可直接投喂给 player 的标准 MusicItem
 * 本地无损曲目优先走增强版 Navidrome 插件，同时内嵌 NAS 流式直出代理兜底地址确保零配置秒播
 */
export function toPlayableMusicItem(track: RecommendedTrack): MusicItem {
    const { navidromePlatform } = readNasEndpoints();
    const endpoint = getActiveEndpointSync();
    if (track.playableSource === 'navidrome' && track.navidromeId) {
        const encodedId = encodeURIComponent(track.navidromeId);
        const superUrl = resolveIntakeAssetUrl(
            `/api/intake/stream/${encodedId}?quality=super`,
            endpoint,
        );
        const highUrl = resolveIntakeAssetUrl(
            `/api/intake/stream/${encodedId}?quality=high`,
            endpoint,
        );
        const stdUrl = resolveIntakeAssetUrl(
            `/api/intake/stream/${encodedId}?quality=standard`,
            endpoint,
        );
        const artwork = resolveIntakeAssetUrl(
            track.artwork || `/api/intake/cover/${encodedId}?size=500`,
            endpoint,
        );
        return {
            id: track.navidromeId,
            platform: navidromePlatform,
            title: track.title,
            artist: track.artist,
            album: track.album ?? '',
            artwork,
            duration: typeof track.duration === 'number' ? track.duration : 0,
            url: superUrl,
            qualities: {
                super: superUrl ? { url: superUrl } : {},
                high: highUrl ? { url: highUrl } : {},
                standard: stdUrl ? { url: stdUrl } : {},
            },
        };
    }

    const raw = (track.pluginRawItem ?? {}) as Record<string, unknown>;
    const rawNested = (raw.raw ?? {}) as Record<string, unknown>;
    const platform =
        track.pluginPlatform ??
        (typeof raw.plugin === 'string' ? raw.plugin : navidromePlatform);
    const itemId =
        typeof raw.id === 'string' || typeof raw.id === 'number'
            ? String(raw.id)
            : track.id;
    const resolvedArtwork = resolveIntakeAssetUrl(
        track.artwork || (typeof raw.artwork === 'string' ? raw.artwork : ''),
        endpoint,
    );
    const encodedPluginTrackId = encodeURIComponent(track.id);
    const proxySuperUrl = resolveIntakeAssetUrl(
        `/api/intake/plugin-stream/${encodedPluginTrackId}?quality=super`,
        endpoint,
    );
    const proxyHighUrl = resolveIntakeAssetUrl(
        `/api/intake/plugin-stream/${encodedPluginTrackId}?quality=high`,
        endpoint,
    );
    const proxyStdUrl = resolveIntakeAssetUrl(
        `/api/intake/plugin-stream/${encodedPluginTrackId}?quality=standard`,
        endpoint,
    );

    return {
        ...rawNested,
        id: itemId,
        platform,
        title: track.title,
        artist: track.artist,
        album: track.album ?? '',
        artwork: resolvedArtwork,
        duration: typeof track.duration === 'number' ? track.duration : 0,
        ...(proxySuperUrl ? { url: proxySuperUrl } : null),
        qualities: {
            super: proxySuperUrl ? { url: proxySuperUrl } : {},
            high: proxyHighUrl ? { url: proxyHighUrl } : {},
            standard: proxyStdUrl ? { url: proxyStdUrl } : {},
        },
    };
}
