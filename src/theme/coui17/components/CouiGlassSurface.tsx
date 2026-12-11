/**
 * COUI 17 原生液态玻璃质感壳
 * 在支持 BlurTargetView 的页面级容器下启用 Android SDK 31+ 实时毛玻璃，
 * 并统一叠加折光外框高光与柔和 Fabric 投影，替代 Android 默认无模糊的平涂灰块。
 */
import { BlurView } from 'expo-blur';
import { type ReactNode, type RefObject } from 'react';
import {
    Platform,
    StyleSheet,
    View,
    type StyleProp,
    type ViewInstance,
    type ViewStyle,
} from 'react-native';

import { useCouiTheme } from '../CouiProvider';

export interface CouiGlassSurfaceProps {
    children?: ReactNode;
    blurTarget?: RefObject<ViewInstance | null>;
    borderRadius: number;
    intensity?: number;
    style?: StyleProp<ViewStyle>;
    contentStyle?: StyleProp<ViewStyle>;
}

/** ColorOS 17 实时液态玻璃容器 */
export function CouiGlassSurface({
    children,
    blurTarget,
    borderRadius,
    intensity,
    style,
    contentStyle,
}: CouiGlassSurfaceProps) {
    const { isDark } = useCouiTheme();
    const hasNativeTarget = Boolean(blurTarget);
    const resolvedIntensity = intensity ?? (isDark ? 48 : 66);

    const fillBg = hasNativeTarget
        ? isDark
            ? 'rgba(28, 28, 32, 0.70)'
            : 'rgba(255, 255, 255, 0.72)'
        : isDark
        ? 'rgba(30, 30, 34, 0.90)'
        : 'rgba(255, 255, 255, 0.92)';

    const borderColor = isDark
        ? 'rgba(255, 255, 255, 0.16)'
        : 'rgba(255, 255, 255, 0.96)';

    const topHighlightColor = isDark
        ? 'rgba(255, 255, 255, 0.12)'
        : 'rgba(255, 255, 255, 0.90)';

    return (
        <View
            style={[
                styles.shadowWrap,
                {
                    borderRadius,
                    boxShadow: isDark
                        ? '0 8px 24px rgba(0, 0, 0, 0.48)'
                        : '0 8px 24px rgba(0, 0, 0, 0.08)',
                },
                style,
            ]}
        >
            <View
                style={[
                    styles.clip,
                    {
                        borderRadius,
                        borderColor,
                        backgroundColor: fillBg,
                    },
                    contentStyle,
                ]}
            >
                <BlurView
                    blurTarget={blurTarget}
                    blurMethod={
                        Platform.OS === 'android'
                            ? hasNativeTarget
                                ? 'dimezisBlurViewSdk31Plus'
                                : 'none'
                            : undefined
                    }
                    intensity={resolvedIntensity}
                    blurReductionFactor={3}
                    tint={isDark ? 'dark' : 'light'}
                    style={StyleSheet.absoluteFill}
                />
                <View
                    pointerEvents="none"
                    style={[
                        styles.topSpecular,
                        { backgroundColor: topHighlightColor },
                    ]}
                />
                {children}
            </View>
        </View>
    );
}

const styles = StyleSheet.create({
    shadowWrap: {
        overflow: 'visible',
    },
    clip: {
        flex: 1,
        overflow: 'hidden',
        borderWidth: 0.9,
    },
    topSpecular: {
        position: 'absolute',
        top: 0,
        left: 14,
        right: 14,
        height: 1,
        opacity: 0.75,
    },
});
