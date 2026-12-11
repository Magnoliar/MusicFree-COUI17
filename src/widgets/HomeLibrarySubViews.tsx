/**
 * 「曲库」2x2 快捷功能砖格：图标 + 短标题 + 数字，零解释性小字
 */
import { useNavigation } from '@react-navigation/native';
import { Platform, StyleSheet, Text, View } from 'react-native';

import { Icon } from '@/components/ui/Icon';
import { layout } from '@/design';
import { CouiCard, useCouiTheme } from '@/theme/coui17';
import { showActionSheetPanel } from '@/widgets/overlays/ActionSheetPanel';

import type { IconName } from '@/components/ui/icons.generated';

interface QuickTileSpec {
    key: string;
    icon: IconName;
    title: string;
    countText?: string;
    tone: 'danger' | 'warning' | 'primary' | 'success';
    onPress: () => void;
}

/** 曲库顶部 2x2 快捷砖格 */
export function LibraryQuickGrid({
    favoriteCount,
    historyCount,
    onOpenFavorite,
}: {
    favoriteCount: number;
    historyCount: number;
    onOpenFavorite: () => void;
}) {
    const navigation = useNavigation();
    const { colors, isDark } = useCouiTheme();

    const toneColors: Record<
        QuickTileSpec['tone'],
        { bg: string; icon: 'danger' | 'warning' | 'primary' | 'success' }
    > = {
        danger: {
            bg: isDark ? 'rgba(255,108,97,0.18)' : 'rgba(219,56,44,0.12)',
            icon: 'danger',
        },
        warning: {
            bg: isDark ? 'rgba(255,160,51,0.18)' : 'rgba(217,119,6,0.12)',
            icon: 'warning',
        },
        primary: {
            bg: colors.tertiaryContainer,
            icon: 'primary',
        },
        success: {
            bg: isDark ? 'rgba(52,199,116,0.18)' : 'rgba(30,168,90,0.12)',
            icon: 'success',
        },
    };

    const openChartsHub = () => {
        showActionSheetPanel({
            title: '榜单与广场',
            items: [
                {
                    icon: 'trophy',
                    label: '热歌榜单',
                    onPress: () => navigation.navigate('TopList'),
                },
                {
                    icon: 'flame',
                    label: '推荐歌单广场',
                    onPress: () => navigation.navigate('RecommendPlaylists'),
                },
            ],
        });
    };

    const tiles: QuickTileSpec[] = [
        {
            key: 'favorite',
            icon: 'heart-filled',
            title: '我喜欢的',
            countText: `${favoriteCount}`,
            tone: 'danger',
            onPress: onOpenFavorite,
        },
        {
            key: 'history',
            icon: 'history',
            title: '最近播放',
            countText: `${historyCount}`,
            tone: 'warning',
            onPress: () => navigation.navigate('History'),
        },
        {
            key: 'local',
            icon: Platform.OS === 'android' ? 'folder-open' : 'download',
            title: Platform.OS === 'android' ? '本地音乐' : '下载管理',
            tone: 'primary',
            onPress: () =>
                navigation.navigate(
                    Platform.OS === 'android'
                        ? 'LocalMusic'
                        : 'DownloadManager',
                ),
        },
        {
            key: 'charts',
            icon: 'trophy',
            title: '榜单广场',
            tone: 'success',
            onPress: openChartsHub,
        },
    ];

    return (
        <View style={styles.grid}>
            {tiles.map(tile => {
                const palette = toneColors[tile.tone];
                return (
                    <CouiCard
                        key={tile.key}
                        variant="tile"
                        padding={14}
                        onPress={tile.onPress}
                        style={styles.tile}
                    >
                        <View style={styles.topRow}>
                            <View
                                style={[
                                    styles.iconWell,
                                    { backgroundColor: palette.bg },
                                ]}
                            >
                                <Icon
                                    name={tile.icon}
                                    size="sm"
                                    color={palette.icon}
                                />
                            </View>
                            {tile.countText !== undefined ? (
                                <Text
                                    style={[
                                        styles.countText,
                                        { color: colors.onSurfaceSecondary },
                                    ]}
                                >
                                    {tile.countText}
                                </Text>
                            ) : null}
                        </View>
                        <Text
                            numberOfLines={1}
                            style={[
                                styles.tileTitle,
                                { color: colors.onSurface },
                            ]}
                        >
                            {tile.title}
                        </Text>
                    </CouiCard>
                );
            })}
        </View>
    );
}

const styles = StyleSheet.create({
    grid: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        paddingHorizontal: layout.screenGutter,
        gap: 10,
    },
    tile: {
        width: '48%',
        flexGrow: 1,
        height: 82,
        justifyContent: 'space-between',
    },
    topRow: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
    },
    iconWell: {
        width: 30,
        height: 30,
        borderRadius: 10,
        alignItems: 'center',
        justifyContent: 'center',
    },
    countText: {
        fontSize: 13,
        fontWeight: '600',
        fontVariant: ['tabular-nums'],
    },
    tileTitle: {
        fontSize: 14.5,
        fontWeight: '600',
    },
});
