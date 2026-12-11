/**
 * COUI 17 「我的」中心（严格对齐 COBO 纯净单行分组卡片规范）
 * 去除全部说明性副标题与小字，收敛为顶部 NAS 同步卡 + 两张无描边分组设置卡
 */
import { useNavigation } from '@react-navigation/native';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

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

const ICON_WELL_TONE = {
    blue: {
        lightBg: 'rgba(0, 128, 255, 0.14)',
        darkBg: 'rgba(26, 140, 255, 0.20)',
        color: 'primary' as const,
    },
    green: {
        lightBg: 'rgba(30, 168, 90, 0.14)',
        darkBg: 'rgba(52, 199, 116, 0.20)',
        color: 'success' as const,
    },
    orange: {
        lightBg: 'rgba(217, 119, 6, 0.14)',
        darkBg: 'rgba(255, 160, 51, 0.20)',
        color: 'warning' as const,
    },
    red: {
        lightBg: 'rgba(219, 56, 44, 0.14)',
        darkBg: 'rgba(255, 108, 97, 0.20)',
        color: 'danger' as const,
    },
    neutral: {
        lightBg: 'rgba(0, 0, 0, 0.06)',
        darkBg: 'rgba(255, 255, 255, 0.10)',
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

/** COBO 风格纯净「我的」中心 */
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
            <CouiCard padding={16}>
                <View style={styles.nasTopRow}>
                    <Text
                        style={[styles.nasTitle, { color: colors.onSurface }]}
                    >
                        NAS 同步
                    </Text>
                    <Pressable
                        onPress={() => navigation.navigate('Settings')}
                        hitSlop={8}
                    >
                        <CouiBadge
                            label={endpointText}
                            tone={
                                queue.activeEndpoint !== 'offline'
                                    ? 'success'
                                    : 'neutral'
                            }
                            dot
                        />
                    </Pressable>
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

                <View
                    style={[
                        styles.statGrid,
                        { borderTopColor: colors.dividerLine },
                    ]}
                >
                    <View style={styles.statCell}>
                        <Text
                            style={[styles.statVal, { color: colors.primary }]}
                        >
                            {queue.activeCount + queue.pendingCount}
                        </Text>
                        <Text
                            style={[
                                styles.statLbl,
                                { color: colors.onSurfaceSecondary },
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
                                { color: colors.onSurfaceSecondary },
                            ]}
                        >
                            已落盘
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
                                { color: colors.onSurfaceSecondary },
                            ]}
                        >
                            歌单
                        </Text>
                    </View>
                </View>
            </CouiCard>

            <CouiCard>
                <CouiListRow
                    leading={<MeIconWell icon="download" tone="green" />}
                    title="下载管理"
                    dividerIndent={58}
                    showChevron
                    onPress={() => navigation.navigate('DownloadManager')}
                />
                <CouiListRow
                    leading={<MeIconWell icon="puzzle" tone="blue" />}
                    title="音源插件"
                    value={String(plugins.length)}
                    dividerIndent={58}
                    showChevron
                    onPress={() => navigation.navigate('PluginManager')}
                />
                <CouiListRow
                    leading={<MeIconWell icon="database" tone="neutral" />}
                    title="备份与恢复"
                    showChevron
                    showDivider={false}
                    onPress={() => navigation.navigate('BackupRestore')}
                />
            </CouiCard>

            <CouiCard>
                <CouiListRow
                    leading={<MeIconWell icon="palette" tone="orange" />}
                    title="主题与外观"
                    dividerIndent={58}
                    showChevron
                    onPress={() => navigation.navigate('Appearance')}
                />
                <CouiListRow
                    leading={<MeIconWell icon="languages" tone="green" />}
                    title="界面语言"
                    dividerIndent={58}
                    showChevron
                    onPress={() => showLanguagePicker()}
                />
                <CouiListRow
                    leading={<MeIconWell icon="clock" tone="red" />}
                    title="定时关闭"
                    value={sleepSummary}
                    dividerIndent={58}
                    showChevron
                    onPress={() => showSleepTimerPanel()}
                />
                <CouiListRow
                    leading={<MeIconWell icon="settings" tone="blue" />}
                    title="全部设置"
                    dividerIndent={58}
                    showChevron
                    onPress={() => navigation.navigate('Settings')}
                />
                <CouiListRow
                    leading={<MeIconWell icon="info" tone="neutral" />}
                    title="关于"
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
        gap: 12,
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
    strategyRow: {
        marginTop: 12,
    },
    statGrid: {
        flexDirection: 'row',
        marginTop: 14,
        paddingTop: 12,
        borderTopWidth: 0.5,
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
        fontSize: 11.5,
        marginTop: 2,
    },
    iconWell: {
        width: 30,
        height: 30,
        borderRadius: 9,
        alignItems: 'center',
        justifyContent: 'center',
    },
});
