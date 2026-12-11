/**
 * 沉浸播放页可切换拟物视觉舞台：
 * - cassette：WALKMAN '26 / Rewind Echo 透明磁带仓，双轮随进度动态粗细变化与旋转
 * - vinyl：李志FM / MD 黑胶唱盘，旋转黑胶纹 + 平滑摆入金属唱臂
 */
import { LinearGradient } from 'expo-linear-gradient';
import { useEffect } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Animated, {
    cancelAnimation,
    Easing,
    useAnimatedStyle,
    useSharedValue,
    withRepeat,
    withSpring,
    withTiming,
} from 'react-native-reanimated';
import Svg, { Circle, G, Line } from 'react-native-svg';

import { MediaCover } from '@/components/ui/MediaCover';
import { PlaybackState, usePlaybackState, useProgress } from '@/core/player';
import { formatDuration } from '@/utils/time';

export type TactileVisualMode = 'cover' | 'cassette' | 'vinyl';

function CassetteSpool({ tapeRadius }: { tapeRadius: number }) {
    return (
        <Svg width={86} height={86} viewBox="0 0 86 86">
            <Circle
                cx={43}
                cy={43}
                r={tapeRadius}
                fill="#2B241E"
                opacity={0.92}
            />
            <Circle
                cx={43}
                cy={43}
                r={Math.max(17, tapeRadius - 4)}
                stroke="rgba(255,255,255,0.12)"
                strokeWidth={0.8}
                fill="none"
            />
            <Circle
                cx={43}
                cy={43}
                r={15}
                fill="#111318"
                stroke="rgba(255,255,255,0.72)"
                strokeWidth={1.5}
            />
            <Circle cx={43} cy={43} r={4.5} fill="#E5E7EB" />
            <G
                stroke="rgba(255,255,255,0.85)"
                strokeWidth={1.8}
                strokeLinecap="round"
            >
                <Line x1={43} y1={30} x2={43} y2={35} />
                <Line x1={43} y1={51} x2={43} y2={56} />
                <Line x1={31.7} y1={36.5} x2={36.1} y2={39} />
                <Line x1={49.9} y1={47} x2={54.3} y2={49.5} />
                <Line x1={54.3} y1={36.5} x2={49.9} y2={39} />
                <Line x1={36.1} y1={47} x2={31.7} y2={49.5} />
            </G>
        </Svg>
    );
}

/** 磁带仓 / 黑胶唱盘实体舞台 */
export function TactileDeckStage({
    mode,
    artwork,
    title,
    size,
}: {
    mode: 'cassette' | 'vinyl';
    artwork?: string;
    title: string;
    size: number;
}) {
    const state = usePlaybackState();
    const { position, duration } = useProgress();
    const isPlaying = state === PlaybackState.Playing;

    const spin = useSharedValue(0);
    const armAngle = useSharedValue(isPlaying ? 0 : -24);

    useEffect(() => {
        if (isPlaying) {
            spin.value = withRepeat(
                withTiming(360, {
                    duration: mode === 'vinyl' ? 12000 : 4200,
                    easing: Easing.linear,
                }),
                -1,
                false,
            );
            armAngle.value = withSpring(0, { damping: 18, stiffness: 160 });
        } else {
            cancelAnimation(spin);
            armAngle.value = withSpring(-24, { damping: 18, stiffness: 160 });
        }
        return () => cancelAnimation(spin);
    }, [armAngle, isPlaying, mode, spin]);

    const spinStyle = useAnimatedStyle(() => ({
        transform: [{ rotate: `${spin.value}deg` }],
    }));

    const armStyle = useAnimatedStyle(() => ({
        transform: [{ rotate: `${armAngle.value}deg` }],
    }));

    const ratio =
        duration > 0 ? Math.min(1, Math.max(0, position / duration)) : 0.2;
    const leftTapeR = Math.round(38 - ratio * 18);
    const rightTapeR = Math.round(20 + ratio * 18);

    if (mode === 'vinyl') {
        const discSize = Math.max(200, size);
        const labelSize = Math.round(discSize * 0.44);
        return (
            <View
                style={[
                    styles.vinylStage,
                    { width: discSize, height: discSize },
                ]}
            >
                <Animated.View
                    style={[
                        styles.vinylDisc,
                        {
                            width: discSize,
                            height: discSize,
                            borderRadius: discSize / 2,
                        },
                        spinStyle,
                    ]}
                >
                    <View
                        style={[
                            styles.grooveOuter,
                            {
                                width: discSize * 0.86,
                                height: discSize * 0.86,
                                borderRadius: discSize * 0.43,
                            },
                        ]}
                    />
                    <View
                        style={[
                            styles.grooveInner,
                            {
                                width: discSize * 0.68,
                                height: discSize * 0.68,
                                borderRadius: discSize * 0.34,
                            },
                        ]}
                    />
                    <View
                        style={[
                            styles.vinylCenterArt,
                            {
                                width: labelSize,
                                height: labelSize,
                                borderRadius: labelSize / 2,
                            },
                        ]}
                    >
                        <MediaCover
                            source={artwork}
                            fallbackIcon="disc-3"
                            size={labelSize}
                            radius={labelSize / 2}
                        />
                        <View style={styles.spindle} />
                    </View>
                </Animated.View>

                <Animated.View style={[styles.tonearmPivot, armStyle]}>
                    <View style={styles.tonearmBase} />
                    <View style={styles.tonearmRod} />
                    <View style={styles.tonearmHead} />
                </Animated.View>
            </View>
        );
    }

    const deckW = Math.max(260, size);
    const deckH = Math.round(deckW * 0.72);

    return (
        <LinearGradient
            colors={['#23262E', '#111318']}
            style={[styles.cassetteShell, { width: deckW, height: deckH }]}
        >
            <View style={styles.stickerHeader}>
                <MediaCover
                    source={artwork}
                    fallbackIcon="disc-3"
                    size={42}
                    radius={8}
                />
                <View style={styles.stickerMeta}>
                    <Text numberOfLines={1} style={styles.stickerTitle}>
                        {title}
                    </Text>
                    <Text style={styles.stickerLed}>
                        {`${formatDuration(position)} / ${formatDuration(
                            duration,
                        )}`}
                    </Text>
                </View>
            </View>

            <View style={styles.acrylicWindow}>
                <Animated.View style={spinStyle}>
                    <CassetteSpool tapeRadius={leftTapeR} />
                </Animated.View>
                <Animated.View style={spinStyle}>
                    <CassetteSpool tapeRadius={rightTapeR} />
                </Animated.View>
            </View>

            <View style={styles.deckBottom}>
                <View style={styles.deckScrew} />
                <Text style={styles.deckModel}>TYPE IV METAL</Text>
                <View style={styles.deckScrew} />
            </View>
        </LinearGradient>
    );
}

const styles = StyleSheet.create({
    cassetteShell: {
        borderRadius: 24,
        padding: 16,
        justifyContent: 'space-between',
        borderWidth: 1,
        borderColor: 'rgba(255,255,255,0.14)',
    },
    stickerHeader: {
        flexDirection: 'row',
        alignItems: 'center',
        backgroundColor: 'rgba(255,255,255,0.07)',
        borderRadius: 12,
        padding: 8,
        gap: 10,
    },
    stickerMeta: {
        flex: 1,
        minWidth: 0,
        gap: 3,
    },
    stickerTitle: {
        color: '#F3F4F6',
        fontSize: 14,
        fontWeight: '700',
    },
    stickerLed: {
        color: '#F59E0B',
        fontSize: 11.5,
        fontWeight: '600',
        fontVariant: ['tabular-nums'],
        letterSpacing: 0.6,
    },
    acrylicWindow: {
        flex: 1,
        marginVertical: 10,
        borderRadius: 16,
        backgroundColor: 'rgba(5, 7, 10, 0.78)',
        borderWidth: 0.8,
        borderColor: 'rgba(255,255,255,0.12)',
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-evenly',
        paddingHorizontal: 10,
    },
    deckBottom: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        paddingHorizontal: 4,
    },
    deckScrew: {
        width: 6,
        height: 6,
        borderRadius: 3,
        backgroundColor: 'rgba(255,255,255,0.25)',
    },
    deckModel: {
        color: 'rgba(255,255,255,0.48)',
        fontSize: 10,
        fontWeight: '700',
        letterSpacing: 1.5,
    },
    vinylStage: {
        alignItems: 'center',
        justifyContent: 'center',
        position: 'relative',
    },
    vinylDisc: {
        backgroundColor: '#121418',
        alignItems: 'center',
        justifyContent: 'center',
        borderWidth: 1,
        borderColor: 'rgba(255,255,255,0.14)',
    },
    grooveOuter: {
        position: 'absolute',
        borderWidth: 0.8,
        borderColor: 'rgba(255,255,255,0.10)',
    },
    grooveInner: {
        position: 'absolute',
        borderWidth: 0.8,
        borderColor: 'rgba(255,255,255,0.14)',
    },
    vinylCenterArt: {
        overflow: 'hidden',
        alignItems: 'center',
        justifyContent: 'center',
        borderWidth: 2,
        borderColor: 'rgba(255,255,255,0.22)',
    },
    spindle: {
        position: 'absolute',
        width: 10,
        height: 10,
        borderRadius: 5,
        backgroundColor: '#0A0C10',
        borderWidth: 1,
        borderColor: 'rgba(255,255,255,0.5)',
    },
    tonearmPivot: {
        position: 'absolute',
        top: 6,
        right: 12,
        width: 32,
        height: 112,
        alignItems: 'center',
    },
    tonearmBase: {
        width: 24,
        height: 24,
        borderRadius: 12,
        backgroundColor: '#9CA3AF',
        borderWidth: 3,
        borderColor: '#374151',
    },
    tonearmRod: {
        width: 4,
        height: 70,
        backgroundColor: '#D1D5DB',
        borderRadius: 2,
    },
    tonearmHead: {
        width: 10,
        height: 16,
        borderRadius: 3,
        backgroundColor: '#4B5563',
    },
});
