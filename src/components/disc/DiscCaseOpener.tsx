import { Image } from 'expo-image';
import { useEffect } from 'react';
import { StyleSheet, View } from 'react-native';
import {
    GestureDetector,
    usePanGesture,
    useTapGesture,
    useExclusiveGestures,
} from 'react-native-gesture-handler';
import Animated, {
    cancelAnimation,
    useAnimatedStyle,
    useDerivedValue,
    useSharedValue,
    withSpring,
    type SharedValue,
} from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';

import innerLid from '@/assets/disc/jewel_lid_inner_open.png';
import lidOverlay from '@/assets/disc/jewel_lid_overlay.png';
import { couiDarkColors } from '@/theme/coui17/colors';
import { useCouiTheme } from '@/theme/coui17/CouiProvider';
import { couiDimens } from '@/theme/coui17/dimens';
import {
    DISC_CASE_HINGE_SPRING,
    DISC_TILT_RETURN_SPRING,
} from '@/theme/coui17/motion';

import { DiscCaseCover } from './DiscCaseCover';
import { discLayout } from './discGeometry';
import { SpinningTray, type DiscJewelCaseProps } from './DiscJewelCase';
import { faceMatrix } from './discMesh';
import { DiscOpticalLayer } from './DiscOpticalLayer';

interface DiscCaseOpenerProps extends Omit<DiscJewelCaseProps, 'variant'> {
    opened: boolean;
    onDiscPress?: () => void;
    onOpenedChange?: (opened: boolean) => void;
    onDiscSwipe?: (direction: 'next' | 'previous') => void;
    heroProgress?: SharedValue<number>;
}

function DiscCaseOpener({
    opened,
    onDiscPress,
    onOpenedChange,
    onDiscSwipe,
    onHaptic,
    heroProgress,
    width = couiDimens.discStageWidth,
    ...record
}: DiscCaseOpenerProps) {
    const { colors } = useCouiTheme();
    const { height, radius } = discLayout(width);
    const hinge = useSharedValue(opened ? 1 : 0);
    const spread = useSharedValue(opened ? 1 : 0);
    const x = useSharedValue(0);
    const y = useSharedValue(0);
    useEffect(() => {
        spread.value = withSpring(opened ? 1 : 0, DISC_CASE_HINGE_SPRING);
        hinge.value = withSpring(opened ? 1 : 0, DISC_CASE_HINGE_SPRING);
    }, [opened, hinge, spread]);
    const edge = useSharedValue(false);
    const initialHinge = useSharedValue(0);
    const landed = (value: boolean) => {
        onOpenedChange?.(value);
        onHaptic?.('snap');
    };
    const pan = usePanGesture({
        enabled: width > 0,
        maxPointers: 1,
        activeOffsetX: [-8, 8],
        activeOffsetY: -8,
        failOffsetY: 18,
        onActivate: e => {
            'worklet';
            cancelAnimation(hinge);
            edge.value =
                e.x - e.translationX > width * 0.82 || hinge.value > 0.1;
            initialHinge.value = hinge.value;
        },
        onUpdate: e => {
            'worklet';
            if (edge.value) {
                hinge.value = Math.max(
                    0,
                    Math.min(
                        1,
                        initialHinge.value - e.translationX / (width * 0.8),
                    ),
                );
                spread.value = hinge.value;
                return;
            }
            x.value = Math.min(1, Math.max(-1, (2 * e.translationX) / width));
            y.value = Math.min(1, Math.max(-1, (2 * e.translationY) / height));
        },
        onDeactivate: e => {
            'worklet';
            if (edge.value) {
                const target = hinge.value >= 0.5;
                hinge.value = withSpring(
                    target ? 1 : 0,
                    DISC_CASE_HINGE_SPRING,
                    done => {
                        if (done) scheduleOnRN(landed, target);
                    },
                );
                spread.value = withSpring(
                    target ? 1 : 0,
                    DISC_CASE_HINGE_SPRING,
                );
            } else if (
                !e?.canceled &&
                onDiscSwipe &&
                Math.abs(e?.velocityX ?? 0) > 900 &&
                Math.abs(e?.translationX ?? 0) > width * 0.18
            ) {
                scheduleOnRN(
                    onDiscSwipe,
                    e.velocityX < 0 ? 'next' : 'previous',
                );
            }
            x.value = withSpring(0, DISC_TILT_RETURN_SPRING);
            y.value = withSpring(0, DISC_TILT_RETURN_SPRING);
        },
    });
    const doubleTap = useTapGesture({
        numberOfTaps: 2,
        maxDistance: 10,
        onActivate: () => {
            'worklet';
            const target = hinge.value < 0.5;
            hinge.value = withSpring(
                target ? 1 : 0,
                DISC_CASE_HINGE_SPRING,
                done => {
                    if (done) scheduleOnRN(landed, target);
                },
            );
            spread.value = withSpring(target ? 1 : 0, DISC_CASE_HINGE_SPRING);
        },
    });
    const discTap = useTapGesture({
        maxDistance: 8,
        onActivate: () => {
            'worklet';
            if (opened && onDiscPress) scheduleOnRN(onDiscPress);
            else {
                hinge.value = withSpring(1, DISC_CASE_HINGE_SPRING, done => {
                    if (done) scheduleOnRN(landed, true);
                });
                spread.value = withSpring(1, DISC_CASE_HINGE_SPRING);
            }
        },
    });
    const gesture = useExclusiveGestures(pan, doubleTap, discTap);
    const light = useDerivedValue(() => ({
        x: x.value,
        y: y.value,
        intensity: 1,
    }));
    const lidLight = useDerivedValue(() => ({
        x: x.value + Math.sin(hinge.value * Math.PI) * 1.6,
        y: y.value,
        intensity: 1 - 0.32 * hinge.value,
    }));
    const visibleHinge = useDerivedValue(
        () =>
            hinge.value *
            Math.min(1, Math.max(0, (heroProgress?.value ?? 1) / 0.72)),
    );
    const visibleSpread = useDerivedValue(
        () =>
            spread.value *
            Math.min(1, Math.max(0, (heroProgress?.value ?? 1) / 0.72)),
    );
    const pose = useAnimatedStyle(() => ({
        transform: [
            { perspective: width * 3.8 },
            { translateX: width * 0.25 * visibleSpread.value },
            { scale: 1 - visibleSpread.value * 0.5 },
        ],
    }));
    const cover = useAnimatedStyle(() => ({
        transform: [
            { matrix: faceMatrix(width, x.value * 22, -y.value * 18) },
            { translateX: width * (8 / 142) * 0.72 * x.value },
            { translateY: height * (8 / 125) * 0.72 * y.value },
            { translateX: -width / 2 },
            { perspective: width * 4.5 },
            { rotateY: `${-180 * visibleHinge.value}deg` },
            { translateX: width / 2 },
        ],
    }));
    const lining = useAnimatedStyle(() => ({
        opacity: Math.max(0, 2 * visibleHinge.value - 1) * 0.81,
    }));
    const front = useAnimatedStyle(() => ({
        opacity: visibleHinge.value < 0.5 ? 1 : 0,
    }));
    return (
        <GestureDetector gesture={gesture}>
            <View
                style={{ width, height }}
                accessible
                accessibilityRole="button"
                accessibilityLabel={record.title}
                onAccessibilityTap={() => {
                    if (opened) onDiscPress?.();
                    else landed(true);
                }}
            >
                <Animated.View style={pose}>
                    <SpinningTray
                        {...record}
                        width={width}
                        variant="detail"
                        light={light}
                        lid={false}
                        onHaptic={onHaptic}
                    />
                    <Animated.View
                        pointerEvents="none"
                        style={[
                            styles.lid,
                            {
                                borderColor: colors.jewelPlasticEdge,
                                borderRadius: radius,
                            },
                            cover,
                        ]}
                    >
                        <Animated.View style={[StyleSheet.absoluteFill, front]}>
                            <DiscCaseCover
                                width={width}
                                artwork={record.artwork}
                            />
                        </Animated.View>
                        <Image
                            source={lidOverlay}
                            contentFit="fill"
                            style={styles.overlay}
                        />
                        <Animated.View
                            style={[
                                StyleSheet.absoluteFill,
                                {
                                    backgroundColor:
                                        couiDarkColors.archiveCanvas,
                                },
                                lining,
                            ]}
                        >
                            <Image
                                source={innerLid}
                                contentFit="fill"
                                style={styles.overlay}
                            />
                        </Animated.View>
                        <DiscOpticalLayer
                            width={width}
                            height={height}
                            plastic
                            light={lidLight}
                        />
                    </Animated.View>
                </Animated.View>
            </View>
        </GestureDetector>
    );
}

const styles = StyleSheet.create({
    lid: {
        ...StyleSheet.absoluteFill,
        overflow: 'hidden',
        borderWidth: couiDimens.dividerHairline,
    },
    overlay: {
        position: 'absolute',
        width: '107.56%',
        height: '107.64%',
        left: '-3.78%',
        top: '-3.82%',
    },
});

export { DiscCaseOpener };
export type { DiscCaseOpenerProps };
