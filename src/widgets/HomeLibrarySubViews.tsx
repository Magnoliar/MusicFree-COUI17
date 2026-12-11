/**
 * 「曲库」视觉唱片架子视图：顶部 36dp 横向工具胶囊带与榜单入口卡
 */
import { useNavigation } from '@react-navigation/native';
import {
    Platform,
    Pressable,
    ScrollView,
    StyleSheet,
    Text,
    View,
} from 'react-native';

import { Icon } from '@/components/ui/Icon';
import { isDownloadSupported } from '@/core/download';
import { layout } from '@/design';
import { CouiCard, useCouiTheme } from '@/theme/coui17';

import type { NativeScrollEvent, NativeSyntheticEvent } from 'react-native';

/** 顶部单行 36dp 极简工具胶囊带 */
export function QuickToolStrip() {
    const navigation = useNavigation();
    const { colors } = useCouiTheme();

    const chips = [
        ...(Platform.OS === 'android'
            ? [
                  {
                      key: 'local',
                      icon: 'folder-open' as const,
                      label: '本地音乐',
                      onPress: () => navigation.navigate('LocalMusic'),
                  },
              ]
            : []),
        ...(isDownloadSupported
            ? [
                  {
                      key: 'download',
                      icon: 'download' as const,
                      label: '下载管理',
                      onPress: () => navigation.navigate('DownloadManager'),
                  },
              ]
            : []),
        {
            key: 'history',
            icon: 'history' as const,
            label: '最近播放',
            onPress: () => navigation.navigate('History'),
        },
        {
            key: 'nas',
            icon: 'database' as const,
            label: 'NAS 同步',
            onPress: () => navigation.navigate('Settings'),
        },
    ];

    return (
        <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.chipStrip}
        >
            {chips.map(c => (
                <CouiCard
                    key={c.key}
                    variant="tile"
                    onPress={c.onPress}
                    style={styles.toolChip}
                >
                    <View style={styles.toolChipInner}>
                        <Icon name={c.icon} size="xs" color="primary" />
                        <Text
                            style={[
                                styles.toolChipText,
                                { color: colors.onSurface },
                            ]}
                        >
                            {c.label}
                        </Text>
                    </View>
                </CouiCard>
            ))}
        </ScrollView>
    );
}

/** 曲库榜单分段视图 */
export function LibraryChartsView({
    header,
    topContentPad,
    bottomPad,
    onScroll,
}: {
    header: React.ReactNode;
    topContentPad: number;
    bottomPad: number;
    onScroll: (e: NativeSyntheticEvent<NativeScrollEvent>) => void;
}) {
    const navigation = useNavigation();
    const { colors } = useCouiTheme();

    return (
        <ScrollView
            onScroll={onScroll}
            scrollEventThrottle={16}
            showsVerticalScrollIndicator={false}
            contentContainerStyle={[
                styles.scrollPad,
                { paddingTop: topContentPad, paddingBottom: bottomPad },
            ]}
        >
            {header}
            <CouiCard>
                <Pressable
                    onPress={() => navigation.navigate('TopList')}
                    style={styles.chartRow}
                >
                    <View
                        style={[
                            styles.chartWell,
                            { backgroundColor: colors.successContainer },
                        ]}
                    >
                        <Icon name="trophy" size="md" color="success" />
                    </View>
                    <View style={styles.chartText}>
                        <Text
                            style={[
                                styles.chartTitle,
                                { color: colors.onSurface },
                            ]}
                        >
                            曲库歌单与热歌榜单
                        </Text>
                        <Text
                            style={[
                                styles.chartSub,
                                { color: colors.onSurfaceVariantSummary },
                            ]}
                        >
                            Navidrome 每日定制、147 个歌单与在线排行榜
                        </Text>
                    </View>
                    <Icon
                        name="chevron-right"
                        size="sm"
                        color="textSecondary"
                    />
                </Pressable>
                <View
                    style={[
                        styles.chartDivider,
                        { backgroundColor: colors.dividerLine },
                    ]}
                />
                <Pressable
                    onPress={() => navigation.navigate('RecommendPlaylists')}
                    style={styles.chartRow}
                >
                    <View
                        style={[
                            styles.chartWell,
                            { backgroundColor: colors.tertiaryContainer },
                        ]}
                    >
                        <Icon name="flame" size="md" color="primary" />
                    </View>
                    <View style={styles.chartText}>
                        <Text
                            style={[
                                styles.chartTitle,
                                { color: colors.onSurface },
                            ]}
                        >
                            插件精选歌单分类
                        </Text>
                        <Text
                            style={[
                                styles.chartSub,
                                { color: colors.onSurfaceVariantSummary },
                            ]}
                        >
                            按流派语种浏览各音源插件推荐歌单
                        </Text>
                    </View>
                    <Icon
                        name="chevron-right"
                        size="sm"
                        color="textSecondary"
                    />
                </Pressable>
            </CouiCard>
        </ScrollView>
    );
}

const styles = StyleSheet.create({
    chipStrip: {
        paddingHorizontal: layout.screenGutter,
        gap: 8,
    },
    toolChip: {
        height: 36,
        borderRadius: 18,
    },
    toolChipInner: {
        height: 36,
        paddingHorizontal: 13,
        flexDirection: 'row',
        alignItems: 'center',
        gap: 6,
    },
    toolChipText: {
        fontSize: 13,
        fontWeight: '500',
    },
    scrollPad: {
        paddingHorizontal: layout.screenGutter,
    },
    chartRow: {
        flexDirection: 'row',
        alignItems: 'center',
        paddingHorizontal: 16,
        paddingVertical: 14,
        gap: 12,
    },
    chartWell: {
        width: 36,
        height: 36,
        borderRadius: 12,
        alignItems: 'center',
        justifyContent: 'center',
    },
    chartText: {
        flex: 1,
        gap: 2,
    },
    chartTitle: {
        fontSize: 15,
        fontWeight: '600',
    },
    chartSub: {
        fontSize: 12,
    },
    chartDivider: {
        height: 0.5,
        marginLeft: 64,
        marginRight: 16,
    },
});
