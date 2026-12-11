import { type ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';

import { layout, space, useColors } from '@/design';
import { colord } from '@/utils/color';

import { Text } from './Text';

import type { Colors, fontSize, fontWeight } from '@/design';

/** 区块标题的一档刻度：排版三件套 + 横向留白 + 上下节奏 */
interface HeadingStyle {
    size: keyof typeof fontSize;
    weight: keyof typeof fontWeight;
    /** 语义色 key，由组件解析成实际色值 */
    color: keyof Colors;
    /** 标题行横向留白；内容的横向留白由子节点自理 */
    gutter: number;
    /** 标题行最小高度 */
    minHeight: number;
    /** 直接子节点之间的距离 */
    gap: number;
    /** 标题下方额外追加的距离 */
    gapAfterHeading: number;
    cardGroup: boolean;
}

/**
 * COUI 17 标题两档：
 * title：COBO / ColorOS 设置二级小标题 + 自动包裹 24dp 圆角纯白/半透炭灰分组卡片
 * label：弹出面板内联分类标签（不套外层卡片）
 */
const headingStyles = {
    title: {
        size: 'sm',
        weight: 'medium',
        color: 'textSecondary',
        gutter: 28,
        minHeight: 28,
        gap: 0,
        gapAfterHeading: 6,
        cardGroup: true,
    },
    label: {
        size: 'sm',
        weight: 'medium',
        color: 'textSecondary',
        gutter: 0,
        minHeight: 0,
        gap: space.xs,
        gapAfterHeading: space.xs,
        cardGroup: false,
    },
} as const satisfies Record<string, HeadingStyle>;

interface SectionProps {
    title: string;
    heading?: keyof typeof headingStyles;
    trailing?: ReactNode;
    children: ReactNode;
}

/** COUI 17 分组容器：title 档自动套 24dp 圆角分组卡片，统一设置与工具页观感 */
export function Section({
    title,
    heading = 'title',
    trailing,
    children,
}: SectionProps) {
    const colors = useColors();
    const isDark = colord(colors.background).isDark();
    const headingStyle = headingStyles[heading];

    const body = headingStyle.cardGroup ? (
        <View
            style={[
                styles.cardGroup,
                {
                    backgroundColor: colors.surface,
                    borderWidth: isDark ? 0.5 : 0,
                    borderColor: isDark ? colors.border : 'transparent',
                    boxShadow: isDark
                        ? '0 4px 16px rgba(0, 0, 0, 0.28)'
                        : '0 2px 12px rgba(0, 0, 0, 0.03)',
                },
            ]}
        >
            {children}
        </View>
    ) : (
        children
    );

    return (
        <View style={{ gap: headingStyle.gap }}>
            <View
                style={[
                    styles.head,
                    {
                        paddingHorizontal: headingStyle.gutter,
                        minHeight: headingStyle.minHeight,
                        marginBottom: headingStyle.gapAfterHeading,
                    },
                ]}
            >
                <Text
                    size={headingStyle.size}
                    weight={headingStyle.weight}
                    color={headingStyle.color}
                    accessibilityRole="header"
                >
                    {title}
                </Text>
                {trailing}
            </View>
            {body}
        </View>
    );
}

const styles = StyleSheet.create({
    head: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
    },
    cardGroup: {
        marginHorizontal: layout.screenGutter,
        borderRadius: 24,
        overflow: 'hidden',
    },
});
