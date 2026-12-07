/**
 * COUI 17 触感扩展滑块
 * 按下拖动时轨道高度从 4dp 丝滑扩张至 8dp，拇指从 6dp 扩张至 8dp，松手阻尼回弹
 */
import { useCallback, useEffect, useState } from 'react';
import {
    StyleSheet,
    View,
    type LayoutChangeEvent,
    type StyleProp,
    type ViewStyle,
} from 'react-native';
import { GestureDetector, usePanGesture } from 'react-native-gesture-handler';
import Animated, {
    useAnimatedStyle,
    useSharedValue,
    withSpring,
} from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';

import { useCouiTheme } from '../CouiProvider';
import { COUI_SLIDER_SPRING } from '../motion';

export interface CouiSliderProps {
    value: number;
    max: number;
    buffered?: number;
    activeColor?: string;
    trackColor?: string;
    bufferedColor?: string;
    thumbColor?: string;
    onSlidingChange?: (val: number) => void;
    onSlidingComplete?: (val: number) => void;
    accessibilityLabel?: string;
    style?: StyleProp<ViewStyle>;
}

/** ColorOS 17 触感扩展进度滑块 */
export function CouiSlider({
    value,
    max,
    buffered = 0,
    activeColor,
    trackColor,
    bufferedColor,
    thumbColor,
    onSlidingChange,
    onSlidingComplete,
    accessibilityLabel,
    style,
}: CouiSliderProps) {
    const { colors, dimens } = useCouiTheme();
    const [trackWidth, setTrackWidth] = useState(0);

    const safeMax = max > 0 ? max : 1;
    const externalRatio = Math.min(1, Math.max(0, value / safeMax));
    const bufferedRatio = Math.min(1, Math.max(0, buffered / safeMax));

    const widthShared = useSharedValue(0);
    const ratioShared = useSharedValue(externalRatio);
    const activeShared = useSharedValue(0);

    useEffect(() => {
        if (activeShared.value === 0) {
            ratioShared.value = externalRatio;
        }
    }, [externalRatio, ratioShared, activeShared]);

    const emitChange = useCallback(
        (ratio: number) => {
            onSlidingChange?.(ratio * safeMax);
        },
        [onSlidingChange, safeMax],
    );

    const emitComplete = useCallback(
        (ratio: number) => {
            onSlidingComplete?.(ratio * safeMax);
        },
        [onSlidingComplete, safeMax],
    );

    const pan = usePanGesture({
        minDistance: 0,
        onBegin: e => {
            'worklet';
            activeShared.value = withSpring(1, COUI_SLIDER_SPRING);
            const w = widthShared.value;
            if (w > 0) {
                const next = Math.min(1, Math.max(0, e.x / w));
                ratioShared.value = next;
                scheduleOnRN(emitChange, next);
            }
        },
        onUpdate: e => {
            'worklet';
            const w = widthShared.value;
            if (w > 0) {
                const next = Math.min(1, Math.max(0, e.x / w));
                ratioShared.value = next;
                scheduleOnRN(emitChange, next);
            }
        },
        onFinalize: () => {
            'worklet';
            const finalRatio = ratioShared.value;
            activeShared.value = withSpring(0, COUI_SLIDER_SPRING);
            scheduleOnRN(emitComplete, finalRatio);
        },
    });

    const trackAnimated = useAnimatedStyle(() => {
        const h =
            dimens.sliderTrackRestHeight +
            (dimens.sliderTrackActiveHeight - dimens.sliderTrackRestHeight) *
                activeShared.value;
        return {
            height: h,
            borderRadius: h / 2,
        };
    });

    const fillAnimated = useAnimatedStyle(() => ({
        width: `${ratioShared.value * 100}%`,
    }));

    const thumbAnimated = useAnimatedStyle(() => {
        const r =
            dimens.sliderThumbRestRadius +
            (dimens.sliderThumbActiveRadius - dimens.sliderThumbRestRadius) *
                activeShared.value;
        const size = r * 2;
        return {
            width: size,
            height: size,
            borderRadius: r,
            transform: [
                {
                    translateX: ratioShared.value * widthShared.value - r,
                },
            ],
        };
    });

    const handleLayout = (e: LayoutChangeEvent) => {
        const w = e.nativeEvent.layout.width;
        if (w !== trackWidth) {
            setTrackWidth(w);
            widthShared.value = w;
        }
    };

    return (
        <GestureDetector gesture={pan}>
            <View
                onLayout={handleLayout}
                accessible
                accessibilityRole="adjustable"
                accessibilityLabel={accessibilityLabel}
                style={[styles.hitBox, style]}
            >
                <Animated.View
                    style={[
                        styles.track,
                        {
                            backgroundColor:
                                trackColor ?? colors.sliderBackground,
                        },
                        trackAnimated,
                    ]}
                >
                    {bufferedRatio > 0 ? (
                        <View
                            style={[
                                styles.buffered,
                                {
                                    width: `${bufferedRatio * 100}%`,
                                    backgroundColor:
                                        bufferedColor ?? colors.outline,
                                },
                            ]}
                        />
                    ) : null}
                    <Animated.View
                        style={[
                            styles.fill,
                            { backgroundColor: activeColor ?? colors.primary },
                            fillAnimated,
                        ]}
                    />
                </Animated.View>
                {trackWidth > 0 ? (
                    <Animated.View
                        pointerEvents="none"
                        style={[
                            styles.thumb,
                            { backgroundColor: thumbColor ?? colors.onPrimary },
                            thumbAnimated,
                        ]}
                    />
                ) : null}
            </View>
        </GestureDetector>
    );
}

const styles = StyleSheet.create({
    hitBox: {
        height: 32,
        justifyContent: 'center',
        position: 'relative',
    },
    track: {
        width: '100%',
        overflow: 'hidden',
        position: 'relative',
    },
    buffered: {
        position: 'absolute',
        left: 0,
        top: 0,
        bottom: 0,
    },
    fill: {
        position: 'absolute',
        left: 0,
        top: 0,
        bottom: 0,
    },
    thumb: {
        position: 'absolute',
        left: 0,
        shadowColor: '#000000',
        shadowOffset: { width: 0, height: 2 },
        shadowOpacity: 0.24,
        shadowRadius: 5,
        elevation: 3,
    },
});
