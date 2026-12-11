/**
 * 「此刻」WALKMAN '26 透明探索版磁带仓英雄卡 + 李志FM 实体黑胶唱片架「继续聆听」
 */
import { LinearGradient } from 'expo-linear-gradient';
import { useEffect, useMemo } from 'react';
import {
    ActivityIndicator,
    Pressable,
    ScrollView,
    StyleSheet,
    Text,
    View,
} from 'react-native';
import Animated, {
    cancelAnimation,
    Easing,
    useAnimatedStyle,
    useSharedValue,
    withRepeat,
    withTiming,
} from 'react-native-reanimated';
import Svg, { Circle, G, Line } from 'react-native-svg';

import { showToast } from '@/components/overlay';
import { Icon } from '@/components/ui/Icon';
import { MediaCover } from '@/components/ui/MediaCover';
import { useHistory } from '@/core/history';
import {
    type DailyRecommendResponse,
    type RecommendedTrack,
} from '@/core/nasRecommendClient';
import { PlaybackState, player, usePlaybackState } from '@/core/player';
import { layout } from '@/design';
import { CouiCard, useCouiTheme } from '@/theme/coui17';
import { firstNonBlank } from '@/utils/text';

function formatShortDate(dateKey?: string): string {
    if (!dateKey) {
        return 'TODAY';
    }
    const parts = dateKey.split('-');
    return parts.length >= 3 ? `${parts[1]}/${parts[2]}` : dateKey;
}

function ReelSvg({ color }: { color: string }) {
    return (
        <Svg width={36} height={36} viewBox="0 0 36 36">
            <Circle
                cx={18}
                cy={18}
                r={16}
                stroke={color}
                strokeWidth={1.6}
                fill="rgba(0,0,0,0.28)"
            />
            <Circle
                cx={18}
                cy={18}
                r={10}
                stroke={color}
                strokeWidth={1}
                fill="none"
                opacity={0.7}
            />
            <Circle cx={18} cy={18} r={4.2} fill={color} />
            <G stroke={color} strokeWidth={1.8} strokeLinecap="round">
                <Line x1={18} y1={4.5} x2={18} y2={9.5} />
                <Line x1={18} y1={26.5} x2={18} y2={31.5} />
                <Line x1={6.3} y1={11.2} x2={10.6} y2={13.7} />
                <Line x1={25.4} y1={22.3} x2={29.7} y2={24.8} />
                <Line x1={29.7} y1={11.2} x2={25.4} y2={13.7} />
                <Line x1={10.6} y1={22.3} x2={6.3} y2={24.8} />
            </G>
        </Svg>
    );
}

/** WALKMAN '26 透明探索版磁带仓英雄卡 */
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
    const playbackState = usePlaybackState();
    const isPlaying = playbackState === PlaybackState.Playing;

    const spin = useSharedValue(0);
    useEffect(() => {
        if (isPlaying) {
            spin.value = withRepeat(
                withTiming(360, {
                    duration: 3800,
                    easing: Easing.linear,
                }),
                -1,
                false,
            );
        } else {
            cancelAnimation(spin);
        }
        return () => cancelAnimation(spin);
    }, [isPlaying, spin]);

    const reelAnimStyle = useAnimatedStyle(() => ({
        transform: [{ rotate: `${spin.value}deg` }],
    }));

    const featuredArt = useMemo(
        () => tracks.find(t => Boolean(t.artwork))?.artwork ?? '',
        [tracks],
    );

    const chassisColors: readonly [string, string] = isDark
        ? ['#1C1F26', '#101216']
        : ['#EEECE6', '#DFDCD3'];
    const labelBg = isDark
        ? 'rgba(255,255,255,0.06)'
        : 'rgba(255,255,255,0.78)';
    const windowBg = isDark ? 'rgba(6, 8, 12, 0.72)' : 'rgba(20, 24, 32, 0.86)';
    const inkColor = isDark ? '#F5F7FA' : '#181A1F';
    const subInk = isDark ? 'rgba(255,255,255,0.52)' : 'rgba(0,0,0,0.52)';
    const rivetColor = isDark ? 'rgba(255,255,255,0.22)' : 'rgba(0,0,0,0.20)';

    return (
        <View style={styles.heroOuter}>
            <CouiCard style={styles.heroCard}>
                <LinearGradient colors={chassisColors} style={styles.chassis}>
                    <View
                        style={[
                            styles.rivet,
                            styles.rivetTL,
                            { backgroundColor: rivetColor },
                        ]}
                    />
                    <View
                        style={[
                            styles.rivet,
                            styles.rivetTR,
                            { backgroundColor: rivetColor },
                        ]}
                    />
                    <View
                        style={[
                            styles.rivet,
                            styles.rivetBL,
                            { backgroundColor: rivetColor },
                        ]}
                    />
                    <View
                        style={[
                            styles.rivet,
                            styles.rivetBR,
                            { backgroundColor: rivetColor },
                        ]}
                    />

                    {/* 顶部磁带纸质标签带：单张封面 + 主标 + 编号 */}
                    <View
                        style={[styles.labelBand, { backgroundColor: labelBg }]}
                    >
                        <MediaCover
                            source={featuredArt}
                            fallbackIcon="disc-3"
                            size={50}
                            radius={10}
                        />
                        <View style={styles.labelTextCol}>
                            <Text
                                numberOfLines={1}
                                style={[styles.heroTitle, { color: inkColor }]}
                            >
                                {daily?.scenarioPrompt
                                    ? '场景精选'
                                    : '每日定制'}
                            </Text>
                            <Text
                                numberOfLines={1}
                                style={[styles.tapeSpec, { color: subInk }]}
                            >
                                {`SIDE A  ${
                                    daily?.count ?? 50
                                }  |  ${formatShortDate(daily?.dateKey)}`}
                            </Text>
                        </View>
                        <View
                            style={[
                                styles.ledDot,
                                {
                                    backgroundColor: isPlaying
                                        ? '#F59E0B'
                                        : colors.primary,
                                },
                            ]}
                        />
                    </View>

                    {/* 中央烟熏亚克力透明视窗与实时旋转双齿轮 */}
                    <View
                        style={[
                            styles.windowRow,
                            { backgroundColor: windowBg },
                        ]}
                    >
                        <Animated.View style={reelAnimStyle}>
                            <ReelSvg color="rgba(255,255,255,0.86)" />
                        </Animated.View>
                        <View style={styles.tapeBridge}>
                            <View style={styles.tapeRibbon} />
                        </View>
                        <Animated.View style={reelAnimStyle}>
                            <ReelSvg color="rgba(255,255,255,0.86)" />
                        </Animated.View>
                    </View>

                    {/* 底部机械按键：PLAY + EJECT 换带 */}
                    <View style={styles.controlsBar}>
                        <Text style={[styles.brandMark, { color: subInk }]}>
                            WALKMAN 26
                        </Text>
                        <View style={styles.mechGroup}>
                            <Pressable
                                onPress={onRefresh}
                                disabled={refreshing}
                                accessibilityLabel="换带刷新"
                                style={({ pressed }) => [
                                    styles.mechBtn,
                                    {
                                        backgroundColor: isDark
                                            ? 'rgba(255,255,255,0.10)'
                                            : 'rgba(0,0,0,0.08)',
                                    },
                                    pressed ? styles.mechPressed : null,
                                ]}
                            >
                                {refreshing ? (
                                    <ActivityIndicator
                                        size="small"
                                        color={inkColor}
                                    />
                                ) : (
                                    <Icon
                                        name="refresh-cw"
                                        size="sm"
                                        color={inkColor}
                                    />
                                )}
                            </Pressable>
                            <Pressable
                                onPress={onPlayAll}
                                disabled={tracks.length === 0}
                                accessibilityLabel="播放磁带全部曲目"
                                style={({ pressed }) => [
                                    styles.playMechBtn,
                                    { backgroundColor: colors.primary },
                                    pressed ? styles.mechPressed : null,
                                ]}
                            >
                                <Icon name="play" size="sm" color="#FFFFFF" />
                                <Text style={styles.playMechText}>PLAY</Text>
                            </Pressable>
                        </View>
                    </View>
                </LinearGradient>
            </CouiCard>
        </View>
    );
}

/** 「继续聆听」李志FM 黑胶唱片架横向画廊 */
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
                            <View style={styles.sleeveWrap}>
                                <View style={styles.vinylPeek}>
                                    <View style={styles.vinylGroove} />
                                </View>
                                <MediaCover
                                    source={item.artwork}
                                    fallbackIcon="disc-3"
                                    size={114}
                                    radius={14}
                                />
                            </View>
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
        height: 222,
    },
    chassis: {
        flex: 1,
        padding: 15,
        justifyContent: 'space-between',
        position: 'relative',
    },
    rivet: {
        position: 'absolute',
        width: 4,
        height: 4,
        borderRadius: 2,
    },
    rivetTL: { top: 8, left: 8 },
    rivetTR: { top: 8, right: 8 },
    rivetBL: { bottom: 8, left: 8 },
    rivetBR: { bottom: 8, right: 8 },
    labelBand: {
        flexDirection: 'row',
        alignItems: 'center',
        padding: 8,
        borderRadius: 14,
        gap: 11,
    },
    labelTextCol: {
        flex: 1,
        minWidth: 0,
        gap: 2,
    },
    heroTitle: {
        fontSize: 19,
        fontWeight: '700',
        letterSpacing: -0.2,
    },
    tapeSpec: {
        fontSize: 11,
        fontWeight: '600',
        fontVariant: ['tabular-nums'],
        letterSpacing: 0.6,
    },
    ledDot: {
        width: 7,
        height: 7,
        borderRadius: 3.5,
        marginRight: 4,
    },
    windowRow: {
        height: 66,
        borderRadius: 16,
        paddingHorizontal: 22,
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
    },
    tapeBridge: {
        flex: 1,
        alignItems: 'center',
        paddingHorizontal: 14,
    },
    tapeRibbon: {
        width: '100%',
        height: 3,
        borderRadius: 1.5,
        backgroundColor: 'rgba(255,255,255,0.16)',
    },
    controlsBar: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
    },
    brandMark: {
        fontSize: 11,
        fontWeight: '700',
        letterSpacing: 1.4,
    },
    mechGroup: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 8,
    },
    mechBtn: {
        width: 38,
        height: 34,
        borderRadius: 10,
        alignItems: 'center',
        justifyContent: 'center',
    },
    playMechBtn: {
        height: 34,
        paddingHorizontal: 14,
        borderRadius: 10,
        flexDirection: 'row',
        alignItems: 'center',
        gap: 6,
    },
    playMechText: {
        color: '#FFFFFF',
        fontSize: 12,
        fontWeight: '700',
        letterSpacing: 0.8,
    },
    mechPressed: {
        opacity: 0.78,
        transform: [{ translateY: 1 }],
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
        width: 128,
    },
    sleeveWrap: {
        width: 128,
        height: 114,
        position: 'relative',
        justifyContent: 'center',
    },
    vinylPeek: {
        position: 'absolute',
        right: 0,
        width: 106,
        height: 106,
        borderRadius: 53,
        backgroundColor: '#16181D',
        alignItems: 'center',
        justifyContent: 'center',
    },
    vinylGroove: {
        width: 78,
        height: 78,
        borderRadius: 39,
        borderWidth: 0.8,
        borderColor: 'rgba(255,255,255,0.16)',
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
