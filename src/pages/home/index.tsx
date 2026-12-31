/**
 * 首页主壳（COBO / 音流级旗舰版）
 * 三标签为「此刻 | 曲库 | 我的」，CouiTopBar 严格处于 BlurTargetView 兄弟浮层避免 RenderNode 自环栈溢出；
 * 底部采用两段式液态玻璃 Dock（主胶囊 + 右侧搜索/播放球双态圆钮）
 */
import { useNavigation } from '@react-navigation/native';
import { BlurTargetView } from 'expo-blur';
import { useCallback, useMemo, useRef, useState } from 'react';
import { useEffect, type ReactNode } from 'react';
import { StyleSheet, View, type ViewInstance } from 'react-native';
import Animated, {
    useAnimatedStyle,
    useSharedValue,
    withSpring,
} from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Screen } from '@/components/layout/Screen';
import { showToast } from '@/components/overlay';
import { MediaCover } from '@/components/ui/MediaCover';
import { config } from '@/core/config';
import {
    PlaybackState,
    player,
    useCurrentMusic,
    usePlaybackState,
} from '@/core/player';
import { LOCAL_PLAYLIST_TITLE_MAX_LENGTH, playlist } from '@/core/playlist';
import { useT } from '@/i18n';
import { triggerHaptic } from '@/infra/haptics';
import {
    CouiCircleButton,
    CouiFloatingNav,
    CouiTopBar,
    useCouiTheme,
    type CouiFloatingNavItem,
} from '@/theme/coui17';
import { HomeDiscoverPane } from '@/widgets/HomeDiscoverPane';
import { HomeLibraryPane } from '@/widgets/HomeLibraryPane';
import { HomeMePane } from '@/widgets/HomeMePane';
import { MusicBar } from '@/widgets/MusicBar';
import { showActionSheetPanel } from '@/widgets/overlays/ActionSheetPanel';
import { promptImportMediaFromPlugins } from '@/widgets/overlays/importMedia';
import { showPlayQueuePanel } from '@/widgets/overlays/PlayQueuePanel';
import { showTextPromptPanel } from '@/widgets/overlays/TextPromptPanel';

type MainTabKey = 'discover' | 'library' | 'me';

function HomePane({
    active,
    children,
}: {
    active: boolean;
    children: ReactNode;
}) {
    const progress = useSharedValue(active ? 1 : 0);
    useEffect(() => {
        progress.value = withSpring(active ? 1 : 0, {
            damping: 26,
            stiffness: 240,
        });
    }, [active, progress]);
    const style = useAnimatedStyle(() => ({
        opacity: progress.value,
        transform: [{ translateX: (1 - progress.value) * 22 }],
    }));
    return (
        <Animated.View
            pointerEvents={active ? 'auto' : 'none'}
            accessibilityElementsHidden={!active}
            importantForAccessibility={active ? 'auto' : 'no-hide-descendants'}
            style={[StyleSheet.absoluteFill, style]}
        >
            {children}
        </Animated.View>
    );
}

/** 旗舰级 ColorOS 17 / COBO 常驻三标签主页 */
export default function HomeScreen() {
    const t = useT();
    const navigation = useNavigation();
    const insets = useSafeAreaInsets();
    const { colors, dimens } = useCouiTheme();

    const [activeTab, setActiveTab] = useState<MainTabKey>(
        () => config.get('interface.defaultHomeTab') ?? 'discover',
    );
    const [visited, setVisited] = useState(
        () => new Set<MainTabKey>([activeTab]),
    );
    const [dockCollapsed, setDockCollapsed] = useState(false);
    const [customizeOpen, setCustomizeOpen] = useState(false);

    const current = useCurrentMusic();
    const playbackState = usePlaybackState();
    const contentBlurTarget = useRef<ViewInstance | null>(null);

    const handleSelectTab = useCallback((next: MainTabKey) => {
        triggerHaptic('click');
        setVisited(old => (old.has(next) ? old : new Set([...old, next])));
        setActiveTab(next);
        setDockCollapsed(false);
    }, []);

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
                    handleSelectTab('library');
                    return { ok: true, result: id };
                } catch {
                    showToast(t('feedback.operationFailed'), { type: 'error' });
                    return { ok: false };
                }
            },
        });
    }, [t, handleSelectTab]);

    const openQuickPlusMenu = useCallback(() => {
        showActionSheetPanel({
            title: '新建与导入',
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
                        navigation.navigate('PlaylistEditor', { tab: 'local' }),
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
    }, [createPlaylist, navigation, t]);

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
                label: '此刻',
                icon: 'flame',
                onPress: () => handleSelectTab('discover'),
            },
            {
                key: 'library',
                label: '曲库',
                icon: 'disc-3',
                onPress: () => handleSelectTab('library'),
            },
            {
                key: 'me',
                label: '我的',
                icon: 'user-round',
                onPress: () => handleSelectTab('me'),
            },
        ],
        [handleSelectTab],
    );

    const topBarContentPad = insets.top + 60;
    const navBottom = Math.max(insets.bottom, 10) + 6;
    const miniPlayerLift = navBottom + dimens.floatingNavHeight + 8;
    const contentBottomPad = miniPlayerLift + (current ? 62 : 14);

    const topBarTitle =
        activeTab === 'discover'
            ? t('home.disc.curation')
            : activeTab === 'library'
            ? t('home.disc.archive')
            : '我的';

    const topBarActions = useMemo(
        () =>
            activeTab === 'discover'
                ? [
                      {
                          key: 'customize',
                          icon: 'sliders-vertical' as const,
                          accessibilityLabel: '定制推荐偏好',
                          onPress: () => setCustomizeOpen(true),
                      },
                  ]
                : activeTab === 'library'
                ? [
                      {
                          key: 'add',
                          icon: 'plus' as const,
                          accessibilityLabel: '新建与导入',
                          onPress: openQuickPlusMenu,
                      },
                  ]
                : [
                      {
                          key: 'settings',
                          icon: 'settings' as const,
                          accessibilityLabel: t('settings.title'),
                          onPress: () => navigation.navigate('Settings'),
                      },
                  ],
        [activeTab, navigation, openQuickPlusMenu, t],
    );

    // 两段式 Dock 右侧圆钮：下滑收起迷你播条时化身为专辑播放球，常态为搜索圆钮
    const endAccessory =
        dockCollapsed && current ? (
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
                icon="search"
                size={dimens.floatingNavHeight}
                iconSize="md"
                blurTarget={contentBlurTarget}
                accessibilityLabel={t('common.search')}
                onPress={() => navigation.navigate('SearchPage')}
            />
        );

    return (
        <Screen edges={[]}>
            {/* 被模糊内容画布：必须与悬浮顶栏、悬浮底栏维持严格兄弟关系，不可包裹任意 BlurView */}
            <BlurTargetView
                ref={contentBlurTarget}
                style={[
                    styles.blurTargetRoot,
                    { backgroundColor: colors.archiveCanvas },
                ]}
            >
                {visited.has('discover') && (
                    <HomePane active={activeTab === 'discover'}>
                        <HomeDiscoverPane
                            topContentPad={topBarContentPad}
                            bottomPad={contentBottomPad}
                            onScrollCollapse={setDockCollapsed}
                            customizeOpen={customizeOpen}
                            onCloseCustomize={() => setCustomizeOpen(false)}
                        />
                    </HomePane>
                )}
                {(visited.has('library') || activeTab === 'library') && (
                    <HomePane active={activeTab === 'library'}>
                        <HomeLibraryPane
                            topContentPad={topBarContentPad}
                            bottomPad={contentBottomPad}
                            onScrollCollapse={setDockCollapsed}
                        />
                    </HomePane>
                )}
                {visited.has('me') && (
                    <HomePane active={activeTab === 'me'}>
                        <HomeMePane
                            topContentPad={topBarContentPad}
                            bottomPad={contentBottomPad}
                            onScrollCollapse={setDockCollapsed}
                        />
                    </HomePane>
                )}
            </BlurTargetView>

            {/* 悬浮渐隐毛玻璃顶栏：独立于 BlurTargetView 之外的兄弟层 */}
            <View pointerEvents="box-none" style={styles.floatingTopBar}>
                <CouiTopBar
                    title={topBarTitle}
                    variant="large"
                    floating
                    blurTarget={contentBlurTarget}
                    actions={topBarActions}
                />
            </View>

            {/* 悬浮两段式 Dock + 可收折迷你播条：独立于 BlurTargetView 之外的兄弟层 */}
            <View pointerEvents="box-none" style={styles.floatingDock}>
                <MusicBar
                    compact
                    collapsed={dockCollapsed}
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
                        endAccessory={endAccessory}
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
    floatingTopBar: {
        position: 'absolute',
        top: 0,
        left: 0,
        right: 0,
        zIndex: 10,
    },
    floatingDock: {
        position: 'absolute',
        left: 0,
        right: 0,
        bottom: 0,
        zIndex: 10,
    },
    floatingNavWrap: {
        position: 'absolute',
        left: 16,
        right: 16,
    },
});
