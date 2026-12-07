/**
 * COUI 17 超椭圆分组容器与独立卡片
 * 分组卡片默认 24dp 超椭圆圆角，独立宫格卡片 17dp 超椭圆圆角
 * 亮色无描边纯白，暗色统一 0.5dp 细腻玻璃高光边，保证同组卡片描边完全一致
 */
import { type ReactNode } from 'react';
import {
    Pressable,
    StyleSheet,
    View,
    type StyleProp,
    type ViewStyle,
} from 'react-native';
import Animated, {
    useAnimatedStyle,
    useSharedValue,
    withSpring,
} from 'react-native-reanimated';

import { useCouiTheme } from '../CouiProvider';
import { COUI_PRESS_SPRING, COUI_RELEASE_SPRING } from '../motion';

export type CouiCardVariant = 'group' | 'tile' | 'elevated';

export interface CouiCardProps {
    children: ReactNode;
    variant?: CouiCardVariant;
    /** 卡片内边距，分组列表卡片默认 0，独立卡片可传入数值 */
    padding?: number;
    onPress?: () => void;
    onLongPress?: () => void;
    disabled?: boolean;
    accessibilityLabel?: string;
    style?: StyleProp<ViewStyle>;
}

/** ColorOS 17 超椭圆卡片容器 */
export function CouiCard({
    children,
    variant = 'group',
    padding,
    onPress,
    onLongPress,
    disabled = false,
    accessibilityLabel,
    style,
}: CouiCardProps) {
    const { colors, dimens, isDark } = useCouiTheme();
    const scale = useSharedValue(1);

    const animatedStyle = useAnimatedStyle(() => ({
        transform: [{ scale: scale.value }],
    }));

    const radius =
        variant === 'tile'
            ? dimens.cardCornerRadius
            : dimens.cardGroupCornerRadius;

    const backgroundColor =
        variant === 'elevated'
            ? colors.surfaceContainerHighest
            : colors.surfaceContainer;

    const containerStyle: ViewStyle = {
        borderRadius: radius,
        backgroundColor,
        borderWidth: isDark ? dimens.dividerHairline : 0,
        borderColor: isDark ? colors.cardHairline : 'transparent',
        ...(padding !== undefined ? { padding } : null),
    };

    if (!onPress && !onLongPress) {
        return (
            <View style={[styles.base, containerStyle, style]}>{children}</View>
        );
    }

    return (
        <Pressable
            disabled={disabled}
            accessibilityRole="button"
            accessibilityLabel={accessibilityLabel}
            onPress={onPress}
            onLongPress={onLongPress}
            onPressIn={() => {
                scale.value = withSpring(0.975, COUI_PRESS_SPRING);
            }}
            onPressOut={() => {
                scale.value = withSpring(1, COUI_RELEASE_SPRING);
            }}
        >
            <Animated.View
                style={[styles.base, containerStyle, animatedStyle, style]}
            >
                {children}
            </Animated.View>
        </Pressable>
    );
}

const styles = StyleSheet.create({
    base: {
        overflow: 'hidden',
    },
});
