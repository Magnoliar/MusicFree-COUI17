/**
 * COUI 17 发现页纯净双行推荐曲目行与场景预设
 * 用极轻的绿色库图标与主题色新歌圆点区分曲库已有与纯新歌，彻底移除推荐来源胶囊与解释性小字
 */
import { useMemo } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { showToast } from '@/components/overlay';
import { Icon } from '@/components/ui/Icon';
import { MediaCover } from '@/components/ui/MediaCover';
import { useTrackNasStatus } from '@/core/nasHoarderStore';
import {
    toPlayableMusicItem,
    type RecommendedTrack,
} from '@/core/nasRecommendClient';
import { playlist, useIsFavorite } from '@/core/playlist';
import { layout } from '@/design';
import { useCouiTheme } from '@/theme/coui17';

export const SCENARIO_PRESETS = [
    {
        key: 'daily',
        title: '今日混合',
        icon: 'flame' as const,
        prompt: '',
    },
    {
        key: 'night',
        title: '深夜微醺',
        icon: 'moon' as const,
        prompt: '深夜驾驶与微醺时刻听的城市流行、柔和爵士与细腻女声，节奏舒缓耐听',
    },
    {
        key: 'focus',
        title: '专注纯音',
        icon: 'disc-3' as const,
        prompt: '适合专注阅读与写代码的纯音乐、现代钢琴、轻氛围原声与低调后摇，少喧闹人声',
    },
    {
        key: 'gems',
        title: '华语遗珠',
        icon: 'audio-lines' as const,
        prompt: '高质量华语非热门冷门金曲、独立流行与编曲精良的唱片曲目，避开短视频口水热歌',
    },
] as const;

/** 发现页纯净双行曲目行 */
export function RecommendTrackRow({
    track,
    isFirst,
    isLast,
    onPress,
}: {
    track: RecommendedTrack;
    isFirst: boolean;
    isLast: boolean;
    onPress: () => void;
}) {
    const { colors, dimens } = useCouiTheme();
    const musicItem = useMemo(() => toPlayableMusicItem(track), [track]);
    const isFav = useIsFavorite(musicItem);
    const nasStatus = useTrackNasStatus(musicItem);
    const inLibrary =
        track.playableSource === 'navidrome' || nasStatus === 'in_nas';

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

    const subText = [track.artist, track.album].filter(Boolean).join(' | ');

    return (
        <Pressable
            onPress={onPress}
            style={({ pressed }) => [
                styles.trackCardSlice,
                sliceRadiusStyle,
                {
                    backgroundColor: pressed
                        ? colors.pressBackground
                        : colors.surfaceContainer,
                },
            ]}
        >
            <View style={styles.trackRow}>
                <MediaCover
                    source={track.artwork}
                    fallbackIcon="disc-3"
                    size={48}
                    radius={12}
                />
                <View style={styles.trackMeta}>
                    <Text
                        numberOfLines={1}
                        style={[styles.trackTitle, { color: colors.onSurface }]}
                    >
                        {track.title}
                    </Text>
                    <View style={styles.subLine}>
                        {inLibrary ? (
                            <Icon
                                name="database"
                                size={11}
                                color={colors.success}
                            />
                        ) : (
                            <View
                                style={[
                                    styles.newDot,
                                    { backgroundColor: colors.primary },
                                ]}
                            />
                        )}
                        <Text
                            numberOfLines={1}
                            style={[
                                styles.trackArtist,
                                { color: colors.onSurfaceSecondary },
                            ]}
                        >
                            {subText}
                        </Text>
                    </View>
                </View>
                <Pressable
                    onPress={handleToggleFav}
                    hitSlop={10}
                    accessibilityLabel={isFav ? '取消红心' : '红心收藏'}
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
    trackRow: {
        flexDirection: 'row',
        alignItems: 'center',
        paddingHorizontal: 14,
        paddingVertical: 11,
        gap: 12,
    },
    trackMeta: {
        flex: 1,
        minWidth: 0,
        gap: 4,
    },
    trackTitle: {
        fontSize: 15,
        fontWeight: '600',
    },
    subLine: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 6,
    },
    newDot: {
        width: 5.5,
        height: 5.5,
        borderRadius: 2.75,
        flexShrink: 0,
    },
    trackArtist: {
        flex: 1,
        fontSize: 12.5,
    },
    favBtn: {
        padding: 6,
    },
    divider: {
        height: 0.5,
        marginLeft: 74,
        marginRight: 16,
    },
});
