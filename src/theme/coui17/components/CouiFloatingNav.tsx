/**
 * COUI 17 底部悬浮毛玻璃胶囊导航栏
 * 对齐上游 BottomFloatingNavigationBarDefaults：56dp 高度，28dp 胶囊圆角，25px 玻璃模糊与按压回弹
 */
import { BlurView } from 'expo-blur';
import {
    Pressable,
    StyleSheet,
    Text,
    View,
    type StyleProp,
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

import type { IconName } from '@/components/ui/icons.generated';

export interface CouiFloatingNavItem {
    key: string;
    label: string;
    icon: IconName;
    onPress: () => void;
}

export interface CouiFloatingNavProps {
    items: readonly CouiFloatingNavItem[];
    activeKey: string;
    style?: StyleProp<ViewStyle>;
}

function FloatingNavCell({
    item,
    active,
}: {
    item: CouiFloatingNavItem;
    active: boolean;
}) {
    const { colors, dimens, typography } = useCouiTheme();
    const scale = useSharedValue(1);
    const animStyle = useAnimatedStyle(() => ({
        transform: [{ scale: scale.value }],
    }));

    return (
        <Pressable
            onPress={item.onPress}
            onPressIn={() => {
                scale.value = withSpring(0.91, COUI_PRESS_SPRING);
            }}
            onPressOut={() => {
                scale.value = withSpring(1, COUI_RELEASE_SPRING);
            }}
            accessibilityRole="tab"
            accessibilityLabel={item.label}
            accessibilityState={{ selected: active }}
            style={styles.cellTouch}
        >
            <Animated.View
                style={[
                    styles.cellInner,
                    {
                        height: dimens.floatingNavItemHeight,
                        maxWidth: dimens.floatingNavItemMaxWidth,
                    },
                    animStyle,
                ]}
            >
                <Icon
                    name={item.icon}
                    size="md"
                    color={active ? 'primary' : 'textSecondary'}
                />
                <Text
                    numberOfLines={1}
                    style={[
                        typography.navLabel,
                        {
                            color: active
                                ? colors.primary
                                : colors.labelPrimaryVariant,
                        },
                    ]}
                >
                    {item.label}
                </Text>
            </Animated.View>
        </Pressable>
    );
}

/** ColorOS 17 底部悬浮毛玻璃胶囊导航栏 */
export function CouiFloatingNav({
    items,
    activeKey,
    style,
}: CouiFloatingNavProps) {
    const { colors, dimens, isDark } = useCouiTheme();

    return (
        <View
            style={[
                styles.shadowWrap,
                {
                    height: dimens.floatingNavHeight,
                    borderRadius: dimens.floatingNavRadius,
                    shadowOpacity: isDark ? 0.45 : 0.1,
                },
                style,
            ]}
        >
            <View
                style={[
                    styles.clip,
                    {
                        borderRadius: dimens.floatingNavRadius,
                        borderColor: colors.glassBorder,
                        backgroundColor: colors.glassFill,
                    },
                ]}
            >
                <BlurView
                    intensity={isDark ? 42 : 52}
                    tint={isDark ? 'dark' : 'light'}
                    style={StyleSheet.absoluteFill}
                />
                <View style={styles.row}>
                    {items.map(item => (
                        <FloatingNavCell
                            key={item.key}
                            item={item}
                            active={item.key === activeKey}
                        />
                    ))}
                </View>
            </View>
        </View>
    );
}

const styles = StyleSheet.create({
    shadowWrap: {
        shadowColor: '#000000',
        shadowOffset: { width: 0, height: 10 },
        shadowRadius: 24,
        elevation: 8,
    },
    clip: {
        flex: 1,
        overflow: 'hidden',
        borderWidth: 1,
    },
    row: {
        flex: 1,
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-around',
        paddingHorizontal: 12,
    },
    cellTouch: {
        flex: 1,
        alignItems: 'center',
        justifyContent: 'center',
    },
    cellInner: {
        width: '100%',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 2,
    },
});
