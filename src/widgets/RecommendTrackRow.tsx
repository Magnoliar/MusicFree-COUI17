import { useMemo } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { showToast } from '@/components/overlay';
import { Icon } from '@/components/ui/Icon';
import { useTrackNasStatus } from '@/core/nasHoarder';
import {
    toPlayableMusicItem,
    type RecommendedTrack,
} from '@/core/nasRecommendClient';
import { player, useProgress, useCurrentMusic } from '@/core/player';
import { playlist, useIsFavorite } from '@/core/playlist';
import { recommendFeedbackTracker } from '@/core/recommendFeedbackTracker';
import { layout } from '@/design';
import { useT } from '@/i18n';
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
    index,
    isLast,
    onPress,
}: {
    track: RecommendedTrack;
    index: number;
    isLast: boolean;
    onPress: () => void;
}) {
    const musicItem = useMemo(() => toPlayableMusicItem(track), [track]);
    const t = useT();
    const current = useCurrentMusic();
    const active =
        current?.platform === musicItem.platform && current.id === musicItem.id;
    const { colors, typography } = useCouiTheme();

    const isFav = useIsFavorite(musicItem);
    const nasStatus = useTrackNasStatus(musicItem);
    const inLibrary =
        track.playableSource === 'navidrome' || nasStatus === 'in_nas';

    const handleToggleFav = () => {
        playlist.toggleFavorite(musicItem).catch(() => {
            showToast('收藏操作失败', { type: 'error' });
        });
    };

    const subText = [track.artist, track.album].filter(Boolean).join(' | ');

    return (
        <Pressable
            onPress={onPress}
            style={({ pressed }) => [
                styles.trackCardSlice,
                {
                    backgroundColor:
                        pressed || active
                            ? colors.surfaceContainer
                            : colors.archiveCanvas,
                },
            ]}
        >
            <View style={styles.trackRow}>
                <Text
                    allowFontScaling={false}
                    style={[
                        typography.editorialIndex,
                        { color: colors.onSurfaceSecondary },
                    ]}
                >
                    {String(index + 1).padStart(2, '0')}
                </Text>
                <View style={styles.trackMeta}>
                    <Text
                        numberOfLines={1}
                        style={[
                            typography.editorialTrack,
                            { color: colors.onSurface },
                        ]}
                    >
                        {track.title}
                    </Text>
                    <View style={styles.subLine}>
                        <View
                            style={[
                                styles.newDot,
                                {
                                    borderColor: colors.onSurface,
                                    borderWidth: StyleSheet.hairlineWidth,
                                    backgroundColor: inLibrary
                                        ? colors.onSurface
                                        : 'transparent',
                                },
                            ]}
                        />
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
                <Pressable
                    accessibilityLabel={t('home.a11y.reject')}
                    style={styles.favBtn}
                    onPress={() => {
                        recommendFeedbackTracker.markExplicitDislike(musicItem);
                        showToast(t('home.disc.rejected'), { type: 'info' });
                        if (active) player.skipToNext().catch(() => {});
                    }}
                >
                    <Icon name="circle-x" size="sm" color="textSecondary" />
                </Pressable>
            </View>
            {active ? (
                <TrackProgress />
            ) : !isLast ? (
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

function TrackProgress() {
    const { position, duration } = useProgress();
    const { colors } = useCouiTheme();
    return (
        <View
            style={{
                height: StyleSheet.hairlineWidth,
                width: `${Math.min(100, (100 * position) / (duration || 1))}%`,
                backgroundColor: colors.onSurface,
            }}
        />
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

        paddingVertical: 11,
        gap: 12,
    },
    trackMeta: {
        flex: 1,
        minWidth: 0,
        gap: 4,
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
    },
});
