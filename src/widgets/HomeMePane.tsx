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

function MeIconWell({ icon }: { icon: IconName }) {
    return <Icon name={icon} size="sm" color="text" />;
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
    const { colors, typography } = useCouiTheme();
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
            <CouiCard
                style={{
                    borderWidth: StyleSheet.hairlineWidth,
                    borderColor: colors.archiveHairline,
                }}
                padding={16}
            >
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
                        <CouiBadge label={endpointText} tone="neutral" dot />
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
                            style={[
                                styles.statVal,
                                {
                                    fontFamily:
                                        typography.editorialIndex.fontFamily,
                                },
                                { color: colors.onSurface },
                            ]}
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
                            style={[
                                styles.statVal,
                                {
                                    fontFamily:
                                        typography.editorialIndex.fontFamily,
                                },
                                { color: colors.onSurface },
                            ]}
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
                                {
                                    fontFamily:
                                        typography.editorialIndex.fontFamily,
                                },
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

            <CouiCard
                style={{
                    borderWidth: StyleSheet.hairlineWidth,
                    borderColor: colors.archiveHairline,
                }}
            >
                <CouiListRow
                    leading={<MeIconWell icon="download" />}
                    title="下载管理"
                    dividerIndent={58}
                    showChevron
                    onPress={() => navigation.navigate('DownloadManager')}
                />
                <CouiListRow
                    leading={<MeIconWell icon="puzzle" />}
                    title="音源插件"
                    value={String(plugins.length)}
                    dividerIndent={58}
                    showChevron
                    onPress={() => navigation.navigate('PluginManager')}
                />
                <CouiListRow
                    leading={<MeIconWell icon="database" />}
                    title="备份与恢复"
                    showChevron
                    showDivider={false}
                    onPress={() => navigation.navigate('BackupRestore')}
                />
            </CouiCard>

            <CouiCard
                style={{
                    borderWidth: StyleSheet.hairlineWidth,
                    borderColor: colors.archiveHairline,
                }}
            >
                <CouiListRow
                    leading={<MeIconWell icon="palette" />}
                    title="主题与外观"
                    dividerIndent={58}
                    showChevron
                    onPress={() => navigation.navigate('Appearance')}
                />
                <CouiListRow
                    leading={<MeIconWell icon="languages" />}
                    title="界面语言"
                    dividerIndent={58}
                    showChevron
                    onPress={() => showLanguagePicker()}
                />
                <CouiListRow
                    leading={<MeIconWell icon="clock" />}
                    title="定时关闭"
                    value={sleepSummary}
                    dividerIndent={58}
                    showChevron
                    onPress={() => showSleepTimerPanel()}
                />
                <CouiListRow
                    leading={<MeIconWell icon="settings" />}
                    title="全部设置"
                    dividerIndent={58}
                    showChevron
                    onPress={() => navigation.navigate('Settings')}
                />
                <CouiListRow
                    leading={<MeIconWell icon="info" />}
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
});
