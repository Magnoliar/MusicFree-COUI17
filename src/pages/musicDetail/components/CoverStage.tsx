/**
 * 沉浸播放页封面舞台（音流级极简重构版）
 * 去除封面上方描边技术胶囊，支持点击封面直达歌词；歌手行内嵌极轻曲库/新歌标识与无边框音质入口
 */
import { memo, useCallback, useState } from 'react';
import {
    Pressable,
    StyleSheet,
    Text as RNText,
    View,
    type LayoutChangeEvent,
} from 'react-native';

import { showToast } from '@/components/overlay';
import { Icon } from '@/components/ui/Icon';
import { Text } from '@/components/ui/Text';
import { useCurrentLyricLine, useLyric } from '@/core/lyric';
import { triggerManualHoard, useTrackNasStatus } from '@/core/nasHoarder';
import {
    setPlaybackPriorityStrategy,
    usePlaybackPriorityStrategy,
    usePlaybackRouteInfo,
    type PlaybackPriorityStrategy,
} from '@/core/playbackRouter';
import { useCurrentMusic } from '@/core/player';
import { playlist, useIsFavorite } from '@/core/playlist';
import { space } from '@/design';
import {
    CouiCard,
    CouiSegmented,
    CouiSheet,
    useCouiTheme,
} from '@/theme/coui17';
import { showMusicItemOptionsPanel } from '@/widgets/overlays/MusicItemOptionsPanel';

import { PlayerCoverArt } from './PlayerCoverArt';
import { TactileDeckStage, type TactileVisualMode } from './TactileDeckStage';

interface CoverStageProps {
    artwork?: string;
    title: string;
    artist?: string;
    platform?: string;
    maxSize?: number;
    onCoverPress?: () => void;
}

const NO_REF = { platform: '', id: '' };

const QUALITY_TEXT: Record<string, string> = {
    super: 'FLAC',
    high: '320K',
    standard: '标准',
    low: '流畅',
};

/** 沉浸播放页封面主区 */
export const CoverStage = memo(function CoverStageBase({
    artwork,
    title,
    artist,
    platform,
    maxSize,
    onCoverPress,
}: CoverStageProps) {
    const { colors } = useCouiTheme();
    const current = useCurrentMusic();
    const routeInfo = usePlaybackRouteInfo();
    const strategy = usePlaybackPriorityStrategy();
    const nasStatus = useTrackNasStatus(
        current ? { platform: current.platform, id: current.id } : null,
    );
    const isFav = useIsFavorite(current ?? NO_REF);
    const [routeSheetVisible, setRouteSheetVisible] = useState(false);
    const [visualMode, setVisualMode] = useState<TactileVisualMode>('cover');
    const { lines, timed } = useLyric();
    const { index: activeLyricIndex } = useCurrentLyricLine();

    const cycleVisualMode = useCallback(() => {
        setVisualMode(prev =>
            prev === 'cover'
                ? 'cassette'
                : prev === 'cassette'
                ? 'vinyl'
                : 'cover',
        );
    }, []);

    const activeLyricText =
        timed && activeLyricIndex >= 0
            ? lines[activeLyricIndex]?.text?.trim()
            : undefined;
    const nextLyricText =
        timed && activeLyricIndex >= 0
            ? lines[activeLyricIndex + 1]?.text?.trim()
            : undefined;

    const [box, setBox] = useState({ w: 0, h: 0 });
    const fitted = Math.min(box.w, box.h);
    const size = maxSize === undefined ? fitted : Math.min(fitted, maxSize);
    const onArtLayout = (e: LayoutChangeEvent) => {
        const { width, height } = e.nativeEvent.layout;
        setBox(prev =>
            prev.w === width && prev.h === height
                ? prev
                : { w: width, h: height },
        );
    };

    const qualityBadge = routeInfo
        ? QUALITY_TEXT[routeInfo.quality] ?? routeInfo.quality.toUpperCase()
        : undefined;

    const isNavidromeTrack = Boolean(
        current?.platform.toLowerCase().includes('navidrome'),
    );
    const inNas =
        isNavidromeTrack ||
        nasStatus === 'in_nas' ||
        Boolean(routeInfo?.inNasLibrary);

    const handleQuickHoard = useCallback(() => {
        if (!current) {
            return;
        }
        if (inNas) {
            showToast('曲库已有本曲', { type: 'info' });
            return;
        }
        triggerManualHoard(current)
            .then(() => {
                showToast('已加入 NAS 入库队列', { type: 'success' });
            })
            .catch(() => {
                showToast('提交失败', { type: 'error' });
            });
    }, [current, inNas]);

    const handleStrategyChange = useCallback(
        (next: PlaybackPriorityStrategy) => {
            setPlaybackPriorityStrategy(next);
            showToast('下次切歌生效', { type: 'info' });
        },
        [],
    );

    return (
        <View style={styles.wrap}>
            <View style={styles.artArea} onLayout={onArtLayout}>
                {onCoverPress ? (
                    <Pressable
                        onPress={onCoverPress}
                        accessibilityRole="button"
                        accessibilityLabel="查看歌词"
                    >
                        {visualMode === 'cover' ? (
                            <PlayerCoverArt artwork={artwork} size={size} />
                        ) : (
                            <TactileDeckStage
                                mode={visualMode}
                                artwork={artwork}
                                title={title}
                                size={size}
                            />
                        )}
                    </Pressable>
                ) : visualMode === 'cover' ? (
                    <PlayerCoverArt artwork={artwork} size={size} />
                ) : (
                    <TactileDeckStage
                        mode={visualMode}
                        artwork={artwork}
                        title={title}
                        size={size}
                    />
                )}
            </View>

            <View style={styles.meta}>
                <View style={styles.metaTopRow}>
                    <View style={styles.titleCol}>
                        <Text
                            size="2xl"
                            weight="bold"
                            color="coverText"
                            lineHeight="tight"
                            numberOfLines={1}
                        >
                            {title}
                        </Text>
                        <View style={styles.subline}>
                            {current ? (
                                <Pressable
                                    onPress={handleQuickHoard}
                                    hitSlop={8}
                                    accessibilityLabel={
                                        inNas ? '曲库已有' : '存入 NAS 曲库'
                                    }
                                    style={styles.originBtn}
                                >
                                    {inNas ? (
                                        <Icon
                                            name="database"
                                            size={12}
                                            color="success"
                                        />
                                    ) : (
                                        <View
                                            style={[
                                                styles.newDot,
                                                {
                                                    backgroundColor:
                                                        colors.primary,
                                                },
                                            ]}
                                        />
                                    )}
                                </Pressable>
                            ) : null}
                            {artist ? (
                                <Text
                                    size="md"
                                    color="coverTextSecondary"
                                    lineHeight="tight"
                                    numberOfLines={1}
                                    style={styles.artist}
                                >
                                    {artist}
                                </Text>
                            ) : null}
                            {qualityBadge ? (
                                <Pressable
                                    onPress={() => setRouteSheetVisible(true)}
                                    hitSlop={8}
                                    accessibilityRole="button"
                                    accessibilityLabel={`切换音源路线 ${qualityBadge}`}
                                >
                                    <RNText style={styles.qualityMicro}>
                                        {qualityBadge}
                                    </RNText>
                                </Pressable>
                            ) : null}
                        </View>
                    </View>

                    {current ? (
                        <View style={styles.metaCircleActions}>
                            <Pressable
                                onPress={cycleVisualMode}
                                hitSlop={8}
                                accessibilityLabel="切换封面、磁带或黑胶视角"
                                style={styles.metaIconBtn}
                            >
                                <Icon
                                    name="disc-3"
                                    size="md"
                                    color={
                                        visualMode === 'cover'
                                            ? 'coverTextSecondary'
                                            : 'coverAccent'
                                    }
                                />
                            </Pressable>
                            <Pressable
                                onPress={() => {
                                    playlist
                                        .toggleFavorite(current)
                                        .catch(() => {
                                            showToast('收藏操作失败', {
                                                type: 'error',
                                            });
                                        });
                                }}
                                hitSlop={8}
                                accessibilityLabel={
                                    isFav ? '取消红心收藏' : '红心收藏'
                                }
                                style={styles.metaIconBtn}
                            >
                                <Icon
                                    name={isFav ? 'heart-filled' : 'heart'}
                                    size="md"
                                    color={isFav ? 'danger' : 'coverText'}
                                />
                            </Pressable>
                            <Pressable
                                onPress={() =>
                                    showMusicItemOptionsPanel({
                                        item: current,
                                        source: { kind: 'generic' },
                                        showPlaybackRate: true,
                                    })
                                }
                                hitSlop={8}
                                accessibilityLabel="曲目更多选项"
                                style={styles.metaIconBtn}
                            >
                                <Icon
                                    name="ellipsis-vertical"
                                    size="md"
                                    color="coverText"
                                />
                            </Pressable>
                        </View>
                    ) : null}
                </View>

                {activeLyricText ? (
                    <Pressable
                        onPress={onCoverPress}
                        style={styles.lyricPreviewBox}
                    >
                        <RNText
                            numberOfLines={1}
                            style={styles.lyricPreviewActive}
                        >
                            {activeLyricText}
                        </RNText>
                        {nextLyricText ? (
                            <RNText
                                numberOfLines={1}
                                style={styles.lyricPreviewNext}
                            >
                                {nextLyricText}
                            </RNText>
                        ) : null}
                    </Pressable>
                ) : null}
            </View>

            <CouiSheet
                visible={routeSheetVisible}
                title="音源路线"
                subtitle={
                    routeInfo
                        ? `${routeInfo.sourcePlatform} | ${
                              qualityBadge ?? '标准'
                          }`
                        : platform ?? '默认音源'
                }
                onClose={() => setRouteSheetVisible(false)}
            >
                <CouiCard padding={16}>
                    <CouiSegmented<PlaybackPriorityStrategy>
                        value={strategy}
                        onChange={handleStrategyChange}
                        options={[
                            { value: 'online-first', label: '线上优先' },
                            { value: 'nas-first', label: 'NAS 优先' },
                            { value: 'source-only', label: '仅原来源' },
                        ]}
                    />
                </CouiCard>
            </CouiSheet>
        </View>
    );
});

const styles = StyleSheet.create({
    wrap: {
        flex: 1,
    },
    metaCircleActions: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 6,
        marginTop: 2,
    },
    metaIconBtn: {
        width: 36,
        height: 36,
        alignItems: 'center',
        justifyContent: 'center',
    },
    originBtn: {
        width: 16,
        height: 16,
        alignItems: 'center',
        justifyContent: 'center',
    },
    newDot: {
        width: 6,
        height: 6,
        borderRadius: 3,
    },
    qualityMicro: {
        fontSize: 11.5,
        fontWeight: '600',
        color: 'rgba(255, 255, 255, 0.65)',
        marginLeft: 4,
    },
    artArea: {
        flex: 1,
        justifyContent: 'center',
        alignItems: 'center',
    },
    meta: {
        marginTop: space.md,
    },
    lyricPreviewBox: {
        marginTop: 12,
        gap: 3,
    },
    lyricPreviewActive: {
        fontSize: 15.5,
        fontWeight: '700',
        color: '#FFFFFF',
    },
    lyricPreviewNext: {
        fontSize: 13.5,
        color: 'rgba(255, 255, 255, 0.56)',
    },
    metaTopRow: {
        flexDirection: 'row',
        alignItems: 'flex-start',
        justifyContent: 'space-between',
        gap: 12,
    },
    titleCol: {
        flex: 1,
        minWidth: 0,
    },
    subline: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 6,
        marginTop: space.sm,
    },
    artist: {
        flexShrink: 1,
    },
});
