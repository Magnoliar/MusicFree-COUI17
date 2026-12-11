import { RecommendFeedbackTracker } from './recommendFeedbackTracker';

import type { MusicItem } from '@/types';

jest.mock('@/core/nasRecommendClient', () => ({
    reportRecommendFeedback: jest.fn(async () => undefined),
}));

function track(id: string, overrides: Partial<MusicItem> = {}): MusicItem {
    return {
        platform: 'Navidrome',
        id,
        title: `Song ${id}`,
        artist: `Artist ${id}`,
        album: '',
        artwork: '',
        duration: 210,
        ...overrides,
    };
}

describe('RecommendFeedbackTracker 防误伤与延迟确认状态机', () => {
    it('30秒内切下一首后，只有下一首持续正常播放满 8 秒才正式上报 skip', () => {
        const reports: unknown[] = [];
        let now = 10_000;
        const tracker = new RecommendFeedbackTracker({
            reportImpl: async p => {
                reports.push(p);
            },
            nowImpl: () => now,
        });

        const a = track('a');
        const b = track('b');
        tracker.onManualSkipNext(a, { position: 12, duration: 210 });
        expect(tracker.hasPendingSkip()).toBe(true);
        expect(reports).toHaveLength(0);

        // 下一首刚起播的前 6 秒仍未上报
        tracker.onPlaybackTick(b, 0, true);
        tracker.onPlaybackTick(b, 3, true);
        tracker.onPlaybackTick(b, 6, true);
        expect(reports).toHaveLength(0);

        // 满 8 秒正式确认上报
        tracker.onPlaybackTick(b, 9, true);
        expect(tracker.hasPendingSkip()).toBe(false);
        expect(reports).toEqual([
            {
                action: 'skip',
                title: 'Song a',
                artist: 'Artist a',
                album: '',
                playedSec: 12,
                durationSec: 210,
            },
        ]);
    });

    it('听歌结束前切下一首但紧接着暂停或停播，立即撤销挂起态绝不误伤最后一首', () => {
        const reports: unknown[] = [];
        const tracker = new RecommendFeedbackTracker({
            reportImpl: async p => {
                reports.push(p);
            },
        });

        const a = track('a');
        const b = track('b');
        tracker.onManualSkipNext(a, { position: 10, duration: 200 });
        tracker.onPlaybackTick(b, 0, true);
        tracker.onPlaybackTick(b, 3, true);
        tracker.onPauseOrStop();

        expect(tracker.hasPendingSkip()).toBe(false);
        tracker.onPlaybackTick(b, 12, true);
        expect(reports).toHaveLength(0);
    });

    it('切下一首后立刻反悔回切上一首，撤销挂起态不上报', () => {
        const reports: unknown[] = [];
        const tracker = new RecommendFeedbackTracker({
            reportImpl: async p => {
                reports.push(p);
            },
        });

        tracker.onManualSkipNext(track('a'), { position: 15, duration: 200 });
        tracker.onManualSkipPrevious();
        expect(tracker.hasPendingSkip()).toBe(false);
        tracker.onPlaybackTick(track('b'), 10, true);
        expect(reports).toHaveLength(0);
    });

    it('已收藏红心曲目、播超过 30 秒、快速翻过不足 2 秒、短于 60 秒曲目均不进入 skip', () => {
        const reports: unknown[] = [];
        let fav = true;
        const tracker = new RecommendFeedbackTracker({
            reportImpl: async p => {
                reports.push(p);
            },
            isFavoritedImpl: () => fav,
        });

        tracker.onManualSkipNext(track('fav'), { position: 10, duration: 200 });
        expect(tracker.hasPendingSkip()).toBe(false);

        fav = false;
        tracker.onManualSkipNext(track('too-short-play'), {
            position: 1.5,
            duration: 200,
        });
        expect(tracker.hasPendingSkip()).toBe(false);

        tracker.onManualSkipNext(track('over-30'), {
            position: 35,
            duration: 200,
        });
        expect(tracker.hasPendingSkip()).toBe(false);

        tracker.onManualSkipNext(track('interlude', { duration: 45 }), {
            position: 10,
            duration: 45,
        });
        expect(tracker.hasPendingSkip()).toBe(false);
        expect(reports).toHaveLength(0);
    });

    it('显式不再推荐会立即上报 dislike 并抑制随后自动切歌引发的重复 skip', () => {
        const reports: unknown[] = [];
        const tracker = new RecommendFeedbackTracker({
            reportImpl: async p => {
                reports.push(p);
            },
        });

        const a = track('a');
        tracker.markExplicitDislike(a);
        tracker.onManualSkipNext(a, { position: 8, duration: 210 });
        expect(tracker.hasPendingSkip()).toBe(false);
        expect(reports).toHaveLength(1);
        expect(reports[0]).toMatchObject({
            action: 'dislike',
            title: 'Song a',
        });
    });

    it('超过 90 秒窗口未确认自动过期，正向红心会清除挂起并上报 like', () => {
        const reports: unknown[] = [];
        let now = 1000;
        const tracker = new RecommendFeedbackTracker({
            reportImpl: async p => {
                reports.push(p);
            },
            nowImpl: () => now,
        });

        const a = track('a');
        tracker.onManualSkipNext(a, { position: 10, duration: 210 });
        now += 95_000;
        tracker.onPlaybackTick(track('b'), 10, true);
        expect(tracker.hasPendingSkip()).toBe(false);
        expect(reports).toHaveLength(0);

        tracker.onPositiveFeedback(a);
        expect(reports).toEqual([
            {
                action: 'like',
                title: 'Song a',
                artist: 'Artist a',
                album: '',
            },
        ]);
    });
});
