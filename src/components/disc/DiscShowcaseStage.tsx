import { LinearGradient } from 'expo-linear-gradient';
import { memo, useCallback, useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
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
import { DiscSpine, DiscTray, type DiscJewelCaseProps } from './DiscJewelCase';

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
    const { height, spine } = discLayout(width);
    const pose = useDerivedValue(() =>
        discPose(index - position.value, morph.value),
    );
    const light = useDerivedValue(() => ({
        x: (pose.value.yaw - 65) / 47,
        y: pose.value.roll / 42,
        intensity: pose.value.highlight,
    }));
    const placement = useAnimatedStyle(() => {
        const p = pose.value;
        const distance = Math.abs(index - position.value);
        return {
            zIndex: Math.round(100 - distance * 20),
            opacity: Math.min(1, Math.max(0, 4 - distance)),
            transform: [
                { translateX: p.x * width },
                { translateY: p.y * width },
                { scale: p.scale },
                { rotateZ: `${p.roll}deg` },
            ],
        };
    });
    // 盘面绕书脊转动。右排转过 90 度，露出透明盒背面。
    const face = useAnimatedStyle(() => {
        const { pitch } = pose.value;
        const focus = Math.max(0, 1 - Math.abs(index - position.value));
        const bare = item.archiveState === 'streaming';
        const yaw =
            pose.value.yaw -
            (bare || item.reveal ? 32 * morph.value * focus : 0);
        const shift =
            ((Math.cos((yaw * Math.PI) / 180) * width) / 2) *
            (bare ? 1 : 1 - morph.value);
        return {
            transform: [
                { translateX: -shift },
                { perspective: width * 3.9 },
                { rotateX: `${pitch}deg` },
                { rotateY: `${yaw}deg` },
            ],
        };
    });
    const binding = useAnimatedStyle(() => ({
        opacity: item.archiveState === 'streaming' ? 0 : morph.value,
        transform: [
            { perspective: width * 4 },
            { rotateY: `${pose.value.yaw - 90}deg` },
        ],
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
            <Animated.View
                style={[styles.binding, { left: -spine / 2 }, binding]}
            >
                <DiscSpine {...item} variant="showcase" width={width} />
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
}: DiscShowcaseStageProps) {
    const { colors, typography } = useCouiTheme();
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
            if (item) onSelectItem?.(item);
        },
        [items, onSelectItem],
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
