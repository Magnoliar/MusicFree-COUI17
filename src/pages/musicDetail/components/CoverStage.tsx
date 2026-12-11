/**
 * 沉浸播放页封面舞台（COUI 17 升级版）
 * 集成顶部可点按音源路由微标胶囊、大尺寸超椭圆封面、一键入库 NAS 胶囊状态与红心快控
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
import { triggerManualHoard, useTrackNasStatus } from '@/core/nasHoarder';
import {
    setPlaybackPriorityStrategy,
    usePlaybackPriorityStrategy,
    usePlaybackRouteInfo,
    type PlaybackPriorityStrategy,
} from '@/core/playbackRouter';
import { useCurrentMusic } from '@/core/player';
import { playlist, useIsFavorite } from '@/core/playlist';
import { fontSize, lineHeightMultiplier, space } from '@/design';
import {
    CouiCard,
    CouiSegmented,
    CouiSheet,
    useCouiTheme,
} from '@/theme/coui17';
import { showMusicItemOptionsPanel } from '@/widgets/overlays/MusicItemOptionsPanel';

import { PlayerCoverArt } from './PlayerCoverArt';

const META_HEIGHT =
    fontSize['2xl'] * lineHeightMultiplier.tight * 2 +
    space.sm +
    fontSize.md * lineHeightMultiplier.tight;

interface CoverStageProps {
    artwork?: string;
    title: string;
    artist?: string;
    platform?: string;
    maxSize?: number;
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

    const isNasRoute =
        routeInfo?.route === 'nas_direct' ||
        routeInfo?.route === 'nas_fallback';
    const routeLabel = routeInfo
        ? routeInfo.route === 'nas_direct'
            ? 'NAS 原盘'
            : routeInfo.route === 'nas_fallback'
            ? 'NAS 兜底'
            : '线上直连'
        : platform ?? '直连播放';
    const qualityBadge = routeInfo
        ? QUALITY_TEXT[routeInfo.quality] ?? routeInfo.quality.toUpperCase()
        : undefined;
    const pillText = [routeLabel, qualityBadge].filter(Boolean).join(' | ');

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
            showToast('本曲已落盘至 NAS 曲库', { type: 'info' });
            return;
        }
        triggerManualHoard(current)
            .then(() => {
                showToast('已加入 NAS 囤囤鼠入库队列', { type: 'success' });
            })
            .catch(() => {
                showToast('入库任务提交失败', { type: 'error' });
            });
    }, [current, inNas]);

    const handleStrategyChange = useCallback(
        (next: PlaybackPriorityStrategy) => {
            setPlaybackPriorityStrategy(next);
            showToast('已切换播放路由策略，下次切歌生效', { type: 'info' });
        },
        [],
    );

    return (
        <View style={styles.wrap}>
            <View style={styles.routeBar}>
                <Pressable
                    onPress={() => setRouteSheetVisible(true)}
                    accessibilityRole="button"
                    accessibilityLabel={`查看或切换音源路线 ${pillText}`}
                    style={({ pressed }) => [
                        styles.routePill,
                        pressed ? styles.pillPressed : null,
                    ]}
                >
                    <View
                        style={[
                            styles.routeDot,
                            {
                                backgroundColor: isNasRoute
                                    ? colors.success
                                    : colors.primary,
                            },
                        ]}
                    />
                    <RNText numberOfLines={1} style={styles.routePillText}>
                        {pillText}
                    </RNText>
                    <Icon
                        name="chevron-right"
                        size="xs"
                        color="coverTextSecondary"
                    />
                </Pressable>
                {current ? (
                    <Pressable
                        onPress={handleQuickHoard}
                        accessibilityRole="button"
                        accessibilityLabel={inNas ? '已落盘 NAS' : '入库 NAS'}
                        style={({ pressed }) => [
                            styles.hoardPill,
                            {
                                backgroundColor: inNas
                                    ? 'rgba(52, 199, 116, 0.20)'
                                    : 'rgba(255, 255, 255, 0.13)',
                                borderColor: inNas
                                    ? 'rgba(52, 199, 116, 0.42)'
                                    : 'rgba(255, 255, 255, 0.22)',
                            },
                            pressed ? styles.pillPressed : null,
                        ]}
                    >
                        <Icon
                            name={
                                inNas
                                    ? 'check'
                                    : nasStatus === 'syncing'
                                    ? 'refresh-cw'
                                    : 'database'
                            }
                            size="xs"
                            color={inNas ? 'success' : 'coverText'}
                        />
                        <RNText
                            style={[
                                styles.hoardPillText,
                                { color: inNas ? colors.success : '#FFFFFF' },
                            ]}
                        >
                            {inNas
                                ? '已落盘'
                                : nasStatus === 'syncing'
                                ? '同步中'
                                : '存 NAS'}
                        </RNText>
                    </Pressable>
                ) : null}
            </View>

            <View style={styles.artArea} onLayout={onArtLayout}>
                <PlayerCoverArt artwork={artwork} size={size} />
            </View>

            <View style={styles.meta}>
                <View style={styles.metaTopRow}>
                    <View style={styles.titleCol}>
                        <Text
                            size="2xl"
                            weight="bold"
                            color="coverText"
                            lineHeight="tight"
                            numberOfLines={2}
                        >
                            {title}
                        </Text>
                        <View style={styles.subline}>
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
                        </View>
                    </View>

                    {current ? (
                        <View style={styles.metaCircleActions}>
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
                                accessibilityLabel={
                                    isFav ? '取消红心收藏' : '红心收藏'
                                }
                                style={styles.metaGlassBtn}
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
                                accessibilityLabel="曲目更多选项"
                                style={styles.metaGlassBtn}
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
            </View>

            <CouiSheet
                visible={routeSheetVisible}
                title="当前曲目音源路线"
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
                    <RNText
                        style={[
                            styles.sheetLabel,
                            { color: colors.onSurfaceVariantSummary },
                        ]}
                    >
                        全局播放优先级策略
                    </RNText>
                    <CouiSegmented<PlaybackPriorityStrategy>
                        value={strategy}
                        onChange={handleStrategyChange}
                        options={[
                            { value: 'online-first', label: '线上优先' },
                            { value: 'nas-first', label: 'NAS 优先' },
                            { value: 'source-only', label: '仅原来源' },
                        ]}
                    />
                    <RNText
                        style={[
                            styles.sheetHint,
                            { color: colors.onSurfaceSecondary },
                        ]}
                    >
                        {routeInfo?.fallbackReason
                            ? `路由说明：${routeInfo.fallbackReason}`
                            : isNasRoute
                            ? '当前正由自家 Navidrome 无损原盘直接提供音频流。'
                            : '当前优先走线上高速直链，失效时自动回落至自家 Navidrome 曲库。'}
                    </RNText>
                </CouiCard>
            </CouiSheet>
        </View>
    );
});

const styles = StyleSheet.create({
    wrap: {
        flex: 1,
    },
    routeBar: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 8,
        paddingTop: 2,
        paddingBottom: 8,
    },
    metaCircleActions: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 8,
        marginTop: 2,
    },
    metaGlassBtn: {
        width: 38,
        height: 38,
        borderRadius: 19,
        backgroundColor: 'rgba(255, 255, 255, 0.14)',
        borderWidth: 0.5,
        borderColor: 'rgba(255, 255, 255, 0.22)',
        alignItems: 'center',
        justifyContent: 'center',
    },
    routePill: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 6,
        height: 28,
        paddingHorizontal: 12,
        borderRadius: 14,
        backgroundColor: 'rgba(255, 255, 255, 0.13)',
        borderWidth: 0.5,
        borderColor: 'rgba(255, 255, 255, 0.22)',
    },
    routeDot: {
        width: 6,
        height: 6,
        borderRadius: 3,
    },
    routePillText: {
        fontSize: 12,
        fontWeight: '500',
        color: 'rgba(255, 255, 255, 0.92)',
    },
    pillPressed: {
        opacity: 0.72,
    },
    artArea: {
        flex: 1,
        justifyContent: 'center',
        alignItems: 'center',
    },
    meta: {
        marginTop: space.md,
        height: META_HEIGHT,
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
        gap: space.xs,
        marginTop: space.sm,
    },
    artist: {
        flexShrink: 1,
    },
    hoardPill: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 5,
        height: 28,
        paddingHorizontal: 10,
        borderRadius: 14,
        borderWidth: 0.5,
        flexShrink: 0,
    },
    hoardPillText: {
        fontSize: 12,
        fontWeight: '600',
    },
    sheetLabel: {
        fontSize: 12,
        fontWeight: '500',
        marginBottom: 10,
    },
    sheetHint: {
        fontSize: 13,
        lineHeight: 19,
        marginTop: 12,
    },
});
