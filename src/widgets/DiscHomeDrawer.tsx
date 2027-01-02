/**
 * 「今日精选 50 首」全量列表底部弹出面板
 * 支持明暗主题自适应、Reanimated 跟手进出场与遮罩点击关闭、全部 50 首完整展示、
 * 四大场景实时切换、口味定制入口、真实音质/NAS 状态徽标、单曲播放跳播放页与优先待播插队
 */
import { FlashList } from '@shopify/flash-list';
import { memo, useCallback, useEffect, useState } from 'react';
import {
    ActivityIndicator,
    Pressable,
    ScrollView,
    StyleSheet,
    Text,
    useWindowDimensions,
    View,
} from 'react-native';
import Animated, {
    useAnimatedStyle,
    useSharedValue,
    withSpring,
    withTiming,
} from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { scheduleOnRN } from 'react-native-worklets';

import { Icon } from '@/components/ui/Icon';
import { MediaCover } from '@/components/ui/MediaCover';
import { useTrackNasStatus } from '@/core/nasHoarderStore';
import { layout } from '@/design';
import { triggerHaptic } from '@/infra/haptics';
import { useCouiTheme } from '@/theme/coui17';

import { SCENARIO_PRESETS } from './RecommendTrackRow';

import type {
    BrowseTrackEntity,
    DiscoverScenarioKey,
} from '@/core/browseStore';

export interface DiscHomeDrawerProps {
    visible: boolean;
    tracks: readonly BrowseTrackEntity[];
    activeScenario: DiscoverScenarioKey;
    playingMediaKey: string | null;
    refreshing: boolean;
    onClose: () => void;
    onSelectScenario: (key: DiscoverScenarioKey) => void;
    onRefresh: () => void;
    onOpenCustomize: () => void;
    onPlayTrack: (entity: BrowseTrackEntity, index: number) => void;
    onEnqueueUpNext: (entity: BrowseTrackEntity) => void;
    onMoreTrack?: (entity: BrowseTrackEntity) => void;
}

/** 单行推荐曲目：按曲目隔离订阅 NAS 入库态，展示真实音质与典藏标记 */
const DrawerTrackRow = memo(function DrawerTrackRowBase({
    entity,
    index,
    isPlayingTrack,
    isDark,
    onPlay,
    onEnqueue,
    onMore,
}: {
    entity: BrowseTrackEntity;
    index: number;
    isPlayingTrack: boolean;
    isDark: boolean;
    onPlay: (entity: BrowseTrackEntity, index: number) => void;
    onEnqueue: (entity: BrowseTrackEntity) => void;
    onMore?: (entity: BrowseTrackEntity) => void;
}) {
    const { colors } = useCouiTheme();
    const nasStatus = useTrackNasStatus(entity.item);
    const archived = entity.inNas || nasStatus === 'in_nas';
    const syncing = !archived && nasStatus === 'syncing';
    const badgeLabel = archived
        ? 'NAS'
        : syncing
        ? '入库中'
        : entity.qualityLabel || '';

    const activeRowBg = isDark
        ? 'rgba(26, 140, 255, 0.14)'
        : 'rgba(0, 128, 255, 0.08)';
    const queueBtnBg = isDark
        ? 'rgba(255, 255, 255, 0.09)'
        : 'rgba(0, 0, 0, 0.05)';
    const badgeBg = archived
        ? isDark
            ? 'rgba(52, 199, 116, 0.18)'
            : 'rgba(30, 168, 90, 0.12)'
        : isDark
        ? 'rgba(255, 255, 255, 0.08)'
        : 'rgba(0, 0, 0, 0.05)';

    return (
        <Pressable
            onPress={() => onPlay(entity, index)}
            style={({ pressed }) => [
                styles.row,
                isPlayingTrack ? { backgroundColor: activeRowBg } : null,
                pressed ? styles.rowPressed : null,
            ]}
        >
            <Text
                style={[
                    styles.indexText,
                    {
                        color: isPlayingTrack
                            ? colors.primary
                            : colors.onSurfaceSecondary,
                    },
                ]}
            >
                {String(index + 1).padStart(2, '0')}
            </Text>
            <MediaCover
                source={entity.item.artwork}
                fallbackIcon="disc-3"
                size={44}
                radius={10}
            />
            <View style={styles.rowTextCol}>
                <Text
                    numberOfLines={1}
                    style={[
                        styles.rowTitle,
                        {
                            color: isPlayingTrack
                                ? colors.primary
                                : colors.onSurface,
                        },
                    ]}
                >
                    {entity.item.title}
                </Text>
                <View style={styles.rowSubLine}>
                    {badgeLabel ? (
                        <View
                            style={[
                                styles.qualityBadge,
                                { backgroundColor: badgeBg },
                            ]}
                        >
                            <Text
                                style={[
                                    styles.qualityText,
                                    {
                                        color: archived
                                            ? colors.success
                                            : colors.onSurfaceSecondary,
                                    },
                                ]}
                            >
                                {badgeLabel}
                            </Text>
                        </View>
                    ) : null}
                    <Text
                        numberOfLines={1}
                        style={[
                            styles.rowArtist,
                            { color: colors.onSurfaceSecondary },
                        ]}
                    >
                        {entity.item.artist || '未知艺术家'}
                    </Text>
                </View>
            </View>
            <Pressable
                onPress={e => {
                    e.stopPropagation();
                    onEnqueue(entity);
                }}
                hitSlop={6}
                accessibilityRole="button"
                accessibilityLabel={`将 ${entity.item.title} 加入下一首待播`}
                style={[styles.queueBtn, { backgroundColor: queueBtnBg }]}
            >
                <Text
                    style={[styles.queueBtnText, { color: colors.onSurface }]}
                >
                    + 队列
                </Text>
            </Pressable>
            {onMore ? (
                <Pressable
                    onPress={e => {
                        e.stopPropagation();
                        onMore(entity);
                    }}
                    hitSlop={8}
                    accessibilityRole="button"
                    accessibilityLabel={`更多操作 ${entity.item.title}`}
                    style={styles.moreBtn}
                >
                    <Icon
                        name="ellipsis-vertical"
                        size="sm"
                        color="textSecondary"
                    />
                </Pressable>
            ) : null}
        </Pressable>
    );
});

export function DiscHomeDrawer({
    visible,
    tracks,
    activeScenario,
    playingMediaKey,
    refreshing,
    onClose,
    onSelectScenario,
    onRefresh,
    onOpenCustomize,
    onPlayTrack,
    onEnqueueUpNext,
    onMoreTrack,
}: DiscHomeDrawerProps) {
    const { colors, isDark } = useCouiTheme();
    const insets = useSafeAreaInsets();
    const { height: windowHeight } = useWindowDimensions();
    // 按窗口高度动态计算离屏位移，并确保关闭动画结束后彻底卸载（零遮挡、零常驻 50 行列表）
    const offscreenY = Math.ceil(windowHeight * 0.85) + 40;
    const [mounted, setMounted] = useState(visible);
    const progress = useSharedValue(visible ? 1 : 0);

    const handleExitComplete = useCallback(() => {
        setMounted(false);
    }, []);

    useEffect(() => {
        if (visible) {
            setMounted(true);
            progress.value = withSpring(1, {
                damping: 26,
                stiffness: 280,
                mass: 0.9,
            });
            return;
        }
        if (mounted) {
            progress.value = withTiming(0, { duration: 200 }, finished => {
                'worklet';
                if (finished) {
                    scheduleOnRN(handleExitComplete);
                }
            });
        }
    }, [handleExitComplete, mounted, progress, visible]);

    const scrimStyle = useAnimatedStyle(() => ({
        opacity: progress.value,
    }));

    const sheetStyle = useAnimatedStyle(() => ({
        opacity: progress.value <= 0.001 ? 0 : 1,
        transform: [{ translateY: (1 - progress.value) * offscreenY }],
    }));

    const renderItem = useCallback(
        ({ item, index }: { item: BrowseTrackEntity; index: number }) => (
            <DrawerTrackRow
                entity={item}
                index={index}
                isPlayingTrack={
                    playingMediaKey !== null &&
                    item.mediaKey === playingMediaKey
                }
                isDark={isDark}
                onPlay={onPlayTrack}
                onEnqueue={onEnqueueUpNext}
                onMore={onMoreTrack}
            />
        ),
        [isDark, onEnqueueUpNext, onMoreTrack, onPlayTrack, playingMediaKey],
    );

    if (!visible && !mounted) {
        return null;
    }

    const sheetBg = isDark ? '#14161A' : '#F8F7F4';
    const chipBg = isDark ? 'rgba(255,255,255,0.08)' : 'rgba(0,0,0,0.05)';
    const dividerColor = isDark ? 'rgba(255,255,255,0.08)' : 'rgba(0,0,0,0.07)';

    return (
        <View
            pointerEvents={visible ? 'auto' : 'none'}
            style={styles.layer}
            accessibilityElementsHidden={!visible}
            importantForAccessibility={visible ? 'auto' : 'no-hide-descendants'}
        >
            <Animated.View style={[styles.scrim, scrimStyle]}>
                <Pressable
                    style={StyleSheet.absoluteFill}
                    onPress={onClose}
                    accessibilityRole="button"
                    accessibilityLabel="关闭今日精选列表"
                />
            </Animated.View>

            <Animated.View
                style={[
                    styles.panel,
                    {
                        backgroundColor: sheetBg,
                        paddingBottom: Math.max(insets.bottom, 12),
                    },
                    sheetStyle,
                ]}
            >
                <View
                    style={[
                        styles.handle,
                        isDark ? styles.handleDark : styles.handleLight,
                    ]}
                />

                <View style={styles.header}>
                    <View style={styles.titleRow}>
                        <Text
                            style={[styles.title, { color: colors.onSurface }]}
                        >
                            今日精选
                        </Text>
                        <Text
                            style={[
                                styles.countText,
                                { color: colors.onSurfaceSecondary },
                            ]}
                        >
                            {tracks.length} 首
                        </Text>
                    </View>
                    <View style={styles.headerActions}>
                        <Pressable
                            onPress={() => {
                                triggerHaptic('click');
                                onRefresh();
                            }}
                            disabled={refreshing}
                            style={[
                                styles.headerBtn,
                                { backgroundColor: chipBg },
                            ]}
                        >
                            {refreshing ? (
                                <ActivityIndicator
                                    size="small"
                                    color={colors.primary}
                                />
                            ) : (
                                <Text
                                    style={[
                                        styles.headerBtnText,
                                        { color: colors.onSurface },
                                    ]}
                                >
                                    换新
                                </Text>
                            )}
                        </Pressable>
                        <Pressable
                            onPress={onClose}
                            hitSlop={8}
                            accessibilityRole="button"
                            accessibilityLabel="收起面板"
                            style={[
                                styles.closeBtn,
                                { backgroundColor: chipBg },
                            ]}
                        >
                            <Icon name="x" size="sm" color="text" />
                        </Pressable>
                    </View>
                </View>

                <ScrollView
                    horizontal
                    showsHorizontalScrollIndicator={false}
                    contentContainerStyle={styles.scenarios}
                    style={[
                        styles.scenariosWrap,
                        { borderBottomColor: dividerColor },
                    ]}
                >
                    {SCENARIO_PRESETS.map(preset => {
                        const selected = activeScenario === preset.key;
                        return (
                            <Pressable
                                key={preset.key}
                                onPress={() => {
                                    triggerHaptic('click');
                                    onSelectScenario(
                                        preset.key as DiscoverScenarioKey,
                                    );
                                }}
                                style={[
                                    styles.pill,
                                    {
                                        backgroundColor: selected
                                            ? colors.primary
                                            : chipBg,
                                    },
                                ]}
                            >
                                <Text
                                    style={[
                                        styles.pillText,
                                        {
                                            color: selected
                                                ? colors.onPrimary
                                                : colors.onSurface,
                                        },
                                    ]}
                                >
                                    {preset.title}
                                </Text>
                            </Pressable>
                        );
                    })}
                    <Pressable
                        onPress={() => {
                            triggerHaptic('click');
                            onOpenCustomize();
                        }}
                        style={[styles.pill, { backgroundColor: chipBg }]}
                    >
                        <Icon
                            name="sliders-vertical"
                            size={13}
                            color="textSecondary"
                        />
                        <Text
                            style={[
                                styles.pillText,
                                { color: colors.onSurface },
                            ]}
                        >
                            定制口味
                        </Text>
                    </Pressable>
                </ScrollView>

                <View style={styles.listWrap}>
                    {tracks.length === 0 ? (
                        <View style={styles.emptyBox}>
                            <Text
                                style={[
                                    styles.emptyText,
                                    { color: colors.onSurfaceSecondary },
                                ]}
                            >
                                暂无推荐曲目
                            </Text>
                        </View>
                    ) : (
                        <FlashList
                            data={tracks}
                            extraData={playingMediaKey}
                            keyExtractor={item => item.id}
                            renderItem={renderItem}
                            showsVerticalScrollIndicator={false}
                        />
                    )}
                </View>
            </Animated.View>
        </View>
    );
}

const styles = StyleSheet.create({
    layer: {
        ...StyleSheet.absoluteFill,
        zIndex: 40,
        justifyContent: 'flex-end',
    },
    scrim: {
        ...StyleSheet.absoluteFill,
        backgroundColor: 'rgba(0, 0, 0, 0.44)',
    },
    panel: {
        height: '82%',
        borderTopLeftRadius: 26,
        borderTopRightRadius: 26,
        overflow: 'hidden',
        paddingTop: 10,
    },
    handle: {
        alignSelf: 'center',
        width: 36,
        height: 4,
        borderRadius: 2,
        marginBottom: 12,
    },
    handleDark: { backgroundColor: 'rgba(255,255,255,0.24)' },
    handleLight: { backgroundColor: 'rgba(0,0,0,0.18)' },
    header: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        paddingHorizontal: layout.screenGutter,
        paddingBottom: 12,
    },
    titleRow: { flexDirection: 'row', alignItems: 'baseline', gap: 8 },
    title: { fontSize: 20, fontWeight: '700' },
    countText: { fontSize: 13, fontVariant: ['tabular-nums'] },
    headerActions: { flexDirection: 'row', alignItems: 'center', gap: 8 },
    headerBtn: {
        height: 32,
        paddingHorizontal: 12,
        borderRadius: 16,
        alignItems: 'center',
        justifyContent: 'center',
    },
    headerBtnText: { fontSize: 12.5, fontWeight: '600' },
    closeBtn: {
        width: 32,
        height: 32,
        borderRadius: 16,
        alignItems: 'center',
        justifyContent: 'center',
    },
    scenariosWrap: {
        flexGrow: 0,
        borderBottomWidth: StyleSheet.hairlineWidth,
        paddingBottom: 12,
    },
    scenarios: {
        paddingHorizontal: layout.screenGutter,
        gap: 8,
        alignItems: 'center',
    },
    pill: {
        height: 32,
        paddingHorizontal: 12,
        borderRadius: 16,
        flexDirection: 'row',
        alignItems: 'center',
        gap: 5,
    },
    pillText: { fontSize: 12.5, fontWeight: '600' },
    listWrap: { flex: 1, minHeight: 0 },
    row: {
        minHeight: 62,
        flexDirection: 'row',
        alignItems: 'center',
        paddingHorizontal: layout.screenGutter,
        paddingVertical: 8,
        gap: 10,
    },
    rowPressed: { opacity: 0.78 },
    indexText: {
        width: 22,
        fontSize: 12,
        fontWeight: '600',
        fontVariant: ['tabular-nums'],
        textAlign: 'center',
    },
    rowTextCol: { flex: 1, minWidth: 0, gap: 3 },
    rowTitle: { fontSize: 14.5, fontWeight: '600' },
    rowSubLine: { flexDirection: 'row', alignItems: 'center', gap: 6 },
    qualityBadge: { paddingHorizontal: 5, paddingVertical: 1, borderRadius: 4 },
    qualityText: { fontSize: 10, fontWeight: '700' },
    rowArtist: { flex: 1, fontSize: 12 },
    queueBtn: {
        height: 30,
        paddingHorizontal: 10,
        borderRadius: 15,
        alignItems: 'center',
        justifyContent: 'center',
    },
    queueBtnText: { fontSize: 12, fontWeight: '600' },
    moreBtn: { padding: 4 },
    emptyBox: { flex: 1, alignItems: 'center', justifyContent: 'center' },
    emptyText: { fontSize: 14 },
});
