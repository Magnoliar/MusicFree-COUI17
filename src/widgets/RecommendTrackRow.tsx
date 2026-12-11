/**
 * COUI 17 发现页单曲卡片切片与场景电台预设定义
 */
import { useMemo } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { showToast } from '@/components/overlay';
import { Icon } from '@/components/ui/Icon';
import { MediaCover } from '@/components/ui/MediaCover';
import {
    toPlayableMusicItem,
    type RecommendedTrack,
} from '@/core/nasRecommendClient';
import { playlist, useIsFavorite } from '@/core/playlist';
import { layout } from '@/design';
import { CouiBadge, useCouiTheme } from '@/theme/coui17';

export const SCENARIO_PRESETS = [
    {
        key: 'daily',
        title: '今日混合精选',
        subtitle: '声学相似与 AI 破圈双路融排',
        icon: 'flame' as const,
        prompt: '',
    },
    {
        key: 'night',
        title: '深夜微醺漫游',
        subtitle: '爵士、城市流行与温柔叙事女声',
        icon: 'moon' as const,
        prompt: '深夜驾驶与微醺时刻听的城市流行、柔和爵士与细腻女声，节奏舒缓耐听',
    },
    {
        key: 'focus',
        title: '专注纯音书房',
        subtitle: '钢琴器乐、后摇与氛围原声',
        icon: 'disc-3' as const,
        prompt: '适合专注阅读与写代码的纯音乐、现代钢琴、轻氛围原声与低调后摇，少喧闹人声',
    },
    {
        key: 'gems',
        title: '华语冷门遗珠',
        subtitle: '避开口水歌的高口碑华语佳作',
        icon: 'audio-lines' as const,
        prompt: '高质量华语非热门冷门金曲、独立流行与编曲精良的唱片曲目，避开短视频口水热歌',
    },
] as const;

function originLabelFor(origin: RecommendedTrack['origin']): {
    text: string;
    tone: 'primary' | 'success' | 'neutral';
} {
    if (origin === 'nas_gem') {
        return { text: 'NAS 无损遗珠', tone: 'success' };
    }
    if (origin === 'llm') {
        return { text: 'AI 策展', tone: 'primary' };
    }
    return { text: '声学相似', tone: 'neutral' };
}

/** 发现页推荐曲目 24dp 分组卡片行 */
export function RecommendTrackRow({
    track,
    index,
    isFirst,
    isLast,
    onPress,
}: {
    track: RecommendedTrack;
    index: number;
    isFirst: boolean;
    isLast: boolean;
    onPress: () => void;
}) {
    const { colors, dimens, isDark } = useCouiTheme();
    const musicItem = useMemo(() => toPlayableMusicItem(track), [track]);
    const isFav = useIsFavorite(musicItem);
    const originMeta = originLabelFor(track.origin);

    const handleToggleFav = () => {
        playlist.toggleFavorite(musicItem).catch(() => {
            showToast('收藏操作失败', { type: 'error' });
        });
    };

    const sliceRadiusStyle = {
        borderTopLeftRadius: isFirst ? dimens.cardGroupCornerRadius : 0,
        borderTopRightRadius: isFirst ? dimens.cardGroupCornerRadius : 0,
        borderBottomLeftRadius: isLast ? dimens.cardGroupCornerRadius : 0,
        borderBottomRightRadius: isLast ? dimens.cardGroupCornerRadius : 0,
    };

    return (
        <Pressable
            onPress={onPress}
            style={({ pressed }) => [
                styles.trackCardSlice,
                sliceRadiusStyle,
                isDark
                    ? [
                          styles.darkCardBorder,
                          { borderColor: colors.cardHairline },
                      ]
                    : null,
                {
                    backgroundColor: colors.surfaceContainer,
                    opacity: pressed ? 0.85 : 1,
                },
            ]}
        >
            <View style={styles.trackRow}>
                <Text
                    style={[
                        styles.rankNum,
                        {
                            color:
                                index < 3
                                    ? colors.primary
                                    : colors.onSurfaceVariantSummary,
                        },
                    ]}
                >
                    {String(index + 1).padStart(2, '0')}
                </Text>
                <MediaCover
                    source={track.artwork}
                    fallbackIcon="disc-3"
                    size={46}
                    radius={11}
                />
                <View style={styles.trackMeta}>
                    <Text
                        numberOfLines={1}
                        style={[styles.trackTitle, { color: colors.onSurface }]}
                    >
                        {track.title}
                    </Text>
                    <Text
                        numberOfLines={1}
                        style={[
                            styles.trackArtist,
                            { color: colors.onSurfaceSecondary },
                        ]}
                    >
                        {track.artist}
                        {track.album ? ` | ${track.album}` : ''}
                    </Text>
                    <View style={styles.reasonLine}>
                        <CouiBadge
                            label={originMeta.text}
                            tone={originMeta.tone}
                        />
                        <Text
                            numberOfLines={1}
                            style={[
                                styles.reasonText,
                                { color: colors.onSurfaceVariantSummary },
                            ]}
                        >
                            {track.reason}
                        </Text>
                    </View>
                </View>
                <Pressable
                    onPress={handleToggleFav}
                    hitSlop={10}
                    accessibilityLabel={isFav ? '取消红心' : '红心收藏并入库'}
                    style={styles.favBtn}
                >
                    <Icon
                        name={isFav ? 'heart-filled' : 'heart'}
                        size="md"
                        color={isFav ? 'danger' : 'textSecondary'}
                    />
                </Pressable>
            </View>
            {!isLast ? (
                <View
                    style={[
                        styles.divider,
                        { backgroundColor: colors.dividerLine },
                    ]}
                />
            ) : null}
        </Pressable>
    );
}

const styles = StyleSheet.create({
    trackCardSlice: {
        marginHorizontal: layout.screenGutter,
        overflow: 'hidden',
    },
    darkCardBorder: {
        borderWidth: 0.5,
    },
    trackRow: {
        flexDirection: 'row',
        alignItems: 'center',
        paddingHorizontal: 14,
        paddingVertical: 10,
        gap: 10,
    },
    rankNum: {
        width: 22,
        fontSize: 13,
        fontWeight: '700',
        fontVariant: ['tabular-nums'],
        textAlign: 'center',
    },
    trackMeta: {
        flex: 1,
        minWidth: 0,
        gap: 2,
    },
    trackTitle: {
        fontSize: 15,
        fontWeight: '600',
    },
    trackArtist: {
        fontSize: 12,
    },
    reasonLine: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 6,
        marginTop: 2,
    },
    reasonText: {
        flex: 1,
        fontSize: 11,
    },
    favBtn: {
        padding: 6,
    },
    divider: {
        height: 0.5,
        marginLeft: 92,
        marginRight: 16,
    },
});
