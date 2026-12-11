/**
 * COUI 17 「此刻」旗舰首屏（每日拼贴英雄卡 + 继续聆听画廊 + 场景漫游 + 每日 50 首列表）
 * 支持向下滚动平滑触发底部悬浮播条折叠为左下封面播放球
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
import { useScrollCollapse } from './hooks/useScrollCollapse';
import { ContinueListeningRow, ListenNowHeroCard } from './ListenNowHeroCard';
import { RecommendCustomizeSheet } from './RecommendCustomizeSheet';
import { RecommendTrackRow } from './RecommendTrackRow';

type DiscoverSubTab = 'daily' | 'mood' | 'explore';

/** ColorOS 17 「此刻」默认首屏 */
export function HomeDiscoverPane({
    bottomPad,
    topContentPad,
    onScrollCollapse,
}: {
    bottomPad: number;
    topContentPad: number;
    onScrollCollapse?: (collapsed: boolean) => void;
}) {
    const { colors } = useCouiTheme();
    const handleScroll = useScrollCollapse(onScrollCollapse);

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
                    : '无法连接 NAS 推荐中枢，请核对设置中的内/外网地址与令牌',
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
                compact
                value={subTab}
                onChange={setSubTab}
                options={[
                    { value: 'daily', label: '每日定制' },
                    { value: 'mood', label: '场景漫游' },
                    { value: 'explore', label: '广场榜单' },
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
                onScroll={handleScroll}
                scrollEventThrottle={16}
                showsVerticalScrollIndicator={false}
                contentContainerStyle={{
                    paddingTop: topContentPad,
                    paddingBottom: bottomPad,
                }}
                ListHeaderComponent={
                    <View style={styles.dailyHeader}>
                        {segmentedHeader}
                        <ListenNowHeroCard
                            daily={daily}
                            tracks={tracks}
                            refreshing={refreshing}
                            onPlayAll={() => playTrackAt(0)}
                            onRefresh={() => runScenario('')}
                            onOpenCustomize={() => setCustomizeOpen(true)}
                        />
                        <ContinueListeningRow />
                        {tracks.length > 0 ? (
                            <Text
                                style={[
                                    styles.listHeading,
                                    { color: colors.onSurface },
                                ]}
                            >
                                今日精选曲目
                            </Text>
                        ) : null}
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
        paddingHorizontal: 18,
    },
    dailyHeader: {
        paddingHorizontal: layout.screenGutter,
        gap: 14,
        paddingBottom: 10,
    },
    listHeading: {
        fontSize: 16,
        fontWeight: '700',
        paddingHorizontal: 2,
        marginTop: 2,
    },
    btnBold13: { fontWeight: '600', fontSize: 13 },
    stateBox: { paddingVertical: 28, alignItems: 'center' },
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
