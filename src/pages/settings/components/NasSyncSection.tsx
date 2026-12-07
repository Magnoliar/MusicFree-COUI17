/**
 * 设置页「NAS 囤囤鼠同步中心」分区（COUI 17 分组卡片美学）
 * 集成播放优先级分段切换、4 大自动落盘开关、轻量参数直拉无损模式、内外网双地址与 Token 配置、
 * 一键测试连接、一键导入增强版 Navidrome 插件以及实时同步队列与入库历史抽屉
 */
import { useCallback, useState } from 'react';
import {
    ActivityIndicator,
    Pressable,
    StyleSheet,
    Text,
    View,
} from 'react-native';

import { showToast } from '@/components/overlay';
import { config, useConfig } from '@/core/config';
import {
    getEnhancedNavidromePluginUrl,
    testNasConnection,
    useNasHoarderQueue,
    type NasConnectionTestResult,
} from '@/core/nasHoarder';
import {
    setPlaybackPriorityStrategy,
    usePlaybackPriorityStrategy,
    type PlaybackPriorityStrategy,
} from '@/core/playbackRouter';
import { pluginManager } from '@/core/plugin';
import {
    CouiBadge,
    CouiCard,
    CouiGroupHeader,
    CouiListRow,
    CouiSegmented,
    CouiSwitch,
    useCouiTheme,
} from '@/theme/coui17';
import { showTextPromptPanel } from '@/widgets/overlays/TextPromptPanel';

import { NasSyncQueueSheet } from './NasSyncQueueSheet';

const STRATEGY_DESCRIPTIONS: Record<PlaybackPriorityStrategy, string> = {
    'online-first':
        '优先经线上源高速起播，置信度不足或源失效时无缝切至自家 Navidrome 原盘。',
    'nas-first':
        '优先播自家 Navidrome 无损原盘，本地库未命中时自动切至线上源。',
    'source-only': '严格按当前点击的来源直接播放，不做跨源路由切换。',
};

function stripProtocol(url: string | undefined): string {
    if (!url) {
        return '未配置';
    }
    return url.replace(/^https?:\/\//i, '');
}

/** ColorOS 17 风格 NAS 囤囤鼠同步中心设置分区 */
export function NasSyncSection() {
    const { colors } = useCouiTheme();
    const strategy = usePlaybackPriorityStrategy();
    const queue = useNasHoarderQueue();

    const hoardOnDownload = useConfig('nas.hoardOnDownload') ?? true;
    const hoardOnFavorite = useConfig('nas.hoardOnFavorite') ?? true;
    const hoardOnPlaylistAdd = useConfig('nas.hoardOnPlaylistAdd') ?? true;
    const hoardOnPlay80 = useConfig('nas.hoardOnPlay80') ?? true;
    const preferLosslessForNas = useConfig('nas.preferLosslessForNas') ?? true;
    const lanUrl = useConfig('nas.lanUrl') ?? 'http://192.168.50.36:3105';
    const wanUrl = useConfig('nas.wanUrl') ?? 'https://music6.pigggg.fun:18443';
    const wanFallbackUrl =
        useConfig('nas.wanFallbackUrl') ?? 'https://music.pigggg.fun';
    const token = useConfig('nas.token') ?? '';
    const navidromePlatform = useConfig('nas.navidromePlatform') ?? 'Navidrome';

    const [testing, setTesting] = useState(false);
    const [importing, setImporting] = useState(false);
    const [lastConn, setLastConn] = useState<NasConnectionTestResult | null>(
        null,
    );
    const [sheetVisible, setSheetVisible] = useState(false);
    const [sheetTab, setSheetTab] = useState<'queue' | 'history'>('queue');

    const editStringConfig = useCallback(
        (
            key:
                | 'nas.lanUrl'
                | 'nas.wanUrl'
                | 'nas.wanFallbackUrl'
                | 'nas.token'
                | 'nas.navidromePlatform',
            title: string,
            placeholder: string,
            currentVal: string,
        ) => {
            showTextPromptPanel<string>({
                title,
                placeholder,
                defaultValue: currentVal,
                onSubmit: async val => {
                    config.set(key, val.trim());
                    return { ok: true, result: val.trim() };
                },
            });
        },
        [],
    );

    const handleTestConnection = useCallback(async () => {
        if (testing) {
            return;
        }
        setTesting(true);
        try {
            const res = await testNasConnection();
            setLastConn(res);
            if (res.ok) {
                const netLabel =
                    res.endpoint === 'lan' ? '内网直连' : '外网通道';
                const latency =
                    res.latencyMs !== undefined ? ` ${res.latencyMs}ms` : '';
                showToast(`${netLabel}已连通${latency}`, { type: 'success' });
            } else {
                showToast(res.error ?? '双网探测均未连通，请检查地址与网络', {
                    type: 'error',
                });
            }
        } catch {
            showToast('连接测试异常', { type: 'error' });
        } finally {
            setTesting(false);
        }
    }, [testing]);

    const handleImportNavidromePlugin = useCallback(async () => {
        if (importing) {
            return;
        }
        const pluginUrl = getEnhancedNavidromePluginUrl();
        if (!pluginUrl) {
            showToast('请先配置有效的内网或外网 NAS 地址', { type: 'warning' });
            return;
        }
        setImporting(true);
        try {
            const results = await pluginManager.installFromUrl(pluginUrl);
            const ok = results.some(r => r.ok);
            if (ok) {
                showToast('增强版 Navidrome 插件导入成功', { type: 'success' });
            } else {
                showToast('插件导入未完成，请确认服务端已运行', {
                    type: 'error',
                });
            }
        } catch {
            showToast('插件导入失败，请先测试双网连接', { type: 'error' });
        } finally {
            setImporting(false);
        }
    }, [importing]);

    const openDrawer = useCallback((nextTab: 'queue' | 'history') => {
        setSheetTab(nextTab);
        setSheetVisible(true);
    }, []);

    const connBadgeLabel = lastConn?.ok
        ? `${lastConn.endpoint === 'lan' ? '内网' : '外网'} ${
              lastConn.latencyMs ?? 0
          }ms`
        : queue.activeEndpoint === 'lan'
        ? '内网就绪'
        : queue.activeEndpoint === 'wan'
        ? '外网就绪'
        : '待探测';

    const connBadgeTone =
        lastConn?.ok || queue.activeEndpoint !== 'offline'
            ? 'success'
            : 'neutral';

    return (
        <View style={styles.root}>
            <CouiGroupHeader
                first
                title="NAS 囤囤鼠同步中心 | 播放优先级策略"
                trailing={
                    <CouiBadge
                        label={connBadgeLabel}
                        tone={connBadgeTone}
                        dot
                    />
                }
            />
            <CouiCard padding={16}>
                <CouiSegmented<PlaybackPriorityStrategy>
                    value={strategy}
                    onChange={setPlaybackPriorityStrategy}
                    options={[
                        { value: 'online-first', label: '线上优先' },
                        { value: 'nas-first', label: 'NAS 优先' },
                        { value: 'source-only', label: '仅原来源' },
                    ]}
                />
                <Text
                    style={[
                        styles.strategyHint,
                        { color: colors.onSurfaceSecondary },
                    ]}
                >
                    {STRATEGY_DESCRIPTIONS[strategy]}
                </Text>
            </CouiCard>

            <CouiGroupHeader title="自动落盘触发器" />
            <CouiCard>
                <CouiListRow
                    title="下载歌曲时自动入库"
                    trailing={
                        <CouiSwitch
                            checked={hoardOnDownload}
                            onCheckedChange={v =>
                                config.set('nas.hoardOnDownload', v)
                            }
                            accessibilityLabel="下载歌曲时自动入库"
                        />
                    }
                    onPress={() =>
                        config.set('nas.hoardOnDownload', !hoardOnDownload)
                    }
                />
                <CouiListRow
                    title="红心收藏时自动入库"
                    trailing={
                        <CouiSwitch
                            checked={hoardOnFavorite}
                            onCheckedChange={v =>
                                config.set('nas.hoardOnFavorite', v)
                            }
                            accessibilityLabel="红心收藏时自动入库"
                        />
                    }
                    onPress={() =>
                        config.set('nas.hoardOnFavorite', !hoardOnFavorite)
                    }
                />
                <CouiListRow
                    title="加入自建歌单时自动入库"
                    trailing={
                        <CouiSwitch
                            checked={hoardOnPlaylistAdd}
                            onCheckedChange={v =>
                                config.set('nas.hoardOnPlaylistAdd', v)
                            }
                            accessibilityLabel="加入自建歌单时自动入库"
                        />
                    }
                    onPress={() =>
                        config.set(
                            'nas.hoardOnPlaylistAdd',
                            !hoardOnPlaylistAdd,
                        )
                    }
                />
                <CouiListRow
                    title="完整播放超 80% 静默入库"
                    subtitle="单曲防抖且自动跳过自家 Navidrome 来源"
                    showDivider={false}
                    trailing={
                        <CouiSwitch
                            checked={hoardOnPlay80}
                            onCheckedChange={v =>
                                config.set('nas.hoardOnPlay80', v)
                            }
                            accessibilityLabel="完整播放超 80% 静默入库"
                        />
                    }
                    onPress={() =>
                        config.set('nas.hoardOnPlay80', !hoardOnPlay80)
                    }
                />
            </CouiCard>

            <CouiGroupHeader title="音质与入库模式" />
            <CouiCard>
                <CouiListRow
                    title="入库优先抓取无损音质"
                    subtitle="试听省流时仍为 NAS 解析 FLAC 原盘"
                    trailing={
                        <CouiSwitch
                            checked={preferLosslessForNas}
                            onCheckedChange={v =>
                                config.set('nas.preferLosslessForNas', v)
                            }
                            accessibilityLabel="入库优先抓取无损音质"
                        />
                    }
                    onPress={() =>
                        config.set(
                            'nas.preferLosslessForNas',
                            !preferLosslessForNas,
                        )
                    }
                />
                <CouiListRow
                    title="NAS 宽带直拉无损"
                    subtitle="仅传轻量参数，由 NAS 宽带直拉无损落盘，零手机上传流量"
                    showDivider={false}
                    trailing={<CouiBadge label="零上传流量" tone="success" />}
                />
            </CouiCard>

            <CouiGroupHeader title="服务端点与插件" />
            <CouiCard>
                <CouiListRow
                    title="内网地址"
                    value={stripProtocol(lanUrl)}
                    showChevron
                    onPress={() =>
                        editStringConfig(
                            'nas.lanUrl',
                            '内网服务地址',
                            'http://192.168.50.36:3105',
                            lanUrl,
                        )
                    }
                />
                <CouiListRow
                    title="外网主地址"
                    value={stripProtocol(wanUrl)}
                    showChevron
                    onPress={() =>
                        editStringConfig(
                            'nas.wanUrl',
                            '外网主服务地址',
                            'https://music6.pigggg.fun:18443',
                            wanUrl,
                        )
                    }
                />
                <CouiListRow
                    title="外网备用地址"
                    value={stripProtocol(wanFallbackUrl)}
                    showChevron
                    onPress={() =>
                        editStringConfig(
                            'nas.wanFallbackUrl',
                            '外网备用地址',
                            'https://music.pigggg.fun',
                            wanFallbackUrl,
                        )
                    }
                />
                <CouiListRow
                    title="访问令牌"
                    value={token ? '已配置' : '未配置'}
                    showChevron
                    onPress={() =>
                        editStringConfig(
                            'nas.token',
                            'NAS 入库访问令牌',
                            '输入 X-Intake-Token',
                            token,
                        )
                    }
                />
                <CouiListRow
                    title="Navidrome 插件标识"
                    value={navidromePlatform}
                    showChevron
                    onPress={() =>
                        editStringConfig(
                            'nas.navidromePlatform',
                            'Navidrome 插件平台名',
                            'Navidrome',
                            navidromePlatform,
                        )
                    }
                />
                <View style={styles.cardActionRow}>
                    <Pressable
                        onPress={handleTestConnection}
                        disabled={testing}
                        style={[
                            styles.pillBtn,
                            { backgroundColor: colors.secondaryContainer },
                        ]}
                    >
                        {testing ? (
                            <ActivityIndicator
                                size="small"
                                color={colors.onSurface}
                            />
                        ) : (
                            <Text
                                style={[
                                    styles.pillBtnText,
                                    { color: colors.onSurface },
                                ]}
                            >
                                测试双网连接
                            </Text>
                        )}
                    </Pressable>
                    <Pressable
                        onPress={handleImportNavidromePlugin}
                        disabled={importing}
                        style={[
                            styles.pillBtn,
                            { backgroundColor: colors.primary },
                        ]}
                    >
                        {importing ? (
                            <ActivityIndicator
                                size="small"
                                color={colors.onPrimary}
                            />
                        ) : (
                            <Text
                                style={[
                                    styles.pillBtnText,
                                    { color: colors.onPrimary },
                                ]}
                            >
                                导入增强插件
                            </Text>
                        )}
                    </Pressable>
                </View>
            </CouiCard>

            <CouiGroupHeader
                title="实时同步队列"
                trailing={
                    <Pressable
                        onPress={() => openDrawer('history')}
                        hitSlop={8}
                    >
                        <Text
                            style={[
                                styles.headerAction,
                                { color: colors.primary },
                            ]}
                        >
                            查看历史
                        </Text>
                    </Pressable>
                }
            />
            <CouiCard onPress={() => openDrawer('queue')}>
                <View style={styles.statsRow}>
                    <View style={styles.statCell}>
                        <Text
                            style={[styles.statVal, { color: colors.primary }]}
                        >
                            {queue.activeCount + queue.pendingCount}
                        </Text>
                        <Text
                            style={[
                                styles.statLabel,
                                { color: colors.onSurfaceVariantSummary },
                            ]}
                        >
                            正在入库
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
                                styles.statLabel,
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
                                {
                                    color:
                                        queue.failedCount > 0
                                            ? colors.error
                                            : colors.onSurface,
                                },
                            ]}
                        >
                            {queue.failedCount}
                        </Text>
                        <Text
                            style={[
                                styles.statLabel,
                                { color: colors.onSurfaceVariantSummary },
                            ]}
                        >
                            待重试
                        </Text>
                    </View>
                </View>
                <CouiListRow
                    title="打开同步队列与失败重试抽屉"
                    subtitle="查看实时入库进度、失败重试与最近落盘账本"
                    showChevron
                    showDivider={false}
                />
            </CouiCard>

            <NasSyncQueueSheet
                visible={sheetVisible}
                initialTab={sheetTab}
                onClose={() => setSheetVisible(false)}
            />
        </View>
    );
}

const styles = StyleSheet.create({
    root: {
        paddingHorizontal: 16,
    },
    strategyHint: {
        fontSize: 12,
        lineHeight: 18,
        marginTop: 10,
    },
    cardActionRow: {
        flexDirection: 'row',
        gap: 10,
        paddingHorizontal: 16,
        paddingVertical: 14,
    },
    pillBtn: {
        flex: 1,
        height: 40,
        borderRadius: 20,
        alignItems: 'center',
        justifyContent: 'center',
        paddingHorizontal: 12,
    },
    pillBtnText: {
        fontSize: 13,
        fontWeight: '600',
    },
    headerAction: {
        fontSize: 12,
        fontWeight: '500',
    },
    statsRow: {
        flexDirection: 'row',
        paddingVertical: 14,
        paddingHorizontal: 8,
    },
    statCell: {
        flex: 1,
        alignItems: 'center',
    },
    statVal: {
        fontSize: 20,
        fontWeight: '600',
        fontVariant: ['tabular-nums'],
    },
    statLabel: {
        fontSize: 11,
        marginTop: 3,
    },
});
