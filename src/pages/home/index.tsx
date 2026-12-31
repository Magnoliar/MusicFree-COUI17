import { useNavigation } from '@react-navigation/native';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { BackHandler, StatusBar, StyleSheet, View } from 'react-native';

import { showToast } from '@/components/overlay';
import { useHistory } from '@/core/history';
import { useCurrentLyricLine, useLyric } from '@/core/lyric';
import { useTrackNasStatus } from '@/core/nasHoarder';
import {
    fetchDailyRecommendations,
    fetchSimilarRecommendations,
    refreshDailyRecommendations,
    toPlayableMusicItem,
    type DailyRecommendResponse,
} from '@/core/nasRecommendClient';
import { usePlaybackRouteInfo , setPlaybackPriorityStrategy } from '@/core/playbackRouter';
import { PlaybackState, player, useCurrentMusic, usePlaybackState, useProgress } from '@/core/player';
import { playlist, useIsFavorite, useLocalPlaylists, useStarredPlaylists } from '@/core/playlist';
import { recommendFeedbackTracker } from '@/core/recommendFeedbackTracker';
import { useCouiTheme } from '@/theme/coui17';
import { DiscHomeDrawer } from '@/widgets/DiscHomeDrawer';
import { DiscWebStage, type DiscStageBridgeRef, type DiscStageItem } from '@/widgets/DiscWebStage';
import { showActionSheetPanel } from '@/widgets/overlays/ActionSheetPanel';
import { showLyricSearchPanel } from '@/widgets/overlays/LyricSearchPanel';
import { showMusicItemOptionsPanel } from '@/widgets/overlays/MusicItemOptionsPanel';
import { showPlayQueuePanel } from '@/widgets/overlays/PlayQueuePanel';

function toStageItem(item: {
    id: string;
    title: string;
    artist?: string;
    album?: string;
    artwork?: string;
    duration?: number;
    year?: number;
}): DiscStageItem {
    return {
        id: item.id,
        title: item.title,
        artist: item.artist || '未知艺术家',
        album: item.album,
        artwork: item.artwork,
        duration: item.duration,
        year: item.year ?? new Date().getFullYear(),
        archiveState: item.artwork ? 'archived' : 'streaming',
        format: 'FLAC',
    };
}

export default function HomeScreen() {
    const navigation = useNavigation();
    const { isDark } = useCouiTheme();
    const stageRef = useRef<DiscStageBridgeRef>(null);
    const [space, setSpace] = useState<'today' | 'library'>('today');
    const [drawerVisible, setDrawerVisible] = useState(false);
    const [daily, setDaily] = useState<DailyRecommendResponse | null>(null);
    const current = useCurrentMusic();
    const history = useHistory();
    const localPlaylists = useLocalPlaylists();
    const starredPlaylists = useStarredPlaylists();
    const playbackState = usePlaybackState();
    const progress = useProgress();
    const lyric = useLyric();
    const currentLyric = useCurrentLyricLine();
    const routeInfo = usePlaybackRouteInfo();
    const isFavorite = useIsFavorite(current ?? { platform: '', id: '' });
    const nasStatus = useTrackNasStatus(current);

    useEffect(() => {
        fetchDailyRecommendations(false).then(setDaily).catch(() => undefined);
    }, []);

    const playableRecommendations = useMemo(
        () => (daily?.tracks ?? []).map(toPlayableMusicItem),
        [daily],
    );
    const stageItems = useMemo(() => {
        const source = space === 'today' ? playableRecommendations : [
            ...history,
            ...localPlaylists.map(item => ({
                id: item.id,
                title: item.title || '未命名歌单',
                artist: '歌单',
                artwork: item.artwork,
                album: item.title,
            })),
            ...starredPlaylists.map(item => ({
                id: item.id,
                title: item.title || '未命名歌单',
                artist: item.artist,
                artwork: item.artwork,
                album: item.title,
            })),
        ];
        const unique = new Map<string, DiscStageItem>();
        source.forEach(item => unique.set(item.id, toStageItem(item)));
        return [...unique.values()].slice(0, 16);
    }, [history, localPlaylists, playableRecommendations, space, starredPlaylists]);

    const playback = useMemo(() => ({
        playing: playbackState === PlaybackState.Playing,
        position: progress.position,
        duration: progress.duration || current?.duration || 0,
        favorite: isFavorite,
        archived: nasStatus === 'in_nas' || nasStatus === 'syncing',
        quality: routeInfo?.quality || (current?.qualities?.standard ? '在线' : 'FLAC'),
        track: current ? toStageItem(current) : stageItems[0],
        lyrics: lyric.lines.map(line => ({ time: line.time, text: line.text })),
        activeLyricIndex: currentLyric.index,
    }), [current, currentLyric.index, isFavorite, lyric.lines, nasStatus, progress.duration, progress.position, playbackState, routeInfo, stageItems]);

    useEffect(() => {
        stageRef.current?.setTheme(isDark ? 'dark' : 'light');
    }, [isDark]);

    const playItem = useCallback(async (stageItem: DiscStageItem) => {
        const item = playableRecommendations.find(candidate => candidate.id === stageItem.id) || current;
        if (!item) return;
        try {
            await player.replaceQueueAndPlay(item, playableRecommendations.length ? playableRecommendations : [item]);
            setDrawerVisible(false);
        } catch {
            showToast('起播失败', { type: 'error' });
        }
    }, [current, playableRecommendations]);

    const onStageMessage = useCallback((message: { type: string; payload?: Record<string, unknown> }) => {
        const payload = message.payload ?? {};
        if (message.type === 'spaceChange') {
            const next = payload.space === 'library' ? 'library' : 'today';
            setSpace(next);
            stageRef.current?.setSpace(next);
        } else if (message.type === 'openDrawer') {
            setDrawerVisible(true);
            stageRef.current?.setBackdropDepth(1);
        } else if (message.type === 'openSearch') {
            navigation.navigate('SearchPage');
        } else if (message.type === 'openSettings') {
            navigation.navigate('Settings');
        } else if (message.type === 'openQueue') {
            showPlayQueuePanel();
        } else if (message.type === 'openRouteSheet') {
            showActionSheetPanel({
                title: '播放路线',
                items: [
                    { label: '线上优先', onPress: () => setPlaybackPriorityStrategy('online-first') },
                    { label: 'NAS 优先', onPress: () => setPlaybackPriorityStrategy('nas-first') },
                    { label: '仅原来源', onPress: () => setPlaybackPriorityStrategy('source-only') },
                ],
            });
        } else if (message.type === 'openSimilar' && current) {
            fetchSimilarRecommendations({ title: current.title, artist: current.artist, album: current.album, limit: 20 })
                .then(async result => {
                    const tracks = result.tracks.map(toPlayableMusicItem);
                    if (!tracks.length) {
                        showToast('暂未找到匹配相似曲目', { type: 'warning' });
                        return;
                    }
                    await player.enqueueNext(tracks);
                    await player.skipToNext();
                    showToast(`已切入 ${tracks.length} 首相似电台`, { type: 'success' });
                })
                .catch(() => showToast('获取相似歌曲失败', { type: 'error' }));
        } else if (message.type === 'openMore' && current) {
            showMusicItemOptionsPanel({ item: current, source: { kind: 'generic' } });
        } else if (message.type === 'openLyricSearch' && current) {
            showLyricSearchPanel({ item: current });
        } else if (message.type === 'togglePlay') {
            (payload.playing ? player.play() : player.pause()).catch(() => undefined);
        } else if (message.type === 'skip') {
            (Number(payload.direction) > 0 ? player.skipToNext() : player.skipToPrevious()).catch(() => undefined);
        } else if (message.type === 'seek') {
            player.seekTo(Number(payload.timeSec) || 0).catch(() => undefined);
        } else if (message.type === 'toggleFavorite' && current) {
            playlist.toggleFavorite(current).then(() => stageRef.current?.triggerPressAndCase()).catch(() => undefined);
        } else if (message.type === 'openItem' && payload.item && typeof payload.item === 'object') {
            const item = stageItems.find(candidate => candidate.id === String((payload.item as { id?: string }).id));
            if (item) playItem(item).catch(() => undefined);
        } else if (message.type === 'refreshDaily') {
            refreshDailyRecommendations({ syncPlanB: true }).then(setDaily).catch(() => undefined);
        } else if (message.type === 'dislikeTrack' && current) {
            recommendFeedbackTracker.markExplicitDislike(current);
            showToast('已减少类似推荐', { type: 'success', duration: 3000 });
        }
    }, [current, navigation, playItem, stageItems]);

    useEffect(() => {
        const sub = BackHandler.addEventListener('hardwareBackPress', () => {
            if (drawerVisible) {
                setDrawerVisible(false);
                stageRef.current?.setBackdropDepth(0);
                return true;
            }
            return false;
        });
        return () => sub.remove();
    }, [drawerVisible]);

    return (
        <View
            style={[
                styles.root,
                { backgroundColor: isDark ? '#000000' : '#ffffff' },
            ]}
        >
            <StatusBar
                barStyle={isDark ? 'light-content' : 'dark-content'}
                translucent
                backgroundColor="transparent"
            />
            <DiscWebStage ref={stageRef} items={stageItems} playback={playback} onMessage={onStageMessage} />
            <DiscHomeDrawer
                visible={drawerVisible}
                space={space}
                items={stageItems}
                onClose={() => {
                    setDrawerVisible(false);
                    stageRef.current?.setBackdropDepth(0);
                }}
                onRefresh={() => refreshDailyRecommendations({ syncPlanB: true }).then(setDaily).catch(() => undefined)}
                onSelect={item => playItem(item).catch(() => undefined)}
                onSettings={() => navigation.navigate('Settings')}
            />
        </View>
    );
}

const styles = StyleSheet.create({ root: { flex: 1, backgroundColor: '#000' } });

