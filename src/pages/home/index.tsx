/**
 * 首页主壳（COBO / BiliCO 深度 COUI 17 版）
 * 单层真 BlurTargetView + 常驻三标签 MainShell（音乐 / 发现 / 我的）+
 * 顶部大标题与居中悬浮分段胶囊 + 底部三段分离式液态玻璃 Dock（左播放球 + 中三标签胶囊 + 右+按钮）
 */
import { useNavigation } from '@react-navigation/native';
import { FlashList } from '@shopify/flash-list';
import { BlurTargetView } from 'expo-blur';
import { useCallback, useMemo, useRef, useState } from 'react';
import {
    StyleSheet,
    useWindowDimensions,
    View,
    type ViewInstance,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Screen } from '@/components/layout/Screen';
import { showToast } from '@/components/overlay';
import { ContentUnavailable } from '@/components/ui/ContentUnavailable';
import { MediaCover } from '@/components/ui/MediaCover';
import {
    PlaybackState,
    player,
    useCurrentMusic,
    usePlaybackState,
} from '@/core/player';
import {
    LOCAL_PLAYLIST_TITLE_MAX_LENGTH,
    playlist,
    useLocalPlaylists,
    useStarredPlaylists,
} from '@/core/playlist';
import { layout, space } from '@/design';
import { isCompactHeight } from '@/hooks/useCompactHeight';
import { useT } from '@/i18n';
import { stash } from '@/infra/stash';
import {
    CouiCircleButton,
    CouiFloatingNav,
    CouiSegmented,
    CouiTopBar,
    useCouiTheme,
    type CouiFloatingNavItem,
} from '@/theme/coui17';
import { mediaKey } from '@/utils/media';
import { HomeDiscoverPane } from '@/widgets/HomeDiscoverPane';
import { HomeMePane } from '@/widgets/HomeMePane';
import { LocalPlaylistRow } from '@/widgets/LocalPlaylistRow';
import { MediaRow } from '@/widgets/MediaRow';
import { MusicBar } from '@/widgets/MusicBar';
import { showActionSheetPanel } from '@/widgets/overlays/ActionSheetPanel';
import { promptImportMediaFromPlugins } from '@/widgets/overlays/importMedia';
import { showPlayQueuePanel } from '@/widgets/overlays/PlayQueuePanel';
import { showTextPromptPanel } from '@/widgets/overlays/TextPromptPanel';

import { HistoryEntryCard } from './components/HistoryEntryCard';
import { HomeBottomInset } from './components/HomeBottomInset';
import { HomeEntries } from './components/HomeEntries';
import { type PlaylistTab } from './components/PlaylistTabs';

import type { LocalPlaylist, StarredPlaylist } from '@/core/playlist';

type MainTabKey = 'music' | 'discover' | 'me';

type PlaylistRowItem =
    | {
          kind: 'local';
          key: string;
          item: LocalPlaylist;
          onPress: () => void;
      }
    | {
          kind: 'starred';
          key: string;
          item: StarredPlaylist;
          onPress: () => void;
      };

/** ColorOS 17 / COBO 常驻三标签主页 */
export default function HomeScreen() {
    const t = useT();
    const navigation = useNavigation();
    const insets = useSafeAreaInsets();
    const { colors, dimens, isDark } = useCouiTheme();

    const [activeTab, setActiveTab] = useState<MainTabKey>('music');
    const [playlistTab, setPlaylistTab] = useState<PlaylistTab>('local');
    const local = useLocalPlaylists();
    const starred = useStarredPlaylists();
    const current = useCurrentMusic();
    const playbackState = usePlaybackState();
    const { width, height } = useWindowDimensions();

    // 同级兄弟节点间引用，供底部悬浮栏与圆形按钮对滚动内容实施真实原生高斯模糊采样
    const contentBlurTarget = useRef<ViewInstance | null>(null);

    const constrain =
        width > layout.listContentMaxWidth && !isCompactHeight(height);

    const rows: PlaylistRowItem[] =
        playlistTab === 'local'
            ? local.map(p => ({
                  kind: 'local' as const,
                  key: p.id,
                  item: p,
                  onPress: () =>
                      navigation.navigate('PlaylistDetail', { id: p.id }),
              }))
            : starred.map(p => ({
                  kind: 'starred' as const,
                  key: mediaKey(p),
                  item: p,
                  onPress: () => {
                      const ticket = stash(p);
                      navigation.navigate('PluginPlaylistDetail', { ticket });
                  },
              }));

    const renderItem = useCallback(
        ({ item, index }: { item: PlaylistRowItem; index: number }) => {
            const isFirst = index === 0;
            const isLast = index === rows.length - 1;
            const row =
                item.kind === 'starred' ? (
                    <MediaRow
                        type="playlist"
                        item={item.item}
                        onPress={item.onPress}
                    />
                ) : (
                    <LocalPlaylistRow item={item.item} onPress={item.onPress} />
                );

            const cardSlice = (
                <View
                    style={[
                        styles.rowCardSlice,
                        {
                            backgroundColor: colors.surfaceContainer,
                            borderTopLeftRadius: isFirst
                                ? dimens.cardGroupCornerRadius
                                : 0,
                            borderTopRightRadius: isFirst
                                ? dimens.cardGroupCornerRadius
                                : 0,
                            borderBottomLeftRadius: isLast
                                ? dimens.cardGroupCornerRadius
                                : 0,
                            borderBottomRightRadius: isLast
                                ? dimens.cardGroupCornerRadius
                                : 0,
                            borderColor: isDark
                                ? colors.cardHairline
                                : 'transparent',
                            borderLeftWidth: isDark
                                ? dimens.dividerHairline
                                : 0,
                            borderRightWidth: isDark
                                ? dimens.dividerHairline
                                : 0,
                            borderTopWidth:
                                isDark && isFirst ? dimens.dividerHairline : 0,
                            borderBottomWidth:
                                isDark && isLast ? dimens.dividerHairline : 0,
                        },
                    ]}
                >
                    {row}
                    {!isLast ? (
                        <View
                            style={[
                                styles.rowDivider,
                                {
                                    backgroundColor: colors.dividerLine,
                                    height: dimens.dividerHairline,
                                },
                            ]}
                        />
                    ) : null}
                </View>
            );

            return constrain ? (
                <View style={styles.constrained}>{cardSlice}</View>
            ) : (
                cardSlice
            );
        },
        [constrain, rows.length, colors, dimens, isDark],
    );

    const createPlaylist = useCallback(() => {
        showTextPromptPanel<string>({
            title: t('home.playlists.createPlaylist'),
            placeholder: t('home.playlists.playlistName'),
            maxLength: LOCAL_PLAYLIST_TITLE_MAX_LENGTH,
            onSubmit: async name => {
                try {
                    const id = await playlist.createLocalPlaylist({
                        title: name.trim(),
                    });
                    setPlaylistTab('local');
                    setActiveTab('music');
                    return { ok: true, result: id };
                } catch {
                    showToast(t('feedback.operationFailed'), { type: 'error' });
                    return { ok: false };
                }
            },
        });
    }, [t]);

    const openQuickPlusMenu = useCallback(() => {
        showActionSheetPanel({
            title: '快捷创建与导入',
            items: [
                {
                    icon: 'folder-plus',
                    label: t('home.playlists.createPlaylist'),
                    onPress: createPlaylist,
                },
                {
                    icon: 'list-checks',
                    label: t('home.playlists.batchManage'),
                    onPress: () =>
                        navigation.navigate('PlaylistEditor', {
                            tab: playlistTab,
                        }),
                },
                {
                    icon: 'import',
                    label: t('importMedia.music'),
                    separatorBefore: true,
                    onPress: () => promptImportMediaFromPlugins('music'),
                },
                {
                    icon: 'import',
                    label: t('importMedia.playlist'),
                    onPress: () => promptImportMediaFromPlugins('playlist'),
                },
            ],
        });
    }, [createPlaylist, navigation, playlistTab, t]);

    const openPlaybackOrbMenu = useCallback(() => {
        const isPlayingNow = playbackState === PlaybackState.Playing;
        showActionSheetPanel({
            title: current?.title || '播放控制',
            items: [
                {
                    icon: isPlayingNow ? 'pause' : 'play',
                    label: isPlayingNow ? '暂停播放' : '继续播放',
                    onPress: () => {
                        if (isPlayingNow) {
                            player.pause().catch(() => {});
                        } else {
                            player.play().catch(() => {});
                        }
                    },
                },
                {
                    icon: 'skip-forward',
                    label: '下一首',
                    onPress: () => {
                        player.skipToNext().catch(() => {});
                    },
                },
                {
                    icon: 'list-music',
                    label: '打开播放队列',
                    separatorBefore: true,
                    onPress: () => showPlayQueuePanel(),
                },
            ],
        });
    }, [current?.title, playbackState]);

    const navItems = useMemo<readonly CouiFloatingNavItem[]>(
        () => [
            {
                key: 'discover',
                label: '发现',
                icon: 'flame',
                onPress: () => setActiveTab('discover'),
            },
            {
                key: 'music',
                label: '音乐',
                icon: 'house',
                onPress: () => setActiveTab('music'),
            },
            {
                key: 'me',
                label: '我的',
                icon: 'user-round',
                onPress: () => setActiveTab('me'),
            },
        ],
        [],
    );

    const navBottom = Math.max(insets.bottom, 10) + 6;
    const miniPlayerLift = navBottom + dimens.floatingNavHeight + 10;
    const discoverAndMeBottomPad = miniPlayerLift + (current ? 64 : 12);

    const topBarTitle =
        activeTab === 'music'
            ? 'MusicFree'
            : activeTab === 'discover'
            ? '发现'
            : '我的';

    const topBarActions = useMemo(
        () =>
            activeTab === 'me'
                ? [
                      {
                          key: 'settings',
                          icon: 'settings' as const,
                          accessibilityLabel: t('settings.title'),
                          onPress: () => navigation.navigate('Settings'),
                      },
                  ]
                : [
                      {
                          key: 'search',
                          icon: 'search' as const,
                          accessibilityLabel: t('common.search'),
                          onPress: () => navigation.navigate('SearchPage'),
                      },
                  ],
        [activeTab, navigation, t],
    );

    // 参考 BiliCO PlaybackOrb：有当前曲目时底栏左圆钮化身圆形封面播放球
    const leftAccessory = current ? (
        <CouiCircleButton
            size={dimens.floatingNavHeight}
            blurTarget={contentBlurTarget}
            accessibilityLabel={t('musicBar.a11y.openPlayer')}
            onPress={() => navigation.navigate('MusicDetail')}
            onLongPress={openPlaybackOrbMenu}
        >
            <MediaCover
                source={current.artwork}
                fallbackIcon="disc-3"
                size={42}
                radius={21}
            />
        </CouiCircleButton>
    ) : (
        <CouiCircleButton
            icon="history"
            size={dimens.floatingNavHeight}
            iconSize="md"
            blurTarget={contentBlurTarget}
            accessibilityLabel={t('history.title')}
            onPress={() => navigation.navigate('History')}
        />
    );

    const rightAccessory = (
        <CouiCircleButton
            icon="plus"
            size={dimens.floatingNavHeight}
            iconSize="md"
            blurTarget={contentBlurTarget}
            accessibilityLabel="快捷创建与导入"
            onPress={openQuickPlusMenu}
        />
    );

    return (
        <Screen edges={[]}>
            {/* 被采集模糊的页面主体，必须与底部玻璃栏保持同级兄弟关系 */}
            <BlurTargetView
                ref={contentBlurTarget}
                style={[
                    styles.blurTargetRoot,
                    { backgroundColor: colors.surface },
                ]}
            >
                <CouiTopBar
                    title={topBarTitle}
                    variant="large"
                    blurTarget={contentBlurTarget}
                    actions={topBarActions}
                    bottomContent={
                        activeTab === 'music' ? (
                            <View style={styles.musicSegWrap}>
                                <CouiSegmented<PlaylistTab>
                                    compact
                                    value={playlistTab}
                                    onChange={setPlaylistTab}
                                    options={[
                                        {
                                            value: 'local',
                                            label: t('home.playlists.local'),
                                        },
                                        {
                                            value: 'starred',
                                            label: t('home.playlists.starred'),
                                        },
                                    ]}
                                />
                            </View>
                        ) : undefined
                    }
                />

                {activeTab === 'music' ? (
                    <FlashList
                        data={rows}
                        keyExtractor={row => row.key}
                        getItemType={row => row.kind}
                        renderItem={renderItem}
                        showsVerticalScrollIndicator={false}
                        contentContainerStyle={styles.content}
                        ListHeaderComponent={
                            <View style={styles.header}>
                                <HistoryEntryCard />
                                <HomeEntries />
                            </View>
                        }
                        ListEmptyComponent={
                            <ContentUnavailable
                                icon="list-music"
                                title={t('home.playlists.empty')}
                                style={styles.empty}
                            />
                        }
                        ListFooterComponent={<HomeBottomInset />}
                    />
                ) : activeTab === 'discover' ? (
                    <HomeDiscoverPane
                        topContentPad={4}
                        bottomPad={discoverAndMeBottomPad}
                    />
                ) : (
                    <HomeMePane
                        topContentPad={4}
                        bottomPad={discoverAndMeBottomPad}
                    />
                )}
            </BlurTargetView>

            {/* 底部双层液态玻璃悬浮区：上层 54dp 迷你播放胶囊 + 下层 COBO 三段分离式 Dock */}
            <View pointerEvents="box-none" style={styles.floatingDock}>
                <MusicBar
                    floatingOffset={miniPlayerLift}
                    blurTarget={contentBlurTarget}
                />
                <View
                    pointerEvents="box-none"
                    style={[styles.floatingNavWrap, { bottom: navBottom }]}
                >
                    <CouiFloatingNav
                        items={navItems}
                        activeKey={activeTab}
                        blurTarget={contentBlurTarget}
                        startAccessory={leftAccessory}
                        endAccessory={rightAccessory}
                    />
                </View>
            </View>
        </Screen>
    );
}

const styles = StyleSheet.create({
    blurTargetRoot: {
        flex: 1,
    },
    musicSegWrap: {
        width: 224,
    },
    content: {
        paddingTop: 6,
        paddingBottom: space.md,
    },
    header: {
        gap: 14,
        paddingBottom: 14,
    },
    constrained: {
        width: '100%',
        maxWidth: layout.listContentMaxWidth,
        alignSelf: 'center',
    },
    rowCardSlice: {
        marginHorizontal: 16,
        overflow: 'hidden',
    },
    rowDivider: {
        marginLeft: 72,
        marginRight: 16,
    },
    empty: {
        paddingVertical: space['3xl'],
    },
    floatingDock: {
        position: 'absolute',
        left: 0,
        right: 0,
        bottom: 0,
    },
    floatingNavWrap: {
        position: 'absolute',
        left: 14,
        right: 14,
    },
});
