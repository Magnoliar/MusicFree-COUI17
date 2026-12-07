/**
 * 囤囤鼠后台静默入库引擎（纯轻指令架构）
 * 手机端只发送约 1 至 2 KB 极简参数，100% 由 NAS 宿主机自主下载真无损并落盘
 * 支持四大独立触发器、硬防回传死循环、内外网双地址自动探测与 MMKV 离线持久化重试队列
 */
import { onNetworkClassChange } from '@/infra/network';
import { getOrCreateMMKV } from '@/infra/storage';
import { isLocalPlatform, mediaKey } from '@/utils/media';

import {
    createHoardTask,
    findEarliestRetryAt,
    findNextRunnableTask,
    hydrateHoarderStorage,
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
} from './nasHoarderStore';
import {
    normalizeEndpointUrl,
    probeHealthyEndpoint,
    requestIngestByUrl,
    requestIntakeHistory,
    requestTrackCheck,
} from './nasIntakeClient';
import { isNavidromePlatformName } from './playbackRouter';

import type {
    HoardTaskStatus,
    NasHoarderQueueState,
    NasHoardTask,
    TrackNasStatus,
} from './nasHoarderStore';
import type {
    ActiveEndpointInfo,
    HoardTriggerReason,
    NasConnectionTestResult,
    NasHistoryEntry,
    NasHistoryResponse,
} from './nasIntakeClient';
import type { IConfig } from '@/core/config';
import type { IPluginManager } from '@/core/plugin';
import type { NetworkClass } from '@/infra/network';
import type { MusicItem } from '@/types';
import type { MMKV } from 'react-native-mmkv';

/** 构造注入依赖 */
export interface NasHoarderDeps {
    config: IConfig;
    pluginManager: IPluginManager;
    storage?: MMKV;
    fetchImpl?: typeof fetch;
    onNetworkClassChangeImpl?: (cb: (n: NetworkClass) => void) => () => void;
    nowImpl?: () => number;
}

const HOARDER_STORE_ID = 'App.nasHoarder';
const MAX_QUEUE_LENGTH = 200;
const MAX_AUTO_ATTEMPTS = 5;
const ENDPOINT_CACHE_TTL_MS = 60_000;
const FAVORITE_PLAYLIST_ID = 'favorite';

export class NasHoarder {
    readonly #config: IConfig;
    readonly #plugins: IPluginManager;
    readonly #storage: MMKV;
    readonly #fetch: typeof fetch;
    readonly #onNetworkClassChange: (
        cb: (n: NetworkClass) => void,
    ) => () => void;
    readonly #now: () => number;

    #tasks: NasHoardTask[] = [];
    readonly #knownInNasKeys: Set<string>;
    readonly #play80 = new Play80Tracker();
    #cachedEndpoint: ActiveEndpointInfo | null = null;
    #processingPromise: Promise<void> | null = null;
    #retryTimer: ReturnType<typeof setTimeout> | null = null;
    #unsubNetwork: (() => void) | null = null;
    #setupDone = false;

    constructor(deps: NasHoarderDeps) {
        this.#config = deps.config;
        this.#plugins = deps.pluginManager;
        this.#storage = deps.storage ?? getOrCreateMMKV(HOARDER_STORE_ID);
        this.#fetch = deps.fetchImpl ?? fetch;
        this.#onNetworkClassChange =
            deps.onNetworkClassChangeImpl ?? onNetworkClassChange;
        this.#now = deps.nowImpl ?? (() => Date.now());
        const hydrated = hydrateHoarderStorage(this.#storage);
        this.#tasks = hydrated.tasks;
        this.#knownInNasKeys = hydrated.knownKeys;
        this.#publishState();
    }

    setup(): void {
        if (this.#setupDone) {
            return;
        }
        this.#setupDone = true;
        this.#unsubNetwork = this.#onNetworkClassChange(() => {
            // 网络切换时刷新端点缓存并立即尝试消费积压轻指令队列
            this.#cachedEndpoint = null;
            this.processQueue().catch(() => undefined);
        });
        this.#scheduleNextRetry();
        this.processQueue().catch(() => undefined);
    }

    dispose(): void {
        if (this.#retryTimer) {
            clearTimeout(this.#retryTimer);
            this.#retryTimer = null;
        }
        this.#unsubNetwork?.();
        this.#unsubNetwork = null;
        this.#setupDone = false;
    }

    /** 硬防回传死循环：Navidrome 与本地来源曲目在入口直接拦截 */
    isBlockedFromHoard(item: MusicItem): boolean {
        const navPlatform =
            this.#config.get('nas.navidromePlatform') ?? 'Navidrome';
        if (
            isNavidromePlatformName(item.platform, navPlatform) ||
            isLocalPlatform(item.platform)
        ) {
            return true;
        }
        return !(item.title && item.title.trim().length > 0);
    }

    handleDownloadEnqueued(items: readonly MusicItem[]): void {
        if (this.#config.get('nas.hoardOnDownload') ?? true) {
            items.forEach(item => this.enqueue(item, 'download'));
        }
    }

    handleFavoriteAdded(item: MusicItem): void {
        if (this.#config.get('nas.hoardOnFavorite') ?? true) {
            this.enqueue(item, 'favorite');
        }
    }

    handlePlaylistAdded(playlistId: string, items: readonly MusicItem[]): void {
        const isFav = playlistId === FAVORITE_PLAYLIST_ID;
        const enabled = isFav
            ? this.#config.get('nas.hoardOnFavorite') ?? true
            : this.#config.get('nas.hoardOnPlaylistAdd') ?? true;
        if (enabled) {
            items.forEach(item =>
                this.enqueue(item, isFav ? 'favorite' : 'playlist'),
            );
        }
    }

    /** 监听播放进度：单曲累计有效听满 80% 且曲长满 30 秒时静默入库，单曲防抖 */
    handlePlaybackProgress(
        item: MusicItem | null,
        progress: { position: number; duration: number },
    ): boolean {
        if (!item || !(this.#config.get('nas.hoardOnPlay80') ?? true)) {
            return false;
        }
        if (this.isBlockedFromHoard(item)) {
            return false;
        }
        return this.#play80.track(item, progress)
            ? this.enqueue(item, 'play_80')
            : false;
    }

    async triggerManual(item: MusicItem): Promise<void> {
        if (this.isBlockedFromHoard(item)) {
            return;
        }
        const existing = this.#tasks.find(t => t.mediaKey === mediaKey(item));
        if (existing) {
            existing.status = 'pending';
            existing.triggerReason = 'manual';
            existing.attempts = 0;
            existing.nextRetryAt = undefined;
            existing.lastError = undefined;
            existing.updatedAt = this.#now();
            this.#persistAndPublish();
        } else {
            this.enqueue(item, 'manual');
        }
        await this.processQueue();
    }

    enqueue(item: MusicItem, triggerReason: HoardTriggerReason): boolean {
        if (this.isBlockedFromHoard(item)) {
            return false;
        }
        const key = mediaKey(item);
        if (this.#tasks.some(t => t.mediaKey === key)) {
            return false;
        }
        if (this.#knownInNasKeys.has(key) && triggerReason !== 'manual') {
            return false;
        }
        const task = createHoardTask(item, key, triggerReason, this.#now());
        this.#tasks = [task, ...this.#tasks].slice(0, MAX_QUEUE_LENGTH);
        this.#persistAndPublish();
        this.processQueue().catch(() => undefined);
        return true;
    }

    async retryFailed(): Promise<void> {
        if (resetFailedTasks(this.#tasks, this.#now())) {
            this.#persistAndPublish();
        }
        await this.processQueue();
    }

    clearCompleted(): void {
        this.#tasks = this.#tasks.filter(
            t => t.status !== 'done' && t.status !== 'skipped_lossless',
        );
        this.#persistAndPublish();
    }

    async resolveActiveEndpoint(
        forceProbe = false,
    ): Promise<ActiveEndpointInfo | null> {
        if (
            !forceProbe &&
            this.#cachedEndpoint &&
            this.#now() - this.#cachedEndpoint.checkedAt < ENDPOINT_CACHE_TTL_MS
        ) {
            return this.#cachedEndpoint;
        }
        const probed = await probeHealthyEndpoint(
            this.#fetch,
            readEndpointUrls(this.#config),
            this.#now,
        );
        this.#cachedEndpoint = probed?.endpoint ?? null;
        this.#publishState();
        return this.#cachedEndpoint;
    }

    async testConnection(): Promise<NasConnectionTestResult> {
        const start = this.#now();
        const probed = await probeHealthyEndpoint(
            this.#fetch,
            readEndpointUrls(this.#config),
            this.#now,
        );
        this.#cachedEndpoint = probed?.endpoint ?? null;
        this.#publishState();
        if (!probed) {
            return {
                ok: false,
                endpoint: 'none',
                error: '内网与公网地址均无法连接',
            };
        }
        return {
            ok: true,
            endpoint: probed.endpoint.kind,
            url: probed.endpoint.url,
            latencyMs: Math.max(0, this.#now() - start),
            ...probed.health,
        };
    }

    async fetchHistory(limit = 100): Promise<NasHistoryResponse> {
        const endpoint = await this.resolveActiveEndpoint();
        if (!endpoint) {
            return { items: [], totalIngested: 0 };
        }
        const token = (this.#config.get('nas.token') ?? '').trim();
        return requestIntakeHistory(this.#fetch, endpoint.url, token, limit);
    }

    /** 获取增强版 Navidrome 插件下载地址，冷启动优先返回全网可达的公网 HTTPS 地址 */
    getEnhancedNavidromePluginUrl(): string | null {
        const urls = readEndpointUrls(this.#config);
        const base =
            this.#cachedEndpoint?.url ??
            normalizeEndpointUrl(urls.wanFallbackUrl) ??
            normalizeEndpointUrl(urls.wanUrl) ??
            normalizeEndpointUrl(urls.lanUrl);
        return base ? `${base}/api/intake/plugin/navidrome-enhanced.js` : null;
    }

    getQueueState(): NasHoarderQueueState {
        return readHoarderQueueState();
    }

    processQueue(): Promise<void> {
        if (this.#processingPromise) {
            return this.#processingPromise.then(() =>
                findNextRunnableTask(this.#tasks, this.#now())
                    ? this.processQueue()
                    : undefined,
            );
        }
        if (!findNextRunnableTask(this.#tasks, this.#now())) {
            return Promise.resolve();
        }
        const run = this.#drainQueue().finally(() => {
            if (this.#processingPromise === run) {
                this.#processingPromise = null;
                this.#publishState();
                this.#scheduleNextRetry();
                if (findNextRunnableTask(this.#tasks, this.#now())) {
                    this.processQueue().catch(() => undefined);
                }
            }
        });
        this.#processingPromise = run;
        this.#publishState();
        return run;
    }

    async #drainQueue(): Promise<void> {
        let next = findNextRunnableTask(this.#tasks, this.#now());
        while (next) {
            await this.#executeTask(next);
            next = findNextRunnableTask(this.#tasks, this.#now());
        }
    }

    async #executeTask(task: NasHoardTask): Promise<void> {
        if (this.isBlockedFromHoard(task.item)) {
            this.#tasks = this.#tasks.filter(t => t.id !== task.id);
            this.#persistAndPublish();
            return;
        }
        const endpoint = await this.resolveActiveEndpoint();
        if (!endpoint) {
            this.#markRetryOrFail(task, 'NAS 服务当前不可达，等待网络恢复重试');
            return;
        }
        const token = (this.#config.get('nas.token') ?? '').trim();
        try {
            this.#setTaskStatus(task, 'checking');
            const checkRes = await requestTrackCheck(
                this.#fetch,
                endpoint.url,
                token,
                task.item,
            );
            if (checkRes.unauthorized) {
                this.#markFatal(task, '入库鉴权令牌无效，请检查设置');
                return;
            }
            if (checkRes.status === 'owned_lossless') {
                this.#markCompleted(task, 'skipped_lossless', checkRes.path);
                return;
            }

            this.#setTaskStatus(task, 'ingesting');
            // 3 秒内顺手拿到无损直链就附带，拿不到直接发纯参数由 NAS 自主抓取无损
            const [hint, rawLrc] = await Promise.all([
                resolveSourceHintFast(this.#config, this.#plugins, task.item),
                resolveLyricBestEffort(this.#plugins, task.item),
            ]);
            const res = await requestIngestByUrl(
                this.#fetch,
                endpoint.url,
                token,
                {
                    item: task.item,
                    mediaUrl: hint?.url,
                    headers: hint?.headers,
                    quality: hint?.quality ?? 'super',
                    rawLrc,
                    triggerReason: task.triggerReason,
                },
            );
            if (res.unauthorized) {
                this.#markFatal(task, '入库鉴权令牌无效，请检查设置');
                return;
            }
            if (res.status === 'skipped_already_lossless') {
                this.#markCompleted(task, 'skipped_lossless', res.path);
                return;
            }
            if (
                res.status === 'ingested' ||
                res.status === 'skipped_already_exists'
            ) {
                this.#markCompleted(task, 'done', res.path);
                return;
            }
            this.#markRetryOrFail(
                task,
                res.reason ?? `入库失败：HTTP ${res.httpStatus}`,
            );
        } catch (err) {
            this.#cachedEndpoint = null;
            this.#markRetryOrFail(
                task,
                err instanceof Error ? err.message : '网络请求异常，稍后重试',
            );
        }
    }

    #setTaskStatus(task: NasHoardTask, status: HoardTaskStatus): void {
        task.status = status;
        task.updatedAt = this.#now();
        this.#persistAndPublish();
    }

    #markCompleted(
        task: NasHoardTask,
        status: 'done' | 'skipped_lossless',
        nasPath?: string,
    ): void {
        markTaskCompleted(
            task,
            this.#knownInNasKeys,
            status,
            this.#now(),
            nasPath,
        );
        this.#persistAndPublish();
    }

    #markFatal(task: NasHoardTask, reason: string): void {
        markTaskFatal(task, reason, this.#now(), MAX_AUTO_ATTEMPTS);
        this.#persistAndPublish();
    }

    #markRetryOrFail(task: NasHoardTask, reason: string): void {
        markTaskRetryOrFail(task, reason, this.#now(), MAX_AUTO_ATTEMPTS);
        this.#persistAndPublish();
    }

    #scheduleNextRetry(): void {
        if (this.#retryTimer) {
            clearTimeout(this.#retryTimer);
            this.#retryTimer = null;
        }
        const earliest = findEarliestRetryAt(this.#tasks);
        if (earliest !== null) {
            this.#retryTimer = setTimeout(() => {
                this.#retryTimer = null;
                this.processQueue().catch(() => undefined);
            }, Math.max(500, earliest - this.#now()));
        }
    }

    #persistAndPublish(): void {
        persistHoarderStorage(this.#storage, this.#tasks, this.#knownInNasKeys);
        this.#publishState();
    }

    #publishState(): void {
        publishHoarderState({
            tasks: this.#tasks,
            knownKeys: this.#knownInNasKeys,
            isProcessing: this.#processingPromise !== null,
            activeEndpoint: this.#cachedEndpoint?.kind ?? 'offline',
            activeEndpointUrl: this.#cachedEndpoint?.url ?? null,
        });
    }
}

let nasHoarder: NasHoarder | undefined;

const provideNasHoarder = (instance: NasHoarder): void => {
    nasHoarder = instance;
};
const triggerManualHoard = async (musicItem: MusicItem): Promise<void> => {
    await nasHoarder?.triggerManual(musicItem);
};
const retryFailedItems = async (): Promise<void> => {
    await nasHoarder?.retryFailed();
};
const clearCompletedItems = (): void => {
    nasHoarder?.clearCompleted();
};
const testNasConnection = async (): Promise<NasConnectionTestResult> =>
    nasHoarder
        ? nasHoarder.testConnection()
        : { ok: false, endpoint: 'none', error: '入库引擎尚未初始化' };
const fetchNasHistory = async (): Promise<NasHistoryResponse> =>
    nasHoarder ? nasHoarder.fetchHistory() : { items: [], totalIngested: 0 };
const getEnhancedNavidromePluginUrl = (): string | null =>
    nasHoarder?.getEnhancedNavidromePluginUrl() ?? null;

export type {
    HoardTaskStatus,
    HoardTriggerReason,
    NasConnectionTestResult,
    NasHoarderQueueState,
    NasHoardTask,
    NasHistoryEntry,
    NasHistoryResponse,
    TrackNasStatus,
};
export {
    clearCompletedItems,
    fetchNasHistory,
    getEnhancedNavidromePluginUrl,
    nasHoarder,
    provideNasHoarder,
    retryFailedItems,
    testNasConnection,
    triggerManualHoard,
    useNasHoarderQueue,
    useTrackNasStatus,
};
