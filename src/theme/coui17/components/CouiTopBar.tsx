/**
 * COUI 17 顶栏组件
 * 支持大标题呼吸态与二级紧凑折叠态，严格对齐 TopAppBarDefaults 32dp 与 18dp 字体规范
 */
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

/** ColorOS 17 / COBO 呼吸感大标题顶栏与二级紧凑顶栏 */
export function CouiTopBar({
    title,
    variant = 'large',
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
                        backgroundColor: colors.surface,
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

    return (
        <View
            style={[
                styles.largeRoot,
                {
                    paddingTop: topPadding + 8,
                    paddingHorizontal: dimens.pageHorizontalPadding,
                    backgroundColor: colors.surface,
                },
                style,
            ]}
        >
            <View style={styles.largeRow}>
                <View style={styles.largeLeft}>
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
                            typography.title2,
                            styles.largeTitle,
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
            {bottomContent ? (
                <View style={styles.bottomSlot}>{bottomContent}</View>
            ) : null}
        </View>
    );
}

const styles = StyleSheet.create({
    largeRoot: {
        paddingBottom: 10,
    },
    largeRow: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        gap: 12,
        minHeight: 44,
    },
    largeTitle: {
        letterSpacing: -0.3,
    },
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
