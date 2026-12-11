/**
 * 「此刻」音流级全幅 2x2 拼贴英雄卡 + 无框大封面「继续聆听」画廊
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
import { Image } from '@/components/ui/Image';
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

function formatShortDate(dateKey?: string): string {
    if (!dateKey) {
        return '今日';
    }
    const parts = dateKey.split('-');
    if (parts.length >= 3) {
        return `${parts[1]}/${parts[2]}`;
    }
    return dateKey;
}

/** 满幅 2x2 封面拼贴每日定制英雄卡 */
export function ListenNowHeroCard({
    daily,
    tracks,
    refreshing,
    onPlayAll,
    onRefresh,
}: {
    daily: DailyRecommendResponse | null;
    tracks: readonly RecommendedTrack[];
    refreshing: boolean;
    onPlayAll: () => void;
    onRefresh: () => void;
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
        ? ['rgba(12, 14, 20, 0.14)', 'rgba(8, 10, 14, 0.84)']
        : ['rgba(14, 22, 36, 0.10)', 'rgba(10, 16, 26, 0.78)'];

    return (
        <View style={styles.heroOuter}>
            <CouiCard style={styles.heroCard}>
                <View style={styles.heroBgWrap}>
                    {collageArtworks.length >= 4 ? (
                        <View style={styles.collageGrid}>
                            {collageArtworks.map((src, idx) => (
                                <View
                                    key={`${src}-${idx}`}
                                    style={styles.collageCell}
                                >
                                    <Image
                                        source={src}
                                        contentFit="cover"
                                        style={styles.collageImg}
                                    />
                                </View>
                            ))}
                        </View>
                    ) : collageArtworks.length >= 1 ? (
                        <Image
                            source={collageArtworks[0]!}
                            contentFit="cover"
                            style={StyleSheet.absoluteFill}
                        />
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
                                {formatShortDate(daily?.dateKey)}
                            </Text>
                        </View>
                        <Pressable
                            onPress={onRefresh}
                            disabled={refreshing}
                            accessibilityLabel="换一批"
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
                    </View>

                    <View style={styles.heroBottomRow}>
                        <Text numberOfLines={1} style={styles.heroTitle}>
                            {daily?.scenarioPrompt ? '场景精选' : '每日定制'}
                        </Text>
                        <Pressable
                            onPress={onPlayAll}
                            disabled={tracks.length === 0}
                            accessibilityLabel="全部播放"
                            style={styles.heroPlayCircle}
                        >
                            <Icon name="play" size="md" color="#111111" />
                        </Pressable>
                    </View>
                </View>
            </CouiCard>
        </View>
    );
}

/** 「继续聆听」音流级无框 124dp 封面横向画廊 */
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
                                size={124}
                                radius={16}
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
                                    { color: colors.onSurfaceSecondary },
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
    heroOuter: {
        paddingHorizontal: layout.screenGutter,
    },
    heroCard: {
        height: 212,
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
    },
    collageImg: {
        width: '100%',
        height: '100%',
    },
    heroSolidFallback: {
        ...StyleSheet.absoluteFill,
        opacity: 0.9,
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
        backgroundColor: 'rgba(0, 0, 0, 0.34)',
        justifyContent: 'center',
    },
    heroTagText: {
        color: '#FFFFFF',
        fontSize: 12,
        fontWeight: '600',
        fontVariant: ['tabular-nums'],
    },
    heroCircleBtn: {
        width: 34,
        height: 34,
        borderRadius: 17,
        backgroundColor: 'rgba(0, 0, 0, 0.36)',
        alignItems: 'center',
        justifyContent: 'center',
    },
    heroBottomRow: {
        flexDirection: 'row',
        alignItems: 'flex-end',
        justifyContent: 'space-between',
        gap: 12,
    },
    heroTitle: {
        flex: 1,
        color: '#FFFFFF',
        fontSize: 24,
        fontWeight: '700',
        letterSpacing: -0.3,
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
        marginTop: 2,
    },
    blockTitle: {
        fontSize: 17,
        fontWeight: '700',
        marginBottom: 10,
        paddingHorizontal: layout.screenGutter + 2,
    },
    continueScroll: {
        paddingHorizontal: layout.screenGutter,
        gap: 12,
    },
    albumCard: {
        width: 124,
    },
    pressed: {
        opacity: 0.82,
    },
    albumTitle: {
        fontSize: 13.5,
        fontWeight: '600',
        marginTop: 7,
    },
    albumArtist: {
        fontSize: 12,
        marginTop: 2,
    },
});
