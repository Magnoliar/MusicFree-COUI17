/**
 * NAS 轻入库服务端 HTTP 客户端
 * 严格对齐 nas-music-intake 的 health、check、ingest-url 与 history 接口契约
 * 全链路仅传输 1 至 2 KB 轻量 JSON 指令，由 NAS 宿主机自主完成无损抓取与落盘
 */
import type { MusicItem, QualityKey } from '@/types';

/** 触发自动或手动入库的来源类型 */
export type HoardTriggerReason =
    | 'download'
    | 'favorite'
    | 'playlist'
    | 'play_80'
    | 'manual';

/** 一键测试连接结果 */
export interface NasConnectionTestResult {
    ok: boolean;
    endpoint: 'lan' | 'wan' | 'none';
    url?: string;
    latencyMs?: number;
    version?: string;
    libraryWritable?: boolean;
    totalIngested?: number;
    error?: string;
}

/** 服务端入库历史单条记录 */
export interface NasHistoryEntry {
    id?: string;
    title: string;
    artist: string;
    album?: string;
    year?: number;
    quality?: string;
    format?: string;
    path?: string;
    sourcePlugin?: string;
    triggerReason?: string;
    ingestedAt: string | number;
    sizeBytes?: number;
}

/** 服务端入库历史响应 */
export interface NasHistoryResponse {
    items: readonly NasHistoryEntry[];
    totalIngested: number;
    endpointUrl?: string;
}

/** 端点探测结果 */
export interface ActiveEndpointInfo {
    kind: 'lan' | 'wan';
    url: string;
    checkedAt: number;
}

/** 单曲查重返回 */
export interface CheckTrackResult {
    unauthorized?: boolean;
    status?: 'owned_lossless' | 'owned_lossy' | 'missing';
    path?: string;
}

/** 轻量入库指令业务返回 */
export interface IngestApiResult {
    unauthorized?: boolean;
    httpStatus: number;
    status?: string;
    reason?: string;
    path?: string;
}

const LAN_PROBE_TIMEOUT_MS = 2000;
const WAN_PROBE_TIMEOUT_MS = 5000;
const API_REQUEST_TIMEOUT_MS = 25_000;
/** 轻指令入库需覆盖服务端大 FLAC 直拉、自主搜源、元数据补全、写标签封面与跨盘落盘耗时 */
const INGEST_URL_TIMEOUT_MS = 120_000;

/** 清理末尾斜杠并校验基本 HTTP 地址形态 */
function normalizeEndpointUrl(raw: string | undefined): string | null {
    const trimmed = (raw ?? '').trim().replace(/\/+$/, '');
    if (!trimmed || !/^https?:\/\//i.test(trimmed)) {
        return null;
    }
    return trimmed;
}

/** 带 AbortController 超时的 fetch 封装 */
async function fetchWithTimeout(
    fetchImpl: typeof fetch,
    url: string,
    init: RequestInit,
    timeoutMs: number,
): Promise<Response> {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
        return await fetchImpl(url, { ...init, signal: controller.signal });
    } finally {
        clearTimeout(timer);
    }
}

/** 从曲目对象中提取合法年份与曲号 */
function extractOptionalMeta(item: MusicItem): {
    year?: number;
    track?: number;
} {
    const yearNum =
        typeof item.year === 'number'
            ? item.year
            : typeof item.year === 'string'
            ? Number.parseInt(item.year, 10)
            : Number.NaN;
    const trackNum =
        typeof item.track === 'number'
            ? item.track
            : typeof item.track === 'string'
            ? Number.parseInt(item.track, 10)
            : Number.NaN;
    return {
        ...(Number.isInteger(yearNum) && yearNum >= 1900 && yearNum <= 2100
            ? { year: yearNum }
            : {}),
        ...(Number.isInteger(trackNum) && trackNum > 0
            ? { track: trackNum }
            : {}),
    };
}

/** 构造按内网优先、公网主备兜底的候选地址列表 */
function buildEndpointCandidates(urls: {
    lanUrl?: string;
    wanUrl?: string;
    wanFallbackUrl?: string;
}): { kind: 'lan' | 'wan'; url: string; timeoutMs: number }[] {
    const list: { kind: 'lan' | 'wan'; url: string; timeoutMs: number }[] = [];
    const seen = new Set<string>();
    const push = (
        raw: string | undefined,
        kind: 'lan' | 'wan',
        timeoutMs: number,
    ) => {
        const clean = normalizeEndpointUrl(raw);
        if (clean && !seen.has(clean)) {
            seen.add(clean);
            list.push({ kind, url: clean, timeoutMs });
        }
    };
    push(urls.lanUrl, 'lan', LAN_PROBE_TIMEOUT_MS);
    push(urls.wanUrl, 'wan', WAN_PROBE_TIMEOUT_MS);
    push(urls.wanFallbackUrl, 'wan', WAN_PROBE_TIMEOUT_MS);
    return list;
}

/** 探测首个健康的入库服务端点 */
async function probeHealthyEndpoint(
    fetchImpl: typeof fetch,
    urls: { lanUrl?: string; wanUrl?: string; wanFallbackUrl?: string },
    now: () => number,
): Promise<{
    endpoint: ActiveEndpointInfo;
    health: {
        version?: string;
        libraryWritable?: boolean;
        totalIngested?: number;
    };
} | null> {
    for (const candidate of buildEndpointCandidates(urls)) {
        try {
            const res = await fetchWithTimeout(
                fetchImpl,
                `${candidate.url}/api/intake/health`,
                { method: 'GET' },
                candidate.timeoutMs,
            );
            if (!res.ok) {
                continue;
            }
            const data = (await res.json()) as {
                status?: string;
                version?: string;
                libraryWritable?: boolean;
                totalIngested?: number;
            };
            if (data.status === 'ok') {
                return {
                    endpoint: {
                        kind: candidate.kind,
                        url: candidate.url,
                        checkedAt: now(),
                    },
                    health: {
                        version: data.version,
                        libraryWritable: data.libraryWritable,
                        totalIngested: data.totalIngested,
                    },
                };
            }
        } catch {
            // 探测失败继续尝试下一候选地址
        }
    }
    return null;
}

/** 调用 /api/intake/check 检查曲目是否已存在无损原盘 */
async function requestTrackCheck(
    fetchImpl: typeof fetch,
    endpointUrl: string,
    token: string,
    item: MusicItem,
): Promise<CheckTrackResult> {
    const res = await fetchWithTimeout(
        fetchImpl,
        `${endpointUrl}/api/intake/check`,
        {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                ...(token ? { 'X-Intake-Token': token } : {}),
            },
            body: JSON.stringify({
                tracks: [
                    {
                        title: item.title,
                        artist: item.artist ?? '',
                        album: item.album ?? '',
                    },
                ],
            }),
        },
        API_REQUEST_TIMEOUT_MS,
    );
    if (res.status === 401) {
        return { unauthorized: true };
    }
    if (!res.ok) {
        return {};
    }
    const body = (await res.json()) as {
        results?: Array<{
            status?: 'owned_lossless' | 'owned_lossy' | 'missing';
            path?: string;
        }>;
    };
    const first = body.results?.[0];
    return { status: first?.status, path: first?.path };
}

/** 调用 /api/intake/ingest-url 发送 1 至 2 KB 轻量指令，由 NAS 宽带自主抓取真无损落盘 */
async function requestIngestByUrl(
    fetchImpl: typeof fetch,
    endpointUrl: string,
    token: string,
    payload: {
        item: MusicItem;
        mediaUrl?: string;
        headers?: Record<string, string>;
        quality?: QualityKey;
        rawLrc?: string;
        triggerReason: HoardTriggerReason;
    },
): Promise<IngestApiResult> {
    const res = await fetchWithTimeout(
        fetchImpl,
        `${endpointUrl}/api/intake/ingest-url`,
        {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                ...(token ? { 'X-Intake-Token': token } : {}),
            },
            body: JSON.stringify({
                title: payload.item.title,
                artist: payload.item.artist ?? '',
                album: payload.item.album ?? '',
                ...extractOptionalMeta(payload.item),
                artworkUrl: payload.item.artwork || undefined,
                rawLrc: payload.rawLrc || undefined,
                ...(payload.mediaUrl ? { mediaUrl: payload.mediaUrl } : {}),
                ...(payload.mediaUrl && payload.headers
                    ? { headers: payload.headers }
                    : {}),
                quality: payload.quality ?? 'super',
                sourcePlugin: payload.item.platform,
                triggerReason: payload.triggerReason,
            }),
        },
        INGEST_URL_TIMEOUT_MS,
    );
    if (res.status === 401) {
        return { unauthorized: true, httpStatus: 401 };
    }
    const data = (await res.json()) as {
        status?: string;
        reason?: string;
        existing?: { path?: string };
        record?: { relativePath?: string };
    };
    return {
        httpStatus: res.status,
        status: data.status,
        reason: data.reason,
        path: data.record?.relativePath ?? data.existing?.path,
    };
}

/** 调用 /api/intake/history 获取服务端入库历史与统计 */
async function requestIntakeHistory(
    fetchImpl: typeof fetch,
    endpointUrl: string,
    token: string,
    limit = 100,
): Promise<NasHistoryResponse> {
    const res = await fetchWithTimeout(
        fetchImpl,
        `${endpointUrl}/api/intake/history?limit=${limit}`,
        {
            method: 'GET',
            headers: token ? { 'X-Intake-Token': token } : {},
        },
        API_REQUEST_TIMEOUT_MS,
    );
    if (!res.ok) {
        throw new Error(`拉取入库历史失败：HTTP ${res.status}`);
    }
    const data = (await res.json()) as {
        stats?: { totalIngested?: number };
        items?: Array<{
            id?: string;
            title?: string;
            artist?: string;
            album?: string;
            year?: number;
            quality?: string;
            format?: string;
            relativePath?: string;
            path?: string;
            sourcePlugin?: string;
            triggerReason?: string;
            timestamp?: string | number;
            ingestedAt?: string | number;
            sizeBytes?: number;
        }>;
    };
    const items: NasHistoryEntry[] = (data.items ?? []).map(row => ({
        id: row.id,
        title: row.title ?? '',
        artist: row.artist ?? '',
        album: row.album,
        year: row.year,
        quality: row.quality,
        format: row.format,
        path: row.relativePath ?? row.path,
        sourcePlugin: row.sourcePlugin,
        triggerReason: row.triggerReason,
        ingestedAt: row.timestamp ?? row.ingestedAt ?? '',
        sizeBytes: row.sizeBytes,
    }));
    return {
        items,
        totalIngested: data.stats?.totalIngested ?? items.length,
        endpointUrl,
    };
}

export {
    INGEST_URL_TIMEOUT_MS,
    normalizeEndpointUrl,
    probeHealthyEndpoint,
    requestIngestByUrl,
    requestIntakeHistory,
    requestTrackCheck,
};
