/**
 * 局部放大开盒 CD 舞台（对齐手绘草图的单轨道 120Hz 零撕裂实现）
 *
 * 将展开的双宽透明 CD 盒（282:125 实体比，约 1.96 * vw）装入同一条 Reanimated 4 UI 线程轨道：
 * - 左半盒盖（哑光衬纸半透盒盖）：承载清晰大字原生 LyricView（无歌词时呈 TrackArchiveCard）+ 译文音译轻开关 + 右上全屏歌词入口
 * - 中央铰链书脊：真实反映 NAS 典藏状态；点按收藏触发精致的书脊压合微动效，绝不强行合盖；点按书脊可在 A/B 间顺滑推镜
 * - 右半透明盘托：承载 1600nm 三灯三阶 SkSL MacroDiscCanvas；
 *   Anchor A 右侧露出约 16%-20% 旋转光盘弧面（点按即滑至 Anchor B）；
 *   Anchor B 双击光盘 3D 翻面进 Anchor M 金属蚀刻面，长按 >200ms 拖动把玩 3D 光泽（±0.30 rad）
 */
import { memo, useCallback, useEffect, useMemo, useRef } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { GestureDetector } from 'react-native-gesture-handler';
import Animated, {
    Easing,
    Extrapolation,
    interpolate,
    useAnimatedStyle,
    useSharedValue,
    withSequence,
    withSpring,
    withTiming,
    type SharedValue,
} from 'react-native-reanimated';

import { Icon } from '@/components/ui/Icon';
import { Text } from '@/components/ui/Text';
import { useLyric } from '@/core/lyric';
import { triggerHaptic } from '@/infra/haptics';
import { firstNonBlank } from '@/utils/text';

import { LyricToggles } from '../LyricToggles';
import { LyricView } from '../LyricView';

import { macroCaseStyles as styles } from './macroCaseStyles';
import { MacroDiscCanvas } from './MacroDiscCanvas';
import { computeMacroCaseLayout, type MacroAnchor } from './macroGestureMath';
import { TrackArchiveCard } from './TrackArchiveCard';
import {
    TILT_SPRING,
    TRACK_SPRING,
    useMacroCaseGestures,
} from './useMacroCaseGestures';

import type { EtchedLabelMeta } from './useDisposableSkiaImage';
import type { TrackNasStatus } from '@/core/nasHoarder';
import type { PlaybackRouteInfo } from '@/core/playbackRouter';
import type { MusicItem } from '@/types';

export interface MacroJewelCaseStageProps {
    viewportWidth: number;
    viewportHeight: number;
    track: MusicItem | null;
    trackKey: string;
    isPlaying: boolean;
    isFocused: boolean;
    routeInfo: PlaybackRouteInfo | null;
    inNas: boolean;
    nasStatus: TrackNasStatus;
    qualityLabel: string;
    durationSec: number;
    /** 当前视觉锚点（lyrics=Anchor A，disc=Anchor B，metallic=Anchor M） */
    anchor: MacroAnchor;
    /** 用户主动切换锚点（manual=true 表示记入本会话偏好） */
    onAnchorChange: (next: MacroAnchor, manual: boolean) => void;
    /** 入场开盒 / 退出合盖进度（0..1） */
    openProgress: SharedValue<number>;
    /** 收藏点按计数脉冲：驱动中脊压合微动效，绝不合盖打断听歌 */
    favoritePulseSeq: number;
    onExpandFullLyrics: () => void;
    onPressArtist?: () => void;
    onPressAlbum?: () => void;
    onSearchLyric?: () => void;
    onOpenQueue?: () => void;
}

/** 局部放大双宽透明 CD 盒舞台 */
export const MacroJewelCaseStage = memo(function MacroJewelCaseStageBase({
    viewportWidth,
    viewportHeight,
    track,
    trackKey,
    isPlaying,
    isFocused,
    routeInfo,
    inNas,
    nasStatus,
    qualityLabel,
    durationSec,
    anchor,
    onAnchorChange,
    openProgress,
    favoritePulseSeq,
    onExpandFullLyrics,
    onPressArtist,
    onPressAlbum,
    onSearchLyric,
    onOpenQueue,
}: MacroJewelCaseStageProps) {
    const { status: lyricStatus, lines: lyricLines } = useLyric();
    const hasNoLyric =
        lyricStatus === 'unavailable' ||
        (lyricStatus === 'loaded' && lyricLines.length === 0);

    const layout = useMemo(
        () => computeMacroCaseLayout(viewportWidth, viewportHeight),
        [viewportWidth, viewportHeight],
    );

    const isMetallic = anchor === 'metallic';
    const baseAnchor: 'lyrics' | 'disc' =
        anchor === 'lyrics' ? 'lyrics' : 'disc';

    const translateX = useSharedValue(
        anchor === 'lyrics'
            ? layout.anchorATranslateX
            : anchor === 'metallic'
            ? layout.anchorMTranslateX
            : layout.anchorBTranslateX,
    );
    const metallicFocus = useSharedValue(isMetallic ? 1 : 0);
    const tiltX = useSharedValue(0);
    const tiltY = useSharedValue(0);
    const spinePulse = useSharedValue(0);

    // 锚点变更时驱动 120Hz 轨道弹簧平滑推镜与金属聚焦转场
    useEffect(() => {
        const targetX =
            anchor === 'lyrics'
                ? layout.anchorATranslateX
                : anchor === 'metallic'
                ? layout.anchorMTranslateX
                : layout.anchorBTranslateX;
        translateX.value = withSpring(targetX, TRACK_SPRING);
        metallicFocus.value = withTiming(anchor === 'metallic' ? 1 : 0, {
            duration: 380,
            easing: Easing.out(Easing.cubic),
        });
        if (anchor !== 'metallic') {
            tiltX.value = withSpring(0, TILT_SPRING);
            tiltY.value = withSpring(0, TILT_SPRING);
        }
    }, [anchor, layout, translateX, metallicFocus, tiltX, tiltY]);

    // 收藏点按触发实体书脊压合微动效（绝不合盖）
    const prevPulseRef = useRef(favoritePulseSeq);
    useEffect(() => {
        if (favoritePulseSeq === prevPulseRef.current) {
            return;
        }
        prevPulseRef.current = favoritePulseSeq;
        spinePulse.value = withSequence(
            withTiming(1, { duration: 110, easing: Easing.out(Easing.quad) }),
            withSpring(0, { damping: 14, stiffness: 240 }),
        );
    }, [favoritePulseSeq, spinePulse]);

    const { lyricNativeGesture, trackPanGesture, discComposedGesture } =
        useMacroCaseGestures({
            layout,
            anchor,
            baseAnchor,
            isMetallic,
            translateX,
            tiltX,
            tiltY,
            onAnchorChange,
        });

    // 金属蚀刻真实元信息（仅进入 Anchor M 时传给 MacroDiscCanvas 触发懒烘焙）
    const etchedMeta = useMemo<EtchedLabelMeta | null>(() => {
        if (!track) {
            return null;
        }
        const raw = track as unknown as Record<string, unknown>;
        const yearRaw = raw.year ?? raw.date;
        const yearMatch =
            typeof yearRaw === 'string'
                ? yearRaw.match(/\b(19|20)\d{2}\b/)?.[0]
                : typeof yearRaw === 'number'
                ? String(yearRaw)
                : undefined;
        return {
            mediaKey: trackKey,
            title: firstNonBlank(track.title) ?? '未知曲目',
            artist: firstNonBlank(track.artist) ?? '',
            formatLabel: qualityLabel,
            yearLabel: yearMatch,
            catalogLabel: inNas
                ? 'NAS ARCHIVE'
                : firstNonBlank(track.platform) ?? 'MUSICFREE',
        };
    }, [track, trackKey, qualityLabel, inNas]);

    const trackStyle = useAnimatedStyle(() => {
        const open = openProgress.value;
        return {
            opacity: interpolate(open, [0, 0.35, 1], [0, 0.85, 1]),
            transform: [
                { translateX: translateX.value },
                {
                    translateY: interpolate(
                        open,
                        [0, 1],
                        [22, 0],
                        Extrapolation.CLAMP,
                    ),
                },
                {
                    scale: interpolate(
                        open,
                        [0, 1],
                        [0.9, 1],
                        Extrapolation.CLAMP,
                    ),
                },
            ],
        };
    });

    const caseShellFadeStyle = useAnimatedStyle(() => ({
        opacity: interpolate(
            metallicFocus.value,
            [0, 0.65],
            [1, 0],
            Extrapolation.CLAMP,
        ),
    }));

    const trayFrameFadeStyle = useAnimatedStyle(() => ({
        opacity: interpolate(
            metallicFocus.value,
            [0, 0.55],
            [1, 0],
            Extrapolation.CLAMP,
        ),
    }));

    const discFocusScaleStyle = useAnimatedStyle(() => ({
        transform: [
            {
                scale: interpolate(
                    metallicFocus.value,
                    [0, 1],
                    [1, layout.metallicScale],
                    Extrapolation.CLAMP,
                ),
            },
        ],
    }));

    const spineAnimStyle = useAnimatedStyle(() => {
        const p = spinePulse.value;
        return {
            opacity: interpolate(
                metallicFocus.value,
                [0, 0.55],
                [1, 0],
                Extrapolation.CLAMP,
            ),
            transform: [{ scaleX: 1 - p * 0.14 }, { scaleY: 1 - p * 0.015 }],
        };
    });

    const handleSpinePress = useCallback(() => {
        if (isMetallic) {
            return;
        }
        triggerHaptic('click');
        onAnchorChange(anchor === 'lyrics' ? 'disc' : 'lyrics', true);
    }, [anchor, isMetallic, onAnchorChange]);

    const handleLeftBookletPeekPress = useCallback(() => {
        if (anchor === 'disc') {
            triggerHaptic('click');
            onAnchorChange('lyrics', true);
        }
    }, [anchor, onAnchorChange]);

    return (
        <GestureDetector gesture={trackPanGesture}>
            <View
                style={[
                    styles.viewportClip,
                    // 预留 84dp 纵向呼吸余量，防止换碟上下位移（-34/+32dp）与 Anchor M 翻盘放大被水平裁切，且使底部金属徽标位于盘缘之外
                    { height: layout.caseHeight + 84 },
                ]}
            >
                <Animated.View
                    style={[
                        styles.caseTrack,
                        {
                            width: layout.trackWidth,
                            height: layout.caseHeight,
                        },
                        trackStyle,
                    ]}
                >
                    <Animated.View
                        pointerEvents={isMetallic ? 'none' : 'auto'}
                        style={[
                            styles.leftLid,
                            {
                                width: layout.leftLidWidth,
                                height: layout.caseHeight,
                            },
                            caseShellFadeStyle,
                        ]}
                    >
                        <View
                            style={styles.lidAcrylicRim}
                            pointerEvents="none"
                        />
                        <View
                            style={[
                                styles.bookletInner,
                                {
                                    paddingLeft: layout.lyricSafePaddingLeft,
                                    paddingRight: layout.lyricSafePaddingRight,
                                },
                            ]}
                        >
                            {hasNoLyric ? (
                                <TrackArchiveCard
                                    track={track}
                                    routeInfo={routeInfo}
                                    inNas={inNas}
                                    qualityLabel={qualityLabel}
                                    durationSec={durationSec}
                                    onPressArtist={onPressArtist}
                                    onPressAlbum={onPressAlbum}
                                    onSearchLyric={onSearchLyric}
                                    onOpenQueue={onOpenQueue}
                                    nativeGesture={lyricNativeGesture}
                                />
                            ) : (
                                <View style={styles.lyricSlot}>
                                    <LyricView
                                        key={trackKey}
                                        visible={
                                            isFocused && anchor === 'lyrics'
                                        }
                                        variant="macro"
                                        nativeGesture={lyricNativeGesture}
                                    />
                                    <LyricToggles />
                                </View>
                            )}

                            {!hasNoLyric && anchor === 'lyrics' ? (
                                <Pressable
                                    onPress={onExpandFullLyrics}
                                    hitSlop={10}
                                    accessibilityRole="button"
                                    accessibilityLabel="进入全屏歌词"
                                    style={styles.expandCornerBtn}
                                >
                                    <Icon
                                        name="external-link"
                                        size={14}
                                        color="coverTextSecondary"
                                    />
                                </Pressable>
                            ) : null}
                        </View>

                        {anchor === 'disc' ? (
                            <Pressable
                                onPress={handleLeftBookletPeekPress}
                                accessibilityRole="button"
                                accessibilityLabel="滑回歌词本"
                                style={StyleSheet.absoluteFill}
                            />
                        ) : null}
                    </Animated.View>

                    <Animated.View
                        pointerEvents={isMetallic ? 'none' : 'auto'}
                        style={[
                            styles.spine,
                            {
                                width: layout.spineWidth,
                                height: layout.caseHeight,
                            },
                            spineAnimStyle,
                        ]}
                    >
                        <Pressable
                            onPress={handleSpinePress}
                            accessibilityRole="button"
                            accessibilityLabel={
                                anchor === 'lyrics'
                                    ? '滑动至光盘视角'
                                    : '滑动至歌词本视角'
                            }
                            style={styles.spineInner}
                        >
                            <View style={styles.hingeTabTop} />
                            <View style={styles.spineGrooveLeft} />
                            <View style={styles.spineGrooveRight} />
                            <View style={styles.spineStatusColumn}>
                                <View
                                    style={[
                                        styles.spineArchivePill,
                                        inNas
                                            ? styles.spineArchiveInNas
                                            : nasStatus === 'syncing'
                                            ? styles.spineArchiveSyncing
                                            : styles.spineArchiveDefault,
                                    ]}
                                />
                            </View>
                            <View style={styles.hingeTabBottom} />
                        </Pressable>
                    </Animated.View>

                    <GestureDetector gesture={discComposedGesture}>
                        <View
                            style={[
                                styles.rightTray,
                                {
                                    width: layout.rightTrayWidth,
                                    height: layout.caseHeight,
                                },
                            ]}
                        >
                            <Animated.View
                                pointerEvents="none"
                                style={[styles.trayHousing, trayFrameFadeStyle]}
                            >
                                <View style={styles.trayBezelHighlight} />
                                <View
                                    style={[styles.trayTab, styles.trayTabTL]}
                                />
                                <View
                                    style={[styles.trayTab, styles.trayTabTR]}
                                />
                                <View
                                    style={[styles.trayTab, styles.trayTabBL]}
                                />
                                <View
                                    style={[styles.trayTab, styles.trayTabBR]}
                                />
                            </Animated.View>

                            <Animated.View style={discFocusScaleStyle}>
                                <MacroDiscCanvas
                                    discDiameter={layout.discDiameter}
                                    artworkUri={track?.artwork}
                                    trackKey={trackKey}
                                    isPlaying={isPlaying}
                                    isFocused={isFocused}
                                    isMetallic={isMetallic}
                                    tiltX={tiltX}
                                    tiltY={tiltY}
                                    etchedMeta={etchedMeta}
                                />
                            </Animated.View>
                        </View>
                    </GestureDetector>
                </Animated.View>

                {isMetallic ? (
                    <Pressable
                        onPress={() => {
                            triggerHaptic('click');
                            onAnchorChange('disc', false);
                        }}
                        accessibilityRole="button"
                        accessibilityLabel="翻回专辑印画盘面"
                        style={styles.metallicChip}
                    >
                        <Text
                            size="xs"
                            weight="medium"
                            color="coverTextSecondary"
                        >
                            激光金属面
                        </Text>
                    </Pressable>
                ) : null}
            </View>
        </GestureDetector>
    );
});
