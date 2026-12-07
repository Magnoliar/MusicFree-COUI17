/**
 * COUI 17 阻尼弹簧开关
 * 1:1 对齐上游 SwitchDefaults 几何参数：轨道 44x24dp，拇指 18dp，内距 3dp，行程 20dp
 */
import { useEffect } from 'react';
import {
    Pressable,
    StyleSheet,
    type StyleProp,
    type ViewStyle,
} from 'react-native';
import Animated, {
    interpolateColor,
    useAnimatedStyle,
    useSharedValue,
    withSpring,
} from 'react-native-reanimated';

import { useCouiTheme } from '../CouiProvider';
import { COUI_SWITCH_SPRING } from '../motion';

export interface CouiSwitchProps {
    checked: boolean;
    onCheckedChange?: (next: boolean) => void;
    disabled?: boolean;
    accessibilityLabel?: string;
    style?: StyleProp<ViewStyle>;
}

/** ColorOS 17 阻尼开关控件 */
export function CouiSwitch({
    checked,
    onCheckedChange,
    disabled = false,
    accessibilityLabel,
    style,
}: CouiSwitchProps) {
    const { colors, dimens } = useCouiTheme();
    const progress = useSharedValue(checked ? 1 : 0);

    useEffect(() => {
        progress.value = withSpring(checked ? 1 : 0, COUI_SWITCH_SPRING);
    }, [checked, progress]);

    const offTrack = disabled ? colors.pressBackground : colors.controls;
    const onTrack = disabled ? colors.disabledPrimary : colors.primary;

    const trackAnimated = useAnimatedStyle(() => ({
        backgroundColor: interpolateColor(
            progress.value,
            [0, 1],
            [offTrack, onTrack],
        ),
    }));

    const thumbAnimated = useAnimatedStyle(() => ({
        transform: [{ translateX: progress.value * dimens.switchThumbTravel }],
    }));

    return (
        <Pressable
            disabled={disabled}
            accessibilityRole="switch"
            accessibilityLabel={accessibilityLabel}
            accessibilityState={{ checked, disabled }}
            onPress={() => onCheckedChange?.(!checked)}
            hitSlop={8}
            style={style}
        >
            <Animated.View
                style={[
                    styles.track,
                    {
                        width: dimens.switchTrackWidth,
                        height: dimens.switchTrackHeight,
                        borderRadius: dimens.switchTrackHeight / 2,
                        padding: dimens.switchThumbInset,
                    },
                    trackAnimated,
                ]}
            >
                <Animated.View
                    style={[
                        styles.thumb,
                        {
                            width: dimens.switchThumbSize,
                            height: dimens.switchThumbSize,
                            borderRadius: dimens.switchThumbSize / 2,
                            backgroundColor: disabled
                                ? colors.disabledOnPrimaryButton
                                : colors.onPrimary,
                        },
                        thumbAnimated,
                    ]}
                />
            </Animated.View>
        </Pressable>
    );
}

const styles = StyleSheet.create({
    track: {
        justifyContent: 'center',
    },
    thumb: {
        shadowColor: '#000000',
        shadowOffset: { width: 0, height: 1.2 },
        shadowOpacity: 0.16,
        shadowRadius: 2.3,
        elevation: 2,
    },
});
