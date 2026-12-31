/**
 * COUI 17 顶栏组件
 * 支持标准实底态与 COBO 悬浮渐变通透态（floating=true 时配合兄弟 BlurTargetView 渲染毛玻璃圆钮）
 */
import { LinearGradient } from 'expo-linear-gradient';
import { type ReactNode, type RefObject } from 'react';
import {
    StyleSheet,
    Text,
    View,
    type StyleProp,
    type ViewInstance,
    type ViewStyle,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { colord } from '@/utils/color';

import { useCouiTheme } from '../CouiProvider';

import { CouiCircleButton } from './CouiCircleButton';

import type { IconName } from '@/components/ui/icons.generated';

export interface CouiTopBarAction {
    key: string;
    icon: IconName;
    accessibilityLabel: string;
    onPress: () => void;
}

export interface CouiTopBarProps {
    title: string;
    variant?: 'large' | 'compact';
    /** 开启悬浮渐隐态，适合置于 BlurTargetView 兄弟层上方让滚动内容从下方穿过 */
    floating?: boolean;
    leadingIcon?: IconName;
    leadingLabel?: string;
    onLeadingPress?: () => void;
    actions?: readonly CouiTopBarAction[];
    trailing?: ReactNode;
    bottomContent?: ReactNode;
    blurTarget?: RefObject<ViewInstance | null>;
    includeStatusBarInset?: boolean;
    style?: StyleProp<ViewStyle>;
}

/** ColorOS 17 / COBO 呼吸感大标题顶栏与悬浮通透顶栏 */
export function CouiTopBar({
    title,
    variant = 'large',
    floating = false,
    leadingIcon,
    leadingLabel,
    onLeadingPress,
    actions,
    trailing,
    bottomContent,
    blurTarget,
    includeStatusBarInset = true,
    style,
}: CouiTopBarProps) {
    const { colors, dimens, typography } = useCouiTheme();
    const insets = useSafeAreaInsets();

    const topPadding = includeStatusBarInset ? insets.top : 0;

    if (variant === 'compact') {
        return (
            <View
                style={[
                    styles.compactRoot,
                    {
                        paddingTop: topPadding,
                        backgroundColor: floating
                            ? 'transparent'
                            : colors.archiveCanvas,
                    },
                    style,
                ]}
            >
                <View
                    style={[
                        styles.compactBar,
                        {
                            height: dimens.topBarCollapsedHeight,
                            paddingHorizontal: dimens.pageHorizontalPadding,
                        },
                    ]}
                >
                    <View style={styles.compactLeft}>
                        {leadingIcon && onLeadingPress ? (
                            <CouiCircleButton
                                icon={leadingIcon}
                                size={dimens.topBarActionButtonSize}
                                blurTarget={blurTarget}
                                accessibilityLabel={leadingLabel ?? title}
                                onPress={onLeadingPress}
                            />
                        ) : null}
                        <Text
                            numberOfLines={1}
                            style={[
                                typography.title4,
                                styles.compactTitle,
                                { color: colors.onSurface },
                            ]}
                        >
                            {title}
                        </Text>
                    </View>
                    <View style={styles.actionsRow}>
                        {trailing}
                        {actions?.map(action => (
                            <CouiCircleButton
                                key={action.key}
                                icon={action.icon}
                                size={dimens.topBarActionButtonSize}
                                blurTarget={blurTarget}
                                accessibilityLabel={action.accessibilityLabel}
                                onPress={action.onPress}
                            />
                        ))}
                    </View>
                </View>
            </View>
        );
    }

    const fadeStart = colord(colors.archiveCanvas).alpha(0.92).toRgbString();
    const fadeMid = colord(colors.archiveCanvas).alpha(0.66).toRgbString();
    const fadeEnd = colord(colors.archiveCanvas).alpha(0).toRgbString();

    return (
        <View
            pointerEvents={floating ? 'box-none' : 'auto'}
            style={[
                styles.largeRoot,
                {
                    paddingTop: topPadding + 6,
                    paddingHorizontal: dimens.pageHorizontalPadding,
                    backgroundColor: floating
                        ? 'transparent'
                        : colors.archiveCanvas,
                },
                style,
            ]}
        >
            {floating ? (
                <LinearGradient
                    pointerEvents="none"
                    colors={[fadeStart, fadeMid, fadeEnd]}
                    locations={[0, 0.58, 1]}
                    style={styles.floatingFadeBg}
                />
            ) : null}
            <View pointerEvents="box-none" style={styles.largeRow}>
                <View pointerEvents="box-none" style={styles.largeLeft}>
                    {leadingIcon && onLeadingPress ? (
                        <CouiCircleButton
                            icon={leadingIcon}
                            size={dimens.topBarActionButtonSize}
                            blurTarget={blurTarget}
                            accessibilityLabel={leadingLabel ?? title}
                            onPress={onLeadingPress}
                        />
                    ) : null}
                    <Text
                        numberOfLines={1}
                        style={[
                            typography.editorialTrack,
                            styles.largeTitle,
                            { color: colors.onSurface },
                        ]}
                    >
                        {title}
                    </Text>
                </View>
                <View pointerEvents="box-none" style={styles.actionsRow}>
                    {trailing}
                    {actions?.map(action => (
                        <CouiCircleButton
                            key={action.key}
                            icon={action.icon}
                            size={dimens.topBarActionButtonSize}
                            blurTarget={blurTarget}
                            accessibilityLabel={action.accessibilityLabel}
                            onPress={action.onPress}
                        />
                    ))}
                </View>
            </View>
            {bottomContent ? (
                <View style={styles.bottomSlot}>{bottomContent}</View>
            ) : null}
        </View>
    );
}

const styles = StyleSheet.create({
    largeRoot: {
        paddingBottom: 12,
        position: 'relative',
    },
    floatingFadeBg: {
        ...StyleSheet.absoluteFill,
    },
    largeRow: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        gap: 12,
        minHeight: 42,
    },
    largeTitle: { flexShrink: 1, fontWeight: '700', letterSpacing: -0.3 },
    bottomSlot: {
        marginTop: 8,
        alignItems: 'center',
    },
    largeLeft: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 12,
        flex: 1,
        minWidth: 0,
    },
    compactRoot: {},
    compactBar: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        gap: 10,
    },
    compactLeft: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 8,
        flex: 1,
        minWidth: 0,
    },
    compactTitle: {
        flex: 1,
    },
    compactBackBtn: {
        width: 36,
        height: 36,
        borderRadius: 18,
        alignItems: 'center',
        justifyContent: 'center',
        marginLeft: -6,
    },
    compactActionBtn: {
        width: 36,
        height: 36,
        borderRadius: 18,
        alignItems: 'center',
        justifyContent: 'center',
    },
    actionsRow: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 10,
    },
    circleBtn: {
        alignItems: 'center',
        justifyContent: 'center',
    },
});
