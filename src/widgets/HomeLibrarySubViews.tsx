/**
 * 「曲库」myMusic 左高右双非对称 Bento 快捷中枢
 * 精确像素宽高计算，零解释性小字，零边框错位
 */
import { useNavigation } from '@react-navigation/native';
import {
    Platform,
    StyleSheet,
    Text,
    useWindowDimensions,
    View,
} from 'react-native';

import { Icon } from '@/components/ui/Icon';
import { layout } from '@/design';
import { CouiCard, useCouiTheme } from '@/theme/coui17';
import { showActionSheetPanel } from '@/widgets/overlays/ActionSheetPanel';

/** 曲库顶部 myMusic 左高右双非对称 Bento 网格 + 榜单入口条 */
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
    const { width } = useWindowDimensions();

    const gap = 10;
    const colWidth = Math.floor((width - layout.screenGutter * 2 - gap) / 2);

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

    const favBg = isDark
        ? 'rgba(26, 140, 255, 0.18)'
        : 'rgba(0, 128, 255, 0.11)';

    return (
        <View style={styles.root}>
            <View style={[styles.bentoRow, { gap }]}>
                {/* 左高卡：我喜欢的 */}
                <CouiCard
                    variant="tile"
                    padding={16}
                    onPress={onOpenFavorite}
                    style={[
                        styles.tallCard,
                        { width: colWidth, backgroundColor: favBg },
                    ]}
                >
                    <View
                        style={[
                            styles.heartBadge,
                            { backgroundColor: colors.primary },
                        ]}
                    >
                        <Icon name="heart-filled" size="sm" color="#FFFFFF" />
                    </View>
                    <View>
                        <Text
                            style={[
                                styles.tallCount,
                                { color: colors.onSurface },
                            ]}
                        >
                            {favoriteCount}
                        </Text>
                        <Text
                            numberOfLines={1}
                            style={[
                                styles.tallLabel,
                                { color: colors.onSurfaceSecondary },
                            ]}
                        >
                            我喜欢的
                        </Text>
                    </View>
                </CouiCard>

                {/* 右侧上下双卡：最近播放 + 本地/下载 */}
                <View style={[styles.rightCol, { width: colWidth, gap }]}>
                    <CouiCard
                        variant="tile"
                        padding={14}
                        onPress={() => navigation.navigate('History')}
                        style={styles.smallCard}
                    >
                        <View style={styles.smallTop}>
                            <View
                                style={[
                                    styles.smallWell,
                                    {
                                        backgroundColor:
                                            colors.warningContainer,
                                    },
                                ]}
                            >
                                <Icon
                                    name="history"
                                    size="xs"
                                    color="warning"
                                />
                            </View>
                            <Text
                                style={[
                                    styles.smallCount,
                                    { color: colors.onSurfaceSecondary },
                                ]}
                            >
                                {historyCount}
                            </Text>
                        </View>
                        <Text
                            numberOfLines={1}
                            style={[
                                styles.smallTitle,
                                { color: colors.onSurface },
                            ]}
                        >
                            最近播放
                        </Text>
                    </CouiCard>

                    <CouiCard
                        variant="tile"
                        padding={14}
                        onPress={() =>
                            navigation.navigate(
                                Platform.OS === 'android'
                                    ? 'LocalMusic'
                                    : 'DownloadManager',
                            )
                        }
                        style={styles.smallCard}
                    >
                        <View style={styles.smallTop}>
                            <View
                                style={[
                                    styles.smallWell,
                                    {
                                        backgroundColor:
                                            colors.successContainer,
                                    },
                                ]}
                            >
                                <Icon
                                    name={
                                        Platform.OS === 'android'
                                            ? 'folder-open'
                                            : 'download'
                                    }
                                    size="xs"
                                    color="success"
                                />
                            </View>
                        </View>
                        <Text
                            numberOfLines={1}
                            style={[
                                styles.smallTitle,
                                { color: colors.onSurface },
                            ]}
                        >
                            {Platform.OS === 'android'
                                ? '本地音乐'
                                : '下载管理'}
                        </Text>
                    </CouiCard>
                </View>
            </View>

            {/* 底部榜单与广场极简条 */}
            <CouiCard
                variant="tile"
                padding={14}
                onPress={openChartsHub}
                style={styles.chartsStrip}
            >
                <View style={styles.chartsLeft}>
                    <View
                        style={[
                            styles.smallWell,
                            { backgroundColor: colors.tertiaryContainer },
                        ]}
                    >
                        <Icon name="trophy" size="xs" color="primary" />
                    </View>
                    <Text
                        style={[
                            styles.chartsTitle,
                            { color: colors.onSurface },
                        ]}
                    >
                        榜单与歌单广场
                    </Text>
                </View>
                <Icon name="chevron-right" size="sm" color="textSecondary" />
            </CouiCard>
        </View>
    );
}

const styles = StyleSheet.create({
    root: {
        paddingHorizontal: layout.screenGutter,
        gap: 10,
    },
    bentoRow: {
        flexDirection: 'row',
        alignItems: 'stretch',
    },
    tallCard: {
        height: 158,
        justifyContent: 'space-between',
    },
    heartBadge: {
        width: 38,
        height: 38,
        borderRadius: 19,
        alignItems: 'center',
        justifyContent: 'center',
    },
    tallCount: {
        fontSize: 30,
        fontWeight: '700',
        fontVariant: ['tabular-nums'],
        lineHeight: 34,
    },
    tallLabel: {
        fontSize: 13.5,
        fontWeight: '600',
        marginTop: 2,
    },
    rightCol: {
        justifyContent: 'space-between',
    },
    smallCard: {
        height: 74,
        justifyContent: 'space-between',
    },
    smallTop: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
    },
    smallWell: {
        width: 26,
        height: 26,
        borderRadius: 8,
        alignItems: 'center',
        justifyContent: 'center',
    },
    smallCount: {
        fontSize: 13,
        fontWeight: '600',
        fontVariant: ['tabular-nums'],
    },
    smallTitle: {
        fontSize: 14,
        fontWeight: '600',
    },
    chartsStrip: {
        height: 54,
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
    },
    chartsLeft: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 10,
    },
    chartsTitle: {
        fontSize: 14.5,
        fontWeight: '600',
    },
});
