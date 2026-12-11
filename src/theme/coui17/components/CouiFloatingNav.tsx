/**
 * COUI 17 底部三段分离式悬浮液态玻璃胶囊导航栏
 * 1:1 对齐 COBO Shell.kt / BottomFloatingAccessoryNavigationBar：
 * 左侧 56dp 独立玻璃圆钮 + 中央 56dp 悬浮玻璃三标签胶囊 + 右侧 56dp 独立玻璃圆钮
 */
import { type ReactNode, type RefObject } from 'react';
import {
    Pressable,
    StyleSheet,
    Text,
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

export interface CouiFloatingNavItem {
    key: string;
    label: string;
    icon: IconName;
    onPress: () => void;
    onLongPress?: () => void;
}

export interface CouiFloatingNavProps {
    items: readonly CouiFloatingNavItem[];
    activeKey: string;
    blurTarget?: RefObject<ViewInstance | null>;
    startAccessory?: ReactNode;
    endAccessory?: ReactNode;
    style?: StyleProp<ViewStyle>;
}

function FloatingNavCell({
    item,
    active,
}: {
    item: CouiFloatingNavItem;
    active: boolean;
}) {
    const { colors, dimens, isDark } = useCouiTheme();
    const scale = useSharedValue(1);
    const animStyle = useAnimatedStyle(() => ({
        transform: [{ scale: scale.value }],
    }));

    // 对齐 COBO 选中态视觉：高对比实体色 + 微弱高亮胶囊衬底，非选中退为次级灰度
    const contentColor = active ? colors.onSurface : colors.labelPrimaryVariant;
    const activePillBg = isDark
        ? 'rgba(255, 255, 255, 0.13)'
        : 'rgba(0, 0, 0, 0.055)';

    return (
        <Pressable
            onPress={item.onPress}
            onLongPress={item.onLongPress}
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
                        borderRadius: dimens.floatingNavItemHeight / 2,
                        backgroundColor: active ? activePillBg : 'transparent',
                    },
                    animStyle,
                ]}
            >
                <Icon
                    name={item.icon}
                    size={21}
                    color={
                        active ? colors.onSurface : colors.labelPrimaryVariant
                    }
                />
                <Text
                    numberOfLines={1}
                    style={[
                        styles.navLabel,
                        {
                            color: contentColor,
                            fontWeight: active ? '600' : '500',
                        },
                    ]}
                >
                    {item.label}
                </Text>
            </Animated.View>
        </Pressable>
    );
}

/** ColorOS 17 / COBO 三段分离式悬浮毛玻璃胶囊导航栏 */
export function CouiFloatingNav({
    items,
    activeKey,
    blurTarget,
    startAccessory,
    endAccessory,
    style,
}: CouiFloatingNavProps) {
    const { dimens } = useCouiTheme();
    const hasAccessories = Boolean(startAccessory || endAccessory);

    return (
        <View
            pointerEvents="box-none"
            style={[
                styles.dockRow,
                hasAccessories ? styles.dockRowSplit : null,
                style,
            ]}
        >
            {startAccessory ? (
                <View style={styles.accessorySlot}>{startAccessory}</View>
            ) : null}

            <CouiGlassSurface
                blurTarget={blurTarget}
                borderRadius={dimens.floatingNavRadius}
                style={[
                    styles.pillOuter,
                    { height: dimens.floatingNavHeight },
                    hasAccessories ? styles.pillCenterSplit : styles.pillFull,
                ]}
                contentStyle={styles.pillRow}
            >
                {items.map(item => (
                    <FloatingNavCell
                        key={item.key}
                        item={item}
                        active={item.key === activeKey}
                    />
                ))}
            </CouiGlassSurface>

            {endAccessory ? (
                <View style={styles.accessorySlot}>{endAccessory}</View>
            ) : null}
        </View>
    );
}

const styles = StyleSheet.create({
    dockRow: {
        width: '100%',
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
    },
    dockRowSplit: {
        justifyContent: 'space-between',
        gap: 10,
    },
    accessorySlot: {
        flexShrink: 0,
    },
    pillOuter: {
        flex: 1,
    },
    pillCenterSplit: {
        maxWidth: 232,
    },
    pillFull: {
        maxWidth: 320,
    },
    pillRow: {
        flex: 1,
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-around',
        paddingHorizontal: 6,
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
    navLabel: {
        fontSize: 10.5,
        lineHeight: 13,
    },
});
