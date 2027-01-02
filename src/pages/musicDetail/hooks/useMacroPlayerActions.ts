/**
 * 局部放大统一播放页交互动作编排 Hook
 *
 * 将歌手/专辑插件检索跳转、手动 NAS 囤囤鼠入库、相似歌曲电台与统一「更多」面板
 * 从页面视图中解耦，保持 index.tsx 精炼清晰并满足单文件行数约束
 */
import { useNavigation } from '@react-navigation/native';
import { useCallback, useEffect, useRef, useState } from 'react';

import { showToast } from '@/components/overlay';
import { config, useConfig } from '@/core/config';
import { useLyric } from '@/core/lyric';
import { triggerManualHoard } from '@/core/nasHoarder';
import {
    fetchSimilarRecommendations,
    toPlayableMusicItem,
} from '@/core/nasRecommendClient';
import { player } from '@/core/player';
import { pluginManager } from '@/core/plugin';
import { recommendFeedbackTracker } from '@/core/recommendFeedbackTracker';
import { useT } from '@/i18n';
import { os } from '@/infra/device';
import { triggerHaptic } from '@/infra/haptics';
import { navigationRef } from '@/infra/navigation';
import { stash } from '@/infra/stash';
import { isLocalPlatform } from '@/utils/media';
import { firstNonBlank } from '@/utils/text';
import { useSleepTimerSummary } from '@/widgets/hooks/useSleepTimerSummary';
import {
    showActionSheetPanel,
    type ActionSheetItem,
} from '@/widgets/overlays/ActionSheetPanel';
import { showAddToPlaylistPanel } from '@/widgets/overlays/AddToPlaylistPanel';
import { showEqualizerPanel } from '@/widgets/overlays/EqualizerPanel';
import { showLyricFontSizePanel } from '@/widgets/overlays/LyricFontSizePanel';
import { showLyricOffsetPanel } from '@/widgets/overlays/LyricOffsetPanel';
import { showLyricSearchPanel } from '@/widgets/overlays/LyricSearchPanel';
import { showMusicItemOptionsPanel } from '@/widgets/overlays/MusicItemOptionsPanel';
import {
    formatPlaybackRate,
    showPlaybackRatePicker,
} from '@/widgets/overlays/playbackRatePicker';
import { showPlayQueuePanel } from '@/widgets/overlays/PlayQueuePanel';
import { showQualityPicker } from '@/widgets/overlays/qualityPicker';
import {
    resolveLocalCollectionKey,
    resolveMusicDetailTarget,
} from '@/widgets/overlays/resolveMusicDetailTarget';
import { showSleepTimerPanel } from '@/widgets/overlays/SleepTimerPanel';

import { useFloatingLyricToggle } from './useFloatingLyricToggle';
import { useLyricMoreItems } from './useLyricMoreItems';
import { useNowPlayingSongTools } from './useNowPlayingSongTools';

import type { TrackNasStatus } from '@/core/nasHoarder';
import type { AlbumItemBase, ArtistItem, MusicItem, QualityKey } from '@/types';

/** 音质档位可读简标（用于居中微标与选择器） */
export const QUALITY_TEXT: Record<QualityKey, string> = {
    super: 'FLAC',
    high: '320K',
    standard: '标准',
    low: '流畅',
};

export interface UseMacroPlayerActionsParams {
    current: MusicItem | null;
    inNas: boolean;
    isNavidromeTrack: boolean;
    nasStatus: TrackNasStatus;
    pureQualityText: string;
}

/** 聚合统一播放页的全部曲目、NAS、歌词与跳转动作 */
export function useMacroPlayerActions({
    current,
    inNas,
    isNavidromeTrack,
    nasStatus,
    pureQualityText,
}: UseMacroPlayerActionsParams) {
    const navigation = useNavigation();
    const t = useT();
    const keepAwakeEnabled = useConfig('basic.musicDetailAwake') ?? false;
    const sleepTimerSummary = useSleepTimerSummary();
    const { timed: lyricTimed } = useLyric();
    const {
        isFavorited,
        toggleFavorite: rawToggleFavorite,
        quality,
        rate,
        eqAvailable,
        isLocal,
        downloaded,
        canDownload,
        requestDownload,
        supportsComment,
    } = useNowPlayingSongTools();
    const { enabled: floatingLyricEnabled, toggle: toggleFloatingLyric } =
        useFloatingLyricToggle();
    const lyricMoreItems = useLyricMoreItems();

    const [loadingSimilar, setLoadingSimilar] = useState(false);
    const [navigatingMeta, setNavigatingMeta] = useState(false);
    const mountedRef = useRef(true);

    useEffect(() => {
        mountedRef.current = true;
        return () => {
            mountedRef.current = false;
        };
    }, []);

    const artist = firstNonBlank(current?.artist);
    const album = firstNonBlank(current?.album);

    const handleManualHoard = useCallback(() => {
        if (!current) {
            return;
        }
        if (inNas) {
            showToast('曲库已有本曲', { type: 'info' });
            return;
        }
        triggerManualHoard(current)
            .then(() => {
                showToast('已加入 NAS 囤囤鼠队列', { type: 'success' });
            })
            .catch(() => {
                showToast('NAS 入库提交失败', { type: 'error' });
            });
    }, [current, inNas]);

    const handleSimilarRadio = useCallback(async () => {
        if (!current || loadingSimilar) {
            return;
        }
        setLoadingSimilar(true);
        try {
            const res = await fetchSimilarRecommendations({
                title: current.title,
                artist: current.artist ?? '',
                album: current.album ?? '',
                navidromeId: isNavidromeTrack ? current.id : undefined,
                limit: 20,
            });
            const tracks = res.tracks.map(toPlayableMusicItem);
            if (tracks.length === 0) {
                showToast('暂未找到匹配相似曲目', { type: 'warning' });
                return;
            }
            await player.enqueueNext(tracks);
            await player.skipToNext();
            showToast(`已切入 ${tracks.length} 首相似电台`, {
                type: 'success',
            });
        } catch (err) {
            showToast(err instanceof Error ? err.message : '获取相似歌曲失败', {
                type: 'error',
            });
        } finally {
            setLoadingSimilar(false);
        }
    }, [current, isNavidromeTrack, loadingSimilar]);

    // 复用统一解析器：支持本地曲直达 LocalCollectionDetail、3.5s 超时、卸载与导航就绪守卫、禁盲取 list[0]
    const handleJumpArtist = useCallback(async () => {
        if (!current || !artist || navigatingMeta) {
            return;
        }
        triggerHaptic('click');
        if (isLocalPlatform(current.platform)) {
            if (navigationRef.isReady()) {
                navigation.navigate('LocalCollectionDetail', {
                    view: 'artists',
                    collectionKey: resolveLocalCollectionKey(
                        'artist',
                        artist,
                        artist,
                    ),
                    title: artist,
                });
            }
            return;
        }
        setNavigatingMeta(true);
        try {
            const origin = pluginManager?.getByMediaItem(current);
            const entity = (await resolveMusicDetailTarget(
                'artist',
                current,
                artist,
                artist,
                origin,
            )) as ArtistItem | undefined;
            if (!mountedRef.current) {
                return;
            }
            if (entity && navigationRef.isReady()) {
                navigation.navigate('ArtistDetail', { ticket: stash(entity) });
            } else if (!entity) {
                showToast(`未找到歌手「${artist}」主页`, { type: 'info' });
            }
        } finally {
            if (mountedRef.current) {
                setNavigatingMeta(false);
            }
        }
    }, [current, artist, navigatingMeta, navigation]);

    const handleJumpAlbum = useCallback(async () => {
        if (!current || navigatingMeta) {
            return;
        }
        if (!album) {
            showPlayQueuePanel();
            return;
        }
        triggerHaptic('click');
        if (isLocalPlatform(current.platform)) {
            if (navigationRef.isReady()) {
                navigation.navigate('LocalCollectionDetail', {
                    view: 'albums',
                    collectionKey: resolveLocalCollectionKey(
                        'album',
                        album,
                        artist,
                    ),
                    title: album,
                });
            }
            return;
        }
        setNavigatingMeta(true);
        try {
            const origin = pluginManager?.getByMediaItem(current);
            const entity = (await resolveMusicDetailTarget(
                'album',
                current,
                album,
                artist,
                origin,
            )) as AlbumItemBase | undefined;
            if (!mountedRef.current) {
                return;
            }
            if (entity && navigationRef.isReady()) {
                navigation.navigate('PluginAlbumDetail', {
                    ticket: stash(entity),
                });
            } else if (!entity) {
                showToast(`未找到专辑「${album}」详情`, { type: 'info' });
            }
        } finally {
            if (mountedRef.current) {
                setNavigatingMeta(false);
            }
        }
    }, [current, album, artist, navigatingMeta, navigation]);

    const openSearchLyric = useCallback(() => {
        if (current) {
            showLyricSearchPanel({ item: current });
        }
    }, [current]);

    const openEditLyric = useCallback(() => {
        if (current) {
            navigation.navigate('EditLyric', { ticket: stash(current) });
        }
    }, [current, navigation]);

    // 统一拇指热区「更多 ⋯」面板：一屏囊括全部 v3.1 高频与低频能力
    const openMoreMenu = useCallback(() => {
        if (!current) {
            return;
        }
        const items: ActionSheetItem[] = [
            {
                icon: 'gauge',
                label: t('media.playbackRate'),
                value: formatPlaybackRate(rate),
                onPress: () => showPlaybackRatePicker(rate),
            },
            {
                icon: 'clock',
                label: t('sleepTimerPanel.title'),
                value: sleepTimerSummary,
                onPress: () => showSleepTimerPanel(),
            },
            {
                icon: inNas ? 'circle-check' : 'database',
                label: inNas
                    ? '已在 NAS 典藏库'
                    : nasStatus === 'syncing'
                    ? 'NAS 囤囤鼠入库中'
                    : '手动存入 NAS 曲库',
                onPress: handleManualHoard,
            },
            {
                icon: 'audio-lines',
                label: '听相似歌曲电台',
                onPress: () => {
                    handleSimilarRadio().catch(() => {});
                },
            },
            {
                icon: 'folder-plus',
                label: t('musicItemOptionsPanel.actions.addToPlaylist'),
                onPress: () =>
                    showAddToPlaylistPanel({
                        items: [current],
                        markAdded: true,
                    }),
            },
            {
                icon: 'list-end',
                label: '排到队列末尾',
                onPress: () => {
                    player
                        .enqueueAtEnd(current)
                        .then(() =>
                            showToast('已加入队列末尾', { type: 'success' }),
                        )
                        .catch(() =>
                            showToast(t('feedback.operationFailed'), {
                                type: 'error',
                            }),
                        );
                },
            },
            {
                icon: 'circle-x',
                label: '不再推荐本曲',
                onPress: () => {
                    recommendFeedbackTracker.markExplicitDislike(current);
                    showToast('已标记不再推荐', { type: 'info' });
                    player.skipToNext().catch(() => {});
                },
            },
            {
                separatorBefore: true,
                icon: 'clock',
                label: t('musicDetail.lyricTools.offset'),
                disabled: !lyricTimed,
                onPress: () => showLyricOffsetPanel(),
            },
            {
                icon: 'a-large-small',
                label: t('musicDetail.lyricTools.fontSize'),
                onPress: () => showLyricFontSizePanel(),
            },
            {
                icon: 'search',
                label: t('musicDetail.searchLyric'),
                onPress: openSearchLyric,
            },
            {
                icon: 'pencil',
                label: t('musicDetail.editLyric'),
                onPress: openEditLyric,
            },
            ...(os === 'android'
                ? [
                      {
                          icon: 'captions' as const,
                          label: t('musicDetail.lyricTools.floatingLyric'),
                          toggle: true,
                          selected: floatingLyricEnabled,
                          onPress: toggleFloatingLyric,
                      },
                  ]
                : []),
            {
                icon: 'sun',
                label: '播放页保持屏幕常亮',
                toggle: true,
                selected: keepAwakeEnabled,
                onPress: () => {
                    const next = !(
                        config.get('basic.musicDetailAwake') ?? false
                    );
                    config.set('basic.musicDetailAwake', next);
                    showToast(next ? '已开启屏幕常亮' : '已关闭屏幕常亮', {
                        type: 'info',
                    });
                },
            },
            ...lyricMoreItems,
            {
                separatorBefore: true,
                icon: 'audio-lines',
                label: t('musicDetail.quality'),
                value: pureQualityText,
                disabled: isLocal,
                onPress: () => showQualityPicker(quality),
            },
            ...(eqAvailable
                ? [
                      {
                          icon: 'sliders-vertical' as const,
                          label: t('equalizerPanel.title'),
                          onPress: () => showEqualizerPanel(),
                      },
                  ]
                : []),
            {
                icon: downloaded ? 'circle-check' : 'cloud-download',
                label: downloaded
                    ? t('musicDetail.tools.downloaded')
                    : t('common.download'),
                disabled: !canDownload,
                onPress: () => requestDownload(current),
            },
            ...(supportsComment
                ? [
                      {
                          icon: 'message-circle' as const,
                          label: t('musicDetail.tools.comment'),
                          onPress: () =>
                              navigation.navigate('MusicComments', {
                                  ticket: stash(current),
                              }),
                      },
                  ]
                : []),
            {
                icon: 'ellipsis-vertical',
                label: '曲目详情与分享',
                onPress: () =>
                    showMusicItemOptionsPanel({
                        item: current,
                        source: { kind: 'generic' },
                        showPlaybackRate: true,
                    }),
            },
        ];

        showActionSheetPanel({ items });
    }, [
        current,
        t,
        rate,
        sleepTimerSummary,
        inNas,
        nasStatus,
        handleManualHoard,
        handleSimilarRadio,
        lyricTimed,
        openSearchLyric,
        openEditLyric,
        floatingLyricEnabled,
        toggleFloatingLyric,
        keepAwakeEnabled,
        lyricMoreItems,
        pureQualityText,
        isLocal,
        quality,
        eqAvailable,
        downloaded,
        canDownload,
        requestDownload,
        supportsComment,
        navigation,
    ]);

    return {
        isFavorited,
        rawToggleFavorite,
        quality,
        isLocal,
        keepAwakeEnabled,
        floatingLyricEnabled,
        toggleFloatingLyric,
        handleJumpArtist,
        handleJumpAlbum,
        openSearchLyric,
        openEditLyric,
        openMoreMenu,
    };
}
