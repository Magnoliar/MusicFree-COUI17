/**
 * COUI 17 超椭圆分组容器与独立卡片
 * 分组卡片默认 24dp 超椭圆圆角，独立宫格卡片 17dp 超椭圆圆角
 * 亮暗双模式均采用纯粹无描边明度分层，并正确将盒模型尺寸拆给外层 Pressable 避免网格塌缩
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

const OUTER_LAYOUT_KEYS = new Set<keyof ViewStyle>([
    'width',
    'minWidth',
    'maxWidth',
    'height',
    'minHeight',
    'maxHeight',
    'flex',
    'flexGrow',
    'flexShrink',
    'flexBasis',
    'alignSelf',
    'margin',
    'marginTop',
    'marginBottom',
    'marginLeft',
    'marginRight',
    'marginHorizontal',
    'marginVertical',
    'marginStart',
    'marginEnd',
]);

function splitPressableStyle(style: StyleProp<ViewStyle>): {
    outer: ViewStyle;
    inner: ViewStyle;
} {
    const flat = StyleSheet.flatten(style) ?? {};
    const outer: Record<string, unknown> = {};
    const inner: Record<string, unknown> = {};
    for (const [key, val] of Object.entries(flat)) {
        if (val === undefined) {
            continue;
        }
        if (OUTER_LAYOUT_KEYS.has(key as keyof ViewStyle)) {
            outer[key] = val;
        } else {
            inner[key] = val;
        }
    }
    return {
        outer: outer as ViewStyle,
        inner: inner as ViewStyle,
    };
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
    const { colors, dimens } = useCouiTheme();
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
        borderWidth: 0,
        borderColor: 'transparent',
        ...(padding !== undefined ? { padding } : null),
    };

    if (!onPress && !onLongPress) {
        return (
            <View style={[styles.base, containerStyle, style]}>{children}</View>
        );
    }

    const { outer, inner } = splitPressableStyle(style);
    const stretchVertical =
        outer.height !== undefined || outer.flex !== undefined;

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
            style={outer}
        >
            <Animated.View
                style={[
                    styles.base,
                    styles.fullWidth,
                    stretchVertical ? styles.fillParent : null,
                    containerStyle,
                    inner,
                    animatedStyle,
                ]}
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
    fullWidth: {
        width: '100%',
    },
    fillParent: {
        flex: 1,
    },
});
