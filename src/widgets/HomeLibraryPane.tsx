import { useNavigation } from '@react-navigation/native';
import { FlashList } from '@shopify/flash-list';
import { useQuery } from '@tanstack/react-query';
import { useAtomValue } from 'jotai';
import { useEffect, useMemo, useState, useRef } from 'react';
import {
    Pressable,
    Text,
    View,
    useWindowDimensions,
    StyleSheet,
} from 'react-native';
import Animated, {
    useAnimatedStyle,
    useSharedValue,
    withTiming,
    withSpring,
} from 'react-native-reanimated';

import { DiscJewelCase, DiscShowcaseStage } from '@/components/disc';
import { showToast } from '@/components/overlay';
import { useHistory } from '@/core/history';
import { useLocalMusicList } from '@/core/localMusic';
import { fetchNasHistory, useNasHoarderQueue } from '@/core/nasHoarder';
import { toPlayableMusicItem } from '@/core/nasRecommendClient';
import { player } from '@/core/player';
import {
    playlist,
    useLocalPlaylists,
    useStarredPlaylists,
} from '@/core/playlist';
import { layout, space } from '@/design';
import { useT } from '@/i18n';
import { setDiscHeroOrigin } from '@/infra/discHeroOrigin';
import { triggerHaptic } from '@/infra/haptics';
import { stash } from '@/infra/stash';
import { CouiSegmented, useCouiTheme } from '@/theme/coui17';
import { mediaKey } from '@/utils/media';

import { dailyArchiveAtom } from './HomeDiscoverPane';
import { LibraryQuickGrid } from './HomeLibrarySubViews';
import { useScrollCollapse } from './hooks/useScrollCollapse';

import type { MusicItem } from '@/types';

interface Entry {
    id: string;
    title: string;
    artist: string;
    year?: number;
    added: number;
    artwork?: string;
    count: number;
    open: () => void;
}
function HomeLibraryPane({
    topContentPad,
    bottomPad,
    onScrollCollapse,
}: {
    topContentPad: number;
    bottomPad: number;
    onScrollCollapse?: (collapsed: boolean) => void;
}) {
    const navigation = useNavigation();
    const t = useT();
    const { colors, typography } = useCouiTheme();
    const { width } = useWindowDimensions();
    const handleScroll = useScrollCollapse(onScrollCollapse);
    const local = useLocalPlaylists();
    const starred = useStarredPlaylists();
    const history = useHistory();
    const files = useLocalMusicList();
    const daily = useAtomValue(dailyArchiveAtom);
    const favorite = local.find(x => x.kind === 'favorite');
    const [dimension, setDimension] = useState<'albums' | 'lists'>('albums');
    const [mode, setMode] = useState<'Shelf' | 'gallery' | 'list'>('Shelf');
    const [order, setOrder] = useState<'year' | 'artist' | 'recent'>('recent');
    const [view, setView] = useState({ mode, dimension });
    const appearance = useSharedValue(1);
    useEffect(() => {
        if (mode === view.mode && dimension === view.dimension) {
            appearance.value = withSpring(1, { damping: 26, stiffness: 240 });
            return;
        }
        appearance.value = withTiming(0, { duration: 100 });
        const timer = setTimeout(() => {
            setView({ mode, dimension });
            appearance.value = withSpring(1, { damping: 26, stiffness: 240 });
        }, 100);
        return () => clearTimeout(timer);
    }, [mode, dimension, view, appearance]);
    const transition = useAnimatedStyle(() => ({
        opacity: appearance.value,
        transform: [{ translateY: (1 - appearance.value) * 12 }],
    }));
    const selectedRect = useRef<{
        x: number;
        y: number;
        width: number;
        height: number;
    } | null>(null);
    const [library, setLibrary] = useState<MusicItem[]>([]);
    const { completedCount, tasks } = useNasHoarderQueue();
    const { data: nas } = useQuery({
        queryKey: ['discArchive', completedCount],
        queryFn: () => fetchNasHistory(),
        retry: false,
        staleTime: 60000,
    });
    useEffect(() => {
        let active = true;
        Promise.all(local.map(p => playlist.loadLocalPlaylist(p.id)))
            .then(details => {
                if (active)
                    setLibrary(details.flatMap(p => p?.musicList ?? []));
            })
            .catch(() => {
                if (active) showToast(t('home.disc.failed'), { type: 'error' });
            });
        return () => {
            active = false;
        };
    }, [local, t]);
    const entries = useMemo(() => {
        const cards: Entry[] = [];
        if (view.dimension === 'lists') {
            for (const p of local)
                cards.push({
                    id: p.id,
                    title:
                        p.kind === 'favorite'
                            ? t('media.favoritePlaylist')
                            : p.title,
                    artist: '',
                    year: new Date(p.createdAt).getFullYear(),
                    added: p.createdAt,
                    count: p.musicCount,
                    artwork: p.artwork,
                    open: () =>
                        navigation.navigate('PlaylistDetail', { id: p.id }),
                });
            for (const p of starred)
                cards.push({
                    id: mediaKey(p),
                    title: p.title || t('media.unknownTitle'),
                    artist: p.artist ?? '',
                    added: 0,
                    count: p.worksNum ?? 0,
                    artwork: p.artwork,
                    open: () =>
                        navigation.navigate('PluginPlaylistDetail', {
                            ticket: stash(p),
                        }),
                });
        } else {
            const albums = new Map<string, Entry & { songs: MusicItem[] }>();
            const seen = new Set<string>();
            const dates = new Map(
                tasks
                    .filter(task => task.status === 'done')
                    .map(task => [task.mediaKey, task.updatedAt]),
            );
            const intake = new Map(
                nas?.items.map(x => [JSON.stringify([x.title, x.artist]), x]),
            );
            for (const song of [
                ...library,
                ...files,
                ...history,
                ...(daily?.tracks.map(toPlayableMusicItem) ?? []),
            ]) {
                const title = song.album?.trim();
                const key = mediaKey(song);
                if (!title || seen.has(key)) continue;
                seen.add(key);
                const artist = String(song.albumArtist || song.artist || '');
                const id = JSON.stringify([title, artist]);
                const record = intake.get(
                    JSON.stringify([song.title, song.artist]),
                );
                const stamp = record?.ingestedAt;
                const added =
                    dates.get(key) ??
                    (typeof stamp === 'number'
                        ? stamp < 1e12
                            ? stamp * 1000
                            : stamp
                        : Date.parse(stamp ?? '') || 0);
                const year =
                    record?.year ||
                    Number(
                        String(song.year ?? song.date ?? '').match(
                            /(?:19|20)\d{2}/,
                        )?.[0],
                    ) ||
                    undefined;
                let entry = albums.get(id);
                if (!entry) {
                    const songs: MusicItem[] = [];
                    entry = {
                        songs,
                        id,
                        title,
                        artist,
                        artwork: song.artwork,
                        year,
                        added,
                        count: 0,
                        open: () =>
                            player
                                .playAll(songs)
                                .then(() => {
                                    if (selectedRect.current)
                                        setDiscHeroOrigin({
                                            ...selectedRect.current,
                                            source: 'library',
                                        });
                                    navigation.navigate('MusicDetail');
                                })
                                .catch(() =>
                                    showToast(t('home.disc.failed'), {
                                        type: 'error',
                                    }),
                                ),
                    };
                    albums.set(id, entry);
                }
                entry.songs.push(song);
                entry.count++;
                entry.year ??= year;
                entry.artwork ||= song.artwork;
                entry.added = Math.max(entry.added, added);
            }
            cards.push(...albums.values());
        }
        return cards.sort((a, b) =>
            order === 'artist'
                ? (a.artist || a.title).localeCompare(b.artist || b.title)
                : order === 'year'
                ? (a.year ?? 9999) - (b.year ?? 9999)
                : b.added - a.added,
        );
    }, [
        view.dimension,
        local,
        starred,
        library,
        files,
        history,
        daily,
        tasks,
        nas,
        order,
        navigation,
        t,
    ]);
    const metadata = (item: Entry) =>
        [item.artist, item.year, t('media.songCount', { count: item.count })]
            .filter(Boolean)
            .join('  /  ');
    const tab = (label: string, active: boolean, press: () => void) => (
        <Pressable
            key={label}
            onPress={press}
            hitSlop={space.xs}
            style={{
                paddingVertical: space.sm,
                borderBottomWidth: StyleSheet.hairlineWidth,
                borderColor: active ? colors.onSurface : 'transparent',
            }}
        >
            <Text
                allowFontScaling={false}
                style={[
                    typography.subtitle,
                    {
                        color: active
                            ? colors.onSurface
                            : colors.onSurfaceSecondary,
                    },
                ]}
            >
                {label}
            </Text>
        </Pressable>
    );
    const grid = view.mode === 'gallery';
    const row = {
        flexDirection: 'row',
        alignItems: 'center',
        gap: space.md,
        paddingHorizontal: layout.screenGutter,
    } as const;
    return (
        <Animated.View style={[styles.content, transition]}>
            <FlashList
                key={grid ? 'grid' : 'rows'}
                data={view.mode === 'Shelf' ? [] : entries}
                numColumns={grid ? 2 : 1}
                keyExtractor={item => item.id}
                onScroll={handleScroll}
                scrollEventThrottle={16}
                contentContainerStyle={{
                    paddingTop: topContentPad,
                    paddingBottom: bottomPad,
                }}
                ListHeaderComponent={
                    <View>
                        <LibraryQuickGrid
                            favoriteCount={favorite?.musicCount ?? 0}
                            historyCount={history.length}
                            onOpenFavorite={() => {
                                if (favorite)
                                    navigation.navigate('PlaylistDetail', {
                                        id: favorite.id,
                                    });
                            }}
                        />
                        <View style={[row, { flexWrap: 'wrap' }]}>
                            <CouiSegmented
                                compact
                                value={dimension}
                                onChange={v => {
                                    triggerHaptic('click');
                                    setDimension(v);
                                }}
                                style={{ flex: 1 }}
                                options={(['albums', 'lists'] as const).map(
                                    value => ({
                                        value,
                                        label: t(`home.disc.${value}`),
                                    }),
                                )}
                            />
                            <CouiSegmented
                                compact
                                value={mode}
                                onChange={v => {
                                    triggerHaptic('click');
                                    setMode(v);
                                }}
                                style={{ flex: 1 }}
                                options={(
                                    ['Shelf', 'gallery', 'list'] as const
                                ).map(value => ({
                                    value,
                                    label:
                                        value === 'Shelf'
                                            ? value
                                            : t(`home.disc.${value}`),
                                }))}
                            />
                        </View>
                        {view.mode === 'Shelf' && (
                            <>
                                <View style={[row, { flexWrap: 'wrap' }]}>
                                    {(
                                        ['year', 'artist', 'recent'] as const
                                    ).map(v =>
                                        tab(
                                            t(`home.disc.${v}`),
                                            order === v,
                                            () => setOrder(v),
                                        ),
                                    )}
                                </View>
                                <DiscShowcaseStage
                                    onHaptic={triggerHaptic}
                                    onMeasureOrigin={rect =>
                                        (selectedRect.current = rect)
                                    }
                                    key={
                                        order +
                                        (entries.length > 3 ? 'wide' : 'short')
                                    }
                                    initialIndex={entries.length > 3 ? 2 : 0}
                                    mode="shelf"
                                    width={width}
                                    height={width * 0.92}
                                    items={entries.map((item, i) => ({
                                        id: item.id,
                                        title: item.title,
                                        subtitle: metadata(item),
                                        artwork: item.artwork,
                                        year:
                                            order === 'artist'
                                                ? (
                                                      item.artist || item.title
                                                  ).slice(0, 2)
                                                : order === 'year'
                                                ? item.year ?? '—'
                                                : item.added
                                                ? new Date(item.added)
                                                      .toISOString()
                                                      .slice(5, 10)
                                                : i + 1,
                                        format: '',
                                        reveal: true,
                                    }))}
                                    onSelectItem={item =>
                                        entries
                                            .find(x => x.id === item.id)
                                            ?.open()
                                    }
                                />
                            </>
                        )}
                        {!entries.length && (
                            <Text
                                allowFontScaling={false}
                                style={[
                                    typography.editorialIndex,
                                    {
                                        padding: layout.screenGutter,
                                        color: colors.onSurfaceSecondary,
                                    },
                                ]}
                            >
                                {t('media.songCount', { count: 0 })}
                            </Text>
                        )}
                    </View>
                }
                renderItem={({ item, index }) => (
                    <Pressable
                        onPress={event => {
                            const target = event.currentTarget;
                            if (typeof target === 'number' || !grid) {
                                selectedRect.current = null;
                                item.open();
                                return;
                            }
                            target.measureInWindow((x, y, cardWidth) => {
                                const discWidth =
                                    width / 2 - layout.screenGutter * 2;
                                selectedRect.current = {
                                    x,
                                    y: y + space.md,
                                    width: Math.min(cardWidth, discWidth),
                                    height: discWidth / (714 / 628),
                                };
                                item.open();
                            });
                        }}
                        style={[
                            row,
                            {
                                flexDirection: grid ? 'column' : 'row',
                                alignItems: grid ? 'flex-start' : 'center',
                                paddingVertical: space.md,
                                borderBottomWidth: grid
                                    ? 0
                                    : StyleSheet.hairlineWidth,
                                borderColor: colors.archiveHairline,
                            },
                        ]}
                    >
                        {grid ? (
                            <DiscJewelCase
                                width={width / 2 - layout.screenGutter * 2}
                                title={item.title}
                                subtitle={item.artist}
                                artwork={item.artwork}
                            />
                        ) : (
                            <Text
                                allowFontScaling={false}
                                style={[
                                    typography.editorialIndex,
                                    { color: colors.onSurfaceSecondary },
                                ]}
                            >
                                {String(index + 1).padStart(2, '0')}
                            </Text>
                        )}
                        <View
                            style={{
                                width: grid ? '100%' : undefined,
                                flexShrink: 1,
                            }}
                        >
                            <Text
                                allowFontScaling={false}
                                numberOfLines={1}
                                style={[
                                    grid
                                        ? typography.subtitle
                                        : typography.editorialTrack,
                                    { color: colors.onSurface },
                                ]}
                            >
                                {item.title}
                            </Text>
                            <Text
                                allowFontScaling={false}
                                numberOfLines={1}
                                style={[
                                    typography.editorialMeta,
                                    { color: colors.onSurfaceSecondary },
                                ]}
                            >
                                {metadata(item)}
                            </Text>
                        </View>
                    </Pressable>
                )}
            />
        </Animated.View>
    );
}
const styles = StyleSheet.create({ content: { flex: 1 } });
export { HomeLibraryPane };
