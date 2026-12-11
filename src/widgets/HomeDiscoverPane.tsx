/**
 * COUI 17 「发现」主视图（集成 每日定制 50 首 | 场景电台 | 歌单榜单）
 * 对接 NAS 双路推荐中枢（Embeat 声学协同 + AI 大模型策展 + 自家曲库遗珠）
 */
import { FlashList } from '@shopify/flash-list';
import { useCallback, useEffect, useState } from 'react';
import {
    ActivityIndicator,
    Pressable,
    StyleSheet,
    Text,
    View,
} from 'react-native';

import { showToast } from '@/components/overlay';
import { Icon } from '@/components/ui/Icon';
import {
    fetchDailyRecommendations,
    refreshDailyRecommendations,
    toPlayableMusicItem,
    type DailyRecommendResponse,
} from '@/core/nasRecommendClient';
import { player } from '@/core/player';
import { layout } from '@/design';
import { CouiCard, CouiSegmented, useCouiTheme } from '@/theme/coui17';

import { DiscoverExploreView, DiscoverMoodView } from './DiscoverSubViews';
import { RecommendCustomizeSheet } from './RecommendCustomizeSheet';
import { RecommendTrackRow } from './RecommendTrackRow';

type DiscoverSubTab = 'daily' | 'mood' | 'explore';

/** ColorOS 17 风格发现页 */
export function HomeDiscoverPane({
    bottomPad,
    topContentPad,
}: {
    bottomPad: number;
    topContentPad: number;
}) {
    const { colors } = useCouiTheme();

    const [subTab, setSubTab] = useState<DiscoverSubTab>('daily');
    const [daily, setDaily] = useState<DailyRecommendResponse | null>(null);
    const [loading, setLoading] = useState(true);
    const [refreshing, setRefreshing] = useState(false);
    const [errorMsg, setErrorMsg] = useState<string | null>(null);
    const [customPrompt, setCustomPrompt] = useState('');
    const [customizeOpen, setCustomizeOpen] = useState(false);

    const loadDaily = useCallback(async (force = false) => {
        if (force) {
            setRefreshing(true);
        } else {
            setLoading(true);
        }
        setErrorMsg(null);
        try {
            const res = await fetchDailyRecommendations(force);
            setDaily(res);
        } catch (err) {
            setErrorMsg(
                err instanceof Error
                    ? err.message
                    : '无法连接 NAS 推荐中枢，请先在我的页或设置核对地址与令牌',
            );
        } finally {
            setLoading(false);
            setRefreshing(false);
        }
    }, []);

    useEffect(() => {
        loadDaily(false).catch(() => {});
    }, [loadDaily]);

    const runScenario = useCallback(async (prompt: string) => {
        setRefreshing(true);
        setSubTab('daily');
        setErrorMsg(null);
        try {
            const res = await refreshDailyRecommendations({
                scenarioPrompt: prompt,
                syncPlanB: !prompt,
            });
            setDaily(res);
            showToast(
                prompt
                    ? `已生成场景精选 ${res.count} 首`
                    : `已换新每日推荐 ${res.count} 首`,
                { type: 'success' },
            );
        } catch (err) {
            showToast(err instanceof Error ? err.message : '生成失败', {
                type: 'error',
            });
        } finally {
            setRefreshing(false);
        }
    }, []);

    const playTrackAt = useCallback(
        async (index: number) => {
            if (!daily?.tracks.length) {
                return;
            }
            const items = daily.tracks.map(toPlayableMusicItem);
            const picked = items[index];
            if (!picked) {
                return;
            }
            try {
                await player.replaceQueueAndPlay(picked, items);
            } catch {
                showToast('当前曲目起播失败，尝试切换下一首', {
                    type: 'error',
                });
            }
        },
        [daily],
    );

    const tracks = daily?.tracks ?? [];

    const segmentedHeader = (
        <View style={styles.segHeader}>
            <CouiSegmented<DiscoverSubTab>
                value={subTab}
                onChange={setSubTab}
                options={[
                    { value: 'daily', label: '每日推荐' },
                    { value: 'mood', label: '场景电台' },
                    { value: 'explore', label: '歌单榜单' },
                ]}
            />
        </View>
    );

    if (subTab === 'mood') {
        return (
            <DiscoverMoodView
                header={segmentedHeader}
                topContentPad={topContentPad}
                bottomPad={bottomPad}
                customPrompt={customPrompt}
                onChangePrompt={setCustomPrompt}
                refreshing={refreshing}
                onRunScenario={runScenario}
            />
        );
    }

    if (subTab === 'explore') {
        return (
            <DiscoverExploreView
                header={segmentedHeader}
                topContentPad={topContentPad}
                bottomPad={bottomPad}
            />
        );
    }

    return (
        <View style={styles.flexOne}>
            <FlashList
                data={tracks}
                keyExtractor={item => item.id}
                showsVerticalScrollIndicator={false}
                contentContainerStyle={{
                    paddingTop: topContentPad,
                    paddingBottom: bottomPad,
                }}
                ListHeaderComponent={
                    <View style={styles.dailyHeader}>
                        {segmentedHeader}
                        <CouiCard padding={16}>
                            <View style={styles.heroTop}>
                                <View style={styles.heroInfo}>
                                    <Text
                                        style={[
                                            styles.heroTitle,
                                            { color: colors.onSurface },
                                        ]}
                                    >
                                        {daily?.scenarioPrompt
                                            ? '场景定制电台'
                                            : `每日定制 ${
                                                  daily?.count ?? 50
                                              } 首`}
                                    </Text>
                                    <Text
                                        numberOfLines={2}
                                        style={[
                                            styles.heroSub,
                                            {
                                                color: colors.onSurfaceSecondary,
                                            },
                                        ]}
                                    >
                                        {daily?.scenarioPrompt
                                            ? daily.scenarioPrompt
                                            : `${
                                                  daily?.dateKey ?? '今日'
                                              } | 遗珠 ${
                                                  daily?.breakdown.nas_gem ?? 0
                                              } | 声学 ${
                                                  daily?.breakdown.embeat ?? 0
                                              } | AI ${
                                                  daily?.breakdown.llm ?? 0
                                              }`}
                                    </Text>
                                </View>
                                <Pressable
                                    onPress={() => setCustomizeOpen(true)}
                                    style={[
                                        styles.gearBtn,
                                        {
                                            backgroundColor:
                                                colors.secondaryContainer,
                                        },
                                    ]}
                                >
                                    <Icon
                                        name="sliders-vertical"
                                        size="sm"
                                        color="text"
                                    />
                                </Pressable>
                            </View>
                            <View style={styles.heroActions}>
                                <Pressable
                                    onPress={() => playTrackAt(0)}
                                    disabled={tracks.length === 0}
                                    style={[
                                        styles.heroPrimaryBtn,
                                        { backgroundColor: colors.primary },
                                    ]}
                                >
                                    <Icon
                                        name="play"
                                        size="sm"
                                        color={colors.onPrimary}
                                    />
                                    <Text
                                        style={[
                                            styles.btnBold13,
                                            { color: colors.onPrimary },
                                        ]}
                                    >
                                        播放全部
                                    </Text>
                                </Pressable>
                                <Pressable
                                    onPress={() => runScenario('')}
                                    disabled={refreshing}
                                    style={[
                                        styles.heroGhostBtn,
                                        {
                                            backgroundColor:
                                                colors.secondaryContainer,
                                        },
                                    ]}
                                >
                                    {refreshing ? (
                                        <ActivityIndicator
                                            size="small"
                                            color={colors.onSurface}
                                        />
                                    ) : (
                                        <>
                                            <Icon
                                                name="refresh-cw"
                                                size="sm"
                                                color="text"
                                            />
                                            <Text
                                                style={[
                                                    styles.btnBold13,
                                                    { color: colors.onSurface },
                                                ]}
                                            >
                                                换一批
                                            </Text>
                                        </>
                                    )}
                                </Pressable>
                            </View>
                        </CouiCard>
                        {loading ? (
                            <View style={styles.stateBox}>
                                <ActivityIndicator color={colors.primary} />
                                <Text
                                    style={[
                                        styles.stateHint,
                                        {
                                            color: colors.onSurfaceVariantSummary,
                                        },
                                    ]}
                                >
                                    正在向 NAS 请求双路精选歌单...
                                </Text>
                            </View>
                        ) : errorMsg ? (
                            <CouiCard padding={16}>
                                <Text
                                    style={[
                                        styles.errTitle,
                                        { color: colors.error },
                                    ]}
                                >
                                    暂未连接到 NAS 推荐中枢
                                </Text>
                                <Text
                                    style={[
                                        styles.errMsg,
                                        { color: colors.onSurfaceSecondary },
                                    ]}
                                >
                                    {errorMsg}
                                </Text>
                                <Pressable
                                    onPress={() => loadDaily(false)}
                                    style={[
                                        styles.retryBtn,
                                        {
                                            backgroundColor:
                                                colors.tertiaryContainer,
                                        },
                                    ]}
                                >
                                    <Text
                                        style={[
                                            styles.btnBold13,
                                            { color: colors.primary },
                                        ]}
                                    >
                                        重试连接
                                    </Text>
                                </Pressable>
                            </CouiCard>
                        ) : null}
                    </View>
                }
                renderItem={({ item, index }) => (
                    <RecommendTrackRow
                        track={item}
                        index={index}
                        isFirst={index === 0}
                        isLast={index === tracks.length - 1}
                        onPress={() => playTrackAt(index)}
                    />
                )}
            />
            <RecommendCustomizeSheet
                visible={customizeOpen}
                onClose={() => setCustomizeOpen(false)}
                onSavedAndRefresh={() => loadDaily(true)}
            />
        </View>
    );
}

const styles = StyleSheet.create({
    flexOne: { flex: 1 },
    segHeader: {
        paddingHorizontal: 16,
        marginBottom: 4,
    },
    dailyHeader: {
        paddingHorizontal: layout.screenGutter,
        gap: 12,
        paddingBottom: 12,
    },
    heroTop: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        gap: 12,
    },
    heroInfo: { flex: 1, gap: 4 },
    heroTitle: { fontSize: 19, fontWeight: '700' },
    heroSub: { fontSize: 12, lineHeight: 17 },
    gearBtn: {
        width: 38,
        height: 38,
        borderRadius: 19,
        alignItems: 'center',
        justifyContent: 'center',
    },
    heroActions: { flexDirection: 'row', gap: 10, marginTop: 14 },
    heroPrimaryBtn: {
        flex: 1,
        height: 40,
        borderRadius: 20,
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 6,
    },
    heroGhostBtn: {
        height: 40,
        paddingHorizontal: 18,
        borderRadius: 20,
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 6,
    },
    btnBold13: { fontWeight: '600', fontSize: 13 },
    stateBox: { paddingVertical: 32, alignItems: 'center' },
    stateHint: { marginTop: 8, fontSize: 13 },
    errTitle: { fontSize: 14, fontWeight: '600' },
    errMsg: { fontSize: 12, marginTop: 6 },
    retryBtn: {
        marginTop: 12,
        height: 36,
        borderRadius: 18,
        alignItems: 'center',
        justifyContent: 'center',
    },
});
