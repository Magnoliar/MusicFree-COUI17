/**
 * 首页（COUI 17 视觉移植版）
 * ColorOS 17 呼吸感大标题顶栏 + 搜索胶囊 + 超椭圆快捷宫格 + 分段歌单列表 + 底部双层毛玻璃悬浮胶囊
 */
import { DrawerActions, useNavigation } from '@react-navigation/native';
import { FlashList } from '@shopify/flash-list';
import { useCallback, useMemo, useState } from 'react';
import { StyleSheet, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Screen } from '@/components/layout/Screen';
import { showToast } from '@/components/overlay';
import { ContentUnavailable } from '@/components/ui/ContentUnavailable';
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
    CouiFloatingNav,
    CouiTopBar,
    useCouiTheme,
    type CouiFloatingNavItem,
} from '@/theme/coui17';
import { mediaKey } from '@/utils/media';
import { LocalPlaylistRow } from '@/widgets/LocalPlaylistRow';
import { MediaRow } from '@/widgets/MediaRow';
import { MusicBar } from '@/widgets/MusicBar';
import { showTextPromptPanel } from '@/widgets/overlays/TextPromptPanel';

import { HomeBottomInset } from './components/HomeBottomInset';
import { HomeEntries } from './components/HomeEntries';
import { PlaylistTabs, type PlaylistTab } from './components/PlaylistTabs';
import { SearchEntry } from './components/SearchEntry';

import type { LocalPlaylist, StarredPlaylist } from '@/core/playlist';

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

/** ColorOS 17 风格主页面 */
export default function HomeScreen() {
    const t = useT();
    const navigation = useNavigation();
    const insets = useSafeAreaInsets();
    const { colors, dimens, isDark } = useCouiTheme();
    const [tab, setTab] = useState<PlaylistTab>('local');
    const local = useLocalPlaylists();
    const starred = useStarredPlaylists();
    const { width, height } = useWindowDimensions();

    const constrain =
        width > layout.listContentMaxWidth && !isCompactHeight(height);

    const rows: PlaylistRowItem[] =
        tab === 'local'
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
                    setTab('local');
                    return { ok: true, result: id };
                } catch {
                    showToast(t('feedback.operationFailed'), { type: 'error' });
                    return { ok: false };
                }
            },
        });
    }, [t]);

    const navItems = useMemo<readonly CouiFloatingNavItem[]>(
        () => [
            {
                key: 'home',
                label: '音乐',
                icon: 'house',
                onPress: () => undefined,
            },
            {
                key: 'discover',
                label: '发现',
                icon: 'flame',
                onPress: () => navigation.navigate('RecommendPlaylists'),
            },
            {
                key: 'library',
                label: '曲库',
                icon: 'database',
                onPress: () => navigation.navigate('Settings'),
            },
        ],
        [navigation],
    );

    const tabs = (
        <PlaylistTabs tab={tab} onTab={setTab} onCreate={createPlaylist} />
    );

    const navBottom = Math.max(insets.bottom, 10) + 6;
    const miniPlayerLift = navBottom + dimens.floatingNavHeight + 10;

    return (
        <Screen edges={[]}>
            <CouiTopBar
                title="音乐"
                variant="large"
                leadingIcon="menu"
                leadingLabel={t('home.a11y.openDrawer')}
                onLeadingPress={() =>
                    navigation.dispatch(DrawerActions.openDrawer())
                }
                actions={[
                    {
                        key: 'search',
                        icon: 'search',
                        accessibilityLabel: t('common.search'),
                        onPress: () => navigation.navigate('SearchPage'),
                    },
                    {
                        key: 'settings',
                        icon: 'settings',
                        accessibilityLabel: t('settings.title'),
                        onPress: () => navigation.navigate('Settings'),
                    },
                ]}
            />
            <View style={styles.list}>
                <FlashList
                    data={rows}
                    keyExtractor={row => row.key}
                    getItemType={row => row.kind}
                    renderItem={renderItem}
                    showsVerticalScrollIndicator={false}
                    contentContainerStyle={styles.content}
                    ListHeaderComponent={
                        <View style={styles.header}>
                            <SearchEntry
                                onPress={() =>
                                    navigation.navigate('SearchPage')
                                }
                            />
                            <HomeEntries />
                            {constrain ? (
                                <View style={styles.constrained}>{tabs}</View>
                            ) : (
                                tabs
                            )}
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
            </View>
            <View pointerEvents="box-none" style={styles.floatingDock}>
                <MusicBar floatingOffset={miniPlayerLift} />
                <View
                    pointerEvents="box-none"
                    style={[styles.floatingNavWrap, { bottom: navBottom }]}
                >
                    <CouiFloatingNav items={navItems} activeKey="home" />
                </View>
            </View>
        </Screen>
    );
}

const styles = StyleSheet.create({
    list: {
        flex: 1,
    },
    content: {
        paddingTop: 4,
        paddingBottom: space.md,
    },
    header: {
        gap: 16,
        paddingBottom: 10,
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
        left: 16,
        right: 16,
    },
});
