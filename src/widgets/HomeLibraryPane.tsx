/**
 * COUI 17 音流级「曲库」唱片架
 * 顶部 2x2 快捷功能砖格 + 无卡片包边 2 列满幅封面唱片架（支持切换纯列表）
 */
import { useNavigation } from '@react-navigation/native';
import { FlashList } from '@shopify/flash-list';
import { useCallback, useMemo, useState } from 'react';
import {
    Pressable,
    ScrollView,
    StyleSheet,
    Text,
    useWindowDimensions,
    View,
} from 'react-native';

import { Icon } from '@/components/ui/Icon';
import { MediaCover } from '@/components/ui/MediaCover';
import { useHistory } from '@/core/history';
import {
    useLocalPlaylists,
    useStarredPlaylists,
    type LocalPlaylist,
    type StarredPlaylist,
} from '@/core/playlist';
import { layout } from '@/design';
import { useT } from '@/i18n';
import { stash } from '@/infra/stash';
import { useCouiTheme } from '@/theme/coui17';
import { mediaKey } from '@/utils/media';

import { LibraryQuickGrid } from './HomeLibrarySubViews';
import { useScrollCollapse } from './hooks/useScrollCollapse';
import { LocalPlaylistRow } from './LocalPlaylistRow';
import { MediaRow } from './MediaRow';

type UnifiedPlaylistCard =
    | {
          kind: 'local';
          key: string;
          title: string;
          subtitle: string;
          artwork?: string;
          isFavorite?: boolean;
          raw: LocalPlaylist;
          onPress: () => void;
      }
    | {
          kind: 'starred';
          key: string;
          title: string;
          subtitle: string;
          artwork?: string;
          isFavorite?: boolean;
          raw: StarredPlaylist;
          onPress: () => void;
      };

/** ColorOS 17 / 音流级「曲库」唱片架 */
export function HomeLibraryPane({
    topContentPad,
    bottomPad,
    onScrollCollapse,
}: {
    topContentPad: number;
    bottomPad: number;
    onScrollCollapse?: (collapsed: boolean) => void;
}) {
    const t = useT();
    const navigation = useNavigation();
    const { colors } = useCouiTheme();
    const { width } = useWindowDimensions();
    const handleScroll = useScrollCollapse(onScrollCollapse);

    const local = useLocalPlaylists();
    const starred = useStarredPlaylists();
    const history = useHistory();
    const favSheet = useMemo(
        () => local.find(p => p.kind === 'favorite'),
        [local],
    );

    const [viewMode, setViewMode] = useState<'grid' | 'list'>('grid');

    const unifiedPlaylists = useMemo<UnifiedPlaylistCard[]>(() => {
        const localCards: UnifiedPlaylistCard[] = local.map(p => {
            const isFav = p.kind === 'favorite';
            return {
                kind: 'local',
                key: p.id,
                title: isFav
                    ? t('media.favoritePlaylist')
                    : p.title.trim() || t('media.unknownTitle'),
                subtitle: `${p.musicCount} 首`,
                artwork: p.artwork,
                isFavorite: isFav,
                raw: p,
                onPress: () =>
                    navigation.navigate('PlaylistDetail', { id: p.id }),
            };
        });
        const starredCards: UnifiedPlaylistCard[] = starred.map(p => ({
            kind: 'starred',
            key: mediaKey(p),
            title: (p.title ?? '').trim() || t('media.unknownTitle'),
            subtitle: `${p.worksNum ?? 0} 首`,
            artwork: p.artwork,
            raw: p,
            onPress: () => {
                const ticket = stash(p);
                navigation.navigate('PluginPlaylistDetail', { ticket });
            },
        }));
        return [...localCards, ...starredCards];
    }, [local, navigation, starred, t]);

    const cardTileSize = Math.floor((width - layout.screenGutter * 2 - 14) / 2);

    const topSection = (
        <View style={styles.topSection}>
            <LibraryQuickGrid
                favoriteCount={favSheet?.musicCount ?? 0}
                historyCount={history.length}
                onOpenFavorite={() => {
                    if (favSheet) {
                        navigation.navigate('PlaylistDetail', {
                            id: favSheet.id,
                        });
                    }
                }}
            />
            <View style={styles.sectionHeaderRow}>
                <Text
                    style={[styles.sectionHeading, { color: colors.onSurface }]}
                >
                    我的歌单
                </Text>
                <Pressable
                    onPress={() =>
                        setViewMode(v => (v === 'grid' ? 'list' : 'grid'))
                    }
                    accessibilityLabel="切换歌单画廊或列表"
                    style={[
                        styles.layoutToggleBtn,
                        { backgroundColor: colors.surfaceContainer },
                    ]}
                >
                    <Icon
                        name={
                            viewMode === 'grid' ? 'list-checks' : 'folder-open'
                        }
                        size="sm"
                        color="text"
                    />
                </Pressable>
            </View>
        </View>
    );

    const renderListCard = useCallback(
        ({ item, index }: { item: UnifiedPlaylistCard; index: number }) => {
            const isFirst = index === 0;
            const isLast = index === unifiedPlaylists.length - 1;
            const row =
                item.kind === 'starred' ? (
                    <MediaRow
                        type="playlist"
                        item={item.raw}
                        onPress={item.onPress}
                    />
                ) : (
                    <LocalPlaylistRow item={item.raw} onPress={item.onPress} />
                );
            return (
                <View
                    style={[
                        styles.rowCardSlice,
                        isFirst ? styles.radiusTop : null,
                        isLast ? styles.radiusBottom : null,
                        { backgroundColor: colors.surfaceContainer },
                    ]}
                >
                    {row}
                    {!isLast ? (
                        <View
                            style={[
                                styles.rowDivider,
                                { backgroundColor: colors.dividerLine },
                            ]}
                        />
                    ) : null}
                </View>
            );
        },
        [colors, unifiedPlaylists.length],
    );

    if (viewMode === 'list') {
        return (
            <FlashList
                data={unifiedPlaylists}
                keyExtractor={item => item.key}
                onScroll={handleScroll}
                scrollEventThrottle={16}
                showsVerticalScrollIndicator={false}
                contentContainerStyle={{
                    paddingTop: topContentPad,
                    paddingBottom: bottomPad,
                }}
                ListHeaderComponent={topSection}
                renderItem={renderListCard}
            />
        );
    }

    return (
        <ScrollView
            onScroll={handleScroll}
            scrollEventThrottle={16}
            showsVerticalScrollIndicator={false}
            contentContainerStyle={{
                paddingTop: topContentPad,
                paddingBottom: bottomPad,
            }}
        >
            {topSection}
            <View style={styles.galleryGrid}>
                {unifiedPlaylists.map(card => (
                    <Pressable
                        key={card.key}
                        onPress={card.onPress}
                        style={({ pressed }) => [
                            styles.galleryTile,
                            { width: cardTileSize },
                            pressed ? styles.pressed : null,
                        ]}
                    >
                        <MediaCover
                            source={card.artwork}
                            fallbackIcon={
                                card.isFavorite ? 'heart-filled' : 'list-music'
                            }
                            size={cardTileSize}
                            radius={16}
                        />
                        <View style={styles.galleryMeta}>
                            <Text
                                numberOfLines={1}
                                style={[
                                    styles.galleryTitle,
                                    { color: colors.onSurface },
                                ]}
                            >
                                {card.title}
                            </Text>
                            <Text
                                numberOfLines={1}
                                style={[
                                    styles.gallerySub,
                                    { color: colors.onSurfaceSecondary },
                                ]}
                            >
                                {card.subtitle}
                            </Text>
                        </View>
                    </Pressable>
                ))}
            </View>
        </ScrollView>
    );
}

const styles = StyleSheet.create({
    topSection: {
        gap: 18,
        paddingBottom: 12,
    },
    sectionHeaderRow: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        paddingHorizontal: layout.screenGutter + 2,
    },
    sectionHeading: {
        fontSize: 17,
        fontWeight: '700',
    },
    layoutToggleBtn: {
        width: 34,
        height: 34,
        borderRadius: 17,
        alignItems: 'center',
        justifyContent: 'center',
    },
    galleryGrid: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        paddingHorizontal: layout.screenGutter,
        columnGap: 14,
        rowGap: 16,
    },
    galleryTile: {
        marginBottom: 0,
    },
    pressed: {
        opacity: 0.84,
    },
    galleryMeta: {
        paddingTop: 7,
        paddingHorizontal: 2,
        gap: 2,
    },
    galleryTitle: {
        fontSize: 14,
        fontWeight: '600',
    },
    gallerySub: {
        fontSize: 12,
    },
    rowCardSlice: {
        marginHorizontal: layout.screenGutter,
        overflow: 'hidden',
    },
    radiusTop: {
        borderTopLeftRadius: 24,
        borderTopRightRadius: 24,
    },
    radiusBottom: {
        borderBottomLeftRadius: 24,
        borderBottomRightRadius: 24,
    },
    rowDivider: {
        height: 0.5,
        marginLeft: 72,
        marginRight: 16,
    },
});
