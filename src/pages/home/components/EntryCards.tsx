/**
 * 首页 COUI 17 快捷宫格卡片
 * 17dp 超椭圆独立卡片、等高齐整排版、统一线宽圆角图标、极简数字角标
 */
import { useState, type ReactNode } from 'react';
import { StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Icon } from '@/components/ui/Icon';
import { layout } from '@/design';
import { useCompactHeight } from '@/hooks/useCompactHeight';
import { CouiCard, useCouiTheme } from '@/theme/coui17';

import {
    entryGridColumnsFor,
    entryGridKeyFor,
    entryGridWidthFor,
    type EntryGridMeasurement,
} from '../lib/entryGrid';

import type { IconName } from '@/components/ui/icons.generated';

export type EntryTone = 'primary' | 'danger' | 'success' | 'neutral';

/** 首页快捷入口卡片数据契约 */
export interface EntryCardItem {
    key: string;
    label: string;
    icon: IconName;
    count?: number | string;
    tone?: EntryTone;
    a11yLabel: string;
    onPress: () => void;
}

const CARD_HEIGHT = 88;
const ICON_WELL = 34;
const GAP = 12;

const GRID_BASE = {
    width: '100%',
    alignSelf: 'center',
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: GAP,
    paddingHorizontal: layout.screenGutter,
} as const;

interface EntryCardsProps {
    items: readonly EntryCardItem[];
    featured?: ReactNode;
}

/** ColorOS 17 两列快捷超椭圆宫格 */
export function EntryCards({ items, featured }: EntryCardsProps) {
    const { colors } = useCouiTheme();
    const { width: windowWidth } = useWindowDimensions();
    const insets = useSafeAreaInsets();
    const isCompact = useCompactHeight();
    const [measured, setMeasured] = useState<EntryGridMeasurement | null>(null);

    const availableWidth = windowWidth - insets.left - insets.right;
    const layoutKey = entryGridKeyFor(availableWidth, isCompact);
    const gridWidth = entryGridWidthFor(availableWidth, isCompact, measured);
    const columns = entryGridColumnsFor(gridWidth, items.length);
    const contentWidth = gridWidth - layout.screenGutter * 2;
    const cardWidth = Math.floor(
        (contentWidth - GAP * (columns - 1)) / columns,
    );

    const resolveWell = (tone: EntryTone | undefined) => {
        if (tone === 'danger') {
            return { bg: colors.errorContainer, iconColor: 'danger' as const };
        }
        if (tone === 'success') {
            return {
                bg: colors.successContainer,
                iconColor: 'success' as const,
            };
        }
        if (tone === 'neutral') {
            return {
                bg: colors.secondaryContainer,
                iconColor: 'text' as const,
            };
        }
        return {
            bg: colors.tertiaryContainer,
            iconColor: 'primary' as const,
        };
    };

    return (
        <View
            style={isCompact ? styles.gridCompact : styles.grid}
            onLayout={event => {
                const width = event.nativeEvent.layout.width;
                setMeasured(prev =>
                    prev?.width === width && prev.layoutKey === layoutKey
                        ? prev
                        : { width, layoutKey },
                );
            }}
        >
            {featured}
            {items.map(item => {
                const well = resolveWell(item.tone);
                return (
                    <CouiCard
                        key={item.key}
                        variant="tile"
                        onPress={item.onPress}
                        accessibilityLabel={item.a11yLabel}
                        style={[styles.card, { width: cardWidth }]}
                    >
                        <View style={styles.topRow}>
                            <View
                                style={[
                                    styles.iconWell,
                                    { backgroundColor: well.bg },
                                ]}
                            >
                                <Icon
                                    name={item.icon}
                                    size="sm"
                                    color={well.iconColor}
                                />
                            </View>
                            {item.count !== undefined ? (
                                <Text
                                    numberOfLines={1}
                                    style={[
                                        styles.count,
                                        { color: colors.onSurface },
                                    ]}
                                >
                                    {String(item.count)}
                                </Text>
                            ) : null}
                        </View>
                        <Text
                            numberOfLines={1}
                            style={[styles.label, { color: colors.onSurface }]}
                        >
                            {item.label}
                        </Text>
                    </CouiCard>
                );
            })}
        </View>
    );
}

const styles = StyleSheet.create({
    grid: { ...GRID_BASE, maxWidth: layout.listContentMaxWidth },
    gridCompact: GRID_BASE,
    card: {
        height: CARD_HEIGHT,
        borderRadius: 20,
        paddingHorizontal: 15,
        paddingVertical: 13,
        justifyContent: 'space-between',
    },
    topRow: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
    },
    iconWell: {
        width: ICON_WELL,
        height: ICON_WELL,
        borderRadius: 12,
        alignItems: 'center',
        justifyContent: 'center',
    },
    count: {
        fontSize: 19,
        fontWeight: '600',
        lineHeight: 22,
        fontVariant: ['tabular-nums'],
    },
    label: {
        fontSize: 14,
        fontWeight: '500',
        lineHeight: 18,
    },
});
