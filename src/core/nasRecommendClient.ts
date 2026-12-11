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
        return { url: probed.endpoint.url, token: cfg.token };
    }
    const fallback =
        normalizeEndpointUrl(cfg.wanUrl) ??
        normalizeEndpointUrl(cfg.wanFallbackUrl) ??
        normalizeEndpointUrl(cfg.lanUrl);
    if (!fallback) {
        throw new Error('请先在设置中配置 NAS 服务地址');
    }
    return { url: fallback, token: cfg.token };
}

async function requestRecommendApi<T>(
    path: string,
    init: RequestInit = {},
): Promise<T> {
    const { url, token } = await resolveEndpoint();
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
        return data;
    } finally {
        clearTimeout(timer);
    }
}

export async function fetchDailyRecommendations(
    forceRefresh = false,
): Promise<DailyRecommendResponse> {
    return requestRecommendApi<DailyRecommendResponse>(
        `/api/intake/recommend/daily${forceRefresh ? '?refresh=1' : ''}`,
        { method: 'GET' },
    );
}

export async function refreshDailyRecommendations(overrides: {
    scenarioPrompt?: string;
    count?: number;
    ratios?: { localGems: number; embeat: number; llm: number };
    engineMode?: 'hybrid' | 'embeat' | 'llm';
    syncPlanB?: boolean;
}): Promise<DailyRecommendResponse> {
    return requestRecommendApi<DailyRecommendResponse>(
        '/api/intake/recommend/refresh',
        {
            method: 'POST',
            body: JSON.stringify(overrides),
        },
    );
}

export async function fetchSimilarRecommendations(seed: {
    title: string;
    artist?: string;
    album?: string;
    navidromeId?: string;
    limit?: number;
}): Promise<{ ok: boolean; count: number; tracks: RecommendedTrack[] }> {
    return requestRecommendApi<{
        ok: boolean;
        count: number;
        tracks: RecommendedTrack[];
    }>('/api/intake/recommend/similar', {
        method: 'POST',
        body: JSON.stringify(seed),
    });
}

export async function fetchRecommendConfig(): Promise<RecommendConfigDto> {
    const res = await requestRecommendApi<{
        ok: boolean;
        config: RecommendConfigDto;
    }>('/api/intake/recommend/config', { method: 'GET' });
    return res.config;
}

export async function updateRecommendConfig(
    patch: Partial<RecommendConfigDto>,
): Promise<RecommendConfigDto> {
    const res = await requestRecommendApi<{
        ok: boolean;
        config: RecommendConfigDto;
    }>('/api/intake/recommend/config', {
        method: 'POST',
        body: JSON.stringify(patch),
    });
    return res.config;
}

/**
 * 将 NAS 推荐曲目映射为 MusicFree 可直接投喂给 player 的标准 MusicItem
 * 本地无损曲目直走增强版 Navidrome 插件；库外新歌携带原始插件与信息，支持跨源路由起播与红心回流
 */
export function toPlayableMusicItem(track: RecommendedTrack): MusicItem {
    const { navidromePlatform } = readNasEndpoints();
    if (track.playableSource === 'navidrome' && track.navidromeId) {
        return {
            id: track.navidromeId,
            platform: navidromePlatform,
            title: track.title,
            artist: track.artist,
            album: track.album ?? '',
            artwork: track.artwork ?? '',
            duration: typeof track.duration === 'number' ? track.duration : 0,
            qualities: {
                high: {},
                super: {},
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
    const resolvedArtwork =
        track.artwork ||
        (typeof raw.artwork === 'string' ? raw.artwork : '') ||
        '';

    return {
        ...rawNested,
        id: itemId,
        platform,
        title: track.title,
        artist: track.artist,
        album: track.album ?? '',
        artwork: resolvedArtwork,
        duration: typeof track.duration === 'number' ? track.duration : 0,
    };
}
