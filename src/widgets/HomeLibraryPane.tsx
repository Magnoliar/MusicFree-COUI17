/**
 * COUI 17 「曲库」视觉唱片架
 * 顶部单行 36dp 极简工具胶囊带 + 分段切换（歌单 | 红心 | 榜单）+ 2 列大封面歌单画廊（支持切回列表）
 */
import { useNavigation } from '@react-navigation/native';
import { FlashList } from '@shopify/flash-list';
import { useCallback, useEffect, useMemo, useState } from 'react';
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
import { player } from '@/core/player';
import {
    playlist,
    useLoadedPlaylistDetail,
    useLocalPlaylists,
    useStarredPlaylists,
    type LocalPlaylist,
    type StarredPlaylist,
} from '@/core/playlist';
import { layout } from '@/design';
import { useT } from '@/i18n';
import { stash } from '@/infra/stash';
import { CouiCard, CouiSegmented, useCouiTheme } from '@/theme/coui17';
import { mediaKey } from '@/utils/media';
import { MusicRow } from '@/widgets/MusicRow';
import { showMusicItemOptionsPanel } from '@/widgets/overlays/MusicItemOptionsPanel';
import { PlayAllBar } from '@/widgets/PlayAllBar';

import { LibraryChartsView, QuickToolStrip } from './HomeLibrarySubViews';
import { useScrollCollapse } from './hooks/useScrollCollapse';
import { LocalPlaylistRow } from './LocalPlaylistRow';
import { MediaRow } from './MediaRow';

type LibrarySubTab = 'playlists' | 'favorite' | 'charts';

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

/** ColorOS 17 视觉化「曲库」唱片架 */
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
    const { colors, isDark } = useCouiTheme();
    const { width } = useWindowDimensions();
    const handleScroll = useScrollCollapse(onScrollCollapse);

    const local = useLocalPlaylists();
    const starred = useStarredPlaylists();
    const favSheet = useMemo(
        () => local.find(p => p.kind === 'favorite'),
        [local],
    );
    const favDetail = useLoadedPlaylistDetail(favSheet?.id ?? '');
    const favSongs = favDetail?.musicList ?? [];

    const [subTab, setSubTab] = useState<LibrarySubTab>('playlists');
    const [viewMode, setViewMode] = useState<'grid' | 'list'>('grid');

    useEffect(() => {
        if (subTab === 'favorite' && favSheet?.id && !favDetail) {
            playlist.loadLocalPlaylist(favSheet.id).catch(() => {});
        }
    }, [subTab, favSheet?.id, favDetail]);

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

    const cardTileSize = Math.floor((width - layout.screenGutter * 2 - 12) / 2);

    const topSection = (
        <View style={styles.topSection}>
            <QuickToolStrip />
            <View style={styles.segActionRow}>
                <View style={styles.segFlex}>
                    <CouiSegmented<LibrarySubTab>
                        compact
                        value={subTab}
                        onChange={setSubTab}
                        options={[
                            { value: 'playlists', label: '歌单' },
                            { value: 'favorite', label: '红心' },
                            { value: 'charts', label: '榜单' },
                        ]}
                    />
                </View>
                {subTab === 'playlists' ? (
                    <Pressable
                        onPress={() =>
                            setViewMode(v => (v === 'grid' ? 'list' : 'grid'))
                        }
                        accessibilityLabel="切换歌单画廊或列表排版"
                        style={[
                            styles.layoutToggleBtn,
                            { backgroundColor: colors.surfaceContainer },
                        ]}
                    >
                        <Icon
                            name={
                                viewMode === 'grid'
                                    ? 'list-checks'
                                    : 'folder-open'
                            }
                            size="sm"
                            color="text"
                        />
                    </Pressable>
                ) : null}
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
                        isDark
                            ? [
                                  styles.darkBorder,
                                  { borderColor: colors.cardHairline },
                              ]
                            : null,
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
        [colors, isDark, unifiedPlaylists.length],
    );

    if (subTab === 'favorite') {
        return (
            <FlashList
                data={favSongs}
                keyExtractor={item => mediaKey(item)}
                onScroll={handleScroll}
                scrollEventThrottle={16}
                showsVerticalScrollIndicator={false}
                contentContainerStyle={{
                    paddingTop: topContentPad,
                    paddingBottom: bottomPad,
                }}
                ListHeaderComponent={
                    <View>
                        {topSection}
                        <View style={styles.playAllWrap}>
                            <PlayAllBar musicList={favSongs} />
                        </View>
                    </View>
                }
                renderItem={({ item, index }) => {
                    const isFirst = index === 0;
                    const isLast = index === favSongs.length - 1;
                    return (
                        <View
                            style={[
                                styles.rowCardSlice,
                                isFirst ? styles.radiusTop : null,
                                isLast ? styles.radiusBottom : null,
                                { backgroundColor: colors.surfaceContainer },
                            ]}
                        >
                            <MusicRow
                                item={item}
                                onPress={() => {
                                    player
                                        .replaceQueueAndPlay(item, favSongs)
                                        .catch(() => {});
                                }}
                                onMore={() => {
                                    showMusicItemOptionsPanel({
                                        item,
                                        source: favSheet
                                            ? {
                                                  kind: 'localPlaylist',
                                                  playlistId: favSheet.id,
                                              }
                                            : { kind: 'generic' },
                                    });
                                }}
                            />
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
                }}
            />
        );
    }

    if (subTab === 'charts') {
        return (
            <LibraryChartsView
                header={topSection}
                topContentPad={topContentPad}
                bottomPad={bottomPad}
                onScroll={handleScroll}
            />
        );
    }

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
                    <CouiCard
                        key={card.key}
                        variant="tile"
                        onPress={card.onPress}
                        style={[styles.galleryCard, { width: cardTileSize }]}
                    >
                        <MediaCover
                            source={card.artwork}
                            fallbackIcon={
                                card.isFavorite ? 'heart-filled' : 'list-music'
                            }
                            size={cardTileSize}
                            radius={18}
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
                                    { color: colors.onSurfaceVariantSummary },
                                ]}
                            >
                                {card.subtitle}
                            </Text>
                        </View>
                    </CouiCard>
                ))}
            </View>
        </ScrollView>
    );
}

const styles = StyleSheet.create({
    topSection: {
        gap: 12,
        paddingBottom: 14,
    },
    segActionRow: {
        flexDirection: 'row',
        alignItems: 'center',
        paddingHorizontal: layout.screenGutter,
        gap: 10,
    },
    segFlex: {
        flex: 1,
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
        gap: 12,
    },
    galleryCard: {
        borderRadius: 20,
        paddingBottom: 12,
    },
    galleryMeta: {
        paddingHorizontal: 10,
        paddingTop: 9,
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
    darkBorder: {
        borderWidth: 0.5,
    },
    rowDivider: {
        height: 0.5,
        marginLeft: 72,
        marginRight: 16,
    },
    playAllWrap: {
        marginHorizontal: layout.screenGutter,
        marginBottom: 10,
    },
});
