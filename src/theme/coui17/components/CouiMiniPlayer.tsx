/**
 * COUI 17 迷你悬浮毛玻璃播放胶囊
 * 承载专辑超椭圆圆角封面、曲名、歌手、克制路由状态圆点与播控动作
 */
import { BlurView } from 'expo-blur';
import { type ReactNode } from 'react';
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

import { useCouiTheme } from '../CouiProvider';
import { COUI_PRESS_SPRING, COUI_RELEASE_SPRING } from '../motion';

export interface CouiMiniPlayerProps {
    title: string;
    subtitle?: string;
    /** 极简状态点颜色语义：线上蓝或 NAS 原盘绿 */
    routeTone?: 'primary' | 'success' | 'neutral';
    /** 底部细微进度比例 0..1 */
    progress?: number;
    leading: ReactNode;
    trailing: ReactNode;
    onPress?: () => void;
    accessibilityLabel?: string;
    style?: StyleProp<ViewStyle>;
}

/** ColorOS 17 悬浮毛玻璃迷你播放胶囊 */
export function CouiMiniPlayer({
    title,
    subtitle,
    routeTone = 'primary',
    progress = 0,
    leading,
    trailing,
    onPress,
    accessibilityLabel,
    style,
}: CouiMiniPlayerProps) {
    const { colors, dimens, isDark } = useCouiTheme();
    const scale = useSharedValue(1);
    const animStyle = useAnimatedStyle(() => ({
        transform: [{ scale: scale.value }],
    }));

    const dotColor =
        routeTone === 'success'
            ? colors.success
            : routeTone === 'neutral'
            ? colors.onSurfaceVariantSummary
            : colors.primary;

    const clampedProgress = Math.min(1, Math.max(0, progress));

    return (
        <Animated.View
            style={[
                styles.shadowWrap,
                {
                    height: dimens.miniPlayerHeight,
                    borderRadius: dimens.miniPlayerRadius,
                    shadowOpacity: isDark ? 0.45 : 0.1,
                },
                animStyle,
                style,
            ]}
        >
            <View
                style={[
                    styles.clip,
                    {
                        borderRadius: dimens.miniPlayerRadius,
                        borderColor: colors.glassBorder,
                        backgroundColor: colors.glassFill,
                    },
                ]}
            >
                <BlurView
                    intensity={isDark ? 44 : 54}
                    tint={isDark ? 'dark' : 'light'}
                    style={StyleSheet.absoluteFill}
                />
                <View style={styles.row}>
                    <Pressable
                        onPress={onPress}
                        onPressIn={() => {
                            scale.value = withSpring(0.985, COUI_PRESS_SPRING);
                        }}
                        onPressOut={() => {
                            scale.value = withSpring(1, COUI_RELEASE_SPRING);
                        }}
                        accessibilityRole="button"
                        accessibilityLabel={accessibilityLabel ?? title}
                        style={styles.mainPress}
                    >
                        <View style={styles.leading}>{leading}</View>
                        <View style={styles.textCol}>
                            <Text
                                numberOfLines={1}
                                style={[
                                    styles.title,
                                    { color: colors.onSurface },
                                ]}
                            >
                                {title}
                            </Text>
                            {subtitle ? (
                                <View style={styles.metaRow}>
                                    <View
                                        style={[
                                            styles.dot,
                                            { backgroundColor: dotColor },
                                        ]}
                                    />
                                    <Text
                                        numberOfLines={1}
                                        style={[
                                            styles.subtitle,
                                            {
                                                color: colors.onSurfaceSecondary,
                                            },
                                        ]}
                                    >
                                        {subtitle}
                                    </Text>
                                </View>
                            ) : null}
                        </View>
                    </Pressable>
                    <View style={styles.trailing}>{trailing}</View>
                </View>
                {clampedProgress > 0 ? (
                    <View
                        pointerEvents="none"
                        style={[
                            styles.progressTrack,
                            { backgroundColor: colors.dividerLine },
                        ]}
                    >
                        <View
                            style={[
                                styles.progressFill,
                                {
                                    width: `${clampedProgress * 100}%`,
                                    backgroundColor: colors.primary,
                                },
                            ]}
                        />
                    </View>
                ) : null}
            </View>
        </Animated.View>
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
        paddingLeft: 9,
        paddingRight: 8,
        gap: 8,
    },
    mainPress: {
        flex: 1,
        flexDirection: 'row',
        alignItems: 'center',
        gap: 10,
        minWidth: 0,
        height: '100%',
    },
    leading: {
        flexShrink: 0,
    },
    textCol: {
        flex: 1,
        minWidth: 0,
        justifyContent: 'center',
    },
    title: {
        fontSize: 14,
        fontWeight: '600',
        lineHeight: 18,
    },
    metaRow: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 6,
        marginTop: 2,
    },
    dot: {
        width: 6,
        height: 6,
        borderRadius: 3,
        flexShrink: 0,
    },
    subtitle: {
        fontSize: 11,
        lineHeight: 14,
        flexShrink: 1,
    },
    trailing: {
        flexDirection: 'row',
        alignItems: 'center',
        flexShrink: 0,
    },
    progressTrack: {
        position: 'absolute',
        left: 20,
        right: 20,
        bottom: 0,
        height: 2,
        borderRadius: 1,
        overflow: 'hidden',
    },
    progressFill: {
        height: '100%',
        borderRadius: 1,
    },
});
