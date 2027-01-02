/**
 * 歌词画布：随播放高亮 + 居中滚动；拖动列表滑到某行、点右侧定位键跳转（唯一 seek 入口）
 * 内容 / 当前行来自 core/lyric；纯文本歌词无时间轴、只静态展示不可定位
 */
import { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
    Pressable,
    ScrollView,
    StyleSheet,
    View,
    type NativeScrollEvent,
    type NativeSyntheticEvent,
    type ScrollViewInstance,
} from 'react-native';
import {
    GestureDetector,
    type NativeGesture,
} from 'react-native-gesture-handler';

import { IconButton, iconButtonEdgeInset } from '@/components/ui/IconButton';
import { Spinner } from '@/components/ui/Spinner';
import { Text } from '@/components/ui/Text';
import { useConfig } from '@/core/config';
import { useCurrentLyricLine, useLyric, useLyricOffset } from '@/core/lyric';
import { player, useCurrentMusic, useDuration } from '@/core/player';
import { layout, radius, space, useColors } from '@/design';
import { useT } from '@/i18n';
import { colord } from '@/utils/color';
import { formatDuration } from '@/utils/time';
import { showLyricSearchPanel } from '@/widgets/overlays/LyricSearchPanel';

import { useLineLayouts } from '../hooks/useLineLayouts';
import { useLyricClock } from '../hooks/useLyricClock';
import { lyricTextSizes } from '../lib/lyricFontSize';
import { isStructuredLyric, planClockedWindow } from '../lib/lyricTiming';
import { rgbaString, toRgba } from '../lib/rgba';

import { LyricLines } from './LyricLines';

// 顶/底透明度渐隐长度（Android fadingEdgeLength；几何字面量）
const FADE_EDGE_LENGTH = 84;
// 拖拽停止后 scrub 指示条保留时长，随后恢复自动居中（局部放大与全屏歌词采用 3.5s 回位）
const SCRUB_LINGER_MS = 1800;
const MACRO_SCRUB_LINGER_MS = 3500;
// seek 后等待当前行追上的兑底超时（接近末尾等永追不上时解除抑制）
const SEEK_SETTLE_MS = 1200;

/** 局部放大书页默认字号：邻句 16sp 清晰锐利，当前句经 1.22x 放大至约 19.5sp 加粗 */
const MACRO_LYRIC_SIZES = {
    main: { fontSize: 16, lineHeight: 24 },
    romanization: { fontSize: 13, lineHeight: 19 },
    background: { fontSize: 14, lineHeight: 21 },
    backgroundRomanization: { fontSize: 12, lineHeight: 17 },
};

/**
 * 背景人声（和声、叠句）比主行淡：普通色与高亮色各自的不透明度再乘这个系数
 * 组件自有的视觉量，不进 token：只此一处在用
 */
const BACKGROUND_DIM_ALPHA = 0.6;
const BACKGROUND_ACTIVE_ALPHA = 0.8;

export const LyricView = memo(function LyricViewBase({
    visible = true,
    variant = 'default',
    nativeGesture,
}: {
    /** 歌词画布此刻是否在屏幕上；翻页版停在封面页时传 false，逐字高亮随之停止逐帧推进 */
    visible?: boolean;
    /** 排版形态：default 沿用原横屏/平板；macro 为局部放大 CD 书页；fullscreen 为全屏纯净歌词 */
    variant?: 'default' | 'macro' | 'fullscreen';
    /** 可选 RNGH3 原生滚动手势，与双宽开盒横向平推协同防冲突 */
    nativeGesture?: NativeGesture;
}) {
    const t = useT();
    const colors = useColors();
    const isMacro = variant === 'macro';
    const isFullscreen = variant === 'fullscreen';
    const usesPureFalloff = isMacro || isFullscreen;
    const scrubLingerMs = usesPureFalloff
        ? MACRO_SCRUB_LINGER_MS
        : SCRUB_LINGER_MS;

    const fontSizeLevel = useConfig('lyric.fontSize') ?? 'standard';
    // 字号档位对应行字号和固定行高；局部放大书页采用 16sp 邻句 + 19.5sp 锐利当前句
    const sizes = useMemo(
        () => (isMacro ? MACRO_LYRIC_SIZES : lyricTextSizes(fontSizeLevel)),
        [isMacro, fontSizeLevel],
    );
    const showTranslation = useConfig('lyric.showTranslation') ?? false;
    const showRomanization = useConfig('lyric.showRomanization') ?? false;
    const { status, lines, timed } = useLyric();
    const { index: activeIndex } = useCurrentLyricLine();

    // 局部放大与全屏模式采用零模糊纯透明度衰减梯度：1.0 -> 0.52 -> 0.26
    const activeLineColor = useMemo(
        () =>
            usesPureFalloff
                ? rgbaString(toRgba(colors.coverText, 1))
                : colors.coverAccent,
        [usesPureFalloff, colors.coverText, colors.coverAccent],
    );
    const nearLineColor = useMemo(
        () =>
            usesPureFalloff
                ? rgbaString(toRgba(colors.coverText, 0.52))
                : undefined,
        [usesPureFalloff, colors.coverText],
    );
    const dimLineColor = useMemo(
        () =>
            usesPureFalloff
                ? rgbaString(toRgba(colors.coverText, 0.26))
                : colors.coverTextSecondary,
        [usesPureFalloff, colors.coverText, colors.coverTextSecondary],
    );
    // 背景人声的两个颜色：由主行的颜色调淡得到
    const backgroundDimColor = useMemo(
        () =>
            rgbaString(
                toRgba(
                    usesPureFalloff
                        ? colors.coverText
                        : colors.coverTextSecondary,
                    usesPureFalloff ? 0.2 : BACKGROUND_DIM_ALPHA,
                ),
            ),
        [usesPureFalloff, colors.coverText, colors.coverTextSecondary],
    );
    const backgroundNearDimColor = useMemo(
        () =>
            usesPureFalloff
                ? rgbaString(toRgba(colors.coverText, 0.38))
                : undefined,
        [usesPureFalloff, colors.coverText],
    );
    const backgroundActiveColor = useMemo(
        () => rgbaString(toRgba(activeLineColor, BACKGROUND_ACTIVE_ALPHA)),
        [activeLineColor],
    );
    /*
     * 带结构化信息的歌词：当前行附近的几行交给歌词时钟驱动（按各行自己的起止高亮、有片段就逐字），
     * 其余的行、以及所有不带结构化信息的歌词，仍是原来的整行渲染（哪些行挂动画见 LyricLines）。
     * 窗口只随当前行变化重算，大小固定，与全曲行数无关
     */
    const structured = useMemo(
        () => timed && isStructuredLyric(lines),
        [timed, lines],
    );
    const clockedWindow = useMemo(
        () =>
            structured
                ? planClockedWindow(lines, activeIndex, showRomanization)
                : null,
        [structured, lines, activeIndex, showRomanization],
    );
    const clock = useLyricClock(
        clockedWindow === null
            ? 'off'
            : clockedWindow.animated
            ? 'smooth'
            : 'coarse',
        visible,
    );
    const { effective: offset } = useLyricOffset();
    const totalDuration = useDuration();
    // 纯文本歌词无时间轴：可滚动浏览但不弹 scrub、不可定位
    const canSeek =
        timed &&
        lines.length > 0 &&
        Number.isFinite(totalDuration) &&
        totalDuration > 0;

    const scrollRef = useRef<ScrollViewInstance>(null);
    const [viewportH, setViewportH] = useState(0);
    // 各行内容坐标（y + 高）：居中滚动与拖拽定位用
    const { lineBox, lineAt, onLineLayout, onChunkLayout } = useLineLayouts(
        lines.length,
    );
    // 用户是否正在滑动（含惯性 + 余韵）：区分自动滚动，自动滚动不弹 scrub
    const userScrolling = useRef(false);
    const dismissTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
    const settleTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
    // 拖拽命中的居中行号（null=不显示）：驱动 scrub 指示条
    const [scrubIndex, setScrubIndexState] = useState<number | null>(null);
    // 只在命中行真正变化时更新状态：拖动期间滚动回调很密，同一行不重复排更新
    const scrubIndexRef = useRef<number | null>(null);
    const setScrubIndex = useCallback((next: number | null) => {
        if (scrubIndexRef.current !== next) {
            scrubIndexRef.current = next;
            setScrubIndexState(next);
        }
    }, []);
    // seek 后停留的目标行：抑制自动居中回跳，等 core 当前行追上再解除
    const [pendingSeek, setPendingSeek] = useState<number | null>(null);

    const scrollToLine = useCallback(
        (i: number, animated: boolean) => {
            const l = lineBox(i);
            if (!l || viewportH === 0) {
                return;
            }
            const y = Math.max(0, l.y + l.height / 2 - viewportH / 2);
            scrollRef.current?.scrollTo({ y, animated });
        },
        [viewportH, lineBox],
    );

    // 居中目标：拖拽中暂停；seek 后停在目标行等追上；否则跟当前行
    useEffect(() => {
        if (scrubIndex !== null) {
            return;
        }
        if (pendingSeek !== null) {
            scrollToLine(pendingSeek, true);
            return;
        }
        if (activeIndex >= 0) {
            scrollToLine(activeIndex, true);
        }
    }, [activeIndex, scrubIndex, pendingSeek, scrollToLine]);

    // 当前行追上 seek 目标 → 解除抑制
    useEffect(() => {
        if (pendingSeek !== null && activeIndex === pendingSeek) {
            setPendingSeek(null);
        }
    }, [activeIndex, pendingSeek]);

    useEffect(() => {
        return () => {
            if (dismissTimer.current) {
                clearTimeout(dismissTimer.current);
            }
            if (settleTimer.current) {
                clearTimeout(settleTimer.current);
            }
        };
    }, []);

    // 视口正中落在哪一行
    const findCenterIndex = useCallback(
        (scrollY: number): number => lineAt(scrollY + viewportH / 2),
        [lineAt, viewportH],
    );

    const scheduleScrubDismiss = useCallback(() => {
        if (dismissTimer.current) {
            clearTimeout(dismissTimer.current);
        }
        dismissTimer.current = setTimeout(() => {
            userScrolling.current = false;
            setScrubIndex(null);
        }, scrubLingerMs);
    }, [scrubLingerMs, setScrubIndex]);

    // 拖拽开始即建立 scrub（立刻暂停自动居中，堵住 begin→首帧 onScroll 的竞态窗口）
    const onScrollBeginDrag = useCallback(
        (e: NativeSyntheticEvent<NativeScrollEvent>) => {
            if (!canSeek) {
                return;
            }
            userScrolling.current = true;
            setPendingSeek(null);
            if (dismissTimer.current) {
                clearTimeout(dismissTimer.current);
                dismissTimer.current = null;
            }
            setScrubIndex(findCenterIndex(e.nativeEvent.contentOffset.y));
        },
        [canSeek, findCenterIndex, setScrubIndex],
    );

    const onScroll = useCallback(
        (e: NativeSyntheticEvent<NativeScrollEvent>) => {
            if (!userScrolling.current) {
                return;
            }
            if (dismissTimer.current) {
                clearTimeout(dismissTimer.current);
                dismissTimer.current = null;
            }
            setScrubIndex(findCenterIndex(e.nativeEvent.contentOffset.y));
        },
        [findCenterIndex, setScrubIndex],
    );

    // 内容尺寸变化（首次布局 / 切换译文）时把目标行居中；延一帧确保各行与各块的 onLayout 已写进
    // useLineLayouts 的坐标簿（onContentSizeChange 可能早于它们派发），再按最新交互态复核
    const onContentSizeChange = useCallback(() => {
        const target = pendingSeek ?? activeIndex;
        if (target < 0) {
            return;
        }
        requestAnimationFrame(() => {
            if (userScrolling.current || scrubIndex !== null) {
                return;
            }
            scrollToLine(target, false);
        });
    }, [scrubIndex, pendingSeek, activeIndex, scrollToLine]);

    const scrubTarget = scrubIndex != null ? lines[scrubIndex] ?? null : null;
    const scrubPosition =
        canSeek && scrubTarget && Number.isFinite(scrubTarget.time + offset)
            ? Math.min(totalDuration, Math.max(0, scrubTarget.time + offset))
            : null;

    // 定位：跳到 scrub 命中行并播放；停在目标行等当前行追上（不回跳）
    const handleScrubSeek = useCallback(() => {
        if (scrubIndex == null || scrubPosition == null) {
            return;
        }
        const line = lines[scrubIndex];
        if (line) {
            setPendingSeek(scrubIndex);
            player.seekTo(scrubPosition).catch(() => {});
            player.play().catch(() => {});
            if (settleTimer.current) {
                clearTimeout(settleTimer.current);
            }
            settleTimer.current = setTimeout(
                () => setPendingSeek(null),
                SEEK_SETTLE_MS,
            );
        }
        if (dismissTimer.current) {
            clearTimeout(dismissTimer.current);
            dismissTimer.current = null;
        }
        userScrolling.current = false;
        setScrubIndex(null);
    }, [scrubIndex, lines, scrubPosition, setScrubIndex]);

    // 音流式点句直达跳转：点击任意含时间轴歌词行立即定位并播
    const handleLinePress = useCallback(
        (index: number) => {
            if (!canSeek) {
                return;
            }
            const line = lines[index];
            if (!line || !Number.isFinite(line.time + offset)) {
                return;
            }
            const targetPos = Math.min(
                totalDuration,
                Math.max(0, line.time + offset),
            );
            setPendingSeek(index);
            player.seekTo(targetPos).catch(() => {});
            player.play().catch(() => {});
            if (settleTimer.current) {
                clearTimeout(settleTimer.current);
            }
            settleTimer.current = setTimeout(
                () => setPendingSeek(null),
                SEEK_SETTLE_MS,
            );
            if (dismissTimer.current) {
                clearTimeout(dismissTimer.current);
                dismissTimer.current = null;
            }
            userScrolling.current = false;
            setScrubIndex(null);
        },
        [canSeek, lines, offset, setScrubIndex, totalDuration],
    );

    const currentMusic = useCurrentMusic();
    const openSearchLyric = useCallback(() => {
        if (currentMusic) {
            showLyricSearchPanel({ item: currentMusic });
        }
    }, [currentMusic]);

    const spacer = viewportH / 2;
    const pillBg = colord(colors.coverVeil).alpha(0.72).toRgbString();
    const scrubTime =
        scrubPosition != null ? formatDuration(scrubPosition) : '';
    const empty =
        status === 'unavailable' || (status === 'loaded' && lines.length === 0);
    // wrap 恒挂载测量 viewportH：viewportH 未就绪(=0)就渲歌词会以 spacer=0 顶对齐、随后闪一下才居中
    // loading/空态期间已把 viewportH 量好，切歌 remount 后歌词一出即居中
    const ready = status === 'loaded' && lines.length > 0 && viewportH > 0;
    const scrollContent = (
        <ScrollView
            ref={scrollRef}
            showsVerticalScrollIndicator={false}
            overScrollMode="never"
            fadingEdgeLength={isMacro ? 56 : FADE_EDGE_LENGTH}
            scrollEventThrottle={32}
            onScrollBeginDrag={onScrollBeginDrag}
            onScroll={onScroll}
            onScrollEndDrag={scheduleScrubDismiss}
            onMomentumScrollEnd={scheduleScrubDismiss}
            onContentSizeChange={onContentSizeChange}
        >
            <View style={{ height: spacer }} />
            <LyricLines
                lines={lines}
                activeIndex={activeIndex}
                clockedWindow={clockedWindow}
                clock={clock}
                showTranslation={showTranslation}
                showRomanization={showRomanization}
                dimColor={dimLineColor}
                nearDimColor={nearLineColor}
                activeColor={activeLineColor}
                backgroundDimColor={backgroundDimColor}
                backgroundNearDimColor={backgroundNearDimColor}
                backgroundActiveColor={backgroundActiveColor}
                sizes={sizes}
                onLineLayout={onLineLayout}
                onChunkLayout={onChunkLayout}
                onPressLine={canSeek ? handleLinePress : undefined}
                activeScale={isMacro ? 1.14 : isFullscreen ? 1.12 : undefined}
                activeBold={usesPureFalloff}
                align={isMacro ? 'left' : 'center'}
            />
            <View style={{ height: spacer }} />
        </ScrollView>
    );

    return (
        <View
            style={styles.wrap}
            onLayout={e => setViewportH(e.nativeEvent.layout.height)}
        >
            {empty ? (
                <View style={styles.center}>
                    <Text size="lg" color="coverText">
                        {t('musicDetail.noLyric')}
                    </Text>
                    <Pressable
                        onPress={openSearchLyric}
                        accessibilityRole="button"
                        accessibilityLabel={t('musicDetail.searchLyric')}
                        style={styles.searchHint}
                    >
                        <Text size="md" color="coverAccent">
                            {t('musicDetail.searchLyric')}
                        </Text>
                    </Pressable>
                </View>
            ) : ready ? (
                <>
                    {nativeGesture ? (
                        <GestureDetector gesture={nativeGesture}>
                            {scrollContent}
                        </GestureDetector>
                    ) : (
                        scrollContent
                    )}
                    {scrubPosition != null ? (
                        <View
                            pointerEvents="box-none"
                            style={[
                                styles.scrub,
                                isMacro && styles.scrubMacro,
                                { top: (viewportH - layout.hitTarget) / 2 },
                            ]}
                        >
                            <Text
                                size="sm"
                                color="coverText"
                                pointerEvents="none"
                                style={[
                                    styles.scrubTime,
                                    { backgroundColor: pillBg },
                                ]}
                            >
                                {scrubTime}
                            </Text>
                            <View
                                pointerEvents="none"
                                style={[
                                    styles.scrubTrack,
                                    { backgroundColor: colors.coverBorder },
                                ]}
                            />
                            <IconButton
                                icon="play"
                                size="sm"
                                tone="coverText"
                                onPress={handleScrubSeek}
                                accessibilityLabel={`${t(
                                    'musicDetail.a11y.seekToLine',
                                )} ${scrubTime}`}
                            />
                        </View>
                    ) : null}
                </>
            ) : (
                <View style={styles.center}>
                    <Spinner size="lg" color="coverTextSecondary" />
                </View>
            )}
        </View>
    );
});

const styles = StyleSheet.create({
    wrap: {
        flex: 1,
    },
    center: {
        flex: 1,
        alignItems: 'center',
        justifyContent: 'center',
        gap: space.md,
    },
    searchHint: {
        minHeight: layout.hitTarget,
        justifyContent: 'center',
        paddingHorizontal: space.md,
    },
    scrub: {
        position: 'absolute',
        /** 负 left/right 抵消歌词页 gutter，令行内容满幅铺开 */
        left: -layout.screenGutter,
        right: -layout.screenGutter,
        height: layout.hitTarget,
        flexDirection: 'row',
        alignItems: 'center',
        /** 时间 pill 是实心内容，落在内容线上；右端定位键按 sm 图标外推 */
        paddingLeft: layout.screenGutter,
        paddingRight: iconButtonEdgeInset(layout.screenGutter, 'sm'),
        gap: space.sm,
    },
    scrubMacro: {
        left: 0,
        right: 0,
        paddingLeft: 0,
        paddingRight: 0,
    },
    scrubTime: {
        fontVariant: ['tabular-nums'],
        paddingHorizontal: space.sm,
        paddingVertical: space.xs,
        borderRadius: radius.sm,
        overflow: 'hidden',
    },
    scrubTrack: {
        flex: 1,
        height: StyleSheet.hairlineWidth,
    },
});
