/**
 * 页面头部导航条（纯 UI，导航无关）：吸顶部安全区、标题左对齐单行、
 * leading 恒占 44 位、trailing 行内动作 + 可选溢出 ⋮
 * 底部用 1px 描边分隔（非 elevation：AppBar 是锚定 chrome、不是浮层）
 * 溢出仅渲染 ⋮ 触发器，具体弹什么由调用方接（不认识 ActionSheet，保持分层）
 */
import { type ReactNode } from 'react';
import {
    Pressable,
    StyleSheet,
    View,
    type StyleProp,
    type ViewStyle,
} from 'react-native';
import Animated from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { usePressAnimation } from '@/components/hooks/usePressAnimation';
import { Icon } from '@/components/ui/Icon';
import { Text } from '@/components/ui/Text';
import { layout, opacity, pressScale, useColors } from '@/design';
import { useCompactHeight } from '@/hooks/useCompactHeight';
import { useLayoutClass } from '@/hooks/useLayoutClass';
import { useT } from '@/i18n';
import { colord } from '@/utils/color';

import { appBarRowStyleFor } from './appBarLayout';

import type { IconName } from '@/components/ui/icons.generated';
import type { ContentColumnKind } from '@/hooks/useContentColumn';

const ROW_BASE = {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: layout.screenGutter,
} as const;

type AppBarActionTone = 'text' | 'textSecondary' | 'primary' | 'danger';

export interface AppBarIconAction {
    icon: IconName;
    /** 无障碍 label，兼作 IconButton 的 accessibilityLabel */
    label: string;
    onPress: () => void;
    disabled?: boolean;
    tone?: AppBarActionTone;
}

export interface AppBarTextAction {
    /** 显示文本，兼作 accessibilityLabel */
    label: string;
    onPress: () => void;
    disabled?: boolean;
    /** 缺省 primary（完成 / 搜索这类肯定动作） */
    tone?: AppBarActionTone;
}

/** 行内动作：图标或文字（靠有无 icon 判别） */
type AppBarAction = AppBarIconAction | AppBarTextAction;

interface AppBarOverflowAction {
    onPress: () => void;
    /** 默认 t('common.more') */
    label?: string;
    disabled?: boolean;
}

interface AppBarProps {
    /** 标题；与 center 二选一，都不给则中间留空 */
    title?: string;
    /** 中间自定义内容（如搜索输入框）；给了则取代 title 占据 flex:1 */
    center?: ReactNode;
    /** 缺省=不渲染图标，但仍占 44 位（标题起始横坐标跨页面稳定） */
    leading?: AppBarIconAction;
    /** 行内常驻动作（图标 | 文字）；哪些放这、哪些收进 overflow 由调用方按频率分级 */
    actions?: AppBarAction[];
    /** 溢出 ⋮：给了才渲染，按下调用方自行唤起 ActionSheet 等 */
    overflow?: AppBarOverflowAction;
    /**
     * 平板上行内内容对齐到哪一档内容列（reading 680 / list 840）：单列页传、分栏页不传
     * 栏本身恒通栏铺色；只影响行内元素的横向位置。手机上无效果
     */
    contentWidth?: ContentColumnKind;
    style?: StyleProp<ViewStyle>;
}

const CIRCLE_BTN_SIZE = 40;

/** COBO / ColorOS 17 顶栏 40dp 悬浮圆形玻璃按钮 */
function ToolbarCircleButton({
    icon,
    label,
    onPress,
    disabled,
    tone = 'text',
}: AppBarIconAction) {
    const colors = useColors();
    const isDark = colord(colors.background).isDark();
    const { animatedStyle, onPressIn, onPressOut } = usePressAnimation(
        0.9,
        disabled,
    );
    const isNeutral = tone === 'text' || tone === 'textSecondary';
    const iconColor = disabled && isNeutral ? 'textDisabled' : tone;
    return (
        <Pressable
            onPress={disabled ? undefined : onPress}
            onPressIn={disabled ? undefined : onPressIn}
            onPressOut={disabled ? undefined : onPressOut}
            disabled={disabled}
            hitSlop={6}
            accessibilityRole="button"
            accessibilityLabel={label}
            accessibilityState={{ disabled: disabled ?? false }}
            style={[
                styles.circleBtn,
                {
                    backgroundColor: isDark
                        ? 'rgba(255, 255, 255, 0.12)'
                        : 'rgba(255, 255, 255, 0.94)',
                    borderColor: isDark
                        ? 'rgba(255, 255, 255, 0.18)'
                        : 'rgba(255, 255, 255, 0.96)',
                    boxShadow: isDark
                        ? '0 4px 12px rgba(0, 0, 0, 0.36)'
                        : '0 4px 12px rgba(0, 0, 0, 0.06)',
                },
            ]}
        >
            <Animated.View style={disabled ? undefined : animatedStyle}>
                <Icon name={icon} size="md" color={iconColor} />
            </Animated.View>
        </Pressable>
    );
}

/** 文字动作按钮：COBO 风格圆角胶囊 + 柔投影，按压 / 禁用反馈对齐圆形按钮 */
function AppBarTextButton({ action }: { action: AppBarTextAction }) {
    const colors = useColors();
    const isDark = colord(colors.background).isDark();
    const { animatedStyle, onPressIn, onPressOut } = usePressAnimation(
        pressScale.compact,
    );
    const tone = action.tone ?? 'text';
    const isNeutral = tone === 'text' || tone === 'textSecondary';
    const color = action.disabled && isNeutral ? 'textDisabled' : tone;
    return (
        <Pressable
            onPress={action.disabled ? undefined : action.onPress}
            onPressIn={action.disabled ? undefined : onPressIn}
            onPressOut={action.disabled ? undefined : onPressOut}
            disabled={action.disabled}
            accessibilityRole="button"
            accessibilityLabel={action.label}
            accessibilityState={{ disabled: action.disabled ?? false }}
            style={[
                styles.textAction,
                {
                    backgroundColor: isDark
                        ? 'rgba(255, 255, 255, 0.12)'
                        : 'rgba(255, 255, 255, 0.94)',
                    borderColor: isDark
                        ? 'rgba(255, 255, 255, 0.16)'
                        : 'rgba(255, 255, 255, 0.96)',
                    boxShadow: isDark
                        ? '0 4px 12px rgba(0, 0, 0, 0.32)'
                        : '0 4px 12px rgba(0, 0, 0, 0.05)',
                },
                action.disabled && !isNeutral
                    ? { opacity: opacity.disabled }
                    : null,
            ]}
        >
            <Animated.View style={action.disabled ? undefined : animatedStyle}>
                <Text size="sm" weight="medium" color={color}>
                    {action.label}
                </Text>
            </Animated.View>
        </Pressable>
    );
}

/** 页面头部导航条（COUI 17 无底边框悬浮圆形按钮态） */
export function AppBar({
    title,
    center,
    leading,
    actions,
    overflow,
    contentWidth,
    style,
}: AppBarProps) {
    const colors = useColors();
    const insets = useSafeAreaInsets();
    const t = useT();
    const layoutClass = useLayoutClass();
    const rowLayout = appBarRowStyleFor(layoutClass, contentWidth);
    const rowBase = useCompactHeight() ? styles.rowCompact : styles.row;
    const hasTrailing = (actions?.length ?? 0) > 0 || overflow != null;
    return (
        <View
            style={[
                styles.container,
                {
                    paddingTop: insets.top,
                    backgroundColor: colors.background,
                },
                style,
            ]}
        >
            <View style={rowLayout ? [rowBase, rowLayout] : rowBase}>
                {leading ? (
                    <View style={styles.leading}>
                        <ToolbarCircleButton
                            icon={leading.icon}
                            label={leading.label}
                            onPress={leading.onPress}
                            disabled={leading.disabled}
                            tone={leading.tone}
                        />
                    </View>
                ) : null}
                <View
                    style={[
                        styles.center,
                        leading ? styles.centerWithLeading : null,
                        hasTrailing
                            ? styles.centerWithTrailing
                            : styles.centerToGutter,
                    ]}
                >
                    {center ??
                        (title != null ? (
                            <Text
                                size="xl"
                                weight="bold"
                                numberOfLines={1}
                                style={styles.title}
                            >
                                {title}
                            </Text>
                        ) : null)}
                </View>
                <View style={styles.trailingActions}>
                    {actions?.map(action =>
                        'icon' in action ? (
                            <ToolbarCircleButton
                                key={action.label}
                                icon={action.icon}
                                label={action.label}
                                onPress={action.onPress}
                                disabled={action.disabled}
                                tone={action.tone}
                            />
                        ) : (
                            <AppBarTextButton
                                key={action.label}
                                action={action}
                            />
                        ),
                    )}
                    {overflow ? (
                        <ToolbarCircleButton
                            icon="ellipsis-vertical"
                            label={overflow.label ?? t('common.more')}
                            onPress={overflow.onPress}
                            disabled={overflow.disabled}
                        />
                    ) : null}
                </View>
            </View>
        </View>
    );
}

const styles = StyleSheet.create({
    container: {
        borderBottomWidth: 0,
    },
    row: {
        ...ROW_BASE,
        paddingHorizontal: layout.screenGutter,
        height: layout.appBarHeight,
    },
    rowCompact: {
        ...ROW_BASE,
        paddingHorizontal: layout.screenGutter,
        height: layout.appBarCompactHeight,
    },
    leading: {
        justifyContent: 'center',
    },
    circleBtn: {
        width: CIRCLE_BTN_SIZE,
        height: CIRCLE_BTN_SIZE,
        borderRadius: CIRCLE_BTN_SIZE / 2,
        borderWidth: 0.8,
        alignItems: 'center',
        justifyContent: 'center',
    },
    center: {
        flex: 1,
    },
    centerWithLeading: {
        marginLeft: 12,
    },
    centerWithTrailing: {
        marginRight: 8,
    },
    centerToGutter: {
        marginRight: 0,
    },
    title: {
        marginLeft: 2,
    },
    trailingActions: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 8,
    },
    textAction: {
        height: 36,
        borderRadius: 18,
        borderWidth: 0.8,
        paddingHorizontal: 14,
        alignItems: 'center',
        justifyContent: 'center',
    },
});
