/**
 * COUI 17 「此刻」杂志流首屏
 * 一屏垂直贯通：满幅 2x2 英雄卡 -> 继续聆听画廊 -> 场景漫游卡带 -> 纯净双行精选列表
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
import { CouiCard, useCouiTheme } from '@/theme/coui17';

import { MoodStripRow } from './DiscoverSubViews';
import { useScrollCollapse } from './hooks/useScrollCollapse';
import { ContinueListeningRow, ListenNowHeroCard } from './ListenNowHeroCard';
import { RecommendCustomizeSheet } from './RecommendCustomizeSheet';
import { RecommendTrackRow } from './RecommendTrackRow';

/** ColorOS 17 / 音流级「此刻」默认首屏 */
export function HomeDiscoverPane({
    bottomPad,
    topContentPad,
    onScrollCollapse,
    customizeOpen = false,
    onCloseCustomize,
}: {
    bottomPad: number;
    topContentPad: number;
    onScrollCollapse?: (collapsed: boolean) => void;
    customizeOpen?: boolean;
    onCloseCustomize?: () => void;
}) {
    const { colors } = useCouiTheme();
    const handleScroll = useScrollCollapse(onScrollCollapse);

    const [daily, setDaily] = useState<DailyRecommendResponse | null>(null);
    const [loading, setLoading] = useState(true);
    const [refreshing, setRefreshing] = useState(false);
    const [errorMsg, setErrorMsg] = useState<string | null>(null);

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
            setErrorMsg(err instanceof Error ? err.message : 'NAS 连接超时');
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
        setErrorMsg(null);
        try {
            const res = await refreshDailyRecommendations({
                scenarioPrompt: prompt,
                syncPlanB: !prompt,
            });
            setDaily(res);
            showToast(
                prompt ? `已生成 ${res.count} 首` : `已换新 ${res.count} 首`,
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
                showToast('起播失败', { type: 'error' });
            }
        },
        [daily],
    );

    const tracks = daily?.tracks ?? [];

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
                        <ListenNowHeroCard
                            daily={daily}
                            tracks={tracks}
                            refreshing={refreshing}
                            onPlayAll={() => playTrackAt(0)}
                            onRefresh={() => runScenario('')}
                        />
                        <ContinueListeningRow />
                        <MoodStripRow
                            activePrompt={daily?.scenarioPrompt}
                            refreshing={refreshing}
                            onRunScenario={runScenario}
                        />
                        {tracks.length > 0 ? (
                            <Text
                                style={[
                                    styles.listHeading,
                                    { color: colors.onSurface },
                                ]}
                            >
                                今日精选
                            </Text>
                        ) : null}
                        {loading ? (
                            <View style={styles.stateBox}>
                                <ActivityIndicator color={colors.primary} />
                            </View>
                        ) : errorMsg ? (
                            <View style={styles.errWrap}>
                                <CouiCard padding={16}>
                                    <Text
                                        style={[
                                            styles.errTitle,
                                            { color: colors.error },
                                        ]}
                                    >
                                        推荐服务未连接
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
                                            重试
                                        </Text>
                                    </Pressable>
                                </CouiCard>
                            </View>
                        ) : null}
                    </View>
                }
                renderItem={({ item, index }) => (
                    <RecommendTrackRow
                        track={item}
                        isFirst={index === 0}
                        isLast={index === tracks.length - 1}
                        onPress={() => playTrackAt(index)}
                    />
                )}
            />
            <RecommendCustomizeSheet
                visible={customizeOpen}
                onClose={() => onCloseCustomize?.()}
                onSavedAndRefresh={() => loadDaily(true)}
            />
        </View>
    );
}

const styles = StyleSheet.create({
    flexOne: { flex: 1 },
    dailyHeader: {
        gap: 18,
        paddingBottom: 10,
    },
    listHeading: {
        fontSize: 17,
        fontWeight: '700',
        paddingHorizontal: layout.screenGutter + 2,
    },
    errWrap: {
        paddingHorizontal: layout.screenGutter,
    },
    btnBold13: { fontWeight: '600', fontSize: 13 },
    stateBox: { paddingVertical: 28, alignItems: 'center' },
    errTitle: { fontSize: 14, fontWeight: '600' },
    retryBtn: {
        marginTop: 12,
        height: 36,
        borderRadius: 18,
        alignItems: 'center',
        justifyContent: 'center',
    },
});
