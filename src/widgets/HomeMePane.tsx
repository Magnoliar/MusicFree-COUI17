/**
 * COUI 17 「我的」个人与库中枢页
 * 对标 COBO ProfileHubContent 与 BiliCO MeIconPalette 六色功能图标分组卡设计
 */
import { useNavigation } from '@react-navigation/native';
import { Platform, ScrollView, StyleSheet, Text, View } from 'react-native';

import { Icon } from '@/components/ui/Icon';
import { useNasHoarderQueue } from '@/core/nasHoarder';
import {
    setPlaybackPriorityStrategy,
    usePlaybackPriorityStrategy,
    type PlaybackPriorityStrategy,
} from '@/core/playbackRouter';
import { useLocalPlaylists, useStarredPlaylists } from '@/core/playlist';
import { usePlugins } from '@/core/plugin';
import { layout } from '@/design';
import {
    CouiBadge,
    CouiCard,
    CouiListRow,
    CouiSegmented,
    useCouiTheme,
} from '@/theme/coui17';
import { useScrollCollapse } from '@/widgets/hooks/useScrollCollapse';
import { useSleepTimerSummary } from '@/widgets/hooks/useSleepTimerSummary';
import { showLanguagePicker } from '@/widgets/overlays/languagePicker';
import { showSleepTimerPanel } from '@/widgets/overlays/SleepTimerPanel';

import type { IconName } from '@/components/ui/icons.generated';

/** ColorOS 17 设置页同款功能色盘 */
const ICON_WELL_TONE = {
    blue: {
        lightBg: 'rgba(0, 128, 255, 0.14)',
        darkBg: 'rgba(26, 140, 255, 0.22)',
        color: 'primary' as const,
    },
    green: {
        lightBg: 'rgba(30, 168, 90, 0.14)',
        darkBg: 'rgba(52, 199, 116, 0.22)',
        color: 'success' as const,
    },
    orange: {
        lightBg: 'rgba(217, 119, 6, 0.14)',
        darkBg: 'rgba(255, 160, 51, 0.22)',
        color: 'warning' as const,
    },
    red: {
        lightBg: 'rgba(219, 56, 44, 0.14)',
        darkBg: 'rgba(255, 108, 97, 0.22)',
        color: 'danger' as const,
    },
    neutral: {
        lightBg: 'rgba(0, 0, 0, 0.06)',
        darkBg: 'rgba(255, 255, 255, 0.12)',
        color: 'text' as const,
    },
} as const;

function MeIconWell({
    icon,
    tone,
}: {
    icon: IconName;
    tone: keyof typeof ICON_WELL_TONE;
}) {
    const { isDark } = useCouiTheme();
    const spec = ICON_WELL_TONE[tone];
    return (
        <View
            style={[
                styles.iconWell,
                { backgroundColor: isDark ? spec.darkBg : spec.lightBg },
            ]}
        >
            <Icon name={icon} size="sm" color={spec.color} />
        </View>
    );
}

/** ColorOS 17 「我的」中心 */
export function HomeMePane({
    topContentPad,
    bottomPad,
    onScrollCollapse,
}: {
    topContentPad: number;
    bottomPad: number;
    onScrollCollapse?: (collapsed: boolean) => void;
}) {
    const navigation = useNavigation();
    const { colors } = useCouiTheme();
    const handleScroll = useScrollCollapse(onScrollCollapse);
    const strategy = usePlaybackPriorityStrategy();
    const queue = useNasHoarderQueue();
    const localPlaylists = useLocalPlaylists();
    const starredPlaylists = useStarredPlaylists();
    const plugins = usePlugins();
    const sleepSummary = useSleepTimerSummary();

    const endpointText =
        queue.activeEndpoint === 'lan'
            ? '内网直连'
            : queue.activeEndpoint === 'wan'
            ? '外网通道'
            : '待探测';

    return (
        <ScrollView
            onScroll={handleScroll}
            scrollEventThrottle={16}
            showsVerticalScrollIndicator={false}
            contentContainerStyle={[
                styles.scrollContent,
                { paddingTop: topContentPad, paddingBottom: bottomPad },
            ]}
        >
            {/* 顶部 NAS 囤囤鼠同步概览大卡片（内置播放优先级快切） */}
            <CouiCard
                padding={16}
                onPress={() => navigation.navigate('Settings')}
            >
                <View style={styles.nasTopRow}>
                    <View>
                        <Text
                            style={[
                                styles.nasTitle,
                                { color: colors.onSurface },
                            ]}
                        >
                            NAS 囤囤鼠同步中心
                        </Text>
                        <Text
                            style={[
                                styles.nasSub,
                                { color: colors.onSurfaceVariantSummary },
                            ]}
                        >
                            轻量参数回传，由 NAS 宽带直拉无损入库
                        </Text>
                    </View>
                    <CouiBadge
                        label={endpointText}
                        tone={
                            queue.activeEndpoint !== 'offline'
                                ? 'success'
                                : 'neutral'
                        }
                        dot
                    />
                </View>

                <View style={styles.strategyRow}>
                    <CouiSegmented<PlaybackPriorityStrategy>
                        compact
                        value={strategy}
                        onChange={setPlaybackPriorityStrategy}
                        options={[
                            { value: 'online-first', label: '线上优先' },
                            { value: 'nas-first', label: 'NAS 优先' },
                            { value: 'source-only', label: '仅原来源' },
                        ]}
                    />
                </View>

                <View style={styles.statGrid}>
                    <View style={styles.statCell}>
                        <Text
                            style={[styles.statVal, { color: colors.primary }]}
                        >
                            {queue.activeCount + queue.pendingCount}
                        </Text>
                        <Text
                            style={[
                                styles.statLbl,
                                { color: colors.onSurfaceVariantSummary },
                            ]}
                        >
                            同步中
                        </Text>
                    </View>
                    <View style={styles.statCell}>
                        <Text
                            style={[styles.statVal, { color: colors.success }]}
                        >
                            {queue.completedCount}
                        </Text>
                        <Text
                            style={[
                                styles.statLbl,
                                { color: colors.onSurfaceVariantSummary },
                            ]}
                        >
                            本次落盘
                        </Text>
                    </View>
                    <View style={styles.statCell}>
                        <Text
                            style={[
                                styles.statVal,
                                { color: colors.onSurface },
                            ]}
                        >
                            {localPlaylists.length + starredPlaylists.length}
                        </Text>
                        <Text
                            style={[
                                styles.statLbl,
                                { color: colors.onSurfaceVariantSummary },
                            ]}
                        >
                            歌单数
                        </Text>
                    </View>
                </View>
            </CouiCard>

            {/* 分组 1：曲库与常用工具 */}
            <Text
                style={[
                    styles.groupTitle,
                    { color: colors.onSurfaceSecondary },
                ]}
            >
                曲库与常用工具
            </Text>
            <CouiCard>
                {Platform.OS === 'android' ? (
                    <CouiListRow
                        leading={<MeIconWell icon="folder-open" tone="blue" />}
                        title="本地音乐"
                        showChevron
                        onPress={() => navigation.navigate('LocalMusic')}
                    />
                ) : null}
                <CouiListRow
                    leading={<MeIconWell icon="download" tone="green" />}
                    title="下载管理"
                    showChevron
                    onPress={() => navigation.navigate('DownloadManager')}
                />
                <CouiListRow
                    leading={<MeIconWell icon="history" tone="orange" />}
                    title="最近播放"
                    showChevron
                    onPress={() => navigation.navigate('History')}
                />
                <CouiListRow
                    leading={<MeIconWell icon="clock" tone="red" />}
                    title="定时关闭"
                    value={sleepSummary}
                    showChevron
                    showDivider={false}
                    onPress={() => showSleepTimerPanel()}
                />
            </CouiCard>

            {/* 分组 2：音源插件与个性化 */}
            <Text
                style={[
                    styles.groupTitle,
                    { color: colors.onSurfaceSecondary },
                ]}
            >
                插件与界面偏好
            </Text>
            <CouiCard>
                <CouiListRow
                    leading={<MeIconWell icon="puzzle" tone="blue" />}
                    title="音源插件管理"
                    value={`已装 ${plugins.length} 个`}
                    showChevron
                    onPress={() => navigation.navigate('PluginManager')}
                />
                <CouiListRow
                    leading={<MeIconWell icon="palette" tone="orange" />}
                    title="主题与外观"
                    showChevron
                    onPress={() => navigation.navigate('Appearance')}
                />
                <CouiListRow
                    leading={<MeIconWell icon="languages" tone="green" />}
                    title="界面语言"
                    showChevron
                    onPress={() => showLanguagePicker()}
                />
                <CouiListRow
                    leading={<MeIconWell icon="database" tone="neutral" />}
                    title="备份与恢复"
                    showChevron
                    showDivider={false}
                    onPress={() => navigation.navigate('BackupRestore')}
                />
            </CouiCard>

            {/* 分组 3：系统设置 */}
            <Text
                style={[
                    styles.groupTitle,
                    { color: colors.onSurfaceSecondary },
                ]}
            >
                应用与系统
            </Text>
            <CouiCard>
                <CouiListRow
                    leading={<MeIconWell icon="settings" tone="blue" />}
                    title="全部设置"
                    subtitle="播放优先级、NAS 地址、无损落盘与缓存管理"
                    showChevron
                    onPress={() => navigation.navigate('Settings')}
                />
                <CouiListRow
                    leading={<MeIconWell icon="info" tone="neutral" />}
                    title="关于与日志"
                    showChevron
                    showDivider={false}
                    onPress={() => navigation.navigate('About')}
                />
            </CouiCard>
        </ScrollView>
    );
}

const styles = StyleSheet.create({
    scrollContent: {
        paddingHorizontal: layout.screenGutter,
        gap: 10,
    },
    nasTopRow: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        gap: 10,
    },
    nasTitle: {
        fontSize: 16,
        fontWeight: '700',
    },
    nasSub: {
        fontSize: 12,
        marginTop: 2,
    },
    strategyRow: {
        marginTop: 12,
    },
    statGrid: {
        flexDirection: 'row',
        marginTop: 14,
        paddingTop: 12,
        borderTopWidth: 0.5,
        borderTopColor: 'rgba(128, 128, 128, 0.14)',
    },
    statCell: {
        flex: 1,
        alignItems: 'center',
    },
    statVal: {
        fontSize: 19,
        fontWeight: '700',
        fontVariant: ['tabular-nums'],
    },
    statLbl: {
        fontSize: 11,
        marginTop: 2,
    },
    groupTitle: {
        fontSize: 12.5,
        fontWeight: '500',
        paddingHorizontal: 12,
        marginTop: 6,
    },
    iconWell: {
        width: 30,
        height: 30,
        borderRadius: 9,
        alignItems: 'center',
        justifyContent: 'center',
    },
});
