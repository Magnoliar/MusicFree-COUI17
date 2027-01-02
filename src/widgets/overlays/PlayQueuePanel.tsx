/**
 * 播放队列浮层（面板可见标题「播放列表」，代码走 queue）：管理与概览当前播放队列
 * 支持尾部把手拖拽重排（player.moveInQueue）、优先待播区（Up Next）微标提示与清空队列二次确认
 * 当前曲采用 primarySoft 整行底色与行首律动条，空态渲染 ContentUnavailable
 */
import { memo, useCallback, useMemo } from 'react';
import { StyleSheet, View, useWindowDimensions } from 'react-native';

import { definePanel, useOverlayStatus } from '@/components/overlay';
import { Box } from '@/components/ui/Box';
import { Button } from '@/components/ui/Button';
import { ContentUnavailable } from '@/components/ui/ContentUnavailable';
import { IconButton } from '@/components/ui/IconButton';
import { ListItem } from '@/components/ui/ListItem';
import { Loading } from '@/components/ui/Loading';
import { PlayingIndicator } from '@/components/ui/PlayingIndicator';
import {
    ReorderableList,
    type ReorderableListRenderInfo,
} from '@/components/ui/reorderableList';
import { Tag } from '@/components/ui/Tag';
import { Text } from '@/components/ui/Text';
import {
    PlaybackState,
    RepeatMode,
    player,
    useCurrentMusic,
    usePlaybackState,
    useQueue,
    useRepeatMode,
    useUpNextCount,
} from '@/core/player';
import { borderWidth, layout, radius, space, useColors } from '@/design';
import { useOrientation } from '@/hooks/useOrientation';
import { useT } from '@/i18n';
import { triggerHaptic } from '@/infra/haptics';
import { isSameMediaRef, mediaKey } from '@/utils/media';
import { firstNonBlank } from '@/utils/text';
import { showConfirmDialog } from '@/widgets/overlays/ConfirmDialog';

import type { OverlayProps } from '@/components/overlay';
import type { IconName } from '@/components/ui/icons.generated';
import type { MusicItem } from '@/types';

/** 循环模式对应的头部图标 */
const REPEAT_ICON: Record<RepeatMode, IconName> = {
    [RepeatMode.Queue]: 'repeat',
    [RepeatMode.Single]: 'repeat-1',
    [RepeatMode.Shuffle]: 'shuffle',
};

/** 循环模式对应的文案键 */
const REPEAT_LABEL: Record<RepeatMode, 'queue' | 'loop' | 'shuffle'> = {
    [RepeatMode.Queue]: 'queue',
    [RepeatMode.Single]: 'loop',
    [RepeatMode.Shuffle]: 'shuffle',
};

/** 竖屏内容区高度占窗口高的比例 */
const PORTRAIT_CONTENT_RATIO = 0.62;
/** 队列项固定行高（与 ListItem dense 48dp 对齐，确保整行高亮无上下白缝） */
const QUEUE_ROW_HEIGHT = layout.listRowDenseMinHeight;

interface QueueRowProps {
    item: MusicItem;
    isCurrent: boolean;
    /** 当前曲且引擎正在播放时律动条跳动 */
    playing: boolean;
    /** 位于优先待播区（Up Next）时展示轻量提示微标 */
    isUpNext: boolean;
    /** 拖拽悬浮副本高亮态 */
    isDragging: boolean;
    onPlay: (item: MusicItem) => void;
    onRemove: (item: MusicItem) => void;
}

/** 单行队列项：支持播放高亮、优先待播微标与单曲移出 */
const QueueRow = memo(
    function QueueRowBase({
        item,
        isCurrent,
        playing,
        isUpNext,
        isDragging,
        onPlay,
        onRemove,
    }: QueueRowProps) {
        const t = useT();
        const colors = useColors();
        const title = firstNonBlank(item.title) ?? t('media.unknownTitle');
        const artist = firstNonBlank(item.artist);
        const a11yLabel = [
            title,
            artist,
            isUpNext ? '优先待播' : '',
            item.platform,
        ]
            .filter(Boolean)
            .join('，');
        return (
            <View
                style={[
                    styles.rowWrap,
                    isCurrent ? { backgroundColor: colors.primarySoft } : null,
                    isDragging
                        ? { backgroundColor: colors.surfaceVariant }
                        : null,
                ]}
            >
                <ListItem
                    dense
                    selected={isCurrent}
                    title={
                        <Box row align="center">
                            {isCurrent ? (
                                <View style={styles.indicatorInline}>
                                    <PlayingIndicator animating={playing} />
                                </View>
                            ) : isUpNext ? (
                                <View
                                    style={[
                                        styles.upNextChip,
                                        { backgroundColor: colors.primarySoft },
                                    ]}
                                >
                                    <Text
                                        size="xs"
                                        weight="medium"
                                        color="onPrimarySoft"
                                    >
                                        待播
                                    </Text>
                                </View>
                            ) : null}
                            <Text
                                size="md"
                                color={isCurrent ? 'onPrimarySoft' : 'text'}
                                numberOfLines={1}
                                style={styles.title}
                            >
                                {title}
                            </Text>
                            {artist ? (
                                <Text
                                    size="xs"
                                    color="textSecondary"
                                    numberOfLines={1}
                                    style={styles.artist}
                                >
                                    {` - ${artist}`}
                                </Text>
                            ) : null}
                        </Box>
                    }
                    trailing={
                        <Box row align="center" gap="xs">
                            <Tag label={item.platform} />
                            <IconButton
                                icon="x"
                                size="sm"
                                edgeAlign="end"
                                accessibilityLabel={t(
                                    'playQueuePanel.a11y.remove',
                                    { title },
                                )}
                                onPress={() => onRemove(item)}
                            />
                        </Box>
                    }
                    accessibilityLabel={a11yLabel}
                    onPress={() => onPlay(item)}
                />
            </View>
        );
    },
    (prev, next) =>
        isSameMediaRef(prev.item, next.item) &&
        prev.item.title === next.item.title &&
        prev.item.artist === next.item.artist &&
        prev.item.platform === next.item.platform &&
        prev.isCurrent === next.isCurrent &&
        prev.playing === next.playing &&
        prev.isUpNext === next.isUpNext &&
        prev.isDragging === next.isDragging &&
        prev.onPlay === next.onPlay &&
        prev.onRemove === next.onRemove,
);

function PlayQueuePanelView({ close }: OverlayProps<void, void>) {
    const t = useT();
    const colors = useColors();
    const { entered, contentMaxHeight } = useOverlayStatus();
    const orientation = useOrientation();
    const { height: windowHeight } = useWindowDimensions();
    const queue = useQueue();
    const current = useCurrentMusic();
    const repeatMode = useRepeatMode();
    const playbackState = usePlaybackState();
    const upNextCount = useUpNextCount();
    const landscape = orientation === 'landscape';
    const isPlaying = playbackState === PlaybackState.Playing;
    const currentIndex =
        current != null
            ? queue.findIndex(item => isSameMediaRef(item, current))
            : -1;

    const portraitHeight = Math.min(
        windowHeight * PORTRAIT_CONTENT_RATIO,
        contentMaxHeight ?? windowHeight,
    );

    // 进场动画放完挂载列表时定位当前播放曲，避免大队列每次从第 0 首翻找
    const initialScrollIndex = useMemo(() => {
        if (!entered) {
            return undefined;
        }
        const idx = player.getCurrentIndex();
        return idx >= 0 ? idx : undefined;
    }, [entered]);

    const playItem = useCallback((item: MusicItem) => {
        player.play(item).catch(() => {});
    }, []);
    const removeItem = useCallback((item: MusicItem) => {
        player
            .removeFromQueue({ platform: item.platform, id: item.id })
            .catch(() => {});
    }, []);

    // 清空整个播放队列前弹出二次确认，防止误触清空精心排好的待播序列
    const clear = useCallback(async () => {
        const ok = await showConfirmDialog({
            title: '清空播放队列',
            message: `确定清空当前播放队列中的 ${queue.length} 首曲目吗？`,
            confirmText: t('playQueuePanel.clear'),
            danger: true,
        });
        if (!ok) {
            return;
        }
        player.clearQueue().catch(() => {});
        close();
    }, [close, queue.length, t]);

    const handleDragStart = useCallback(() => {
        triggerHaptic('click');
    }, []);

    const handleReorder = useCallback(
        ({ from, to }: { from: number; to: number }) => {
            triggerHaptic('tick');
            player.moveInQueue(from, to).catch(() => {});
        },
        [],
    );

    const rowBackgroundColor = useCallback(
        (item: MusicItem) =>
            current != null && isSameMediaRef(item, current)
                ? colors.primarySoft
                : undefined,
        [colors.primarySoft, current],
    );

    const renderItem = useCallback(
        ({ item, index, isDragging }: ReorderableListRenderInfo<MusicItem>) => {
            const rowCurrent = current != null && isSameMediaRef(item, current);
            const isUpNext =
                !rowCurrent &&
                upNextCount > 0 &&
                currentIndex >= 0 &&
                index > currentIndex &&
                index <= currentIndex + upNextCount;
            return (
                <QueueRow
                    item={item}
                    isCurrent={rowCurrent}
                    playing={rowCurrent && isPlaying}
                    isUpNext={isUpNext}
                    isDragging={isDragging}
                    onPlay={playItem}
                    onRemove={removeItem}
                />
            );
        },
        [current, currentIndex, isPlaying, playItem, removeItem, upNextCount],
    );

    return (
        <View style={landscape ? styles.rootFill : { height: portraitHeight }}>
            <View style={[styles.header, { borderBottomColor: colors.border }]}>
                <Box row align="center" gap="sm" flex={1}>
                    <Text
                        size="xl"
                        weight="bold"
                        lineHeight="tight"
                        numberOfLines={1}
                    >
                        {t('playQueuePanel.title')}
                    </Text>
                    <Text size="sm" color="textSecondary">
                        {t('media.songCount', { count: queue.length })}
                    </Text>
                    {upNextCount > 0 ? (
                        <View
                            style={[
                                styles.headerUpNextBadge,
                                { backgroundColor: colors.primarySoft },
                            ]}
                        >
                            <Text
                                size="xs"
                                weight="medium"
                                color="onPrimarySoft"
                            >
                                优先待播 {upNextCount}
                            </Text>
                        </View>
                    ) : null}
                </Box>
                <Button
                    variant="ghost"
                    size="sm"
                    tone="neutral"
                    icon={REPEAT_ICON[repeatMode]}
                    style={styles.toolButton}
                    onPress={() => player.toggleRepeatMode().catch(() => {})}
                >
                    {t(`media.repeatMode.${REPEAT_LABEL[repeatMode]}`)}
                </Button>
                <Button
                    variant="ghost"
                    size="sm"
                    tone="neutral"
                    icon="trash-2"
                    disabled={queue.length === 0}
                    style={styles.toolButton}
                    onPress={() => {
                        clear().catch(() => {});
                    }}
                >
                    {t('playQueuePanel.clear')}
                </Button>
            </View>
            <View style={styles.content}>
                {queue.length === 0 ? (
                    <ContentUnavailable
                        icon="list-music"
                        title={t('playQueuePanel.empty.title')}
                        description={t('playQueuePanel.empty.description')}
                    />
                ) : !entered ? (
                    <Loading variant="fullscreen" />
                ) : (
                    <ReorderableList
                        data={queue}
                        keyExtractor={mediaKey}
                        itemHeight={QUEUE_ROW_HEIGHT}
                        initialScrollIndex={initialScrollIndex}
                        rowBackgroundColor={rowBackgroundColor}
                        renderItem={renderItem}
                        onDragStart={handleDragStart}
                        onReorder={handleReorder}
                        dragEnabled={queue.length > 1}
                    />
                )}
            </View>
        </View>
    );
}

/** 播放队列浮层：`showPlayQueuePanel()`；从 MusicBar 与播放页队列按钮拉起 */
export const showPlayQueuePanel = definePanel(PlayQueuePanelView);

const styles = StyleSheet.create({
    rootFill: {
        flex: 1,
    },
    header: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: space.xs,
        paddingLeft: layout.screenGutter,
        paddingRight: space.sm,
        paddingBottom: space.md,
        borderBottomWidth: borderWidth.hairline,
    },
    headerUpNextBadge: {
        paddingHorizontal: 7,
        paddingVertical: 2,
        borderRadius: radius.sm,
    },
    toolButton: {
        paddingHorizontal: space.sm,
    },
    content: {
        flex: 1,
        minHeight: 0,
    },
    rowWrap: {
        height: QUEUE_ROW_HEIGHT,
        justifyContent: 'center',
    },
    indicatorInline: {
        marginRight: space.xs,
    },
    upNextChip: {
        marginRight: space.xs,
        paddingHorizontal: 5,
        paddingVertical: 1,
        borderRadius: radius.sm,
    },
    title: {
        flexShrink: 1,
    },
    artist: {
        flexShrink: 2,
        maxWidth: '45%',
    },
});
