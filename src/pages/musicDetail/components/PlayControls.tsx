/**
 * 沉浸播放页主传输与极简四槽微工具（COUI 17 旗舰重构版）
 * 主控区采用大气三键排布（上一首 | 70dp 实心大播放键 | 下一首）
 * 下方收拢四槽高频微工具（歌词 / 相似电台 / 循环模式 / 播放队列），彻底消除旧版 6 键拥挤
 */
import { memo, useCallback, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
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
import { pressScale } from '@/design';
import { useT } from '@/i18n';
import { triggerHaptic } from '@/infra/haptics';
import { couiDarkColors } from '@/theme/coui17/colors';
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
                    styles.playWhiteSurface,
                    animatedStyle,
                ]}
            >
                {busy ? (
                    <Spinner
                        size={PLAY_SPINNER_SIZE[scale]}
                        color={couiDarkColors.archiveCanvas}
                    />
                ) : (
                    <Icon
                        name={inPlayback ? 'pause' : 'play'}
                        size={PLAY_ICON_SIZE[scale]}
                        color={couiDarkColors.archiveCanvas}
                    />
                )}
            </Animated.View>
        </Pressable>
    );
}

/** 沉浸播放页三键大主控 + 纯净无文字四槽微工具 */
export const PlayControls = memo(function PlayControlsBase({
    scale = 'regular',
    lyricActive = false,
    onToggleLyric,
}: {
    scale?: PlayControlsScale;
    lyricActive?: boolean;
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
                <View
                    style={[
                        styles.playWhiteSurface,
                        circle(PLAY_SIZE[scale] * 0.8),
                        styles.skip,
                    ]}
                >
                    <IconButton
                        icon="skip-back"
                        size="md"
                        tone={couiDarkColors.archiveCanvas}
                        accessibilityLabel={t('musicDetail.a11y.previous')}
                        onPress={() => {
                            triggerHaptic('click');
                            return player.skipToPrevious().catch(() => {});
                        }}
                    />
                </View>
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
                <View
                    style={[
                        styles.playWhiteSurface,
                        circle(PLAY_SIZE[scale] * 0.8),
                        styles.skip,
                    ]}
                >
                    <IconButton
                        icon="skip-forward"
                        size="md"
                        tone={couiDarkColors.archiveCanvas}
                        accessibilityLabel={t('musicDetail.a11y.next')}
                        onPress={() => {
                            triggerHaptic('click');
                            return player.skipToNext().catch(() => {});
                        }}
                    />
                </View>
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
                            size="md"
                            color={
                                lyricActive ? 'coverText' : 'coverTextSecondary'
                            }
                        />
                    </Pressable>
                    <Pressable
                        onPress={handleSimilarRadio}
                        disabled={loadingSimilar}
                        style={styles.microBtn}
                        accessibilityLabel="听相似歌曲电台"
                    >
                        <Icon
                            name={loadingSimilar ? 'refresh-cw' : 'audio-lines'}
                            size="md"
                            color={
                                loadingSimilar
                                    ? 'coverText'
                                    : 'coverTextSecondary'
                            }
                        />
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
                            size="md"
                            color={
                                repeatMode !== RepeatMode.Queue
                                    ? 'coverText'
                                    : 'coverTextSecondary'
                            }
                        />
                    </Pressable>
                    <Pressable
                        onPress={() => showPlayQueuePanel()}
                        style={styles.microBtn}
                        accessibilityLabel={t('musicDetail.a11y.queue')}
                    >
                        <Icon
                            name="list-music"
                            size="md"
                            color="coverTextSecondary"
                        />
                    </Pressable>
                </View>
            )}
        </View>
    );
});

const styles = StyleSheet.create({
    wrap: {
        gap: 12,
    },
    mainRow: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        gap: PLAY_SIZE.compact * 0.45,
        paddingHorizontal: 12,
    },
    play: {
        justifyContent: 'center',
        alignItems: 'center',
        elevation: 8,
        shadowColor: '#000000',
        shadowOffset: { width: 0, height: 6 },
        shadowOpacity: 0.28,
        shadowRadius: 16,
    },
    skip: { alignItems: 'center', justifyContent: 'center' },
    playWhiteSurface: {
        backgroundColor: couiDarkColors.onSurface,
    },
    microRow: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-around',
        paddingTop: 2,
    },
    microBtn: {
        width: 48,
        height: 40,
        alignItems: 'center',
        justifyContent: 'center',
    },
});
