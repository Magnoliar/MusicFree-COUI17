/**
 * 推荐负反馈防误伤状态机：
 * 1. 手动切下一首且已播 2s 至 30s（非红心、曲长 >= 60s）时暂存 pendingSkip，不立即上报；
 * 2. 必须等下一首不同曲目持续播放满 8 秒后才正式确认上报 skip；
 * 3. 若期间暂停、停止、定时结束、90 秒超时或切回上一首，立刻撤销挂起态，避免睡前或退出前最后一首误伤。
 */
import { reportRecommendFeedback } from '@/core/nasRecommendClient';
import { mediaKey } from '@/utils/media';

import type { MusicItem } from '@/types';

const MIN_SKIP_POS_SEC = 2;
const MAX_SKIP_POS_SEC = 30;
const MIN_TRACK_DURATION_SEC = 60;
const CONFIRM_NEXT_PLAY_SEC = 8;
const PENDING_EXPIRE_MS = 90_000;
const MAX_TICK_STEP_SEC = 5;

export interface FeedbackPayload {
    action: 'skip' | 'dislike' | 'like';
    title: string;
    artist?: string;
    album?: string;
    playedSec?: number;
    durationSec?: number;
}

interface PendingSkip {
    item: MusicItem;
    itemKey: string;
    playedSec: number;
    durationSec: number;
    createdAt: number;
    nextItemKey: string | null;
    nextAccumSec: number;
    lastNextPosSec: number | null;
}

export class RecommendFeedbackTracker {
    #report: (payload: FeedbackPayload) => Promise<void>;
    #isFavorited: (item: MusicItem) => boolean;
    #now: () => number;
    #pending: PendingSkip | null = null;
    #suppressedSkipKey: string | null = null;

    constructor(deps?: {
        reportImpl?: (payload: FeedbackPayload) => Promise<void>;
        isFavoritedImpl?: (item: MusicItem) => boolean;
        nowImpl?: () => number;
    }) {
        this.#report = deps?.reportImpl ?? (p => reportRecommendFeedback(p));
        this.#isFavorited = deps?.isFavoritedImpl ?? (() => false);
        this.#now = deps?.nowImpl ?? (() => Date.now());
    }

    configure(deps: {
        isFavorited?: (item: MusicItem) => boolean;
        reportImpl?: (payload: FeedbackPayload) => Promise<void>;
    }): void {
        if (deps.isFavorited) {
            this.#isFavorited = deps.isFavorited;
        }
        if (deps.reportImpl) {
            this.#report = deps.reportImpl;
        }
    }

    onManualSkipNext(
        item: MusicItem | null,
        progress: { position: number; duration: number },
    ): void {
        if (!item?.title?.trim()) {
            return;
        }
        const key = mediaKey(item);
        if (this.#suppressedSkipKey === key) {
            this.#suppressedSkipKey = null;
            return;
        }
        if (this.#isFavorited(item)) {
            return;
        }
        const durationSec =
            progress.duration > 0 ? progress.duration : item.duration ?? 0;
        const playedSec = Math.max(0, progress.position);
        if (
            !Number.isFinite(durationSec) ||
            durationSec < MIN_TRACK_DURATION_SEC ||
            playedSec < MIN_SKIP_POS_SEC ||
            playedSec >= MAX_SKIP_POS_SEC
        ) {
            return;
        }
        this.#pending = {
            item,
            itemKey: key,
            playedSec,
            durationSec,
            createdAt: this.#now(),
            nextItemKey: null,
            nextAccumSec: 0,
            lastNextPosSec: null,
        };
    }

    onPlaybackTick(
        currentItem: MusicItem | null,
        position: number,
        isPlaying: boolean,
    ): void {
        const pending = this.#pending;
        if (!pending || !currentItem || !isPlaying) {
            return;
        }
        if (this.#now() - pending.createdAt > PENDING_EXPIRE_MS) {
            this.#pending = null;
            return;
        }
        const curKey = mediaKey(currentItem);
        if (curKey === pending.itemKey) {
            return;
        }
        if (pending.nextItemKey !== curKey) {
            pending.nextItemKey = curKey;
            pending.nextAccumSec = 0;
            pending.lastNextPosSec = Math.max(0, position);
            return;
        }
        const pos = Math.max(0, position);
        const delta =
            pending.lastNextPosSec !== null ? pos - pending.lastNextPosSec : 0;
        pending.lastNextPosSec = pos;
        if (delta > 0 && delta <= MAX_TICK_STEP_SEC) {
            pending.nextAccumSec += delta;
        }
        if (pending.nextAccumSec >= CONFIRM_NEXT_PLAY_SEC) {
            this.#pending = null;
            this.#fire({
                action: 'skip',
                title: pending.item.title,
                artist: pending.item.artist ?? '',
                album: pending.item.album ?? '',
                playedSec: Math.round(pending.playedSec),
                durationSec: Math.round(pending.durationSec),
            });
        }
    }

    onPauseOrStop(): void {
        this.#pending = null;
    }

    onManualSkipPrevious(): void {
        this.#pending = null;
    }

    cancelPendingSkip(): void {
        this.#pending = null;
    }

    markExplicitDislike(item: MusicItem): void {
        if (!item?.title?.trim()) {
            return;
        }
        const key = mediaKey(item);
        this.#suppressedSkipKey = key;
        if (this.#pending?.itemKey === key) {
            this.#pending = null;
        }
        this.#fire({
            action: 'dislike',
            title: item.title,
            artist: item.artist ?? '',
            album: item.album ?? '',
        });
    }

    onPositiveFeedback(item: MusicItem): void {
        if (!item?.title?.trim()) {
            return;
        }
        const key = mediaKey(item);
        if (this.#pending?.itemKey === key) {
            this.#pending = null;
        }
        this.#fire({
            action: 'like',
            title: item.title,
            artist: item.artist ?? '',
            album: item.album ?? '',
        });
    }

    hasPendingSkip(): boolean {
        return this.#pending !== null;
    }

    #fire(payload: FeedbackPayload): void {
        this.#report(payload).catch(() => {});
    }
}

export const recommendFeedbackTracker = new RecommendFeedbackTracker();
