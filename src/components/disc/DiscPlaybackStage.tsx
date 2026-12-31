import { useEffect, useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import {
    GestureDetector,
    useExclusiveGestures,
    usePanGesture,
    useTapGesture,
} from 'react-native-gesture-handler';
import Animated, {
    cancelAnimation,
    useAnimatedStyle,
    useDerivedValue,
    useFrameCallback,
    useSharedValue,
    withSequence,
    withSpring,
    withTiming,
    type SharedValue,
} from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';

import { couiDimens } from '@/theme/coui17/dimens';
import { discMaterials } from '@/theme/coui17/discMaterials';
import {
    DISC_MODE_MORPH_SPRING,
    DISC_TILT_RETURN_SPRING,
} from '@/theme/coui17/motion';

import { DiscCaseOpener, type DiscCaseOpenerProps } from './DiscCaseOpener';
import { discLayout } from './discGeometry';
import { DiscMetallicLabel } from './DiscMetallicLabel';

function DiscPlaybackStage({
    mode,
    trackKey,
    format,
    heroProgress,
    width = couiDimens.discStageWidth,
    ...props
}: DiscCaseOpenerProps & {
    mode: 'disc' | 'metallic' | 'printed';
    trackKey: string;
    format?: string;
    heroProgress?: SharedValue<number>;
}) {
    const layout = discLayout(width);
    const { height, diameter } = layout;
    const { exchange, onDiscSwipe, onDiscPress } = props;
    const extracted = mode !== 'disc';
    const flight = useSharedValue(extracted ? 1 : 0);
    const spin = useSharedValue(0);
    const speed = useSharedValue(0);
    const motor = useSharedValue(props.playing ? 1 : 0);
    const tiltX = useSharedValue(0);
    const tiltY = useSharedValue(0);
    const printFlip = useSharedValue(0);
    const [printed, setPrinted] = useState(mode === 'printed');
    const previousPrint = useRef(printed);
    const onHaptic = props.onHaptic;
    useEffect(() => {
        flight.value = withSpring(
            extracted ? 1 : 0,
            DISC_MODE_MORPH_SPRING,
            done => {
                if (done && onHaptic) scheduleOnRN(onHaptic, 'snap');
            },
        );
    }, [extracted, flight, onHaptic]);
    useEffect(() => {
        motor.value = withSpring(
            props.playing ? 1 : 0,
            DISC_TILT_RETURN_SPRING,
        );
    }, [props.playing, motor]);
    useEffect(() => {
        const next = mode === 'printed';
        if (previousPrint.current === next) return;
        previousPrint.current = next;
        if (!extracted) {
            setPrinted(next);
            printFlip.value = 0;
            return;
        }
        printFlip.value = withSequence(
            withTiming(1, { duration: 180 }, done => {
                if (done) scheduleOnRN(setPrinted, next);
            }),
            withTiming(0, { duration: 280 }),
        );
        return () => {
            cancelAnimation(printFlip);
        };
    }, [mode, extracted, printFlip]);
    useFrameCallback(frame => {
        'worklet';
        const dt = Math.min(32, frame.timeSincePreviousFrame ?? 0) / 1000;
        const target =
            Math.abs(exchange?.value ?? 0) > 1
                ? 0
                : (Math.max(0, motor.value) * 2 * Math.PI) / 9;
        speed.value += (target - speed.value) * (1 - Math.exp(-dt * 4.2));
        spin.value = (spin.value + speed.value * dt) % (Math.PI * 2);
    });
    const light = useDerivedValue(() => ({
        x: tiltX.value,
        y: tiltY.value,
        intensity: 1.2,
    }));
    // 回程先把盘面收回盒腔，再随常驻 Hero 飞向原始坐标。
    const extraction = useDerivedValue(
        () =>
            flight.value *
            Math.min(1, Math.max(0, (heroProgress?.value ?? 1) / 0.72)),
    );
    const caseStyle = useAnimatedStyle(() => {
        const p = Math.max(0, Math.min(1, extraction.value));
        return {
            opacity: Math.max(0, 1 - p * 1.9),
            transform: [
                { perspective: width * 4.5 },
                { translateY: height * p * 0.12 },
                { rotateX: `${p * 24}deg` },
                { rotateY: `${-p * 68}deg` },
                { rotateZ: `${-p * 7}deg` },
                { scale: 1 - p * 0.16 },
            ],
        };
    });
    const discStyle = useAnimatedStyle(() => {
        const p = Math.max(0, Math.min(1, extraction.value));
        return {
            opacity: Math.min(1, p * 2.2),
            transform: [
                {
                    translateX:
                        (layout.left - (width - diameter) / 2) * (1 - p) +
                        (exchange?.value ?? 0),
                },
                { translateY: -height * 0.12 * Math.sin(p * Math.PI) },
                { perspective: width * 4 },
                { rotateX: `${(1 - p) * 52 - tiltY.value * 18}deg` },
                {
                    rotateY: `${
                        (1 - p) * -68 + tiltX.value * 24 + printFlip.value * 90
                    }deg`,
                },
                { rotateZ: `${(1 - p) * -12}deg` },
                { scale: 1 + p * ((height * 0.98) / diameter - 1) },
            ],
        };
    });
    const shadow = useAnimatedStyle(() => ({
        opacity: extraction.value * 0.22,
        transform: [{ scaleX: 1 - Math.abs(tiltX.value) * 0.12 }],
    }));
    const pan = usePanGesture({
        enabled: extracted,
        maxPointers: 1,
        activeOffsetX: [-8, 8],
        activeOffsetY: -8,
        failOffsetY: 18,
        onUpdate: e => {
            'worklet';
            tiltX.value = Math.max(
                -1,
                Math.min(1, e.translationX / (width * 0.5)),
            );
            tiltY.value = Math.max(
                -1,
                Math.min(1, e.translationY / (height * 0.5)),
            );
        },
        onDeactivate: e => {
            'worklet';
            if (
                !e.canceled &&
                Math.abs(e.velocityX) > 900 &&
                Math.abs(e.translationX) > width * 0.18 &&
                onDiscSwipe
            )
                scheduleOnRN(
                    onDiscSwipe,
                    e.velocityX < 0 ? 'next' : 'previous',
                );
            tiltX.value = withSpring(0, DISC_TILT_RETURN_SPRING);
            tiltY.value = withSpring(0, DISC_TILT_RETURN_SPRING);
        },
    });
    const tap = useTapGesture({
        enabled: extracted,
        maxDistance: 8,
        onActivate: () => {
            'worklet';
            if (onDiscPress) scheduleOnRN(onDiscPress);
        },
    });
    const gesture = useExclusiveGestures(pan, tap);
    return (
        <View style={{ width, height }}>
            <Animated.View
                pointerEvents="none"
                style={[
                    styles.shadow,
                    {
                        top: height * 0.96,
                        left: width * 0.16,
                        width: width * 0.68,
                        height: height * 0.1,
                        borderRadius: height,
                        backgroundColor: discMaterials.shadow,
                        filter: [{ blur: width * 0.03 }],
                    },
                    shadow,
                ]}
            />
            <Animated.View
                pointerEvents={extracted ? 'none' : 'auto'}
                style={[StyleSheet.absoluteFill, caseStyle]}
            >
                <DiscCaseOpener
                    {...props}
                    width={width}
                    heroProgress={heroProgress}
                />
            </Animated.View>
            <GestureDetector gesture={gesture}>
                <Animated.View
                    pointerEvents={extracted ? 'auto' : 'none'}
                    accessible={extracted}
                    accessibilityRole="button"
                    accessibilityLabel={props.title}
                    onAccessibilityTap={props.onDiscPress}
                    style={[
                        styles.disc,
                        {
                            left: (width - diameter) / 2,
                            top: layout.top,
                            width: diameter,
                            height: diameter,
                        },
                        discStyle,
                    ]}
                >
                    <DiscMetallicLabel
                        {...{ diameter, trackKey, format, printed, light }}
                        title={props.title}
                        artist={props.subtitle}
                        artwork={props.artwork}
                        rotation={spin}
                    />
                </Animated.View>
            </GestureDetector>
        </View>
    );
}
const styles = StyleSheet.create({
    shadow: { position: 'absolute' },
    disc: { position: 'absolute' },
});
export { DiscPlaybackStage };
