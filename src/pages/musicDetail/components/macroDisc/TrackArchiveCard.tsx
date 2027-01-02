/**
 * 无歌词 / 纯音乐曲目专用实体内页档案卡（承接 Anchor A 左半哑光书页）
 *
 * 当用户收听器乐、纯音或暂缺歌词的曲目并滑向左侧歌词本时，展示克制、杂志感的曲目档案卡：
 * - 真实音源归档标签（NAS 典藏 / 本地曲库 / 在线音源）
 * - 专辑名、歌手名、年份（仅展示真实存在的字段）、真实音质与路线、曲目时长
 * - 接下来待播队列预览（真实读取队列后续 2 至 3 首，点按可即刻切换）
 * - 底部提供轻量「搜索歌词」入口，杜绝空白页与假英文占位
 */
import { memo, useMemo } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import {
    GestureDetector,
    type NativeGesture,
} from 'react-native-gesture-handler';

import { Icon } from '@/components/ui/Icon';
import { Text } from '@/components/ui/Text';
import { player, useQueue } from '@/core/player';
import { radius, space } from '@/design';
import { isLocalPlatform, isSameMediaRef, mediaKey } from '@/utils/media';
import { firstNonBlank } from '@/utils/text';
import { formatDuration } from '@/utils/time';

import type { PlaybackRouteInfo } from '@/core/playbackRouter';
import type { MusicItem } from '@/types';

export interface TrackArchiveCardProps {
    track: MusicItem | null;
    routeInfo: PlaybackRouteInfo | null;
    inNas: boolean;
    qualityLabel: string;
    durationSec: number;
    onPressArtist?: () => void;
    onPressAlbum?: () => void;
    onSearchLyric?: () => void;
    onOpenQueue?: () => void;
    /** 与双宽轨道横向平推协同的原生滚动手势 */
    nativeGesture?: NativeGesture;
}

/** 尝试从曲目扩展元数据中提取真实发行年份（无则返回 undefined，绝不臆造） */
function extractRealYear(track: MusicItem | null): string | undefined {
    if (!track) {
        return undefined;
    }
    const raw = track as unknown as Record<string, unknown>;
    const candidate = raw.year ?? raw.date ?? raw.releaseDate;
    if (
        typeof candidate === 'number' &&
        candidate >= 1900 &&
        candidate <= 2100
    ) {
        return String(candidate);
    }
    if (typeof candidate === 'string') {
        const match = candidate.match(/\b(19|20)\d{2}\b/);
        if (match) {
            return match[0];
        }
    }
    return undefined;
}

/** 实体 CD 衬纸风格无歌词曲目档案卡 */
export const TrackArchiveCard = memo(function TrackArchiveCardBase({
    track,
    routeInfo,
    inNas,
    qualityLabel,
    durationSec,
    onPressArtist,
    onPressAlbum,
    onSearchLyric,
    onOpenQueue,
    nativeGesture,
}: TrackArchiveCardProps) {
    const queue = useQueue();

    const title = firstNonBlank(track?.title) ?? '未知曲目';
    const artist = firstNonBlank(track?.artist);
    const album = firstNonBlank(track?.album);
    const year = useMemo(() => extractRealYear(track), [track]);
    const isLocal = isLocalPlatform(track?.platform);

    const originBadge = inNas
        ? 'NAS 典藏'
        : isLocal
        ? '本地曲库'
        : routeInfo?.sourcePlatform ??
          firstNonBlank(track?.platform) ??
          '在线音源';

    // 真实提取当前曲目之后的 3 首待播曲目
    const upcomingTracks = useMemo(() => {
        if (!track || queue.length <= 1) {
            return [];
        }
        const curIdx = queue.findIndex(item => isSameMediaRef(item, track));
        if (curIdx < 0) {
            return queue.slice(0, 3);
        }
        const result: MusicItem[] = [];
        for (let step = 1; step <= 3; step++) {
            const nextItem = queue[curIdx + step];
            if (nextItem) {
                result.push(nextItem);
            }
        }
        return result;
    }, [queue, track]);

    const resolvedDuration =
        durationSec > 0 ? durationSec : track?.duration ?? 0;

    const scrollContent = (
        <ScrollView
            showsVerticalScrollIndicator={false}
            overScrollMode="never"
            contentContainerStyle={styles.container}
        >
            <View style={styles.headerBlock}>
                <View style={styles.badgeRow}>
                    <View
                        style={[
                            styles.originDot,
                            inNas
                                ? styles.originDotNas
                                : styles.originDotStream,
                        ]}
                    />
                    <Text
                        size="xs"
                        weight="medium"
                        color="coverTextSecondary"
                        numberOfLines={1}
                    >
                        {originBadge}
                    </Text>
                </View>

                <Text
                    size="xl"
                    weight="bold"
                    color="coverText"
                    lineHeight="tight"
                    numberOfLines={2}
                    style={styles.title}
                >
                    {title}
                </Text>

                {artist ? (
                    <Pressable
                        onPress={onPressArtist}
                        disabled={!onPressArtist}
                        hitSlop={6}
                    >
                        <Text
                            size="md"
                            weight="medium"
                            color="coverTextSecondary"
                            numberOfLines={1}
                        >
                            {artist}
                        </Text>
                    </Pressable>
                ) : null}
            </View>

            <View style={styles.divider} />

            <View style={styles.specList}>
                {album ? (
                    <Pressable
                        onPress={onPressAlbum}
                        disabled={!onPressAlbum}
                        style={styles.specRow}
                    >
                        <Text
                            size="xs"
                            color="coverTextSecondary"
                            style={styles.specLabel}
                        >
                            专辑
                        </Text>
                        <Text
                            size="sm"
                            weight="medium"
                            color="coverText"
                            numberOfLines={1}
                            style={styles.specValue}
                        >
                            {album}
                        </Text>
                    </Pressable>
                ) : null}

                {year ? (
                    <View style={styles.specRow}>
                        <Text
                            size="xs"
                            color="coverTextSecondary"
                            style={styles.specLabel}
                        >
                            年份
                        </Text>
                        <Text
                            size="sm"
                            weight="medium"
                            color="coverText"
                            style={[styles.specValue, styles.tabular]}
                        >
                            {year}
                        </Text>
                    </View>
                ) : null}

                <View style={styles.specRow}>
                    <Text
                        size="xs"
                        color="coverTextSecondary"
                        style={styles.specLabel}
                    >
                        规格
                    </Text>
                    <Text
                        size="sm"
                        weight="medium"
                        color="coverText"
                        numberOfLines={1}
                        style={[styles.specValue, styles.tabular]}
                    >
                        {resolvedDuration > 0
                            ? `${qualityLabel} | ${formatDuration(
                                  resolvedDuration,
                              )}`
                            : qualityLabel}
                    </Text>
                </View>

                <View style={styles.specRow}>
                    <Text
                        size="xs"
                        color="coverTextSecondary"
                        style={styles.specLabel}
                    >
                        来源
                    </Text>
                    <Text
                        size="sm"
                        weight="medium"
                        color="coverText"
                        numberOfLines={1}
                        style={styles.specValue}
                    >
                        {routeInfo?.sourcePlatform ??
                            firstNonBlank(track?.platform) ??
                            '默认音源'}
                    </Text>
                </View>
            </View>

            {upcomingTracks.length > 0 ? (
                <View style={styles.upcomingSection}>
                    <View style={styles.upcomingHeader}>
                        <Text
                            size="xs"
                            weight="medium"
                            color="coverTextSecondary"
                        >
                            接下来播放
                        </Text>
                        {onOpenQueue ? (
                            <Pressable onPress={onOpenQueue} hitSlop={8}>
                                <Text size="xs" color="coverAccent">
                                    队列
                                </Text>
                            </Pressable>
                        ) : null}
                    </View>

                    <View style={styles.upcomingList}>
                        {upcomingTracks.map((nextTrack, idx) => (
                            <Pressable
                                key={mediaKey(nextTrack)}
                                onPress={() => {
                                    player.play(nextTrack).catch(() => {});
                                }}
                                style={styles.upcomingRow}
                            >
                                <Text
                                    size="xs"
                                    color="coverTextSecondary"
                                    style={styles.upcomingIndex}
                                >
                                    {String(idx + 1).padStart(2, '0')}
                                </Text>
                                <View style={styles.upcomingMeta}>
                                    <Text
                                        size="sm"
                                        color="coverText"
                                        numberOfLines={1}
                                    >
                                        {firstNonBlank(nextTrack.title) ??
                                            '未知曲目'}
                                    </Text>
                                    {firstNonBlank(nextTrack.artist) ? (
                                        <Text
                                            size="xs"
                                            color="coverTextSecondary"
                                            numberOfLines={1}
                                        >
                                            {firstNonBlank(nextTrack.artist)}
                                        </Text>
                                    ) : null}
                                </View>
                            </Pressable>
                        ))}
                    </View>
                </View>
            ) : null}

            {onSearchLyric ? (
                <Pressable
                    onPress={onSearchLyric}
                    accessibilityRole="button"
                    accessibilityLabel="搜索匹配歌词"
                    style={styles.searchBtn}
                >
                    <Icon name="search" size={14} color="coverTextSecondary" />
                    <Text size="xs" weight="medium" color="coverTextSecondary">
                        搜索歌词
                    </Text>
                </Pressable>
            ) : null}
        </ScrollView>
    );

    return nativeGesture ? (
        <GestureDetector gesture={nativeGesture}>
            {scrollContent}
        </GestureDetector>
    ) : (
        scrollContent
    );
});

const styles = StyleSheet.create({
    container: {
        flexGrow: 1,
        justifyContent: 'space-between',
        paddingVertical: space.md,
        gap: 14,
    },
    headerBlock: {
        gap: 6,
    },
    badgeRow: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 6,
    },
    originDot: {
        width: 6,
        height: 6,
        borderRadius: 3,
    },
    originDotNas: {
        backgroundColor: '#34D399',
    },
    originDotStream: {
        backgroundColor: 'rgba(255, 255, 255, 0.52)',
    },
    title: {
        marginTop: 2,
    },
    divider: {
        height: StyleSheet.hairlineWidth,
        backgroundColor: 'rgba(255, 255, 255, 0.14)',
    },
    specList: {
        gap: 8,
    },
    specRow: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        gap: 10,
    },
    specLabel: {
        width: 34,
        opacity: 0.72,
    },
    specValue: {
        flex: 1,
        textAlign: 'right',
    },
    tabular: {
        fontVariant: ['tabular-nums'],
    },
    upcomingSection: {
        gap: 8,
    },
    upcomingHeader: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
    },
    upcomingList: {
        gap: 6,
    },
    upcomingRow: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 8,
        paddingVertical: 3,
    },
    upcomingIndex: {
        width: 18,
        fontVariant: ['tabular-nums'],
        opacity: 0.56,
    },
    upcomingMeta: {
        flex: 1,
        minWidth: 0,
    },
    searchBtn: {
        alignSelf: 'flex-start',
        flexDirection: 'row',
        alignItems: 'center',
        gap: 6,
        paddingHorizontal: 12,
        paddingVertical: 7,
        borderRadius: radius.full,
        backgroundColor: 'rgba(255, 255, 255, 0.08)',
    },
});
