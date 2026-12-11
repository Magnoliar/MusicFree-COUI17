/**
 * 「此刻」旗舰首屏英雄拼贴卡 + 横向「继续聆听」封面画廊
 */
import { LinearGradient } from 'expo-linear-gradient';
import { useMemo } from 'react';
import {
    ActivityIndicator,
    Pressable,
    ScrollView,
    StyleSheet,
    Text,
    View,
} from 'react-native';

import { showToast } from '@/components/overlay';
import { Icon } from '@/components/ui/Icon';
import { MediaCover } from '@/components/ui/MediaCover';
import { useHistory } from '@/core/history';
import {
    type DailyRecommendResponse,
    type RecommendedTrack,
} from '@/core/nasRecommendClient';
import { player } from '@/core/player';
import { layout } from '@/design';
import { CouiCard, useCouiTheme } from '@/theme/coui17';
import { firstNonBlank } from '@/utils/text';

/** 2x2 封面拼贴大画幅每日推荐英雄卡 */
export function ListenNowHeroCard({
    daily,
    tracks,
    refreshing,
    onPlayAll,
    onRefresh,
    onOpenCustomize,
}: {
    daily: DailyRecommendResponse | null;
    tracks: readonly RecommendedTrack[];
    refreshing: boolean;
    onPlayAll: () => void;
    onRefresh: () => void;
    onOpenCustomize: () => void;
}) {
    const { colors, isDark } = useCouiTheme();

    const collageArtworks = useMemo(() => {
        const urls: string[] = [];
        const seen = new Set<string>();
        for (const t of tracks) {
            if (t.artwork && !seen.has(t.artwork)) {
                seen.add(t.artwork);
                urls.push(t.artwork);
                if (urls.length >= 4) {
                    break;
                }
            }
        }
        return urls;
    }, [tracks]);

    const overlayColors: readonly [string, string] = isDark
        ? ['rgba(18, 22, 32, 0.25)', 'rgba(10, 12, 18, 0.90)']
        : ['rgba(16, 28, 48, 0.18)', 'rgba(12, 20, 34, 0.84)'];

    return (
        <CouiCard style={styles.heroCard}>
            <View style={styles.heroBgWrap}>
                {collageArtworks.length >= 4 ? (
                    <View style={styles.collageGrid}>
                        {collageArtworks.map((src, idx) => (
                            <View
                                key={`${src}-${idx}`}
                                style={styles.collageCell}
                            >
                                <MediaCover
                                    source={src}
                                    fallbackIcon="disc-3"
                                    size={112}
                                    radius={0}
                                />
                            </View>
                        ))}
                    </View>
                ) : (
                    <View
                        style={[
                            styles.heroSolidFallback,
                            { backgroundColor: colors.primary },
                        ]}
                    />
                )}
                <LinearGradient
                    colors={overlayColors}
                    style={StyleSheet.absoluteFill}
                />

                <View style={styles.heroTopActions}>
                    <View style={styles.heroTagPill}>
                        <Text style={styles.heroTagText}>
                            {daily?.dateKey ?? '今日'}
                        </Text>
                    </View>
                    <View style={styles.heroActionGroup}>
                        <Pressable
                            onPress={onRefresh}
                            disabled={refreshing}
                            accessibilityLabel="换一批推荐"
                            style={styles.heroCircleBtn}
                        >
                            {refreshing ? (
                                <ActivityIndicator
                                    size="small"
                                    color="#FFFFFF"
                                />
                            ) : (
                                <Icon
                                    name="refresh-cw"
                                    size="sm"
                                    color="#FFFFFF"
                                />
                            )}
                        </Pressable>
                        <Pressable
                            onPress={onOpenCustomize}
                            accessibilityLabel="定制推荐偏好"
                            style={styles.heroCircleBtn}
                        >
                            <Icon
                                name="sliders-vertical"
                                size="sm"
                                color="#FFFFFF"
                            />
                        </Pressable>
                    </View>
                </View>

                <View style={styles.heroBottomRow}>
                    <View style={styles.heroTextCol}>
                        <Text numberOfLines={1} style={styles.heroTitle}>
                            {daily?.scenarioPrompt
                                ? '场景定制电台'
                                : `每日定制 ${daily?.count ?? 50} 首`}
                        </Text>
                        <Text numberOfLines={1} style={styles.heroSub}>
                            {daily?.scenarioPrompt
                                ? daily.scenarioPrompt
                                : `遗珠 ${
                                      daily?.breakdown.nas_gem ?? 0
                                  } | 声学 ${
                                      daily?.breakdown.embeat ?? 0
                                  } | AI ${daily?.breakdown.llm ?? 0}`}
                        </Text>
                    </View>
                    <Pressable
                        onPress={onPlayAll}
                        disabled={tracks.length === 0}
                        accessibilityLabel="播放每日定制全部曲目"
                        style={styles.heroPlayCircle}
                    >
                        <Icon name="play" size="md" color="#111111" />
                    </Pressable>
                </View>
            </View>
        </CouiCard>
    );
}

/** 「继续聆听」横向 120dp 超椭圆大封面画廊 */
export function ContinueListeningRow() {
    const history = useHistory();
    const { colors } = useCouiTheme();
    const recent = useMemo(() => history.slice(0, 10), [history]);

    if (recent.length === 0) {
        return null;
    }

    return (
        <View style={styles.continueWrap}>
            <Text style={[styles.blockTitle, { color: colors.onSurface }]}>
                继续聆听
            </Text>
            <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={styles.continueScroll}
            >
                {recent.map((item, idx) => {
                    const title = firstNonBlank(item.title) ?? '未知曲目';
                    const artist = firstNonBlank(item.artist) ?? '未知歌手';
                    return (
                        <Pressable
                            key={`${item.platform}-${item.id}-${idx}`}
                            onPress={() => {
                                player
                                    .replaceQueueAndPlay(item, recent)
                                    .catch(() => {
                                        showToast('起播失败', {
                                            type: 'error',
                                        });
                                    });
                            }}
                            style={({ pressed }) => [
                                styles.albumCard,
                                pressed ? styles.pressed : null,
                            ]}
                        >
                            <MediaCover
                                source={item.artwork}
                                fallbackIcon="disc-3"
                                size={118}
                                radius={18}
                            />
                            <Text
                                numberOfLines={1}
                                style={[
                                    styles.albumTitle,
                                    { color: colors.onSurface },
                                ]}
                            >
                                {title}
                            </Text>
                            <Text
                                numberOfLines={1}
                                style={[
                                    styles.albumArtist,
                                    { color: colors.onSurfaceVariantSummary },
                                ]}
                            >
                                {artist}
                            </Text>
                        </Pressable>
                    );
                })}
            </ScrollView>
        </View>
    );
}

const styles = StyleSheet.create({
    heroCard: {
        height: 204,
    },
    heroBgWrap: {
        flex: 1,
        justifyContent: 'space-between',
        padding: 16,
    },
    collageGrid: {
        ...StyleSheet.absoluteFill,
        flexDirection: 'row',
        flexWrap: 'wrap',
    },
    collageCell: {
        width: '50%',
        height: '50%',
        overflow: 'hidden',
        alignItems: 'center',
        justifyContent: 'center',
    },
    heroSolidFallback: {
        ...StyleSheet.absoluteFill,
        opacity: 0.85,
    },
    heroTopActions: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
    },
    heroTagPill: {
        height: 26,
        paddingHorizontal: 10,
        borderRadius: 13,
        backgroundColor: 'rgba(0, 0, 0, 0.36)',
        justifyContent: 'center',
    },
    heroTagText: {
        color: '#FFFFFF',
        fontSize: 11.5,
        fontWeight: '600',
    },
    heroActionGroup: {
        flexDirection: 'row',
        gap: 8,
    },
    heroCircleBtn: {
        width: 34,
        height: 34,
        borderRadius: 17,
        backgroundColor: 'rgba(0, 0, 0, 0.38)',
        alignItems: 'center',
        justifyContent: 'center',
    },
    heroBottomRow: {
        flexDirection: 'row',
        alignItems: 'flex-end',
        justifyContent: 'space-between',
        gap: 12,
    },
    heroTextCol: {
        flex: 1,
        gap: 3,
    },
    heroTitle: {
        color: '#FFFFFF',
        fontSize: 22,
        fontWeight: '700',
    },
    heroSub: {
        color: 'rgba(255, 255, 255, 0.82)',
        fontSize: 12,
    },
    heroPlayCircle: {
        width: 48,
        height: 48,
        borderRadius: 24,
        backgroundColor: '#FFFFFF',
        alignItems: 'center',
        justifyContent: 'center',
    },
    continueWrap: {
        marginTop: 4,
    },
    blockTitle: {
        fontSize: 16,
        fontWeight: '700',
        marginBottom: 10,
        paddingHorizontal: 2,
    },
    continueScroll: {
        gap: 12,
        paddingRight: layout.screenGutter,
    },
    albumCard: {
        width: 118,
    },
    pressed: {
        opacity: 0.82,
    },
    albumTitle: {
        fontSize: 13,
        fontWeight: '600',
        marginTop: 7,
    },
    albumArtist: {
        fontSize: 11.5,
        marginTop: 1,
    },
});
