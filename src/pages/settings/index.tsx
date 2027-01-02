import {
    useNavigation,
    useRoute,
    type RouteProp,
} from '@react-navigation/native';
import { useAtom } from 'jotai';
import { useCallback, useEffect, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { AppBar } from '@/components/layout/AppBar';
import { Screen } from '@/components/layout/Screen';
import { showToast } from '@/components/overlay';
import { Icon } from '@/components/ui/Icon';
import { isDownloadSupported } from '@/core/download';
import { testNasConnection, useNasHoarderQueue } from '@/core/nasHoarder';
import {
    setPlaybackPriorityStrategy,
    usePlaybackPriorityStrategy,
    type PlaybackPriorityStrategy,
} from '@/core/playbackRouter';
import { usePlugins } from '@/core/plugin';
import { layout, space } from '@/design';
import { useBackAction } from '@/hooks/useBackAction';
import { useContentColumn } from '@/hooks/useContentColumn';
import { useLayoutClass } from '@/hooks/useLayoutClass';
import { useT } from '@/i18n';
import { appVersion } from '@/infra/device';
import { triggerHaptic } from '@/infra/haptics';
import {
    CouiBadge,
    CouiCard,
    CouiListRow,
    CouiSegmented,
    useCouiTheme,
} from '@/theme/coui17';
import { useSleepTimerSummary } from '@/widgets/hooks/useSleepTimerSummary';
import { showSleepTimerPanel } from '@/widgets/overlays/SleepTimerPanel';

import { SettingsNavPane } from './components/SettingsNavPane';
import {
    PLAYBACK_SECTION,
    SETTINGS_SECTIONS,
    VISIBLE_SETTINGS_SECTIONS,
} from './lib/sections';
import { activeSectionAtom } from './store';

import type { IconName } from '@/components/ui/icons.generated';

/**
 * 路由参数：目录浏览器选完下载目录后经此回传
 * 真正消费它的是「下载」分区里的 hook；平板横屏只渲染当前分区，需先切换分区承接回传
 */
export type SettingsParams = {
    pickedDownloadDir?: string;
};

const HUB_ICON_TONE = {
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

function HubIconWell({
    icon,
    tone,
}: {
    icon: IconName;
    tone: keyof typeof HUB_ICON_TONE;
}) {
    const { isDark } = useCouiTheme();
    const spec = HUB_ICON_TONE[tone];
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

/** 独立订阅倒计时的定时关闭行，避免每秒重渲染整个设置页 */
function SleepTimerHubRow() {
    const t = useT();
    const summary = useSleepTimerSummary();
    return (
        <CouiListRow
            leading={<HubIconWell icon="clock" tone="red" />}
            title={t('sleepTimerPanel.title')}
            value={summary}
            dividerIndent={58}
            showChevron
            onPress={() => showSleepTimerPanel()}
        />
    );
}

/** 设置页顶部中枢：紧凑 NAS 连接态与策略快切 + 全部核心路由统一入口 */
function SettingsTopHub() {
    const t = useT();
    const navigation = useNavigation();
    const { colors } = useCouiTheme();
    const strategy = usePlaybackPriorityStrategy();
    const queue = useNasHoarderQueue();
    const plugins = usePlugins();
    const [probing, setProbing] = useState(false);

    const endpointLabel = probing
        ? '探测中'
        : queue.activeEndpoint === 'lan'
        ? '内网直连'
        : queue.activeEndpoint === 'wan'
        ? '外网通道'
        : '待探测';

    const handleProbe = useCallback(async () => {
        if (probing) {
            return;
        }
        setProbing(true);
        try {
            const res = await testNasConnection();
            if (res.ok) {
                const netLabel =
                    res.endpoint === 'lan' ? '内网直连' : '外网通道';
                showToast(`${netLabel}已连通`, { type: 'success' });
            } else {
                showToast(res.error ?? 'NAS 连接失败', { type: 'error' });
            }
        } catch {
            showToast('连接探测异常', { type: 'error' });
        } finally {
            setProbing(false);
        }
    }, [probing]);

    const handleStrategyChange = useCallback(
        (next: PlaybackPriorityStrategy) => {
            triggerHaptic('click');
            setPlaybackPriorityStrategy(next);
        },
        [],
    );

    return (
        <View style={styles.hubWrap}>
            <CouiCard padding={14}>
                <View style={styles.nasHeader}>
                    <Text
                        style={[styles.nasTitle, { color: colors.onSurface }]}
                    >
                        NAS 连接与路由策略
                    </Text>
                    <Pressable
                        onPress={handleProbe}
                        disabled={probing}
                        hitSlop={8}
                    >
                        <CouiBadge
                            label={endpointLabel}
                            tone={
                                queue.activeEndpoint !== 'offline'
                                    ? 'success'
                                    : 'neutral'
                            }
                            dot
                        />
                    </Pressable>
                </View>
                <View style={styles.strategyBar}>
                    <CouiSegmented<PlaybackPriorityStrategy>
                        compact
                        value={strategy}
                        onChange={handleStrategyChange}
                        options={[
                            { value: 'online-first', label: '线上优先' },
                            { value: 'nas-first', label: 'NAS 优先' },
                            { value: 'source-only', label: '仅原来源' },
                        ]}
                    />
                </View>
            </CouiCard>

            <CouiCard>
                <CouiListRow
                    leading={<HubIconWell icon="puzzle" tone="blue" />}
                    title={t('pluginManager.title')}
                    value={String(plugins.length)}
                    dividerIndent={58}
                    showChevron
                    onPress={() => navigation.navigate('PluginManager')}
                />
                {isDownloadSupported ? (
                    <CouiListRow
                        leading={<HubIconWell icon="download" tone="green" />}
                        title={t('downloadManager.title')}
                        dividerIndent={58}
                        showChevron
                        onPress={() => navigation.navigate('DownloadManager')}
                    />
                ) : null}
                <CouiListRow
                    leading={<HubIconWell icon="palette" tone="orange" />}
                    title="外观与陈列样式"
                    dividerIndent={58}
                    showChevron
                    onPress={() => navigation.navigate('Appearance')}
                />
                <CouiListRow
                    leading={<HubIconWell icon="database" tone="neutral" />}
                    title={t('home.drawer.backupRestore')}
                    dividerIndent={58}
                    showChevron
                    onPress={() => navigation.navigate('BackupRestore')}
                />
                <SleepTimerHubRow />
                <CouiListRow
                    leading={<HubIconWell icon="info" tone="neutral" />}
                    title={t('common.about')}
                    value={appVersion}
                    dividerIndent={58}
                    showChevron
                    showDivider={false}
                    onPress={() => navigation.navigate('About')}
                />
            </CouiCard>
        </View>
    );
}

/**
 * 设置页：手机 / 平板竖屏一列到底；平板横屏左栏分区目录 + 右栏当前分区
 * 顶部集成 NAS 连接态与策略快切以及全部核心功能页统一入口
 */
export default function SettingsScreen() {
    const t = useT();
    const back = useBackAction();
    const layoutClass = useLayoutClass();
    const column = useContentColumn('reading');
    const paneColumn = useContentColumn('list');
    const [activeKey, setActiveKey] = useAtom(activeSectionAtom);
    const route =
        useRoute<
            RouteProp<{ Settings: SettingsParams | undefined }, 'Settings'>
        >();
    const pickedDownloadDir = route.params?.pickedDownloadDir;
    useEffect(() => {
        if (
            pickedDownloadDir !== undefined &&
            layoutClass === 'tabletLandscape'
        ) {
            setActiveKey('download');
        }
    }, [pickedDownloadDir, layoutClass, setActiveKey]);

    if (layoutClass === 'tabletLandscape') {
        const active =
            VISIBLE_SETTINGS_SECTIONS.find(s => s.key === activeKey) ??
            PLAYBACK_SECTION;
        return (
            <Screen edges={['bottom']}>
                <AppBar title={t('settings.title')} leading={back} />
                <View style={styles.panes}>
                    <SettingsNavPane
                        sections={VISIBLE_SETTINGS_SECTIONS}
                        activeKey={active.key}
                        onSelect={setActiveKey}
                    />
                    <ScrollView
                        key={active.key}
                        style={styles.pane}
                        contentContainerStyle={[styles.paneContent, paneColumn]}
                    >
                        {active.key === 'nasSync' ||
                        active.key === 'playback' ? (
                            <SettingsTopHub />
                        ) : null}
                        <active.Component />
                    </ScrollView>
                </View>
            </Screen>
        );
    }

    return (
        <Screen edges={['bottom']}>
            <AppBar
                title={t('settings.title')}
                leading={back}
                contentWidth="reading"
            />
            <ScrollView
                contentContainerStyle={
                    column ? [styles.content, column] : styles.content
                }
            >
                <SettingsTopHub />
                {SETTINGS_SECTIONS.map(section => (
                    <section.Component key={section.key} />
                ))}
            </ScrollView>
        </Screen>
    );
}

const styles = StyleSheet.create({
    hubWrap: {
        paddingHorizontal: layout.screenGutter,
        gap: 12,
    },
    nasHeader: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        gap: 10,
    },
    nasTitle: {
        fontSize: 15,
        fontWeight: '700',
    },
    strategyBar: {
        marginTop: 10,
    },
    iconWell: {
        width: 30,
        height: 30,
        borderRadius: 9,
        alignItems: 'center',
        justifyContent: 'center',
    },
    content: {
        paddingTop: space.sm,
        paddingBottom: space.xl,
        gap: space.md,
        width: '100%',
        maxWidth: layout.listContentMaxWidth,
        alignSelf: 'center',
    },
    panes: {
        flex: 1,
        flexDirection: 'row',
    },
    pane: {
        flex: 1,
        minWidth: 0,
    },
    paneContent: {
        paddingTop: space.md,
        paddingBottom: space.xl,
        gap: space.md,
    },
});
