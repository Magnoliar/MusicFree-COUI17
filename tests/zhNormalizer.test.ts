import {
    computeMatchScore,
    extractVersionTags,
    hasUnwantedVariantTag,
    normalizeKeyWithZh,
    pickHighConfidenceMatch,
    toSimplified,
} from '@/core/zhNormalizer';

import type { MusicItem } from '@/types';

const makeTrack = (patch: Partial<MusicItem>): MusicItem => ({
    platform: 'online',
    id: '1',
    title: '起床气',
    artist: '袁娅维',
    album: '月亮失眠了',
    artwork: '',
    duration: 215,
    ...patch,
});

describe('zhNormalizer 繁简归一与防误播算法', () => {
    it('繁简归一能将繁体标题与歌手稳定转换为一致比较键', () => {
        expect(toSimplified('聲音的隱喻')).toBe('声音的隐喻');
        expect(normalizeKeyWithZh('起床氣')).toBe(normalizeKeyWithZh('起床气'));
        expect(normalizeKeyWithZh('袁婭維')).toBe(normalizeKeyWithZh('袁娅维'));
        expect(normalizeKeyWithZh('聲音的隱喻 (2026 Remastered)')).toBe(
            normalizeKeyWithZh('声音的隐喻'),
        );
    });

    it('准确拦截未请求的 DJ、Remix、翻唱、伴奏、Live 与变速杂版', () => {
        expect(hasUnwantedVariantTag('起床气', '起床气 (DJ版)')).toBe(true);
        expect(hasUnwantedVariantTag('起床气', '起床气 Remix')).toBe(true);
        expect(hasUnwantedVariantTag('起床气', '起床气 (女生版翻唱)')).toBe(
            true,
        );
        expect(hasUnwantedVariantTag('起床气', '起床气 (伴奏)')).toBe(true);
        expect(hasUnwantedVariantTag('起床气', '起床气 (Live)')).toBe(true);
        expect(hasUnwantedVariantTag('起床气', '起床气 (0.8x 降调版)')).toBe(
            true,
        );
        expect(extractVersionTags('起床气 (Live)').has('live')).toBe(true);
        expect(hasUnwantedVariantTag('起床气 (Live)', '起床气 (Live)')).toBe(
            false,
        );
    });

    it('时长差超过 8 秒时拒绝匹配，8 秒以内通过', () => {
        const target = makeTrack({ duration: 215 });
        expect(
            computeMatchScore(target, makeTrack({ duration: 223 })).matched,
        ).toBe(true);
        const rejected = computeMatchScore(
            target,
            makeTrack({ duration: 224 }),
        );
        expect(rejected.matched).toBe(false);
        expect(rejected.reason).toBe('duration_mismatch');
    });

    it('在混合候选中剔除杂版与错时长条目，精准选中繁简一致原版', () => {
        const target = makeTrack({
            platform: 'Navidrome',
            title: '起床氣',
            artist: '袁婭維',
            duration: 215,
        });
        const candidates = [
            makeTrack({ id: 'dj', title: '起床气 (DJ版)', duration: 215 }),
            makeTrack({ id: 'live', title: '起床气 (Live)', duration: 218 }),
            makeTrack({ id: 'wrong-dur', title: '起床气', duration: 260 }),
            makeTrack({
                id: 'studio',
                title: '起床气',
                artist: '袁娅维',
                duration: 216,
            }),
        ];
        const picked = pickHighConfidenceMatch(target, candidates);
        expect(picked?.item.id).toBe('studio');
        expect(picked!.score).toBeGreaterThanOrEqual(0.82);
    });
});
