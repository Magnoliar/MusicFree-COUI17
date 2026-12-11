/**
 * COUI 17 分段胶囊切换器
 * 对齐上游 CouiSegmentedControlDefaults：高 40dp，内边距 4dp，滑块弹簧跟手切换
 */
import { useEffect, useState } from 'react';
import {
    Pressable,
    StyleSheet,
    Text,
    View,
    type LayoutChangeEvent,
    type StyleProp,
    type ViewStyle,
} from 'react-native';
import Animated, {
    useAnimatedStyle,
    useSharedValue,
    withSpring,
} from 'react-native-reanimated';

import { useCouiTheme } from '../CouiProvider';
import { COUI_SEGMENT_SPRING } from '../motion';

export interface CouiSegmentOption<T extends string> {
    value: T;
    label: string;
}

export interface CouiSegmentedProps<T extends string> {
    options: readonly CouiSegmentOption<T>[];
    value: T;
    onChange: (value: T) => void;
    compact?: boolean;
    style?: StyleProp<ViewStyle>;
}

/** ColorOS 17 分段胶囊切换器 */
export function CouiSegmented<T extends string>({
    options,
    value,
    onChange,
    compact = false,
    style,
}: CouiSegmentedProps<T>) {
    const { colors, dimens, isDark } = useCouiTheme();
    const [containerWidth, setContainerWidth] = useState(0);

    const activeIndex = Math.max(
        0,
        options.findIndex(item => item.value === value),
    );
    const pad = compact ? 2 : dimens.segmentedPadding;
    const height = compact
        ? dimens.segmentedSmallHeight
        : dimens.segmentedHeight;
    const itemWidth =
        options.length > 0 && containerWidth > pad * 2
            ? (containerWidth - pad * 2) / options.length
            : 0;

    const translateX = useSharedValue(0);

    useEffect(() => {
        if (itemWidth > 0) {
            translateX.value = withSpring(
                activeIndex * itemWidth,
                COUI_SEGMENT_SPRING,
            );
        }
    }, [activeIndex, itemWidth, translateX]);

    const indicatorStyle = useAnimatedStyle(() => ({
        transform: [{ translateX: translateX.value }],
    }));

    const handleLayout = (e: LayoutChangeEvent) => {
        const w = e.nativeEvent.layout.width;
        if (w !== containerWidth) {
            setContainerWidth(w);
        }
    };

    const containerBg = isDark
        ? 'rgba(255, 255, 255, 0.11)'
        : 'rgba(0, 0, 0, 0.065)';
    const indicatorBg = isDark ? 'rgba(255, 255, 255, 0.22)' : '#FFFFFF';

    return (
        <View
            onLayout={handleLayout}
            accessibilityRole="tablist"
            style={[
                styles.container,
                {
                    height,
                    borderRadius: height / 2,
                    padding: pad,
                    backgroundColor: containerBg,
                },
                style,
            ]}
        >
            {itemWidth > 0 ? (
                <Animated.View
                    pointerEvents="none"
                    style={[
                        styles.indicator,
                        {
                            width: itemWidth,
                            height: height - pad * 2,
                            borderRadius: (height - pad * 2) / 2,
                            left: pad,
                            top: pad,
                            backgroundColor: indicatorBg,
                            boxShadow: isDark
                                ? '0 2px 8px rgba(0, 0, 0, 0.36)'
                                : '0 2px 8px rgba(0, 0, 0, 0.08)',
                        },
                        indicatorStyle,
                    ]}
                />
            ) : null}
            {options.map(option => {
                const selected = option.value === value;
                return (
                    <Pressable
                        key={option.value}
                        onPress={() => onChange(option.value)}
                        accessibilityRole="tab"
                        accessibilityState={{ selected }}
                        style={styles.item}
                    >
                        <Text
                            numberOfLines={1}
                            style={[
                                styles.label,
                                {
                                    color: selected
                                        ? colors.onSurface
                                        : colors.onSurfaceSecondary,
                                    fontWeight: selected ? '600' : '500',
                                },
                            ]}
                        >
                            {option.label}
                        </Text>
                    </Pressable>
                );
            })}
        </View>
    );
}

const styles = StyleSheet.create({
    container: {
        flexDirection: 'row',
        alignItems: 'center',
        position: 'relative',
    },
    indicator: {
        position: 'absolute',
        shadowColor: '#000000',
        shadowOffset: { width: 0, height: 2 },
        shadowRadius: 6,
        elevation: 2,
    },
    item: {
        flex: 1,
        height: '100%',
        alignItems: 'center',
        justifyContent: 'center',
        paddingHorizontal: 8,
    },
    label: {
        fontSize: 13,
        lineHeight: 17,
    },
});
