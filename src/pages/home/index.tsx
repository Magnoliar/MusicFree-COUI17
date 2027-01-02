/**
 * 纯浏览态商业级画廊首页壳（严格守卫不变量 I1 / I2 / I4 / I6 / I7 / I8）
 * 严禁订阅 useProgress / useCurrentLyricLine；仅订阅 useCurrentMusic 用于舞台播放中微标
 * 极简 4 槽顶栏 + 36dp 上下文轻条 + 无状态 3D 舞台 + 焦点预览底栏 + 底部唯一悬浮 MusicBar
 */
import { useIsFocused, useNavigation } from '@react-navigation/native';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
    BackHandler,
    Platform,
    StatusBar,
    StyleSheet,
    View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { showToast, useHasBlockingOverlay } from '@/components/overlay';
import {
    clearUndoDislike,
    getDiscoverBrowse,
    removeDiscoverItemWithUndo,
    setBrowseSpace,
    setDiscoverFocusedIndex,
    setDiscoverScenario,
    setLibraryFocusedIndex,
    setLibraryItems,
    setLibraryKind,
    setLibrarySortBy,
    undoLastDislike,
    useBrowseSpace,
    useDiscoverBrowse,
    useLibraryBrowse,
    type BrowseEntity,
    type BrowseTrackEntity,
    type DiscoverScenarioKey,
} from '@/core/browseStore';
import { useConfig } from '@/core/config';
import { useHistory } from '@/core/history';
import { player, useCurrentMusic } from '@/core/player';
import {
    FAVORITE_PLAYLIST_ID,
    useLocalPlaylists,
    useStarredPlaylists,
} from '@/core/playlist';
import { recommendFeedbackTracker } from '@/core/recommendFeedbackTracker';
import { triggerHaptic } from '@/infra/haptics';
import { stash } from '@/infra/stash';
import { useCouiTheme } from '@/theme/coui17';
import { isLocalPlatform, mediaKey } from '@/utils/media';
import {
    DiscBrowseStage,
    type DiscBrowseStageItem,
} from '@/widgets/DiscBrowseStage';
import { DiscHomeDrawer } from '@/widgets/DiscHomeDrawer';
import { MusicBar } from '@/widgets/MusicBar';
import { showMusicItemOptionsPanel } from '@/widgets/overlays/MusicItemOptionsPanel';
import { RecommendCustomizeSheet } from '@/widgets/RecommendCustomizeSheet';

import {
    DiscoverContextBar,
    FocusedPreviewFooter,
    HomeTopBar,
    LibraryContextBar,
} from './components/HomeBrowseChrome';
import {
    HomeStageFallback,
    HomeUndoSnackbar,
} from './components/HomeStageOverlays';
import {
    buildLibraryEntities,
    fetchDiscoverScenarioWithCache,
    LIBRARY_SORT_CYCLE,
    openCreateOrImportPlaylistSheet,
    resolveLibraryAlbumItem,
    resolveLocalAlbumCollectionKey,
    toStageItem,
} from './lib/homeBrowseHelpers';

import type { AlbumItemBase, MusicItem } from '@/types';

const DARK_STAGE_BG = '#08090B';
const LIGHT_STAGE_BG = '#F6F5F1';

export default function HomeScreen() {
    const navigation = useNavigation();
    const isFocused = useIsFocused();
    const insets = useSafeAreaInsets();
    const { isDark } = useCouiTheme();
    const hasBlockingOverlay = useHasBlockingOverlay();

    // 仅订阅当前曲身份用于舞台静默徽标，严禁订阅 useProgress 与 useCurrentLyricLine（不变量 I6）
    const current = useCurrentMusic();
    const playingMediaKey = current ? mediaKey(current) : null;

    const activeSpace = useBrowseSpace();
    const discover = useDiscoverBrowse();
    const library = useLibraryBrowse();
    const discoverLayoutMode =
        useConfig('appearance.discoverLayoutMode') ?? 'wave';
    const libraryLayoutMode =
        useConfig('appearance.libraryLayoutMode') ?? 'shelf';

    const localPlaylists = useLocalPlaylists();
    const starredPlaylists = useStarredPlaylists();
    const history = useHistory();

    const [listSheetOpen, setListSheetOpen] = useState(false);
    const [customizeOpen, setCustomizeOpen] = useState(false);
    const fetchSeqRef = useRef(0);
    const albumJumpingRef = useRef(false);
    const discoverPlayLockRef = useRef(0);
    const mountedRef = useRef(true);
    // 延迟提交不感兴趣反馈：3 秒窗口内点「撤销」可直接取消，绝不提前写入服务端拉黑
    const pendingDislikeRef = useRef<{
        item: MusicItem;
        timer: ReturnType<typeof setTimeout>;
    } | null>(null);

    const flushPendingDislike = useCallback(() => {
        const pending = pendingDislikeRef.current;
        if (!pending) {
            return;
        }
        clearTimeout(pending.timer);
        pendingDislikeRef.current = null;
        recommendFeedbackTracker.markExplicitDislike(pending.item);
    }, []);

    useEffect(
        () => () => {
            mountedRef.current = false;
            flushPendingDislike();
        },
        [flushPendingDislike],
    );

    // 场景拉取与本地缓存秒开水合（不变量 I8：零假 Demo，弱网与空态明确可重试）
    const loadDiscoverScenario = useCallback(
        (scenarioKey: DiscoverScenarioKey, forceRefresh: boolean) => {
            const seq = ++fetchSeqRef.current;
            return fetchDiscoverScenarioWithCache({
                scenarioKey,
                forceRefresh,
                seq,
                getCurrentSeq: () => fetchSeqRef.current,
            });
        },
        [],
    );

    useEffect(() => {
        loadDiscoverScenario(discover.scenarioKey, false).catch(() => {});
    }, [discover.scenarioKey, loadDiscoverScenario]);

    // 3 秒不感兴趣撤销窗口到期自动提交负反馈并清理撤销槽
    const handleUndoDislike = useCallback(() => {
        const pending = pendingDislikeRef.current;
        if (pending) {
            clearTimeout(pending.timer);
            pendingDislikeRef.current = null;
        }
        undoLastDislike();
    }, []);

    const derivedLibraryEntities = useMemo(
        () =>
            buildLibraryEntities({
                kind: library.kind,
                sortBy: library.sortBy,
                localPlaylists,
                starredPlaylists,
                history,
            }),
        [
            history,
            library.kind,
            library.sortBy,
            localPlaylists,
            starredPlaylists,
        ],
    );

    useEffect(() => {
        setLibraryItems(derivedLibraryEntities);
    }, [derivedLibraryEntities]);

    // 确定性硬件返回键：先关闭弹窗与 50 首列表，其余交还系统处理
    useEffect(() => {
        if (!isFocused) {
            return;
        }
        const sub = BackHandler.addEventListener('hardwareBackPress', () => {
            if (customizeOpen) {
                setCustomizeOpen(false);
                return true;
            }
            if (listSheetOpen) {
                setListSheetOpen(false);
                return true;
            }
            return false;
        });
        return () => sub.remove();
    }, [customizeOpen, isFocused, listSheetOpen]);

    // 点播推荐单曲：以今日推荐作上下文并无损保留优先待播区，立即展开统一播放页
    const playDiscoverTrack = useCallback(
        async (entity: BrowseTrackEntity) => {
            const now = Date.now();
            if (now < discoverPlayLockRef.current) {
                return;
            }
            discoverPlayLockRef.current = now + 350;
            triggerHaptic('click');
            const tracks = getDiscoverBrowse()
                .items.filter(
                    (it): it is BrowseTrackEntity => it.kind === 'track',
                )
                .map(it => it.item);
            const contextQueue = tracks.length > 0 ? tracks : [entity.item];
            const upNextCount = player.getUpNextCount();
            const curQueue = player.getQueue();
            const curIdx = player.getCurrentIndex();
            const preservedUpNext =
                upNextCount > 0 && curIdx >= 0
                    ? curQueue
                          .slice(curIdx + 1, curIdx + 1 + upNextCount)
                          .filter(t => mediaKey(t) !== entity.mediaKey)
                    : [];
            setListSheetOpen(false);
            navigation.navigate('MusicDetail');
            try {
                await player.replaceQueueAndPlay(entity.item, contextQueue);
                for (const nextTrack of preservedUpNext) {
                    await player.enqueueUpNext(nextTrack);
                }
            } catch {
                showToast('起播失败，请检查音源连接', { type: 'error' });
            }
        },
        [navigation],
    );

    const handleEnqueueUpNext = useCallback((entity: BrowseTrackEntity) => {
        triggerHaptic('click');
        player
            .enqueueUpNext(entity.item)
            .then(() => showToast('已加入下一首待播', { type: 'success' }))
            .catch(() => showToast('加入待播失败', { type: 'error' }));
    }, []);

    const handleMoreTrack = useCallback((entity: BrowseTrackEntity) => {
        showMusicItemOptionsPanel({
            item: entity.item,
            source: { kind: 'generic' },
        });
    }, []);

    const openEntity = useCallback(
        (entity: BrowseEntity) => {
            if (entity.kind === 'track') {
                playDiscoverTrack(entity).catch(() => {});
                return;
            }
            if (entity.kind === 'localPlaylist') {
                navigation.navigate('PlaylistDetail', { id: entity.id });
                return;
            }
            if (entity.kind === 'starredPlaylist') {
                navigation.navigate('PluginPlaylistDetail', {
                    ticket: stash(entity.raw),
                });
                return;
            }
            const raw = entity.raw as AlbumItemBase | undefined;
            if (raw && isLocalPlatform(raw.platform)) {
                navigation.navigate('LocalCollectionDetail', {
                    view: 'albums',
                    collectionKey: resolveLocalAlbumCollectionKey(
                        entity.title,
                        entity.artist,
                    ),
                    title: entity.title,
                });
                return;
            }
            if (albumJumpingRef.current) {
                return;
            }
            albumJumpingRef.current = true;
            resolveLibraryAlbumItem(entity)
                .then(hit => {
                    if (!mountedRef.current) {
                        return;
                    }
                    if (hit) {
                        navigation.navigate('PluginAlbumDetail', {
                            ticket: stash(hit),
                        });
                    } else {
                        showToast('暂未找到该专辑详情', { type: 'info' });
                    }
                })
                .finally(() => {
                    albumJumpingRef.current = false;
                });
        },
        [navigation, playDiscoverTrack],
    );

    const openCreateOrImport = useCallback(() => {
        openCreateOrImportPlaylistSheet(() =>
            navigation.navigate('RecommendPlaylists'),
        );
    }, [navigation]);

    const activeEntities =
        activeSpace === 'discover' ? discover.items : library.items;
    const activeFocusedIndex =
        activeSpace === 'discover'
            ? discover.focusedIndex
            : library.focusedIndex;
    const activeLayoutMode =
        activeSpace === 'discover' ? discoverLayoutMode : libraryLayoutMode;
    const focusedEntity = activeEntities[activeFocusedIndex];
    const stageItems = useMemo(
        () => activeEntities.map(toStageItem),
        [activeEntities],
    );
    const discoverTracks = useMemo(
        () =>
            discover.items.filter(
                (it): it is BrowseTrackEntity => it.kind === 'track',
            ),
        [discover.items],
    );

    const handleStageFocusChange = useCallback(
        (index: number) => {
            if (activeSpace === 'discover') {
                setDiscoverFocusedIndex(index);
            } else {
                setLibraryFocusedIndex(index);
            }
        },
        [activeSpace],
    );

    const handleStageOpenItem = useCallback(
        (item: DiscBrowseStageItem) => {
            const found = activeEntities.find(e => e.id === item.id);
            if (found) {
                openEntity(found);
            }
        },
        [activeEntities, openEntity],
    );

    // 上甩不感兴趣严格作用于被甩出的推荐碟：先覆盖提交旧待定项，3 秒后真正上报服务端
    const handleStageDislikeItem = useCallback(
        (item: DiscBrowseStageItem) => {
            if (activeSpace !== 'discover') {
                return;
            }
            const found = getDiscoverBrowse().items.find(
                e => e.id === item.id && e.kind === 'track',
            );
            if (!found || found.kind !== 'track') {
                return;
            }
            flushPendingDislike();
            const slot = removeDiscoverItemWithUndo(found.id);
            if (!slot) {
                return;
            }
            const delayMs = Math.max(0, slot.expiresAt - Date.now());
            const timer = setTimeout(() => {
                if (pendingDislikeRef.current?.timer !== timer) {
                    return;
                }
                pendingDislikeRef.current = null;
                recommendFeedbackTracker.markExplicitDislike(found.item);
                clearUndoDislike();
            }, delayMs);
            pendingDislikeRef.current = { item: found.item, timer };
        },
        [activeSpace, flushPendingDislike],
    );

    const handleStageRefresh = useCallback(() => {
        if (activeSpace === 'discover') {
            loadDiscoverScenario(discover.scenarioKey, true).catch(() => {});
        }
    }, [activeSpace, discover.scenarioKey, loadDiscoverScenario]);

    const cycleLibrarySort = useCallback(() => {
        triggerHaptic('click');
        const idx = LIBRARY_SORT_CYCLE.indexOf(library.sortBy);
        const next =
            LIBRARY_SORT_CYCLE[(idx + 1) % LIBRARY_SORT_CYCLE.length] ??
            'recent';
        setLibrarySortBy(next);
    }, [library.sortBy]);

    const favSheet = localPlaylists.find(p => p.kind === 'favorite');
    const stagePaused =
        !isFocused || listSheetOpen || customizeOpen || hasBlockingOverlay;
    const bgColor = isDark ? DARK_STAGE_BG : LIGHT_STAGE_BG;
    // 无曲目时 idle/loading 走加载态避免冷启双挂 WebView，error/ready 走可一键重试兜底态
    const fallbackVariant =
        activeSpace === 'discover' && discover.items.length === 0
            ? discover.status === 'idle' || discover.status === 'loading'
                ? 'discoverLoading'
                : 'discoverError'
            : activeSpace === 'library' && library.items.length === 0
            ? 'libraryEmpty'
            : null;
    const discoverEmptyMessage =
        discover.errorMessage ||
        (discover.status === 'ready' ? '暂无推荐曲目' : '推荐服务暂未连通');
    const undoBottomOffset =
        (current
            ? Math.max(insets.bottom, 10) + 76
            : Math.max(insets.bottom, 12) + 8) + 64;

    return (
        <View style={[styles.root, { backgroundColor: bgColor }]}>
            <StatusBar barStyle={isDark ? 'light-content' : 'dark-content'} />

            <HomeTopBar
                topInset={insets.top}
                activeSpace={activeSpace}
                refreshing={
                    activeSpace === 'discover' &&
                    discover.status === 'refreshing'
                }
                isDark={isDark}
                onChangeSpace={setBrowseSpace}
                onOpenSearch={() => navigation.navigate('SearchPage')}
                onOpenSettings={() => navigation.navigate('Settings')}
            />

            {activeSpace === 'discover' ? (
                <DiscoverContextBar
                    activeScenario={discover.scenarioKey}
                    trackCount={discoverTracks.length}
                    isDark={isDark}
                    onSelectScenario={setDiscoverScenario}
                    onOpenCustomize={() => setCustomizeOpen(true)}
                    onOpenAllList={() => setListSheetOpen(true)}
                />
            ) : (
                <LibraryContextBar
                    kind={library.kind}
                    sortBy={library.sortBy}
                    isDark={isDark}
                    onOpenFavorites={() => {
                        triggerHaptic('click');
                        navigation.navigate('PlaylistDetail', {
                            id: favSheet?.id ?? FAVORITE_PLAYLIST_ID,
                        });
                    }}
                    onOpenHistory={() => navigation.navigate('History')}
                    onOpenLocalMusic={() =>
                        navigation.navigate(
                            Platform.OS === 'android'
                                ? 'LocalMusic'
                                : 'DownloadManager',
                        )
                    }
                    onOpenTopList={() => navigation.navigate('TopList')}
                    onOpenCreate={openCreateOrImport}
                    onChangeKind={setLibraryKind}
                    onCycleSort={cycleLibrarySort}
                />
            )}

            <View style={styles.stageContainer}>
                <DiscBrowseStage
                    items={stageItems}
                    layoutMode={activeLayoutMode}
                    focusedIndex={activeFocusedIndex}
                    playingMediaKey={playingMediaKey}
                    isDark={isDark}
                    paused={stagePaused || Boolean(fallbackVariant)}
                    onFocusChange={handleStageFocusChange}
                    onOpenItem={handleStageOpenItem}
                    onDislikeItem={
                        activeSpace === 'discover'
                            ? handleStageDislikeItem
                            : undefined
                    }
                    onRefresh={
                        activeSpace === 'discover'
                            ? handleStageRefresh
                            : undefined
                    }
                />
                {fallbackVariant ? (
                    <View style={styles.stageFallbackOverlay}>
                        <HomeStageFallback
                            variant={fallbackVariant}
                            errorMessage={discoverEmptyMessage}
                            libraryKind={library.kind}
                            isDark={isDark}
                            onRetry={() => {
                                loadDiscoverScenario(
                                    discover.scenarioKey,
                                    true,
                                ).catch(() => {});
                            }}
                            onOpenLocalMusic={() =>
                                navigation.navigate(
                                    Platform.OS === 'android'
                                        ? 'LocalMusic'
                                        : 'DownloadManager',
                                )
                            }
                            onSwitchToPlaylists={() =>
                                setLibraryKind('playlist')
                            }
                            onOpenCreate={openCreateOrImport}
                        />
                    </View>
                ) : null}
            </View>

            <FocusedPreviewFooter
                entity={focusedEntity}
                isDark={isDark}
                onEnqueueUpNext={handleEnqueueUpNext}
                onMoreTrack={handleMoreTrack}
                onOpenEntity={openEntity}
            />

            {discover.undoDislike ? (
                <HomeUndoSnackbar
                    isDark={isDark}
                    bottomOffset={undoBottomOffset}
                    onUndo={handleUndoDislike}
                />
            ) : null}

            <MusicBar />
            {!current ? (
                <View style={{ height: Math.max(insets.bottom, 12) }} />
            ) : null}

            <DiscHomeDrawer
                visible={listSheetOpen}
                tracks={discoverTracks}
                activeScenario={discover.scenarioKey}
                playingMediaKey={playingMediaKey}
                refreshing={discover.status === 'refreshing'}
                onClose={() => setListSheetOpen(false)}
                onSelectScenario={setDiscoverScenario}
                onRefresh={() => {
                    loadDiscoverScenario(discover.scenarioKey, true).catch(
                        () => {},
                    );
                }}
                onOpenCustomize={() => {
                    setListSheetOpen(false);
                    setCustomizeOpen(true);
                }}
                onPlayTrack={entity => {
                    playDiscoverTrack(entity).catch(() => {});
                }}
                onEnqueueUpNext={handleEnqueueUpNext}
                onMoreTrack={handleMoreTrack}
            />

            <RecommendCustomizeSheet
                visible={customizeOpen}
                onClose={() => setCustomizeOpen(false)}
                onSavedAndRefresh={() => {
                    loadDiscoverScenario(discover.scenarioKey, true).catch(
                        () => {},
                    );
                }}
            />
        </View>
    );
}

const styles = StyleSheet.create({
    root: { flex: 1 },
    stageContainer: { flex: 1, minHeight: 0, position: 'relative' },
    stageFallbackOverlay: {
        ...StyleSheet.absoluteFill,
        zIndex: 2,
    },
});
