/**
 * 沉浸播放页主传输与极简四槽微工具（COUI 17 旗舰重构版）
 * 主控区采用大气三键排布（上一首 | 70dp 实心大播放键 | 下一首）
 * 下方收拢四槽高频微工具（歌词 / 相似电台 / 循环模式 / 播放队列），彻底消除旧版 6 键拥挤
 */
import { memo, useCallback, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import Animated from 'react-native-reanimated';

import { usePressAnimation } from '@/components/hooks/usePressAnimation';
import { showToast } from '@/components/overlay';
import { Icon } from '@/components/ui/Icon';
import { IconButton } from '@/components/ui/IconButton';
import { Spinner } from '@/components/ui/Spinner';
import {
    fetchSimilarRecommendations,
    toPlayableMusicItem,
} from '@/core/nasRecommendClient';
import {
    PlaybackState,
    RepeatMode,
    player,
    usePlaybackState,
    useRepeatMode,
} from '@/core/player';
import { pressScale, useColors } from '@/design';
import { useT } from '@/i18n';
import { showPlayQueuePanel } from '@/widgets/overlays/PlayQueuePanel';

import {
    PLAYER_PLAY_SIZE_COMPACT,
    PLAYER_PLAY_SIZE_DENSE,
    PLAYER_PLAY_SIZE_REGULAR,
} from '../lib/layout';

import type { IconName } from '@/components/ui/icons.generated';
import type { ViewStyle } from 'react-native';

const REPEAT_ICON: Record<RepeatMode, IconName> = {
    [RepeatMode.Queue]: 'repeat',
    [RepeatMode.Single]: 'repeat-1',
    [RepeatMode.Shuffle]: 'shuffle',
};
const REPEAT_KEY: Record<RepeatMode, 'queue' | 'loop' | 'shuffle'> = {
    [RepeatMode.Queue]: 'queue',
    [RepeatMode.Single]: 'loop',
    [RepeatMode.Shuffle]: 'shuffle',
};

export type PlayControlsScale = 'regular' | 'compact' | 'dense';

const PLAY_SIZE: Record<PlayControlsScale, number> = {
    regular: PLAYER_PLAY_SIZE_REGULAR + 6,
    compact: PLAYER_PLAY_SIZE_COMPACT,
    dense: PLAYER_PLAY_SIZE_DENSE,
};
const PLAY_ICON_SIZE: Record<PlayControlsScale, number> = {
    regular: 30,
    compact: 24,
    dense: 20,
};
const PLAY_SPINNER_SIZE: Record<PlayControlsScale, 'md' | 'lg'> = {
    regular: 'lg',
    compact: 'lg',
    dense: 'md',
};
const PLAY_SHAPE: Record<PlayControlsScale, ViewStyle> = {
    regular: circle(PLAY_SIZE.regular),
    compact: circle(PLAY_SIZE.compact),
    dense: circle(PLAY_SIZE.dense),
};

function circle(size: number): ViewStyle {
    return { width: size, height: size, borderRadius: size / 2 };
}

function PlayButton({
    inPlayback,
    busy,
    label,
    scale,
    onPress,
}: {
    inPlayback: boolean;
    busy: boolean;
    label: string;
    scale: PlayControlsScale;
    onPress: () => void;
}) {
    const colors = useColors();
    const { animatedStyle, onPressIn, onPressOut } = usePressAnimation(
        pressScale.subtle,
    );
    return (
        <Pressable
            onPress={onPress}
            onPressIn={onPressIn}
            onPressOut={onPressOut}
            accessibilityRole="button"
            accessibilityLabel={label}
            accessibilityState={{ busy }}
        >
            <Animated.View
                style={[
                    styles.play,
                    PLAY_SHAPE[scale],
                    {
                        backgroundColor: colors.coverAccentStrong,
                        shadowColor: colors.coverAccentStrong,
                    },
                    animatedStyle,
                ]}
            >
                {busy ? (
                    <Spinner
                        size={PLAY_SPINNER_SIZE[scale]}
                        color="onCoverAccentStrong"
                    />
                ) : (
                    <Icon
                        name={inPlayback ? 'pause' : 'play'}
                        size={PLAY_ICON_SIZE[scale]}
                        color="onCoverAccentStrong"
                    />
                )}
            </Animated.View>
        </Pressable>
    );
}

/** 沉浸播放页三键大主控 + 极简四槽微工具 */
export const PlayControls = memo(function PlayControlsBase({
    scale = 'regular',
    onToggleLyric,
}: {
    scale?: PlayControlsScale;
    onToggleLyric?: () => void;
}) {
    const t = useT();
    const state = usePlaybackState();
    const repeatMode = useRepeatMode();
    const [loadingSimilar, setLoadingSimilar] = useState(false);

    const inPlayback =
        state === PlaybackState.Playing ||
        state === PlaybackState.Buffering ||
        state === PlaybackState.Loading;
    const busy =
        state === PlaybackState.Buffering || state === PlaybackState.Loading;

    const handleSimilarRadio = useCallback(async () => {
        const cur = player.getCurrentMusic();
        if (!cur || loadingSimilar) {
            return;
        }
        setLoadingSimilar(true);
        try {
            const res = await fetchSimilarRecommendations({
                title: cur.title,
                artist: cur.artist ?? '',
                album: cur.album ?? '',
                limit: 20,
            });
            const tracks = res.tracks.map(toPlayableMusicItem);
            if (tracks.length === 0) {
                showToast('暂未找到匹配相似曲目', { type: 'warning' });
                return;
            }
            await player.enqueueNext(tracks);
            await player.skipToNext();
            showToast(`已切入 ${tracks.length} 首相似电台`, {
                type: 'success',
            });
        } catch (err) {
            showToast(err instanceof Error ? err.message : '获取相似歌曲失败', {
                type: 'error',
            });
        } finally {
            setLoadingSimilar(false);
        }
    }, [loadingSimilar]);

    return (
        <View style={styles.wrap}>
            <View style={styles.mainRow}>
                <IconButton
                    icon="skip-back"
                    size="lg"
                    tone="coverText"
                    accessibilityLabel={t('musicDetail.a11y.previous')}
                    onPress={() => player.skipToPrevious().catch(() => {})}
                />
                <PlayButton
                    inPlayback={inPlayback}
                    busy={busy}
                    scale={scale}
                    label={
                        inPlayback
                            ? t('musicDetail.a11y.pause')
                            : t('musicDetail.a11y.play')
                    }
                    onPress={() => {
                        if (inPlayback) {
                            player.pause().catch(() => {});
                        } else {
                            player.play().catch(() => {});
                        }
                    }}
                />
                <IconButton
                    icon="skip-forward"
                    size="lg"
                    tone="coverText"
                    accessibilityLabel={t('musicDetail.a11y.next')}
                    onPress={() => player.skipToNext().catch(() => {})}
                />
            </View>

            {scale === 'dense' ? null : (
                <View style={styles.microRow}>
                    <Pressable
                        onPress={onToggleLyric}
                        style={styles.microBtn}
                        accessibilityLabel="切换歌词视图"
                    >
                        <Icon
                            name="captions"
                            size="sm"
                            color="coverTextSecondary"
                        />
                        <Text style={styles.microLabel}>歌词</Text>
                    </Pressable>
                    <Pressable
                        onPress={handleSimilarRadio}
                        disabled={loadingSimilar}
                        style={styles.microBtn}
                        accessibilityLabel="听相似歌曲电台"
                    >
                        <Icon
                            name={loadingSimilar ? 'refresh-cw' : 'audio-lines'}
                            size="sm"
                            color="coverTextSecondary"
                        />
                        <Text style={styles.microLabel}>相似电台</Text>
                    </Pressable>
                    <Pressable
                        onPress={() =>
                            player.toggleRepeatMode().catch(() => {})
                        }
                        style={styles.microBtn}
                        accessibilityLabel={t(
                            `media.repeatMode.${REPEAT_KEY[repeatMode]}`,
                        )}
                    >
                        <Icon
                            name={REPEAT_ICON[repeatMode]}
                            size="sm"
                            color="coverTextSecondary"
                        />
                        <Text style={styles.microLabel}>
                            {repeatMode === RepeatMode.Single
                                ? '单曲'
                                : repeatMode === RepeatMode.Shuffle
                                ? '随机'
                                : '循环'}
                        </Text>
                    </Pressable>
                    <Pressable
                        onPress={() => showPlayQueuePanel()}
                        style={styles.microBtn}
                        accessibilityLabel={t('musicDetail.a11y.queue')}
                    >
                        <Icon
                            name="list-music"
                            size="sm"
                            color="coverTextSecondary"
                        />
                        <Text style={styles.microLabel}>队列</Text>
                    </Pressable>
                </View>
            )}
        </View>
    );
});

const styles = StyleSheet.create({
    wrap: {
        gap: 14,
    },
    mainRow: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-evenly',
        paddingHorizontal: 12,
    },
    play: {
        justifyContent: 'center',
        alignItems: 'center',
        elevation: 8,
        shadowOffset: { width: 0, height: 6 },
        shadowOpacity: 0.45,
        shadowRadius: 16,
    },
    microRow: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-around',
        paddingTop: 2,
    },
    microBtn: {
        minWidth: 58,
        height: 40,
        alignItems: 'center',
        justifyContent: 'center',
        gap: 3,
    },
    microLabel: {
        fontSize: 10.5,
        color: 'rgba(255, 255, 255, 0.72)',
        fontWeight: '500',
    },
});
