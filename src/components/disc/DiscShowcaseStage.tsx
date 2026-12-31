import { LinearGradient } from 'expo-linear-gradient';
import { memo, useCallback, useEffect, useState, useRef } from 'react';
import {
    Pressable,
    StyleSheet,
    Text,
    View,
    type ViewInstance,
} from 'react-native';
import {
    GestureDetector,
    useExclusiveGestures,
    usePanGesture,
    useTapGesture,
} from 'react-native-gesture-handler';
import Animated, {
    cancelAnimation,
    useAnimatedReaction,
    useAnimatedStyle,
    useDerivedValue,
    useSharedValue,
    withSpring,
    FadeInDown,
    type SharedValue,
} from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';

import { useCouiTheme } from '@/theme/coui17/CouiProvider';
import { couiDimens } from '@/theme/coui17/dimens';
import {
    DISC_MODE_MORPH_SPRING,
    DISC_WAVE_SNAP_SPRING,
} from '@/theme/coui17/motion';

import { DiscArchiveScale } from './DiscArchiveScale';
import {
    clampIndex,
    discLayout,
    discPose,
    snapDiscIndex,
} from './discGeometry';
import { DiscTray, type DiscJewelCaseProps } from './DiscJewelCase';

import type { DiscLight } from './DiscOpticalLayer';

interface DiscShowcaseItem {
    id: string | number;
    title: string;
    subtitle?: string;
    artwork?: DiscJewelCaseProps['artwork'];
    archiveState?: DiscJewelCaseProps['archiveState'];
    format?: string;
    reveal?: boolean;
    year?: string | number;
}

interface DiscShowcaseStageProps {
    items: readonly DiscShowcaseItem[];
    mode: 'wave' | 'shelf';
    width?: number;
    height?: number;
    initialIndex?: number;
    onSelectItem?: (item: DiscShowcaseItem) => void;
    onHaptic?: DiscJewelCaseProps['onHaptic'];
    onMeasureOrigin?: (rect: {
        x: number;
        y: number;
        width: number;
        height: number;
    }) => void;
    onActiveIndexChange?: (index: number) => void;
}

interface CaseProps {
    item: DiscShowcaseItem;
    index: number;
    width: number;
    position: SharedValue<number>;
    morph: SharedValue<number>;
}

const StageCase = memo(function StageCaseView({
    item,
    index,
    width,
    position,
    morph,
}: CaseProps) {
    const { height } = discLayout(width);
    const pose = useDerivedValue(() =>
        discPose(index - position.value, morph.value),
    );
    const light = useDerivedValue<DiscLight>(() => ({
        x: (pose.value.yaw - 65) / 47,
        y: pose.value.roll / 42,
        intensity: pose.value.highlight,
        yaw:
            pose.value.yaw -
            31 *
                (1 - morph.value) *
                Math.max(0, 1 - Math.abs(index - position.value)) -
            (item.reveal
                ? 32 *
                  morph.value *
                  Math.max(0, 1 - Math.abs(index - position.value))
                : 0),
        pitch: pose.value.pitch,
    }));
    const placement = useAnimatedStyle(() => {
        const p = pose.value;
        const distance = Math.abs(index - position.value);
        return {
            zIndex: Math.round(100 - distance * 20),
            opacity:
                Math.min(1, Math.max(0, 4 - distance)) *
                (1 - Math.min(0.23, distance * 0.06)),
            filter: [{ blur: Math.min(5, Math.max(0, distance - 0.65) * 1.7) }],
            transform: [
                { translateX: p.x * width },
                { translateY: p.y * width },
                { scale: p.scale },
                { rotateZ: `${p.roll}deg` },
            ],
        };
    });
    const face = useAnimatedStyle(() => ({
        transform: [{ translateX: -width / 2 }],
    }));
    return (
        <Animated.View style={[styles.anchor, { width, height }, placement]}>
            <Animated.View style={[styles.face, { width }, face]}>
                <DiscTray
                    {...item}
                    variant="showcase"
                    width={width}
                    light={light}
                />
            </Animated.View>
        </Animated.View>
    );
});

function DepthFade() {
    const { colors } = useCouiTheme();
    const stops = [colors.archiveCanvas, 'transparent'] as const;
    return (
        <View pointerEvents="none" style={StyleSheet.absoluteFill}>
            <LinearGradient colors={stops} style={styles.top} />
            <LinearGradient
                colors={stops}
                style={styles.bottom}
                start={{ x: 0, y: 1 }}
                end={{ x: 0, y: 0 }}
            />
            <LinearGradient
                colors={stops}
                style={styles.left}
                start={{ x: 0, y: 0 }}
                end={{ x: 1, y: 0 }}
            />
            <LinearGradient
                colors={stops}
                style={styles.right}
                start={{ x: 1, y: 0 }}
                end={{ x: 0, y: 0 }}
            />
        </View>
    );
}

function DiscShowcaseStage({
    items,
    mode,
    width = couiDimens.discStageWidth,
    height = width,
    initialIndex = 0,
    onSelectItem,
    onActiveIndexChange,
    onHaptic,
    onMeasureOrigin,
}: DiscShowcaseStageProps) {
    const { colors, typography } = useCouiTheme();
    const stageRef = useRef<ViewInstance>(null);
    const count = items.length;
    const [index, setIndex] = useState(() =>
        clampIndex(Math.round(initialIndex), count),
    );
    const active = clampIndex(index, count);
    useEffect(() => {
        if (count) onActiveIndexChange?.(active);
    }, [active, count, onActiveIndexChange]);
    const position = useSharedValue(active);
    const origin = useSharedValue(active);
    const morph = useSharedValue(mode === 'wave' ? 0 : 1);
    const size = Math.min(width * 0.49, height * 0.68);
    useEffect(() => {
        morph.value = withSpring(
            mode === 'wave' ? 0 : 1,
            DISC_MODE_MORPH_SPRING,
        );
    }, [mode, morph]);
    useEffect(() => {
        position.value = clampIndex(Math.round(position.value), count);
    }, [count, position]);
    const change = useCallback((next: number) => setIndex(next), []);
    const tick = useCallback(() => onHaptic?.('tick'), [onHaptic]);
    useAnimatedReaction(
        () => Math.round(position.value * 5),
        (next, prev) => {
            if (prev !== null && prev !== next) scheduleOnRN(tick);
        },
    );
    const lastMode = useRef(mode);
    useEffect(() => {
        if (lastMode.current !== mode) onHaptic?.('click');
        lastMode.current = mode;
    }, [mode, onHaptic]);
    useAnimatedReaction(
        () => clampIndex(Math.round(position.value), count),
        (next, prev) => {
            if (prev !== null && prev !== next) scheduleOnRN(change, next);
        },
    );
    const pan = usePanGesture({
        enabled: count > 1,
        activeOffsetX: [-5, 5],
        failOffsetY: [-12, 12],
        onActivate: () => {
            'worklet';
            cancelAnimation(position);
            origin.value = position.value;
        },
        onUpdate: e => {
            'worklet';
            const pitch = size * discPose(1, morph.value).x;
            position.value = clampIndex(
                origin.value - e.translationX / pitch,
                count,
            );
        },
        onDeactivate: e => {
            'worklet';
            const velocity = e.canceled
                ? 0
                : -e.velocityX / (size * discPose(1, morph.value).x);
            const target = snapDiscIndex(position.value, velocity, count);
            position.value = withSpring(target, DISC_WAVE_SNAP_SPRING);
        },
    });
    const select = useCallback(
        (i: number) => {
            const item = items[i];
            if (!item) return;
            const open = () => onSelectItem?.(item);
            if (onMeasureOrigin && stageRef.current) {
                stageRef.current.measureInWindow((x, y) => {
                    onMeasureOrigin({
                        x: x + (width - size) / 2,
                        y: y + (height - discLayout(size).height) / 2,
                        width: size,
                        height: discLayout(size).height,
                    });
                    open();
                });
            } else open();
        },
        [items, onSelectItem, onMeasureOrigin, width, size, height],
    );
    const tap = useTapGesture({
        enabled: count > 0,
        onActivate: e => {
            'worklet';
            const halfWidth = size * 0.4;
            if (
                Math.abs(e.x - width / 2) <= halfWidth &&
                Math.abs(e.y - height / 2) < size / 2
            ) {
                scheduleOnRN(
                    select,
                    clampIndex(Math.round(position.value), count),
                );
            }
        },
    });
    const gesture = useExclusiveGestures(pan, tap);
    const start = Math.max(0, active - 4);
    const current = items[active];
    if (!current) return null;
    const number = (n: number) => String(n).padStart(2, '0');
    return (
        <View style={{ width, backgroundColor: colors.archiveCanvas }}>
            <GestureDetector gesture={gesture}>
                <View
                    ref={stageRef}
                    collapsable={false}
                    style={[styles.stage, { width, height }]}
                    accessible
                    accessibilityRole="button"
                    accessibilityLabel={current.title}
                    onAccessibilityTap={() => select(active)}
                >
                    <View pointerEvents="none" style={styles.stack}>
                        {items.slice(start, active + 5).map((item, i) => (
                            <StageCase
                                key={item.id}
                                item={item}
                                index={start + i}
                                width={size}
                                position={position}
                                morph={morph}
                            />
                        ))}
                    </View>
                    <DepthFade />
                    <DiscArchiveScale
                        {...{ position, morph, width, height, active, items }}
                    />
                </View>
            </GestureDetector>
            <View style={styles.footer}>
                <Animated.View
                    key={current.id}
                    entering={FadeInDown.duration(180)}
                    style={styles.caption}
                >
                    <Pressable
                        onPress={() => select(active)}
                        style={styles.caption}
                    >
                        <Text
                            numberOfLines={1}
                            allowFontScaling={false}
                            style={[
                                typography.editorialIndex,
                                { color: colors.onSurfaceSecondary },
                            ]}
                        >
                            {[
                                `${number(active + 1)} / ${number(count)}`,
                                current.subtitle,
                                current.format ?? current.year,
                            ]
                                .filter(Boolean)
                                .join('  |  ')}
                        </Text>
                        <Text
                            numberOfLines={1}
                            allowFontScaling={false}
                            style={[
                                typography.editorialHero,
                                { color: colors.onSurface },
                            ]}
                        >
                            {current.title}
                        </Text>
                    </Pressable>
                </Animated.View>
                {[-1, 1].map(step => {
                    const target = active + step;
                    const item = items[target];
                    return (
                        <Pressable
                            key={step}
                            accessibilityRole="button"
                            accessibilityLabel={item?.title}
                            disabled={!item}
                            style={[
                                styles.button,
                                {
                                    borderColor: colors.archiveHairlineStrong,
                                    backgroundColor: colors.surfaceContainer,
                                },
                            ]}
                            onPress={() => {
                                position.value = withSpring(
                                    target,
                                    DISC_WAVE_SNAP_SPRING,
                                );
                            }}
                        >
                            <Text
                                allowFontScaling={false}
                                style={[
                                    typography.main,
                                    {
                                        color: item
                                            ? colors.onSurface
                                            : colors.labelTertiary,
                                    },
                                ]}
                            >
                                {step < 0 ? '←' : '→'}
                            </Text>
                        </Pressable>
                    );
                })}
            </View>
        </View>
    );
}

const d = couiDimens;
const styles = StyleSheet.create({
    stage: { overflow: 'hidden' },
    stack: {
        ...StyleSheet.absoluteFill,
        justifyContent: 'center',
        alignItems: 'center',
    },
    anchor: {
        position: 'absolute',
        left: '50%',
        transformOrigin: 'left center',
    },
    face: { position: 'absolute', left: 0, transformOrigin: 'left center' },
    binding: { position: 'absolute' },
    top: { position: 'absolute', top: 0, width: '100%', height: '10%' },
    bottom: { position: 'absolute', bottom: 0, width: '100%', height: '10%' },
    left: { position: 'absolute', left: 0, width: '9%', height: '100%' },
    right: { position: 'absolute', right: 0, width: '9%', height: '100%' },
    footer: {
        minHeight: d.discStageFooter,
        flexDirection: 'row',
        alignItems: 'center',
        paddingHorizontal: d.pageHorizontalPadding,
        gap: d.sectionBottomGap,
    },
    caption: { flex: 1 },
    button: {
        width: d.buttonRegularHeight,
        height: d.buttonRegularHeight,
        borderRadius: d.coverSmallCornerRadius,
        borderWidth: d.dividerHairline,
        justifyContent: 'center',
        alignItems: 'center',
    },
});
export { DiscShowcaseStage };
export type { DiscShowcaseItem, DiscShowcaseStageProps };
