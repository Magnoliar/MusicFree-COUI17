/**
 * COUI 17 顶栏组件
 * 支持大标题呼吸态与二级紧凑折叠态，严格对齐 TopAppBarDefaults 32dp 与 18dp 字体规范
 */
import { type ReactNode } from 'react';
import {
    Pressable,
    StyleSheet,
    Text,
    View,
    type StyleProp,
    type ViewStyle,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Icon } from '@/components/ui/Icon';

import { useCouiTheme } from '../CouiProvider';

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
    includeStatusBarInset?: boolean;
    style?: StyleProp<ViewStyle>;
}

/** ColorOS 17 呼吸感大标题顶栏与二级紧凑顶栏 */
export function CouiTopBar({
    title,
    variant = 'large',
    leadingIcon,
    leadingLabel,
    onLeadingPress,
    actions,
    trailing,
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
                            <Pressable
                                onPress={onLeadingPress}
                                accessibilityRole="button"
                                accessibilityLabel={leadingLabel ?? title}
                                hitSlop={8}
                                style={styles.compactBackBtn}
                            >
                                <Icon
                                    name={leadingIcon}
                                    size="lg"
                                    color="text"
                                />
                            </Pressable>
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
                            <Pressable
                                key={action.key}
                                onPress={action.onPress}
                                accessibilityRole="button"
                                accessibilityLabel={action.accessibilityLabel}
                                hitSlop={6}
                                style={styles.compactActionBtn}
                            >
                                <Icon
                                    name={action.icon}
                                    size="md"
                                    color="text"
                                />
                            </Pressable>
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
                    paddingTop: topPadding + 10,
                    paddingHorizontal: dimens.pageHorizontalPadding,
                    backgroundColor: colors.surface,
                },
                style,
            ]}
        >
            <View style={styles.largeRow}>
                <View style={styles.largeLeft}>
                    {leadingIcon && onLeadingPress ? (
                        <Pressable
                            onPress={onLeadingPress}
                            accessibilityRole="button"
                            accessibilityLabel={leadingLabel ?? title}
                            style={[
                                styles.circleBtn,
                                {
                                    width: dimens.topBarActionButtonSize,
                                    height: dimens.topBarActionButtonSize,
                                    borderRadius:
                                        dimens.topBarActionButtonSize / 2,
                                    backgroundColor: colors.surfaceContainer,
                                },
                            ]}
                        >
                            <Icon name={leadingIcon} size="md" color="text" />
                        </Pressable>
                    ) : null}
                    <Text
                        numberOfLines={1}
                        style={[typography.title1, { color: colors.onSurface }]}
                    >
                        {title}
                    </Text>
                </View>
                <View style={styles.actionsRow}>
                    {trailing}
                    {actions?.map(action => (
                        <Pressable
                            key={action.key}
                            onPress={action.onPress}
                            accessibilityRole="button"
                            accessibilityLabel={action.accessibilityLabel}
                            style={({ pressed }) => [
                                styles.circleBtn,
                                {
                                    width: dimens.topBarActionButtonSize,
                                    height: dimens.topBarActionButtonSize,
                                    borderRadius:
                                        dimens.topBarActionButtonSize / 2,
                                    backgroundColor: pressed
                                        ? colors.surfaceContainerHigh
                                        : colors.surfaceContainer,
                                },
                            ]}
                        >
                            <Icon name={action.icon} size="md" color="text" />
                        </Pressable>
                    ))}
                </View>
            </View>
        </View>
    );
}

const styles = StyleSheet.create({
    largeRoot: {
        paddingBottom: 12,
    },
    largeRow: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        gap: 12,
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
