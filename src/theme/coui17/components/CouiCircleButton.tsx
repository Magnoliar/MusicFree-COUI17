/**
 * COUI 17 悬浮圆形玻璃按钮（40dp 顶栏态 / 56dp 底栏侧翼态）
 * 支持常规图标、自定义内容（如专辑封面悬浮播放球）及长按操作菜单
 */
import { type ReactNode, type RefObject } from 'react';
import {
    Pressable,
    StyleSheet,
    View,
    type StyleProp,
    type ViewInstance,
    type ViewStyle,
} from 'react-native';
import Animated, {
    useAnimatedStyle,
    useSharedValue,
    withSpring,
} from 'react-native-reanimated';

import { Icon } from '@/components/ui/Icon';

import { useCouiTheme } from '../CouiProvider';
import { COUI_PRESS_SPRING, COUI_RELEASE_SPRING } from '../motion';

import { CouiGlassSurface } from './CouiGlassSurface';

import type { IconName } from '@/components/ui/icons.generated';

export interface CouiCircleButtonProps {
    icon?: IconName;
    children?: ReactNode;
    size?: number;
    iconSize?: 'sm' | 'md' | 'lg' | number;
    iconColor?: 'text' | 'textSecondary' | 'primary' | 'danger' | (string & {});
    blurTarget?: RefObject<ViewInstance | null>;
    accessibilityLabel: string;
    onPress: () => void;
    onLongPress?: () => void;
    disabled?: boolean;
    style?: StyleProp<ViewStyle>;
}

/** ColorOS 17 圆形悬浮液态玻璃按钮 */
export function CouiCircleButton({
    icon,
    children,
    size = 40,
    iconSize = 'md',
    iconColor = 'text',
    blurTarget,
    accessibilityLabel,
    onPress,
    onLongPress,
    disabled = false,
    style,
}: CouiCircleButtonProps) {
    const { isDark } = useCouiTheme();
    const scale = useSharedValue(1);
    const animStyle = useAnimatedStyle(() => ({
        transform: [{ scale: scale.value }],
    }));

    return (
        <Pressable
            onPress={disabled ? undefined : onPress}
            onLongPress={disabled ? undefined : onLongPress}
            onPressIn={() => {
                if (!disabled) {
                    scale.value = withSpring(0.9, COUI_PRESS_SPRING);
                }
            }}
            onPressOut={() => {
                scale.value = withSpring(1, COUI_RELEASE_SPRING);
            }}
            disabled={disabled}
            hitSlop={6}
            accessibilityRole="button"
            accessibilityLabel={accessibilityLabel}
            accessibilityState={{ disabled }}
            style={style}
        >
            <Animated.View style={animStyle}>
                <CouiGlassSurface
                    blurTarget={blurTarget}
                    borderRadius={size / 2}
                    intensity={isDark ? 48 : 66}
                    style={{ width: size, height: size }}
                    contentStyle={styles.center}
                >
                    {children ?? (
                        <View style={styles.center}>
                            <Icon
                                name={icon ?? 'circle-help'}
                                size={iconSize}
                                color={disabled ? 'textDisabled' : iconColor}
                            />
                        </View>
                    )}
                </CouiGlassSurface>
            </Animated.View>
        </Pressable>
    );
}

const styles = StyleSheet.create({
    center: {
        flex: 1,
        alignItems: 'center',
        justifyContent: 'center',
    },
});
