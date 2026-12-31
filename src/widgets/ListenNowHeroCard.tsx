import { useNavigation } from '@react-navigation/native';
import { useMemo, useState, useEffect, useRef } from 'react';
import { View, Text, Pressable, useWindowDimensions } from 'react-native';

import { DiscShowcaseStage, type DiscShowcaseItem } from '@/components/disc';
import { showToast } from '@/components/overlay';
import { Icon } from '@/components/ui/Icon';
import { useHistory } from '@/core/history';
import { useTrackNasStatus } from '@/core/nasHoarder';
import {
    toPlayableMusicItem,
    type RecommendedTrack,
} from '@/core/nasRecommendClient';
import { player } from '@/core/player';
import { playlist, useIsFavorite } from '@/core/playlist';
import { layout, space } from '@/design';
import { useT } from '@/i18n';
import { setDiscHeroOrigin } from '@/infra/discHeroOrigin';
import { triggerHaptic } from '@/infra/haptics';
import { useCouiTheme } from '@/theme/coui17';
import { mediaKey } from '@/utils/media';

import type { MusicItem } from '@/types';

function AssetStatus({
    song,
    update,
}: {
    song: MusicItem;
    update: (key: string, stored: number) => void;
}) {
    const status = useTrackNasStatus(song);
    const favorite = useIsFavorite(song);
    useEffect(
        () =>
            update(mediaKey(song), status === 'in_nas' ? 2 : favorite ? 1 : 0),
        [song, status, favorite, update],
    );
    return null;
}
function ListenNowHeroCard({
    tracks,
    refreshing,
    onRefresh,
}: {
    tracks: readonly RecommendedTrack[];
    refreshing: boolean;
    onRefresh: () => void;
}) {
    const navigation = useNavigation();
    const selectedRect = useRef<{
        x: number;
        y: number;
        width: number;
        height: number;
    } | null>(null);
    const history = useHistory();
    const { width } = useWindowDimensions();
    const { colors, typography } = useCouiTheme();
    const t = useT();
    const [mode, setMode] = useState<'wave' | 'shelf'>('wave');
    const [index, setIndex] = useState<number | null>(null);
    const [stored, setStored] = useState<Record<string, number>>({});
    const update = useMemo(
        () => (key: string, value: number) =>
            setStored(old =>
                (old[key] ?? 0) === value ? old : { ...old, [key]: value },
            ),
        [],
    );
    const songs = useMemo(() => {
        const seen = new Set<string>();
        return [
            ...tracks.slice(0, 9).map(toPlayableMusicItem),
            ...history.slice(0, 10),
            ...tracks.slice(9, 12).map(toPlayableMusicItem),
        ]
            .filter(song => {
                const key = mediaKey(song);
                if (seen.has(key)) return false;
                seen.add(key);
                return true;
            })
            .slice(0, 12);
    }, [tracks, history]);
    const nasKeys = useMemo(
        () =>
            new Set(
                tracks
                    .slice(0, 12)
                    .filter(x => x.playableSource === 'navidrome')
                    .map(track => mediaKey(toPlayableMusicItem(track))),
            ),
        [tracks],
    );
    const items = useMemo<DiscShowcaseItem[]>(
        () =>
            songs.map(song => {
                const id = mediaKey(song);
                const nas = stored[id] === 2 || nasKeys.has(id);
                return {
                    id,
                    title: song.title,
                    subtitle: song.artist,
                    artwork: song.artwork,
                    archiveState: nas || stored[id] ? 'archived' : 'streaming',
                    format: nas ? 'FLAC' : song.platform,
                };
            }),
        [songs, stored, nasKeys],
    );
    const initial = 4;
    const current = songs[Math.min(index ?? initial, songs.length - 1)];
    const fav = useIsFavorite(current ?? { id: '', platform: '' });
    const fail = () => showToast(t('home.disc.failed'), { type: 'error' });
    const play = (song: MusicItem) =>
        player.replaceQueueAndPlay(song, songs).catch(fail);
    if (!current) return null;
    return (
        <View>
            {songs.map(song => (
                <AssetStatus key={mediaKey(song)} song={song} update={update} />
            ))}
            <View
                style={{
                    flexDirection: 'row',
                    alignItems: 'center',
                    justifyContent: 'flex-end',
                    paddingHorizontal: layout.screenGutter,
                    gap: space.sm,
                }}
            >
                <Pressable
                    disabled={refreshing}
                    onPress={onRefresh}
                    style={{ marginRight: 'auto' }}
                >
                    <Text
                        allowFontScaling={false}
                        style={[
                            typography.editorialIndex,
                            { color: colors.onSurface },
                        ]}
                    >
                        {refreshing ? '…' : '↻  ' + t('home.disc.refresh')}
                    </Text>
                </Pressable>
                {(['wave', 'shelf'] as const).map(v => (
                    <Pressable
                        key={v}
                        onPress={() => setMode(v)}
                        style={{
                            backgroundColor:
                                mode === v
                                    ? colors.onSurface
                                    : colors.surfaceContainer,
                            paddingHorizontal: space.md,
                            paddingVertical: space.sm,
                            borderRadius: space.sm,
                        }}
                    >
                        <Text
                            allowFontScaling={false}
                            style={[
                                typography.subtitle,
                                {
                                    color:
                                        mode === v
                                            ? colors.archiveCanvas
                                            : colors.onSurface,
                                },
                            ]}
                        >
                            {v === 'wave' ? 'Wave' : 'Shelf'}
                        </Text>
                    </Pressable>
                ))}
            </View>
            <DiscShowcaseStage
                onHaptic={triggerHaptic}
                onMeasureOrigin={rect => (selectedRect.current = rect)}
                items={items}
                mode={mode}
                width={width}
                height={width * 0.79}
                initialIndex={index ?? initial}
                onActiveIndexChange={setIndex}
                onSelectItem={item => {
                    const song = songs.find(x => mediaKey(x) === item.id);
                    if (song) {
                        player
                            .replaceQueueAndPlay(song, songs)
                            .then(() => {
                                if (selectedRect.current)
                                    setDiscHeroOrigin({
                                        ...selectedRect.current,
                                        source: mode,
                                    });
                                navigation.navigate('MusicDetail');
                            })
                            .catch(fail);
                    }
                }}
            />
            <View
                style={{
                    flexDirection: 'row',
                    alignItems: 'center',
                    paddingHorizontal: layout.screenGutter,
                    gap: space.md,
                }}
            >
                <Pressable
                    onPress={() => play(current)}
                    style={{
                        backgroundColor: colors.onSurface,
                        borderRadius: space.xl,
                        paddingVertical: space.sm,
                        paddingHorizontal: space.xl,
                    }}
                >
                    <Text
                        allowFontScaling={false}
                        style={[
                            typography.subtitle,
                            { color: colors.archiveCanvas },
                        ]}
                    >
                        ▶ {t('home.disc.play')}
                    </Text>
                </Pressable>
                <Pressable
                    accessibilityLabel={t('home.a11y.favorite')}
                    hitSlop={space.sm}
                    onPress={() => playlist.toggleFavorite(current).catch(fail)}
                >
                    <Icon
                        name={fav ? 'heart-filled' : 'heart'}
                        color={fav ? 'danger' : 'text'}
                        size="md"
                    />
                </Pressable>
            </View>
        </View>
    );
}
export { ListenNowHeroCard };
