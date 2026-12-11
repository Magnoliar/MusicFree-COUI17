/**
 * 单曲「更多」面板扩展操作组：听相似歌曲电台 + 不再推荐负反馈
 */
import { useState } from 'react';

import { showToast } from '@/components/overlay';
import { PanelRow } from '@/components/ui/PanelRow';
import {
    fetchSimilarRecommendations,
    toPlayableMusicItem,
} from '@/core/nasRecommendClient';
import { player } from '@/core/player';
import { recommendFeedbackTracker } from '@/core/recommendFeedbackTracker';

import type { MusicItem } from '@/types';

/** 相似电台与不再推荐操作行 */
export function RecommendFeedbackRows({
    item,
    close,
}: {
    item: MusicItem;
    close: () => void;
}) {
    const [loadingSimilar, setLoadingSimilar] = useState(false);

    const handleSimilar = () => {
        if (loadingSimilar) {
            return;
        }
        setLoadingSimilar(true);
        fetchSimilarRecommendations({
            title: item.title,
            artist: item.artist ?? '',
            album: item.album ?? '',
            navidromeId: item.platform.toLowerCase().includes('navidrome')
                ? item.id
                : undefined,
            limit: 20,
        })
            .then(async res => {
                const tracks = res.tracks.map(toPlayableMusicItem);
                if (tracks.length === 0) {
                    showToast('暂未找到匹配相似曲目', { type: 'warning' });
                    return;
                }
                close();
                await player.replaceQueueAndPlay(tracks[0]!, tracks);
                showToast(`已开启相似电台 ${tracks.length} 首`, {
                    type: 'success',
                });
            })
            .catch(err => {
                showToast(
                    err instanceof Error ? err.message : '相似歌曲加载失败',
                    { type: 'error' },
                );
            })
            .finally(() => setLoadingSimilar(false));
    };

    const handleDislike = () => {
        recommendFeedbackTracker.markExplicitDislike(item);
        const cur = player.getCurrentMusic();
        const isCurrentPlaying =
            cur && cur.platform === item.platform && cur.id === item.id;
        close();
        showToast('已标记不再推荐', { type: 'info' });
        if (isCurrentPlaying) {
            player.skipToNext().catch(() => {});
        }
    };

    return (
        <>
            <PanelRow
                icon="audio-lines"
                label="听相似歌曲"
                onPress={handleSimilar}
            />
            <PanelRow
                icon="circle-x"
                label="不再推荐"
                onPress={handleDislike}
            />
        </>
    );
}
