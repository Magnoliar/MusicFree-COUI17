import { Image } from 'expo-image';
import { useEffect } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { GestureDetector, usePanGesture } from 'react-native-gesture-handler';
import Animated, {
    useAnimatedStyle,
    useDerivedValue,
    useSharedValue,
    withSpring,
} from 'react-native-reanimated';

import innerLid from '@/assets/disc/jewel_lid_inner_open.png';
import lidOverlay from '@/assets/disc/jewel_lid_overlay.png';
import { couiDarkColors } from '@/theme/coui17/colors';
import { useCouiTheme } from '@/theme/coui17/CouiProvider';
import { couiDimens } from '@/theme/coui17/dimens';
import {
    DISC_CASE_HINGE_SPRING,
    DISC_TILT_RETURN_SPRING,
} from '@/theme/coui17/motion';

import { discLayout } from './discGeometry';
import { SpinningTray, type DiscJewelCaseProps } from './DiscJewelCase';
import { DiscOpticalLayer } from './DiscOpticalLayer';

interface DiscCaseOpenerProps extends Omit<DiscJewelCaseProps, 'variant'> {
    opened: boolean;
    onDiscPress?: () => void;
}

function DiscCaseOpener({
    opened,
    onDiscPress,
    width = couiDimens.discStageWidth,
    ...record
}: DiscCaseOpenerProps) {
    const { colors } = useCouiTheme();
    const { height, radius, left, top, diameter } = discLayout(width);
    const bare = record.archiveState === 'streaming';
    const hinge = useSharedValue(bare || opened ? 1 : 0);
    const spread = useSharedValue(opened && !bare ? 1 : 0);
    const x = useSharedValue(0);
    const y = useSharedValue(0);
    useEffect(() => {
        spread.value = withSpring(
            opened && !bare ? 1 : 0,
            DISC_CASE_HINGE_SPRING,
        );
        hinge.value = withSpring(
            bare || opened ? 1 : 0,
            DISC_CASE_HINGE_SPRING,
        );
    }, [bare, opened, hinge, spread]);
    const pan = usePanGesture({
        enabled: width > 0,
        maxPointers: 1,
        onUpdate: e => {
            'worklet';
            x.value = Math.min(1, Math.max(-1, (2 * e.translationX) / width));
            y.value = Math.min(1, Math.max(-1, (2 * e.translationY) / height));
        },
        onFinalize: () => {
            'worklet';
            x.value = withSpring(0, DISC_TILT_RETURN_SPRING);
            y.value = withSpring(0, DISC_TILT_RETURN_SPRING);
        },
    });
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
    const pose = useAnimatedStyle(() => ({
        transform: [
            { perspective: width * 3.8 },
            { rotateX: `${-y.value * 18}deg` },
            { rotateY: `${x.value * 22}deg` },
            { translateX: width * 0.25 * spread.value },
            { scale: 1 - spread.value * 0.5 },
        ],
    }));
    const cover = useAnimatedStyle(() => ({
        transform: [
            { perspective: width * 4.5 },
            { rotateY: `${-180 * hinge.value}deg` },
        ],
    }));
    const lining = useAnimatedStyle(() => ({
        opacity: Math.max(0, 2 * hinge.value - 1) * 0.81,
    }));
    return (
        <GestureDetector gesture={pan}>
            <View style={{ width, height }}>
                <Animated.View style={pose}>
                    <SpinningTray
                        {...record}
                        width={width}
                        variant="detail"
                        light={light}
                        lid={false}
                    />
                    <Animated.View
                        pointerEvents="none"
                        style={[
                            styles.lid,
                            { opacity: bare ? 0 : 1 },
                            {
                                borderColor: colors.jewelPlasticEdge,
                                borderRadius: radius,
                            },
                            cover,
                        ]}
                    >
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
                    {opened && onDiscPress ? (
                        <Pressable
                            accessibilityRole="button"
                            accessibilityLabel={record.title}
                            onPress={onDiscPress}
                            style={[
                                styles.hit,
                                {
                                    left,
                                    top,
                                    width: diameter,
                                    height: diameter,
                                    borderRadius: diameter / 2,
                                },
                            ]}
                        />
                    ) : null}
                </Animated.View>
            </View>
        </GestureDetector>
    );
}

const styles = StyleSheet.create({
    lid: {
        ...StyleSheet.absoluteFill,
        transformOrigin: 'left center',
        overflow: 'hidden',
        borderWidth: couiDimens.dividerHairline,
    },
    hit: { position: 'absolute' },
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
