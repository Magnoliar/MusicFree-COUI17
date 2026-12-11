/**
 * 首页主壳（旗舰 COUI 17 版）
 * 三标签重排为「此刻 | 曲库 | 我的」，支持用户自定义默认启动页；
 * 底部采用 2A 滚动折叠双态液态玻璃 Dock（彻底消除播条与封面球双重复）
 */
import { useNavigation } from '@react-navigation/native';
import { BlurTargetView } from 'expo-blur';
import { useCallback, useMemo, useRef, useState } from 'react';
import { StyleSheet, View, type ViewInstance } from 'react-native';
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

/** 旗舰级 ColorOS 17 / COBO 常驻三标签主页 */
export default function HomeScreen() {
    const t = useT();
    const navigation = useNavigation();
    const insets = useSafeAreaInsets();
    const { colors, dimens } = useCouiTheme();

    const [activeTab, setActiveTab] = useState<MainTabKey>(
        () => config.get('interface.defaultHomeTab') ?? 'discover',
    );
    const [dockCollapsed, setDockCollapsed] = useState(false);

    const current = useCurrentMusic();
    const playbackState = usePlaybackState();
    const contentBlurTarget = useRef<ViewInstance | null>(null);

    const handleSelectTab = useCallback((next: MainTabKey) => {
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
                    setActiveTab('library');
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

    const navBottom = Math.max(insets.bottom, 10) + 6;
    const miniPlayerLift = navBottom + dimens.floatingNavHeight + 8;
    const contentBottomPad = miniPlayerLift + (current ? 60 : 12);

    const topBarTitle =
        activeTab === 'discover'
            ? '此刻'
            : activeTab === 'library'
            ? '曲库'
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

    // 2A 滚动折叠双态：上方超薄播条折叠时化身左下角封面球；展开或空闲时为单手底搜按钮
    const leftAccessory =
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
                />

                {activeTab === 'discover' ? (
                    <HomeDiscoverPane
                        topContentPad={2}
                        bottomPad={contentBottomPad}
                        onScrollCollapse={setDockCollapsed}
                    />
                ) : activeTab === 'library' ? (
                    <HomeLibraryPane
                        topContentPad={2}
                        bottomPad={contentBottomPad}
                        onScrollCollapse={setDockCollapsed}
                    />
                ) : (
                    <HomeMePane
                        topContentPad={2}
                        bottomPad={contentBottomPad}
                        onScrollCollapse={setDockCollapsed}
                    />
                )}
            </BlurTargetView>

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
