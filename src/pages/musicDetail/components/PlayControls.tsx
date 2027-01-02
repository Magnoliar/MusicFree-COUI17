/**
 * 沉浸播放页五键拇指热区主控行
 *
 * 严格遵循单排经典五键排布：循环模式 | 上一首 | 实心大播放暂停键 | 下一首 | 播放队列
 * 兼顾 6.8 寸单手拇指舒适度与横屏分栏/平板横屏三档尺寸（regular / compact / dense）
 */
import { memo, useCallback } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import Animated from 'react-native-reanimated';

import { usePressAnimation } from '@/components/hooks/usePressAnimation';
import { Icon } from '@/components/ui/Icon';
import { IconButton } from '@/components/ui/IconButton';
import { Spinner } from '@/components/ui/Spinner';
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
    regular: PLAYER_PLAY_SIZE_REGULAR + 4,
    compact: PLAYER_PLAY_SIZE_COMPACT,
    dense: PLAYER_PLAY_SIZE_DENSE,
};
const PLAY_ICON_SIZE: Record<PlayControlsScale, number> = {
    regular: 28,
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
                    <Spinner size={PLAY_SPINNER_SIZE[scale]} color="#111111" />
                ) : (
                    <Icon
                        name={inPlayback ? 'pause' : 'play'}
                        size={PLAY_ICON_SIZE[scale]}
                        color="#111111"
                    />
                )}
            </Animated.View>
        </Pressable>
    );
}

/** 经典单排五键播放控制行：循环模式 | 上一首 | 播放暂停 | 下一首 | 播放队列 */
export const PlayControls = memo(function PlayControlsBase({
    scale = 'regular',
}: {
    scale?: PlayControlsScale;
    /** 兼容既有平板/旧调用点签名（五键版不再内置歌词切换键） */
    lyricActive?: boolean;
    onToggleLyric?: () => void;
}) {
    const t = useT();
    const state = usePlaybackState();
    const repeatMode = useRepeatMode();

    const inPlayback =
        state === PlaybackState.Playing ||
        state === PlaybackState.Buffering ||
        state === PlaybackState.Loading;
    const busy =
        state === PlaybackState.Buffering || state === PlaybackState.Loading;

    const handleRepeat = useCallback(() => {
        triggerHaptic('click');
        player.toggleRepeatMode().catch(() => {});
    }, []);

    const handlePrev = useCallback(() => {
        triggerHaptic('click');
        player.skipToPrevious().catch(() => {});
    }, []);

    const handleTogglePlay = useCallback(() => {
        triggerHaptic('click');
        if (inPlayback) {
            player.pause().catch(() => {});
        } else {
            player.play().catch(() => {});
        }
    }, [inPlayback]);

    const handleNext = useCallback(() => {
        triggerHaptic('click');
        player.skipToNext().catch(() => {});
    }, []);

    const handleQueue = useCallback(() => {
        triggerHaptic('click');
        showPlayQueuePanel();
    }, []);

    const sideIconSize = scale === 'dense' ? 'md' : 'lg';

    return (
        <View style={styles.row}>
            <IconButton
                icon={REPEAT_ICON[repeatMode]}
                size="md"
                tone={
                    repeatMode !== RepeatMode.Queue
                        ? 'coverAccent'
                        : 'coverTextSecondary'
                }
                accessibilityLabel={t(
                    `media.repeatMode.${REPEAT_KEY[repeatMode]}`,
                )}
                onPress={handleRepeat}
            />
            <IconButton
                icon="skip-back"
                size={sideIconSize}
                tone="coverText"
                accessibilityLabel={t('musicDetail.a11y.previous')}
                onPress={handlePrev}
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
                onPress={handleTogglePlay}
            />
            <IconButton
                icon="skip-forward"
                size={sideIconSize}
                tone="coverText"
                accessibilityLabel={t('musicDetail.a11y.next')}
                onPress={handleNext}
            />
            <IconButton
                icon="list-music"
                size="md"
                tone="coverTextSecondary"
                accessibilityLabel={t('musicDetail.a11y.queue')}
                onPress={handleQueue}
            />
        </View>
    );
});

const styles = StyleSheet.create({
    row: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        paddingHorizontal: 4,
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
    playWhiteSurface: {
        backgroundColor: '#FFFFFF',
    },
});
