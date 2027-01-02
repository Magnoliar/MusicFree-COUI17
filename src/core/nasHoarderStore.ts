/**
 * 囤囤鼠队列状态存储与轻指令辅助模块
 * 负责 MMKV 持久化水合、Jotai 响应式状态投影、80% 完播追踪与 3 秒限时无损直链探测
 */
import { atom, useAtomValue } from 'jotai';
import { selectAtom } from 'jotai/utils';
import { useMemo } from 'react';

import { getObject, setObject } from '@/infra/storage';
import { withTimeout } from '@/infra/timer';
import { atomStore } from '@/utils/atomStore';
import { mediaKey, parseMediaKey } from '@/utils/media';

import {
    buildTrackSignature,
    isNavidromePlatformName,
    markTrackInNasLibrary,
    playbackRouter,
} from './playbackRouter';

import type { HoardTriggerReason } from './nasIntakeClient';
import type { IConfig } from '@/core/config';
import type { IPluginManager } from '@/core/plugin';
import type { MediaRef, MediaSource, MusicItem, QualityKey } from '@/types';
import type { MMKV } from 'react-native-mmkv';

/** 单条入库任务的状态机（纯轻指令模式，零手机端音频文件传输） */
export type HoardTaskStatus =
    | 'pending'
    | 'checking'
    | 'ingesting'
    | 'done'
    | 'skipped_lossless'
    | 'failed';

/** 单曲的轻量 NAS 状态，供列表行与播放页徽章展示 */
export type TrackNasStatus = 'in_nas' | 'syncing' | 'failed' | 'none';

/** 入库队列任务结构 */
export interface NasHoardTask {
    id: string;
    mediaKey: string;
    item: MusicItem;
    triggerReason: HoardTriggerReason;
    status: HoardTaskStatus;
    attempts: number;
    nextRetryAt?: number;
    lastError?: string;
    nasPath?: string;
    createdAt: number;
    updatedAt: number;
}

/** 队列整体响应式快照 */
export interface NasHoarderQueueState {
    tasks: readonly NasHoardTask[];
    pendingCount: number;
    activeCount: number;
    failedCount: number;
    completedCount: number;
    isProcessing: boolean;
    activeEndpoint: 'lan' | 'wan' | 'offline';
    activeEndpointUrl: string | null;
}

const QUEUE_KEY = 'queue';
const KNOWN_NAS_KEY = 'knownInNas';
/** 顺手探测直链的总预算：3 秒内拿不到就直接发纯参数交由 NAS 自主抓取无损 */
const FAST_SOURCE_BUDGET_MS = 3000;
const LYRIC_TIMEOUT_MS = 3000;
const MIN_PLAY80_DURATION_SEC = 30;
const PLAY80_RATIO = 0.8;
const MAX_VALID_TICK_DELTA_SEC = 15;
const LOSSLESS_FIRST_ORDER: readonly QualityKey[] = [
    'super',
    'high',
    'standard',
    'low',
];

const INITIAL_QUEUE_STATE: NasHoarderQueueState = {
    tasks: [],
    pendingCount: 0,
    activeCount: 0,
    failedCount: 0,
    completedCount: 0,
    isProcessing: false,
    activeEndpoint: 'offline',
    activeEndpointUrl: null,
};

const queueStateAtom = atom<NasHoarderQueueState>(INITIAL_QUEUE_STATE);
const trackStatusMapAtom = atom<Readonly<Record<string, TrackNasStatus>>>({});
const STATIC_NONE_STATUS_ATOM = atom<TrackNasStatus>('none');
const STATIC_IN_NAS_STATUS_ATOM = atom<TrackNasStatus>('in_nas');

/** 支持直接传 mediaKey 字符串或 MediaRef / MusicItem 对象查询 NAS 入库态 */
export type TrackNasLookupTarget =
    | string
    | (MediaRef & { title?: string; artist?: string })
    | null
    | undefined;

/** 从 MMKV 恢复离线持久化队列与已入库集合 */
function hydrateHoarderStorage(storage: MMKV): {
    tasks: NasHoardTask[];
    knownKeys: Set<string>;
} {
    const knownKeys = new Set<string>();
    let tasks: NasHoardTask[] = [];
    try {
        const savedQueue = getObject<NasHoardTask[]>(storage, QUEUE_KEY);
        if (Array.isArray(savedQueue)) {
            tasks = savedQueue.map(t =>
                t.status === 'done' ||
                t.status === 'skipped_lossless' ||
                t.status === 'failed'
                    ? t
                    : { ...t, status: 'pending' },
            );
        }
        const savedKnown = getObject<string[]>(storage, KNOWN_NAS_KEY);
        if (Array.isArray(savedKnown)) {
            for (const key of savedKnown) {
                knownKeys.add(key);
            }
        }
    } catch {
        tasks = [];
    }
    return { tasks, knownKeys };
}

/** 将队列与已入库集合落盘至 MMKV */
function persistHoarderStorage(
    storage: MMKV,
    tasks: readonly NasHoardTask[],
    knownKeys: ReadonlySet<string>,
): void {
    try {
        setObject(storage, QUEUE_KEY, tasks);
        setObject(storage, KNOWN_NAS_KEY, [...knownKeys].slice(-2000));
    } catch {
        // 持久化失败不阻断内存状态更新
    }
}

/** 计算并发布队列快照与单曲状态映射到 Jotai store */
function publishHoarderState(params: {
    tasks: readonly NasHoardTask[];
    knownKeys: ReadonlySet<string>;
    isProcessing: boolean;
    activeEndpoint: 'lan' | 'wan' | 'offline';
    activeEndpointUrl: string | null;
}): void {
    let pendingCount = 0;
    let activeCount = 0;
    let failedCount = 0;
    let completedCount = 0;
    const statusMap: Record<string, TrackNasStatus> = {};

    for (const key of params.knownKeys) {
        statusMap[key] = 'in_nas';
    }
    for (const task of params.tasks) {
        if (task.status === 'pending') {
            pendingCount++;
            statusMap[task.mediaKey] = 'syncing';
        } else if (task.status === 'checking' || task.status === 'ingesting') {
            activeCount++;
            statusMap[task.mediaKey] = 'syncing';
        } else if (task.status === 'failed') {
            failedCount++;
            statusMap[task.mediaKey] = 'failed';
        } else {
            completedCount++;
            statusMap[task.mediaKey] = 'in_nas';
        }
    }

    atomStore.set(queueStateAtom, {
        tasks: [...params.tasks],
        pendingCount,
        activeCount,
        failedCount,
        completedCount,
        isProcessing: params.isProcessing,
        activeEndpoint: params.activeEndpoint,
        activeEndpointUrl: params.activeEndpointUrl,
    });
    atomStore.set(trackStatusMapAtom, statusMap);
}

/** 读取队列快照 */
function readHoarderQueueState(): NasHoarderQueueState {
    return atomStore.get(queueStateAtom);
}

/** 响应式订阅囤囤鼠队列状态 */
function useNasHoarderQueue(): NasHoarderQueueState {
    return useAtomValue(queueStateAtom);
}

/** 规范化单曲 NAS 状态查询入参，提取稳定原始键，避免内联对象破坏选择器记忆 */
function resolveNasLookupKeys(target: TrackNasLookupTarget): {
    isNavidrome: boolean;
    lookupKey: string | null;
    signatureKey: string | null;
} {
    if (!target) {
        return { isNavidrome: false, lookupKey: null, signatureKey: null };
    }
    if (typeof target === 'string') {
        const trimmed = target.trim();
        if (!trimmed) {
            return { isNavidrome: false, lookupKey: null, signatureKey: null };
        }
        const parsed = parseMediaKey(trimmed);
        if (parsed && isNavidromePlatformName(parsed.platform)) {
            return {
                isNavidrome: true,
                lookupKey: trimmed,
                signatureKey: null,
            };
        }
        return { isNavidrome: false, lookupKey: trimmed, signatureKey: null };
    }
    if (isNavidromePlatformName(target.platform)) {
        return { isNavidrome: true, lookupKey: null, signatureKey: null };
    }
    const key = target.platform && target.id ? mediaKey(target) : null;
    const sig = buildTrackSignature(target.title, target.artist) || null;
    return { isNavidrome: false, lookupKey: key, signatureKey: sig };
}

/**
 * 响应式读取指定曲目的 NAS 入库状态
 * 使用按曲目隔离的 selectAtom，后台更新曲目 A 的囤囤鼠任务时绝不触发曲目 B 或首页重渲染
 */
function useTrackNasStatus(target?: TrackNasLookupTarget): TrackNasStatus {
    const { isNavidrome, lookupKey, signatureKey } =
        resolveNasLookupKeys(target);
    const scopedAtom = useMemo(() => {
        if (isNavidrome) {
            return STATIC_IN_NAS_STATUS_ATOM;
        }
        if (!lookupKey && !signatureKey) {
            return STATIC_NONE_STATUS_ATOM;
        }
        return selectAtom(trackStatusMapAtom, map => {
            if (lookupKey) {
                const byKey = map[lookupKey];
                if (byKey !== undefined) {
                    return byKey;
                }
            }
            if (signatureKey) {
                const bySig = map[signatureKey];
                if (bySig !== undefined) {
                    return bySig;
                }
            }
            return 'none' as TrackNasStatus;
        });
    }, [isNavidrome, lookupKey, signatureKey]);
    return useAtomValue(scopedAtom);
}

/**
 * 命令式判定指定曲目是否已真实归档在 NAS 曲库中
 * 统一读取 Navidrome 平台标记、囤囤鼠状态表与播放路由已知库集合，彻底取代伪造判断
 */
function isTrackArchivedInNas(item?: TrackNasLookupTarget): boolean {
    if (!item) {
        return false;
    }
    const { isNavidrome, lookupKey, signatureKey } = resolveNasLookupKeys(item);
    if (isNavidrome) {
        return true;
    }
    const map = atomStore.get(trackStatusMapAtom);
    if (lookupKey && map[lookupKey] === 'in_nas') {
        return true;
    }
    if (signatureKey && map[signatureKey] === 'in_nas') {
        return true;
    }
    if (typeof item === 'string') {
        const parsed = parseMediaKey(item);
        return parsed
            ? Boolean(playbackRouter?.isTrackKnownInNas(parsed))
            : false;
    }
    if (item.platform && item.id) {
        return Boolean(
            playbackRouter?.isTrackKnownInNas(item, {
                title: item.title,
                artist: item.artist,
            }),
        );
    }
    return false;
}

/**
 * 3 秒限时顺手探测最高无损直链
 * 若在预算内拿到直链则附带加速；拿不到则立刻返回 null，改由 NAS 自主跨源抓无损
 */
async function resolveSourceHintFast(
    config: IConfig,
    plugins: IPluginManager,
    item: MusicItem,
): Promise<{
    url: string;
    headers?: Record<string, string>;
    quality: QualityKey;
} | null> {
    const preferLossless = config.get('nas.preferLosslessForNas') ?? true;
    const playQuality = config.get('basic.defaultPlayQuality') ?? 'standard';
    const order: readonly QualityKey[] = preferLossless
        ? LOSSLESS_FIRST_ORDER
        : [playQuality, ...LOSSLESS_FIRST_ORDER.filter(q => q !== playQuality)];

    const plugin = plugins.pickSourcePlugin(item);
    const deadline = Date.now() + FAST_SOURCE_BUDGET_MS;
    if (plugin?.supportedMethods.has('getMediaSource')) {
        for (const q of order) {
            const remaining = deadline - Date.now();
            if (remaining <= 0) {
                return null;
            }
            try {
                const source: MediaSource | null = await withTimeout(
                    plugin.methods.getMediaSource(item, q),
                    remaining,
                );
                const url = source?.url?.trim();
                if (url) {
                    const headers: Record<string, string> = {
                        ...(source?.headers ?? {}),
                    };
                    if (source?.userAgent && !headers['User-Agent']) {
                        headers['User-Agent'] = source.userAgent;
                    }
                    return {
                        url,
                        headers:
                            Object.keys(headers).length > 0
                                ? headers
                                : undefined,
                        quality: source?.quality ?? q,
                    };
                }
            } catch {
                // 超时或当前档不可用，若预算耗尽则直接交给 NAS 自主抓取
            }
        }
    }
    return typeof item.url === 'string' && item.url.trim()
        ? { url: item.url.trim(), quality: 'standard' }
        : null;
}

/** 尽力拉取原始歌词，失败或超时静默跳过 */
async function resolveLyricBestEffort(
    plugins: IPluginManager,
    item: MusicItem,
): Promise<string | undefined> {
    const direct = item.lyric?.rawLrc ?? item.rawLrc ?? item.lrc;
    if (typeof direct === 'string' && direct.trim()) {
        return direct;
    }
    const plugin = plugins.getByMediaItem(item);
    if (!plugin?.supportedMethods.has('getLyric')) {
        return undefined;
    }
    try {
        const res = await withTimeout(
            plugin.methods.getLyric(item),
            LYRIC_TIMEOUT_MS,
        );
        return res?.rawLrc?.trim() ? res.rawLrc : undefined;
    } catch {
        return undefined;
    }
}

/** 单曲 80% 有效完播追踪器，过滤手动拖拽快进并按单曲防抖 */
class Play80Tracker {
    readonly #triggeredKeys = new Set<string>();
    #session: {
        mediaKey: string;
        accumulatedSec: number;
        lastPosition: number;
    } | null = null;

    track(
        item: MusicItem,
        progress: { position: number; duration: number },
    ): boolean {
        const duration =
            progress.duration > 0 ? progress.duration : item.duration ?? 0;
        if (!Number.isFinite(duration) || duration < MIN_PLAY80_DURATION_SEC) {
            return false;
        }
        const key = mediaKey(item);
        if (this.#triggeredKeys.has(key)) {
            return false;
        }
        const position = Math.max(0, progress.position);
        if (!this.#session || this.#session.mediaKey !== key) {
            this.#session = {
                mediaKey: key,
                accumulatedSec: 0,
                lastPosition: position,
            };
            return false;
        }
        const delta = position - this.#session.lastPosition;
        this.#session.lastPosition = position;
        if (delta > 0 && delta <= MAX_VALID_TICK_DELTA_SEC) {
            this.#session.accumulatedSec += delta;
        }
        if (this.#session.accumulatedSec >= duration * PLAY80_RATIO) {
            this.#triggeredKeys.add(key);
            return true;
        }
        return false;
    }
}

function readEndpointUrls(config: IConfig): {
    lanUrl?: string;
    wanUrl?: string;
    wanFallbackUrl?: string;
} {
    return {
        lanUrl: config.get('nas.lanUrl'),
        wanUrl: config.get('nas.wanUrl'),
        wanFallbackUrl: config.get('nas.wanFallbackUrl'),
    };
}

function computeRetryBackoffMs(attempts: number): number {
    return Math.min(30_000 * 2 ** Math.max(0, attempts - 1), 30 * 60_000);
}

function findEarliestRetryAt(tasks: readonly NasHoardTask[]): number | null {
    let earliest = Number.POSITIVE_INFINITY;
    for (const task of tasks) {
        if (task.status === 'pending' && task.nextRetryAt !== undefined) {
            earliest = Math.min(earliest, task.nextRetryAt);
        }
    }
    return Number.isFinite(earliest) ? earliest : null;
}

function findNextRunnableTask(
    tasks: readonly NasHoardTask[],
    now: number,
): NasHoardTask | undefined {
    return tasks.find(
        t =>
            t.status === 'pending' &&
            (t.nextRetryAt === undefined || t.nextRetryAt <= now),
    );
}

function createHoardTask(
    item: MusicItem,
    mediaKeyStr: string,
    triggerReason: HoardTriggerReason,
    now: number,
): NasHoardTask {
    return {
        id: `${now}-${Math.random().toString(36).slice(2, 8)}`,
        mediaKey: mediaKeyStr,
        item,
        triggerReason,
        status: 'pending',
        attempts: 0,
        createdAt: now,
        updatedAt: now,
    };
}

function markTaskCompleted(
    task: NasHoardTask,
    knownKeys: Set<string>,
    status: 'done' | 'skipped_lossless',
    now: number,
    nasPath?: string,
): void {
    task.status = status;
    task.nasPath = nasPath;
    task.nextRetryAt = undefined;
    task.lastError = undefined;
    task.updatedAt = now;
    knownKeys.add(task.mediaKey);
    const sig = buildTrackSignature(task.item.title, task.item.artist);
    if (sig) {
        knownKeys.add(sig);
    }
    markTrackInNasLibrary(task.item, {
        title: task.item.title,
        artist: task.item.artist,
    });
}

function markTaskFatal(
    task: NasHoardTask,
    reason: string,
    now: number,
    maxAttempts: number,
): void {
    task.status = 'failed';
    task.attempts = maxAttempts;
    task.nextRetryAt = undefined;
    task.lastError = reason;
    task.updatedAt = now;
}

function markTaskRetryOrFail(
    task: NasHoardTask,
    reason: string,
    now: number,
    maxAttempts: number,
): void {
    task.attempts += 1;
    task.lastError = reason;
    task.updatedAt = now;
    if (task.attempts >= maxAttempts) {
        task.status = 'failed';
        task.nextRetryAt = undefined;
    } else {
        task.status = 'pending';
        task.nextRetryAt = now + computeRetryBackoffMs(task.attempts);
    }
}

function resetFailedTasks(
    tasks: readonly NasHoardTask[],
    now: number,
): boolean {
    let changed = false;
    for (const task of tasks) {
        if (task.status === 'failed') {
            task.status = 'pending';
            task.attempts = 0;
            task.nextRetryAt = undefined;
            task.lastError = undefined;
            task.updatedAt = now;
            changed = true;
        }
    }
    return changed;
}

export {
    computeRetryBackoffMs,
    createHoardTask,
    FAST_SOURCE_BUDGET_MS,
    findEarliestRetryAt,
    findNextRunnableTask,
    hydrateHoarderStorage,
    isTrackArchivedInNas,
    markTaskCompleted,
    markTaskFatal,
    markTaskRetryOrFail,
    persistHoarderStorage,
    Play80Tracker,
    publishHoarderState,
    readEndpointUrls,
    readHoarderQueueState,
    resetFailedTasks,
    resolveLyricBestEffort,
    resolveSourceHintFast,
    useNasHoarderQueue,
    useTrackNasStatus,
};
