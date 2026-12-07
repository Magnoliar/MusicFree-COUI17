/**
 * NAS 囤囤鼠实时同步队列与最近入库历史抽屉
 * 采用 COUI 17 底部毛玻璃抽屉 + 分段切换器，支持一键重试失败任务与清理已完成项
 * 仅传轻量参数交由 NAS 宽带直拉无损落盘，无手机音频上传状态
 */
import { useCallback, useEffect, useState } from 'react';
import {
    ActivityIndicator,
    Pressable,
    StyleSheet,
    Text,
    View,
} from 'react-native';

import { showToast } from '@/components/overlay';
import {
    clearCompletedItems,
    fetchNasHistory,
    retryFailedItems,
    useNasHoarderQueue,
    type HoardTaskStatus,
    type NasHistoryEntry,
} from '@/core/nasHoarder';
import {
    CouiBadge,
    CouiCard,
    CouiListRow,
    CouiSegmented,
    CouiSheet,
    useCouiTheme,
    type CouiBadgeTone,
} from '@/theme/coui17';

type SheetTab = 'queue' | 'history';

function statusMeta(status: HoardTaskStatus): {
    label: string;
    tone: CouiBadgeTone;
} {
    switch (status) {
        case 'pending':
            return { label: '排队中', tone: 'neutral' };
        case 'checking':
            return { label: '查重中', tone: 'primary' };
        case 'ingesting':
            return { label: 'NAS 抓取中', tone: 'primary' };
        case 'done':
            return { label: '已入库', tone: 'success' };
        case 'skipped_lossless':
            return { label: '已有无损', tone: 'success' };
        case 'failed':
            return { label: '失败', tone: 'danger' };
        default:
            return { label: '同步中', tone: 'primary' };
    }
}

function formatHistoryTime(raw: string | number): string {
    const date = new Date(raw);
    if (Number.isNaN(date.getTime())) {
        return '';
    }
    const m = String(date.getMonth() + 1).padStart(2, '0');
    const d = String(date.getDate()).padStart(2, '0');
    const hh = String(date.getHours()).padStart(2, '0');
    const mm = String(date.getMinutes()).padStart(2, '0');
    return `${m}-${d} ${hh}:${mm}`;
}

export interface NasSyncQueueSheetProps {
    visible: boolean;
    initialTab?: SheetTab;
    onClose: () => void;
}

/** 实时同步队列与远端入库历史底部抽屉 */
export function NasSyncQueueSheet({
    visible,
    initialTab = 'queue',
    onClose,
}: NasSyncQueueSheetProps) {
    const { colors } = useCouiTheme();
    const queue = useNasHoarderQueue();
    const [tab, setTab] = useState<SheetTab>(initialTab);
    const [historyItems, setHistoryItems] = useState<
        readonly NasHistoryEntry[]
    >([]);
    const [historyTotal, setHistoryTotal] = useState(0);
    const [loadingHistory, setLoadingHistory] = useState(false);

    useEffect(() => {
        if (visible) {
            setTab(initialTab);
        }
    }, [visible, initialTab]);

    const loadHistory = useCallback(async () => {
        setLoadingHistory(true);
        try {
            const res = await fetchNasHistory();
            setHistoryItems(res.items);
            setHistoryTotal(res.totalIngested);
        } catch {
            showToast('读取入库历史失败', { type: 'error' });
        } finally {
            setLoadingHistory(false);
        }
    }, []);

    useEffect(() => {
        if (visible && tab === 'history') {
            loadHistory().catch(() => undefined);
        }
    }, [visible, tab, loadHistory]);

    const handleRetryAll = useCallback(() => {
        retryFailedItems()
            .then(() => {
                showToast('已重新拉起失败任务', { type: 'success' });
            })
            .catch(() => {
                showToast('重试失败', { type: 'error' });
            });
    }, []);

    const handleClearCompleted = useCallback(() => {
        clearCompletedItems();
        showToast('已清理已完成记录', { type: 'info' });
    }, []);

    const subtitle =
        tab === 'queue'
            ? `队列 ${queue.tasks.length} 项 | 失败 ${queue.failedCount} 项`
            : `NAS 累计已落盘 ${historyTotal} 首`;

    return (
        <CouiSheet
            visible={visible}
            title="同步队列与入库历史"
            subtitle={subtitle}
            onClose={onClose}
        >
            <CouiSegmented<SheetTab>
                value={tab}
                onChange={setTab}
                options={[
                    { value: 'queue', label: '实时同步队列' },
                    { value: 'history', label: '最近入库历史' },
                ]}
            />

            {tab === 'queue' ? (
                <>
                    <View style={styles.actionRow}>
                        <Pressable
                            onPress={handleRetryAll}
                            disabled={queue.failedCount === 0}
                            style={[
                                styles.actionBtn,
                                {
                                    backgroundColor:
                                        queue.failedCount > 0
                                            ? colors.primary
                                            : colors.secondaryContainer,
                                },
                            ]}
                        >
                            <Text
                                style={[
                                    styles.actionText,
                                    {
                                        color:
                                            queue.failedCount > 0
                                                ? colors.onPrimary
                                                : colors.disabledOnSurface,
                                    },
                                ]}
                            >
                                重试失败项
                            </Text>
                        </Pressable>
                        <Pressable
                            onPress={handleClearCompleted}
                            disabled={queue.completedCount === 0}
                            style={[
                                styles.actionBtn,
                                {
                                    backgroundColor: colors.secondaryContainer,
                                },
                            ]}
                        >
                            <Text
                                style={[
                                    styles.actionText,
                                    {
                                        color:
                                            queue.completedCount > 0
                                                ? colors.onSurface
                                                : colors.disabledOnSurface,
                                    },
                                ]}
                            >
                                清理已完成
                            </Text>
                        </Pressable>
                    </View>

                    {queue.tasks.length === 0 ? (
                        <CouiCard padding={24}>
                            <Text
                                style={[
                                    styles.emptyText,
                                    { color: colors.onSurfaceVariantSummary },
                                ]}
                            >
                                当前没有待处理的同步任务
                            </Text>
                        </CouiCard>
                    ) : (
                        <CouiCard>
                            {queue.tasks.slice(0, 40).map((task, idx, arr) => {
                                const badge = statusMeta(task.status);
                                const detail = task.lastError
                                    ? task.lastError
                                    : [task.item.artist, task.item.platform]
                                          .filter(Boolean)
                                          .join(' | ');
                                return (
                                    <CouiListRow
                                        key={task.id}
                                        title={task.item.title || '未知曲目'}
                                        subtitle={detail}
                                        trailing={
                                            <CouiBadge
                                                label={badge.label}
                                                tone={badge.tone}
                                            />
                                        }
                                        showDivider={idx < arr.length - 1}
                                    />
                                );
                            })}
                        </CouiCard>
                    )}
                </>
            ) : loadingHistory ? (
                <View style={styles.loadingBox}>
                    <ActivityIndicator color={colors.primary} />
                </View>
            ) : historyItems.length === 0 ? (
                <CouiCard padding={24}>
                    <Text
                        style={[
                            styles.emptyText,
                            { color: colors.onSurfaceVariantSummary },
                        ]}
                    >
                        暂无远端入库历史，请先确认 NAS 地址与令牌已连通
                    </Text>
                </CouiCard>
            ) : (
                <CouiCard>
                    {historyItems.slice(0, 50).map((entry, idx, arr) => {
                        const fmt = (
                            entry.format ??
                            entry.quality ??
                            'FLAC'
                        ).toUpperCase();
                        const timeText = formatHistoryTime(entry.ingestedAt);
                        const sub = [
                            entry.artist,
                            entry.year ? String(entry.year) : undefined,
                            timeText,
                        ]
                            .filter(Boolean)
                            .join(' | ');
                        return (
                            <CouiListRow
                                key={entry.id ?? `${entry.title}-${idx}`}
                                title={entry.title}
                                subtitle={sub}
                                trailing={
                                    <CouiBadge label={fmt} tone="success" />
                                }
                                showDivider={idx < arr.length - 1}
                            />
                        );
                    })}
                </CouiCard>
            )}
        </CouiSheet>
    );
}

const styles = StyleSheet.create({
    actionRow: {
        flexDirection: 'row',
        gap: 10,
    },
    actionBtn: {
        flex: 1,
        height: 38,
        borderRadius: 19,
        alignItems: 'center',
        justifyContent: 'center',
    },
    actionText: {
        fontSize: 13,
        fontWeight: '600',
    },
    emptyText: {
        fontSize: 13,
        textAlign: 'center',
        lineHeight: 20,
    },
    loadingBox: {
        paddingVertical: 32,
        alignItems: 'center',
    },
});
