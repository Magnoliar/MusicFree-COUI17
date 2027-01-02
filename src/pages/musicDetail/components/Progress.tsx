/**
 * 局部放大播放页 48dp 高精度点阵声波进度条
 *
 * 性能与交互纪律：
 * - 独立订阅 useProgress()，彻底隔离 500ms 进度刷新，零整页重渲染
 * - 点阵柱状条由双层静态柱群 + Reanimated UI 线程裁切宽度与游标指针驱动，120Hz 跟手拖拽零重绘风暴
 * - 拖拽时仅更新本地预览秒数，松手瞬间单次提交 player.seekTo()
 * - 进度条正下方居中轻嵌可点击的真实音质 / 路线徽标（如 FLAC | NAS、320K）
 */
import { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
    Pressable,
    StyleSheet,
    View,
    type LayoutChangeEvent,
} from 'react-native';
import {
    GestureDetector,
    useExclusiveGestures,
    usePanGesture,
    useTapGesture,
} from 'react-native-gesture-handler';
import Animated, {
    useAnimatedStyle,
    useSharedValue,
    withSpring,
} from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';

import { Text } from '@/components/ui/Text';
import { player, useProgress } from '@/core/player';
import { radius, space, useColors } from '@/design';
import { useT } from '@/i18n';
import { triggerHaptic } from '@/infra/haptics';
import { colord } from '@/utils/color';
import { formatDuration } from '@/utils/time';

const SEEK_SETTLE_MS = 1200;
/** 点阵柱列数：48 根均匀排布在手机宽度内，视觉节奏精密且静态零分配 */
const DOT_BAR_COUNT = 48;
/** 点阵触控热区标准高度（dp） */
export const PROGRESS_SCRUB_HIT_HEIGHT = 48;

const SCRUB_SPRING = {
    damping: 20,
    stiffness: 260,
};

export interface ProgressProps {
    /** 当前曲稳定种子（用于生成确定性有机声波包络，缺省用默认曲线） */
    trackSeed?: string;
    /** 居中嵌入在进度条正下方的真实音质 / 路线微标文案（例如 FLAC | NAS） */
    qualityBadgeLabel?: string;
    /** 点击居中音质 / 路线微标的回调 */
    onQualityBadgePress?: () => void;
    /** 横屏分栏紧凑态：略微收拢高度以贴合 NowPlayingPanes 定高槽位 */
    compact?: boolean;
}

/** 为每首歌生成确定性、有呼吸感的 48 柱点阵高度归一化数组 [0.22..1.0] */
function buildDotMatrixEnvelope(seed: string): readonly number[] {
    let hash = 17;
    for (let i = 0; i < seed.length; i++) {
        hash = (hash * 37 + seed.charCodeAt(i)) % 1000003;
    }
    const phaseA = (hash % 628) / 100;
    const phaseB = (Math.floor(hash / 7) % 628) / 100 + 1.3;
    const bars: number[] = [];
    for (let i = 0; i < DOT_BAR_COUNT; i++) {
        const t = i / (DOT_BAR_COUNT - 1);
        // 两端柔和收拢、中段起伏自然的多频谐波，避免死板锯齿或全等矩形
        const arch = 0.62 + 0.38 * Math.sin(t * Math.PI);
        const wave =
            0.5 +
            0.26 * Math.sin(i * 0.65 + phaseA) +
            0.18 * Math.cos(i * 1.45 + phaseB) +
            0.06 * Math.sin(i * 2.9 + phaseA * 0.7);
        bars.push(Math.max(0.22, Math.min(1, wave * arch)));
    }
    return bars;
}

/** 静态 48 柱点阵层（供底层未播与上层已播裁切复用，零重渲染） */
const DotMatrixBars = memo(function DotMatrixBarsBase({
    bars,
    color,
    maxBarHeight,
    width,
}: {
    bars: readonly number[];
    color: string;
    maxBarHeight: number;
    width: number;
}) {
    return (
        <View pointerEvents="none" style={[styles.barsRow, { width }]}>
            {bars.map((amp, idx) => (
                <View
                    key={idx}
                    style={[
                        styles.dotBar,
                        {
                            height: Math.max(4, Math.round(amp * maxBarHeight)),
                            backgroundColor: color,
                        },
                    ]}
                />
            ))}
        </View>
    );
});

/** 播放页 48dp 点阵声波进度条 + 居中嵌入音质微标 */
export const Progress = memo(function ProgressBase({
    trackSeed = 'default',
    qualityBadgeLabel,
    onQualityBadgePress,
    compact = false,
}: ProgressProps) {
    const colors = useColors();
    const t = useT();
    const { position, duration, buffered } = useProgress();
    const [optimistic, setOptimistic] = useState<number | null>(null);
    const [preview, setPreview] = useState<number | null>(null);
    const [trackWidth, setTrackWidth] = useState(0);

    const settleTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
    const lastPreviewSecRef = useRef<number>(-1);
    const lastHapticStepRef = useRef<number>(-1);

    useEffect(() => {
        if (optimistic != null && Math.abs(position - optimistic) < 1) {
            setOptimistic(null);
        }
    }, [position, optimistic]);

    useEffect(
        () => () => {
            if (settleTimer.current) {
                clearTimeout(settleTimer.current);
            }
        },
        [],
    );

    const safeMax = duration > 0 && Number.isFinite(duration) ? duration : 0;
    const value = optimistic ?? position;
    const externalRatio =
        safeMax > 0 ? Math.min(1, Math.max(0, value / safeMax)) : 0;
    const bufferedRatio =
        safeMax > 0 ? Math.min(1, Math.max(0, buffered / safeMax)) : 0;

    const widthShared = useSharedValue(0);
    const ratioShared = useSharedValue(externalRatio);
    const externalRatioShared = useSharedValue(externalRatio);
    const safeMaxShared = useSharedValue(safeMax);
    const isDraggingShared = useSharedValue(false);
    const draggingShared = useSharedValue(0);

    useEffect(() => {
        safeMaxShared.value = safeMax;
        externalRatioShared.value = externalRatio;
        if (!isDraggingShared.value) {
            ratioShared.value = externalRatio;
        }
    }, [
        safeMax,
        externalRatio,
        safeMaxShared,
        externalRatioShared,
        ratioShared,
        isDraggingShared,
    ]);

    const handlePreviewRatio = useCallback(
        (ratio: number) => {
            if (safeMax <= 0) {
                return;
            }
            const nextSec = ratio * safeMax;
            const roundedSec = Math.floor(nextSec);
            if (roundedSec !== lastPreviewSecRef.current) {
                lastPreviewSecRef.current = roundedSec;
                setPreview(nextSec);
            }
            const step = Math.floor(ratio * 20);
            if (step !== lastHapticStepRef.current) {
                lastHapticStepRef.current = step;
                triggerHaptic('tick');
            }
        },
        [safeMax],
    );

    const commitSeekRatio = useCallback(
        (ratio: number) => {
            lastPreviewSecRef.current = -1;
            lastHapticStepRef.current = -1;
            setPreview(null);
            if (safeMax <= 0) {
                return;
            }
            const targetSec = Math.min(safeMax, Math.max(0, ratio * safeMax));
            setOptimistic(targetSec);
            triggerHaptic('click');
            if (settleTimer.current) {
                clearTimeout(settleTimer.current);
            }
            settleTimer.current = setTimeout(() => {
                settleTimer.current = null;
                setOptimistic(null);
            }, SEEK_SETTLE_MS);
            player.seekTo(targetSec).catch(() => setOptimistic(null));
        },
        [safeMax],
    );

    const cancelScrubPreview = useCallback(() => {
        lastPreviewSecRef.current = -1;
        lastHapticStepRef.current = -1;
        setPreview(null);
    }, []);

    const panGesture = usePanGesture(
        useMemo<NonNullable<Parameters<typeof usePanGesture>[0]>>(
            () => ({
                minDistance: 8,
                onActivate: e => {
                    'worklet';
                    if (safeMaxShared.value <= 0) {
                        return;
                    }
                    isDraggingShared.value = true;
                    draggingShared.value = withSpring(1, SCRUB_SPRING);
                    const w = widthShared.value;
                    if (w > 0) {
                        const next = Math.min(1, Math.max(0, e.x / w));
                        ratioShared.value = next;
                        scheduleOnRN(handlePreviewRatio, next);
                    }
                },
                onUpdate: e => {
                    'worklet';
                    if (!isDraggingShared.value || safeMaxShared.value <= 0) {
                        return;
                    }
                    const w = widthShared.value;
                    if (w > 0) {
                        const next = Math.min(1, Math.max(0, e.x / w));
                        ratioShared.value = next;
                        scheduleOnRN(handlePreviewRatio, next);
                    }
                },
                onDeactivate: e => {
                    'worklet';
                    const wasDragging = isDraggingShared.value;
                    isDraggingShared.value = false;
                    draggingShared.value = withSpring(0, SCRUB_SPRING);
                    if (!wasDragging || safeMaxShared.value <= 0) {
                        ratioShared.value = externalRatioShared.value;
                        return;
                    }
                    if (e.canceled) {
                        ratioShared.value = externalRatioShared.value;
                        scheduleOnRN(cancelScrubPreview);
                        return;
                    }
                    scheduleOnRN(commitSeekRatio, ratioShared.value);
                },
                onFinalize: e => {
                    'worklet';
                    if (e.canceled && isDraggingShared.value) {
                        isDraggingShared.value = false;
                        ratioShared.value = externalRatioShared.value;
                        scheduleOnRN(cancelScrubPreview);
                    }
                },
            }),
            [
                cancelScrubPreview,
                commitSeekRatio,
                externalRatioShared,
                draggingShared,
                handlePreviewRatio,
                isDraggingShared,
                ratioShared,
                safeMaxShared,
                widthShared,
            ],
        ),
    );

    const tapGesture = useTapGesture(
        useMemo<NonNullable<Parameters<typeof useTapGesture>[0]>>(
            () => ({
                maxDistance: 8,
                onActivate: e => {
                    'worklet';
                    if (safeMaxShared.value <= 0 || widthShared.value <= 0) {
                        return;
                    }
                    const next = Math.min(
                        1,
                        Math.max(0, e.x / widthShared.value),
                    );
                    ratioShared.value = next;
                    scheduleOnRN(commitSeekRatio, next);
                },
            }),
            [commitSeekRatio, ratioShared, safeMaxShared, widthShared],
        ),
    );

    const scrubGesture = useExclusiveGestures(panGesture, tapGesture);

    const handleLayout = useCallback(
        (e: LayoutChangeEvent) => {
            const w = e.nativeEvent.layout.width;
            if (w > 0 && w !== trackWidth) {
                setTrackWidth(w);
                widthShared.value = w;
            }
        },
        [trackWidth, widthShared],
    );

    const bars = useMemo(() => buildDotMatrixEnvelope(trackSeed), [trackSeed]);
    const hitHeight = compact ? 34 : PROGRESS_SCRUB_HIT_HEIGHT;
    const maxBarHeight = compact ? 14 : 20;

    const inactiveBarColor = useMemo(
        () => colord(colors.coverText).alpha(0.2).toRgbString(),
        [colors.coverText],
    );
    const bufferedWashColor = useMemo(
        () => colord(colors.coverText).alpha(0.14).toRgbString(),
        [colors.coverText],
    );
    const activeBarColor = colors.coverText;

    const activeClipStyle = useAnimatedStyle(() => ({
        width: ratioShared.value * widthShared.value,
    }));

    const matrixScaleStyle = useAnimatedStyle(() => ({
        transform: [{ scaleY: 1 + draggingShared.value * 0.16 }],
    }));

    const needleStyle = useAnimatedStyle(() => {
        const w = widthShared.value;
        const x = Math.min(
            Math.max(0, ratioShared.value * w - 1.25),
            Math.max(0, w - 2.5),
        );
        return {
            transform: [
                { translateX: x },
                { scaleY: 1 + draggingShared.value * 0.28 },
            ],
        };
    });

    return (
        <View style={styles.root}>
            <GestureDetector gesture={scrubGesture}>
                <View
                    testID="macro-progress-scrubber"
                    onLayout={handleLayout}
                    accessible
                    accessibilityRole="adjustable"
                    accessibilityLabel={t('musicDetail.a11y.progress')}
                    accessibilityValue={{
                        min: 0,
                        max: Math.round(safeMax),
                        now: Math.round(preview ?? value),
                    }}
                    style={[styles.hitBox, { height: hitHeight }]}
                >
                    {trackWidth > 0 ? (
                        <Animated.View
                            pointerEvents="none"
                            style={[
                                styles.matrixContainer,
                                { height: maxBarHeight + 4 },
                                matrixScaleStyle,
                            ]}
                        >
                            {/* 缓冲微光底轨 */}
                            {bufferedRatio > 0 ? (
                                <View
                                    style={[
                                        styles.bufferedStrip,
                                        {
                                            width: `${bufferedRatio * 100}%`,
                                            backgroundColor: bufferedWashColor,
                                        },
                                    ]}
                                />
                            ) : null}

                            {/* 未播点阵底层 */}
                            <DotMatrixBars
                                bars={bars}
                                color={inactiveBarColor}
                                maxBarHeight={maxBarHeight}
                                width={trackWidth}
                            />

                            {/* 已播点阵 UI 线程裁切层 */}
                            <Animated.View
                                style={[styles.activeClip, activeClipStyle]}
                            >
                                <DotMatrixBars
                                    bars={bars}
                                    color={activeBarColor}
                                    maxBarHeight={maxBarHeight}
                                    width={trackWidth}
                                />
                            </Animated.View>

                            {/* 120Hz 精密游标指针 */}
                            <Animated.View
                                style={[
                                    styles.needle,
                                    {
                                        height: maxBarHeight + 4,
                                        backgroundColor: colors.coverAccent,
                                    },
                                    needleStyle,
                                ]}
                            />
                        </Animated.View>
                    ) : null}
                </View>
            </GestureDetector>

            <View style={styles.metaRow}>
                <Text size="xs" color="coverTextSecondary" style={styles.time}>
                    {formatDuration(preview ?? value)}
                </Text>

                {qualityBadgeLabel ? (
                    <Pressable
                        onPress={onQualityBadgePress}
                        disabled={!onQualityBadgePress}
                        hitSlop={10}
                        accessibilityRole="button"
                        accessibilityLabel={`音质与路线 ${qualityBadgeLabel}`}
                        style={styles.qualityBadge}
                    >
                        <Text
                            size="xs"
                            weight="medium"
                            color="coverTextSecondary"
                            numberOfLines={1}
                            style={styles.qualityBadgeText}
                        >
                            {qualityBadgeLabel}
                        </Text>
                    </Pressable>
                ) : (
                    <View />
                )}

                <Text size="xs" color="coverTextSecondary" style={styles.time}>
                    {formatDuration(duration)}
                </Text>
            </View>
        </View>
    );
});

const styles = StyleSheet.create({
    root: {
        width: '100%',
    },
    hitBox: {
        width: '100%',
        justifyContent: 'center',
        position: 'relative',
    },
    matrixContainer: {
        width: '100%',
        justifyContent: 'center',
        position: 'relative',
    },
    bufferedStrip: {
        position: 'absolute',
        left: 0,
        height: 2,
        borderRadius: 1,
    },
    barsRow: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
    },
    dotBar: {
        width: 2.5,
        borderRadius: 1.5,
    },
    activeClip: {
        position: 'absolute',
        left: 0,
        top: 0,
        bottom: 0,
        overflow: 'hidden',
        justifyContent: 'center',
    },
    needle: {
        position: 'absolute',
        left: 0,
        width: 2.5,
        borderRadius: 1.5,
    },
    metaRow: {
        marginTop: -space.xs,
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
    },
    time: {
        fontVariant: ['tabular-nums'],
        minWidth: 38,
    },
    qualityBadge: {
        paddingHorizontal: 9,
        paddingVertical: 2.5,
        borderRadius: radius.full,
        backgroundColor: 'rgba(255, 255, 255, 0.09)',
    },
    qualityBadgeText: {
        fontSize: 10.5,
        letterSpacing: 0.4,
    },
});
