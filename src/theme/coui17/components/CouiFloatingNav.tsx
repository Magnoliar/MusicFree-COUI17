/**
 * COUI 17 底部两段/三段自适应悬浮液态玻璃胶囊导航栏
 * 两段式主架构：左侧主三标签毛玻璃胶囊 + 右侧 10dp 呼吸间距接 56dp 独立玻璃圆钮（常态搜索 / 下滑收折变封面播放球）
 */
import { useState, useEffect, type ReactNode, type RefObject } from 'react';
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
    const { colors, dimens } = useCouiTheme();
    const scale = useSharedValue(1);
    const animStyle = useAnimatedStyle(() => ({
        transform: [{ scale: scale.value }],
    }));

    const contentColor = active
        ? colors.archiveCanvas
        : colors.onSurfaceSecondary;
    return (
        <Pressable
            onPress={item.onPress}
            onLongPress={item.onLongPress}
            onPressIn={() => {
                scale.value = withSpring(0.92, COUI_PRESS_SPRING);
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
                        maxWidth: 86,
                        borderRadius: dimens.floatingNavItemHeight / 2,
                        backgroundColor: 'transparent',
                    },
                    animStyle,
                ]}
            >
                <Icon
                    name={item.icon}
                    size={20}
                    color={
                        active
                            ? colors.archiveCanvas
                            : colors.onSurfaceSecondary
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

/** ColorOS 17 / COBO 自适应悬浮毛玻璃胶囊导航栏 */
export function CouiFloatingNav({
    items,
    activeKey,
    blurTarget,
    startAccessory,
    endAccessory,
    style,
}: CouiFloatingNavProps) {
    const { dimens, colors } = useCouiTheme();
    const [width, setWidth] = useState(0);
    const cellWidth = (width - 12) / Math.max(1, items.length);
    const index = Math.max(
        0,
        items.findIndex(item => item.key === activeKey),
    );
    const position = useSharedValue(index);
    useEffect(() => {
        position.value = withSpring(index, COUI_RELEASE_SPRING);
    }, [index, position]);
    const indicator = useAnimatedStyle(() => ({
        transform: [{ translateX: position.value * cellWidth }],
    }));
    const hasBoth = Boolean(startAccessory && endAccessory);
    const hasOneSide = Boolean(startAccessory || endAccessory) && !hasBoth;

    return (
        <View
            pointerEvents="box-none"
            style={[
                styles.dockRow,
                hasBoth || hasOneSide ? styles.dockRowSplit : null,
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
                    hasBoth
                        ? styles.pillCenterThree
                        : hasOneSide
                        ? styles.pillTwoPart
                        : styles.pillFull,
                ]}
                contentStyle={styles.pillRow}
            >
                <View
                    onLayout={e => setWidth(e.nativeEvent.layout.width)}
                    style={styles.measure}
                    pointerEvents="none"
                />
                {cellWidth > 0 ? (
                    <Animated.View
                        pointerEvents="none"
                        style={[
                            styles.indicator,
                            {
                                left: 6 + Math.max(0, (cellWidth - 86) / 2),
                                width: Math.min(86, cellWidth),
                                height: dimens.floatingNavItemHeight,
                                borderRadius: dimens.floatingNavItemHeight / 2,
                                backgroundColor: colors.onSurface,
                            },
                            indicator,
                        ]}
                    />
                ) : null}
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
    measure: { ...StyleSheet.absoluteFill },
    indicator: { position: 'absolute' },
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
    pillCenterThree: {
        maxWidth: 232,
    },
    pillTwoPart: {
        maxWidth: 320,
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
