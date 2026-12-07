/**
 * COUI 17 分组列表行
 * 内置规范缩进分隔细线、按压淡色遮罩反馈与左右对齐槽位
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

import { Icon } from '@/components/ui/Icon';

import { useCouiTheme } from '../CouiProvider';

export interface CouiListRowProps {
    title: string;
    subtitle?: string;
    value?: string;
    leading?: ReactNode;
    trailing?: ReactNode;
    /** 显示右侧系统风格指示箭头 */
    showChevron?: boolean;
    /** 显示底部分隔细线，分组卡片末行设为 false */
    showDivider?: boolean;
    /** 分隔线左缩进，默认 16dp，带封面或图标时可传 72dp */
    dividerIndent?: number;
    disabled?: boolean;
    onPress?: () => void;
    accessibilityLabel?: string;
    style?: StyleProp<ViewStyle>;
}

/** ColorOS 17 分组设置行与列表行 */
export function CouiListRow({
    title,
    subtitle,
    value,
    leading,
    trailing,
    showChevron = false,
    showDivider = true,
    dividerIndent = 16,
    disabled = false,
    onPress,
    accessibilityLabel,
    style,
}: CouiListRowProps) {
    const { colors, dimens, typography } = useCouiTheme();

    const inner = (
        <>
            <View
                style={[
                    styles.row,
                    { minHeight: dimens.listRowMinHeight },
                    style,
                ]}
            >
                {leading ? <View style={styles.leading}>{leading}</View> : null}
                <View style={styles.main}>
                    <Text
                        numberOfLines={1}
                        style={[
                            typography.headline1,
                            {
                                fontSize: 15,
                                color: disabled
                                    ? colors.disabledOnSurface
                                    : colors.onSurface,
                            },
                        ]}
                    >
                        {title}
                    </Text>
                    {subtitle ? (
                        <Text
                            numberOfLines={2}
                            style={[
                                typography.footnote2,
                                styles.subtitle,
                                { color: colors.onSurfaceVariantSummary },
                            ]}
                        >
                            {subtitle}
                        </Text>
                    ) : null}
                </View>
                {value !== undefined ? (
                    <Text
                        numberOfLines={1}
                        style={[
                            typography.footnote1,
                            styles.value,
                            { color: colors.onSurfaceSecondary },
                        ]}
                    >
                        {value}
                    </Text>
                ) : null}
                {trailing ? (
                    <View style={styles.trailing}>{trailing}</View>
                ) : null}
                {showChevron ? (
                    <Icon
                        name="chevron-right"
                        size="sm"
                        color="textSecondary"
                    />
                ) : null}
            </View>
            {showDivider ? (
                <View
                    style={[
                        styles.divider,
                        {
                            marginLeft: dividerIndent,
                            height: dimens.dividerHairline,
                            backgroundColor: colors.dividerLine,
                        },
                    ]}
                />
            ) : null}
        </>
    );

    if (!onPress) {
        return <View>{inner}</View>;
    }

    return (
        <Pressable
            disabled={disabled}
            onPress={onPress}
            accessibilityRole="button"
            accessibilityLabel={accessibilityLabel ?? title}
            style={({ pressed }) =>
                pressed
                    ? { backgroundColor: colors.pressBackground }
                    : undefined
            }
        >
            {inner}
        </Pressable>
    );
}

/** 分组小标题，严格遵循 COUI 17 12sp 与 16dp 缩进 */
export function CouiGroupHeader({
    title,
    trailing,
    first = false,
}: {
    title: string;
    trailing?: ReactNode;
    first?: boolean;
}) {
    const { colors, dimens, typography } = useCouiTheme();
    return (
        <View
            style={[
                styles.groupHeader,
                {
                    paddingTop: first ? 6 : dimens.sectionTopGap,
                    paddingBottom: dimens.sectionBottomGap,
                    paddingHorizontal: dimens.sectionTitleIndent,
                },
            ]}
        >
            <Text
                style={[
                    typography.footnote2,
                    {
                        color: colors.onSurfaceVariantSummary,
                        fontWeight: '500',
                    },
                ]}
            >
                {title}
            </Text>
            {trailing}
        </View>
    );
}

const styles = StyleSheet.create({
    row: {
        flexDirection: 'row',
        alignItems: 'center',
        paddingHorizontal: 16,
        paddingVertical: 12,
        gap: 12,
    },
    leading: {
        flexShrink: 0,
    },
    main: {
        flex: 1,
        minWidth: 0,
    },
    subtitle: {
        marginTop: 3,
        lineHeight: 17,
    },
    value: {
        maxWidth: 168,
        textAlign: 'right',
    },
    trailing: {
        flexShrink: 0,
    },
    divider: {
        marginRight: 16,
    },
    groupHeader: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
    },
});
