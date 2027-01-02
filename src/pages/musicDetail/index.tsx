/**
 * 全站唯一统一播放页（局部放大实体开盒版）
 *
 * 6.8 寸大屏单手拇指热区布局：
 * 1. 极简顶栏（顶部 18% 下拉合盖退回安全区）：左收起 | 中来源胶囊 | 右全屏歌词切换
 * 2. 屏中约 48% 局部放大双宽开盒舞台（MacroJewelCaseStage）或纯净全屏歌词（FullLyricPanel）
 * 3. 下半屏三排拇指操控区：标题与双钮（喜欢/更多） / 48dp 点阵进度条与居中音质微标 / 五键主控行
 */
import { useIsFocused, useNavigation } from '@react-navigation/native';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
    BackHandler,
    Pressable,
    useWindowDimensions,
    View,
} from 'react-native';
import { GestureDetector, usePanGesture } from 'react-native-gesture-handler';
import Animated, {
    Easing,
    Extrapolation,
    interpolate,
    useAnimatedStyle,
    useSharedValue,
    withSpring,
    withTiming,
} from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { scheduleOnRN } from 'react-native-worklets';

import { Screen } from '@/components/layout/Screen';
import { showToast } from '@/components/overlay';
import { Icon } from '@/components/ui/Icon';
import { IconButton } from '@/components/ui/IconButton';
import { Text } from '@/components/ui/Text';
import { config, useConfig } from '@/core/config';
import { useLyric } from '@/core/lyric';
import { useTrackNasStatus } from '@/core/nasHoarder';
import {
    setPlaybackPriorityStrategy,
    usePlaybackPriorityStrategy,
    usePlaybackRouteInfo,
    type PlaybackPriorityStrategy,
} from '@/core/playbackRouter';
import {
    PlaybackState,
    player,
    useCurrentMusic,
    useDuration,
    usePlaybackState,
} from '@/core/player';
import { useLayoutClass } from '@/hooks/useLayoutClass';
import { useT } from '@/i18n';
import { triggerHaptic } from '@/infra/haptics';
import { mediaKey } from '@/utils/media';
import { firstNonBlank } from '@/utils/text';
import { showPlayQueuePanel } from '@/widgets/overlays/PlayQueuePanel';

import { Backdrop } from './components/Backdrop';
import { FullLyricPanel } from './components/FullLyricPanel';
import { KeepScreenAwake } from './components/KeepScreenAwake';
import {
    HEADER_DISMISS_ZONE_RATIO,
    resolveBackAction,
    resolveDefaultAnchor,
    shouldDismissFromHeaderPull,
    type MacroAnchor,
    type MacroPlayerViewState,
} from './components/macroDisc/macroGestureMath';
import { MacroJewelCaseStage } from './components/macroDisc/MacroJewelCaseStage';
import { MacroThumbDeck } from './components/MacroThumbDeck';
import { NowPlayingPanes } from './components/NowPlayingPanes';
import { NowPlayingWide } from './components/NowPlayingWide';
import { RouteQualitySheet } from './components/RouteQualitySheet';
import {
    QUALITY_TEXT,
    useMacroPlayerActions,
} from './hooks/useMacroPlayerActions';
import { playerContentInsetFor, playerFormFor } from './lib/layout';
import { styles } from './styles';

import type { QualityKey } from '@/types';
const OPEN_SPRING = {
    damping: 20,
    stiffness: 215,
    mass: 0.85,
};
/** 本次应用会话内记住用户手动滑动偏好的锚点（lyrics 或 disc） */
let sessionPreferredAnchor: 'lyrics' | 'disc' | null = null;
/** 全站唯一统一播放页入口 */
export default function MusicDetailScreen() {
    const layoutClass = useLayoutClass();
    const { width, height } = useWindowDimensions();
    const insets = useSafeAreaInsets();
    if (layoutClass === 'tabletLandscape') {
        return <NowPlayingWide />;
    }
    if (layoutClass === 'tabletPortrait') {
        const contentInset = playerContentInsetFor(
            width - insets.left - insets.right,
        );
        return <MacroNowPlayingScreen contentInset={contentInset} />;
    }
    const form = playerFormFor(width, height);
    if (form === 'panes') {
        return <NowPlayingPanes />;
    }
    return <MacroNowPlayingScreen compact={form === 'compact'} />;
}
/** 局部放大开盒统一播放页（手机竖屏与竖屏平板主实现） */
function MacroNowPlayingScreen({
    contentInset = 0,
    compact = false,
}: {
    contentInset?: number;
    compact?: boolean;
}) {
    const navigation = useNavigation();
    const isFocused = useIsFocused();
    const insets = useSafeAreaInsets();
    const { width, height } = useWindowDimensions();
    const t = useT();
    const current = useCurrentMusic();
    const playbackState = usePlaybackState();
    const durationSec = useDuration();
    const routeInfo = usePlaybackRouteInfo();
    const strategy = usePlaybackPriorityStrategy();
    const defaultAnchorPref =
        useConfig('appearance.playerDefaultAnchor') ?? 'auto';
    const preferredQuality =
        useConfig('basic.defaultPlayQuality') ?? 'standard';
    const {
        status: lyricStatus,
        timed: lyricTimed,
        lines: lyricLines,
    } = useLyric();
    const nasStatus = useTrackNasStatus(current);
    const isNavidromeTrack = Boolean(
        current?.platform.toLowerCase().includes('navidrome'),
    );
    const inNas =
        isNavidromeTrack ||
        nasStatus === 'in_nas' ||
        Boolean(routeInfo?.inNasLibrary);
    const trackKey = current ? mediaKey(current) : 'none';
    const isPlaying = playbackState === PlaybackState.Playing;
    const hasTimedLyrics = lyricTimed && lyricLines.length > 0;
    const [routeSheetVisible, setRouteSheetVisible] = useState(false);
    const [fullscreenLyrics, setFullscreenLyrics] = useState(false);
    const [favoritePulseSeq, setFavoritePulseSeq] = useState(0);

    const activeQualityKey: QualityKey = routeInfo?.quality ?? preferredQuality;
    const pureQualityText =
        QUALITY_TEXT[activeQualityKey] ?? activeQualityKey.toUpperCase();

    const {
        isFavorited,
        rawToggleFavorite,
        quality,
        isLocal,
        keepAwakeEnabled,
        floatingLyricEnabled,
        toggleFloatingLyric,
        handleJumpArtist,
        handleJumpAlbum,
        openSearchLyric,
        openEditLyric,
        openMoreMenu,
    } = useMacroPlayerActions({
        current,
        inNas,
        isNavidromeTrack,
        nasStatus,
        pureQualityText,
    });

    const qualityRouteBadge = isLocal
        ? '本地无损'
        : inNas
        ? `${pureQualityText} | NAS`
        : pureQualityText;

    // 锚点状态：进入时按外观偏好与会话记忆定初值；auto 且尚未手动滑动时等首曲歌词判定后校准一次
    const [anchor, setAnchor] = useState<MacroAnchor>(() =>
        resolveDefaultAnchor(
            defaultAnchorPref,
            hasTimedLyrics,
            sessionPreferredAnchor,
        ),
    );
    const userManualAnchoredRef = useRef<boolean>(
        sessionPreferredAnchor !== null,
    );
    const autoAlignedTrackRef = useRef<string | null>(null);
    const previousAnchorPrefRef = useRef(defaultAnchorPref);

    useEffect(() => {
        const unsubscribe = config.subscribe(
            ['appearance.playerDefaultAnchor'],
            () => {
                sessionPreferredAnchor = null;
                userManualAnchoredRef.current = false;
                autoAlignedTrackRef.current = null;
            },
        );
        return unsubscribe;
    }, []);

    useEffect(() => {
        if (previousAnchorPrefRef.current === defaultAnchorPref) {
            return;
        }
        previousAnchorPrefRef.current = defaultAnchorPref;
        sessionPreferredAnchor = null;
        userManualAnchoredRef.current = false;
        autoAlignedTrackRef.current = null;
        setAnchor(
            resolveDefaultAnchor(defaultAnchorPref, hasTimedLyrics, null),
        );
    }, [defaultAnchorPref, hasTimedLyrics]);

    useEffect(() => {
        if (
            userManualAnchoredRef.current ||
            defaultAnchorPref !== 'auto' ||
            anchor === 'metallic'
        ) {
            return;
        }
        if (lyricStatus !== 'loaded' && lyricStatus !== 'unavailable') {
            return;
        }
        if (autoAlignedTrackRef.current === trackKey) {
            return;
        }
        autoAlignedTrackRef.current = trackKey;
        setAnchor(hasTimedLyrics ? 'lyrics' : 'disc');
    }, [defaultAnchorPref, lyricStatus, hasTimedLyrics, trackKey, anchor]);

    // 260ms 开盒入场与退场合盖弹簧进度 + 顶栏下拉橡皮筋位移
    const openProgress = useSharedValue(0);
    const pullDownY = useSharedValue(0);
    const dismissingShared = useSharedValue(false);
    const dismissingRef = useRef(false);
    const mountedRef = useRef(true);

    useEffect(() => {
        mountedRef.current = true;
        openProgress.value = withSpring(1, OPEN_SPRING);
        return () => {
            mountedRef.current = false;
        };
    }, [openProgress]);

    const goBackOnJS = useCallback(() => {
        if (!mountedRef.current) {
            return;
        }
        if (navigation.canGoBack()) {
            navigation.goBack();
        } else {
            openProgress.value = 1;
            pullDownY.value = 0;
            dismissingRef.current = false;
            dismissingShared.value = false;
            navigation.reset({ index: 0, routes: [{ name: 'Home' }] });
        }
    }, [dismissingShared, navigation, openProgress, pullDownY]);

    const dismissPlayer = useCallback(() => {
        if (dismissingRef.current) {
            return;
        }
        dismissingRef.current = true;
        dismissingShared.value = true;
        triggerHaptic('tick');
        openProgress.value = withTiming(
            0,
            { duration: 190, easing: Easing.in(Easing.cubic) },
            finished => {
                'worklet';
                if (finished) {
                    scheduleOnRN(goBackOnJS);
                }
            },
        );
    }, [dismissingShared, goBackOnJS, openProgress]);

    const handleAnchorChange = useCallback(
        (next: MacroAnchor, manual: boolean) => {
            setAnchor(next);
            if (manual && (next === 'lyrics' || next === 'disc')) {
                userManualAnchoredRef.current = true;
                sessionPreferredAnchor = next;
            }
        },
        [],
    );

    // Android 物理返回键：FullLyric -> Anchor M 翻回托盘 -> 合盖退回浏览页
    useEffect(() => {
        if (!isFocused) {
            return;
        }
        const sub = BackHandler.addEventListener('hardwareBackPress', () => {
            const viewState: MacroPlayerViewState = fullscreenLyrics
                ? 'fullscreen_lyrics'
                : anchor === 'metallic'
                ? 'metallic'
                : 'macro_case';
            const action = resolveBackAction(viewState);
            if (action === 'exit_fullscreen_lyrics') {
                setFullscreenLyrics(false);
                return true;
            }
            if (action === 'exit_metallic') {
                setAnchor('disc');
                return true;
            }
            dismissPlayer();
            return true;
        });
        return () => sub.remove();
    }, [isFocused, fullscreenLyrics, anchor, dismissPlayer]);

    // 顶部 18% 安全区下拉弹性合盖退回手势
    const viewportHShared = useSharedValue(height);
    const pullStartY = useSharedValue(0);
    const pullAllowed = useSharedValue(false);

    useEffect(() => {
        viewportHShared.value = height;
    }, [height, viewportHShared]);

    const headerPullGesture = usePanGesture(
        useMemo<NonNullable<Parameters<typeof usePanGesture>[0]>>(
            () => ({
                activeOffsetY: 12,
                failOffsetX: [-16, 16],
                onBegin: e => {
                    'worklet';
                    pullStartY.value = e.absoluteY;
                    pullAllowed.value =
                        e.absoluteY <=
                        viewportHShared.value * HEADER_DISMISS_ZONE_RATIO;
                },
                onUpdate: e => {
                    'worklet';
                    if (!pullAllowed.value || e.translationY < 0) {
                        return;
                    }
                    pullDownY.value = Math.min(180, e.translationY * 0.72);
                },
                onDeactivate: e => {
                    'worklet';
                    if (!pullAllowed.value) {
                        pullDownY.value = withSpring(0, OPEN_SPRING);
                        return;
                    }
                    const shouldClose = shouldDismissFromHeaderPull(
                        pullStartY.value,
                        viewportHShared.value,
                        e.translationY,
                        e.velocityY,
                    );
                    if (shouldClose) {
                        dismissingShared.value = true;
                        scheduleOnRN(dismissPlayer);
                    } else {
                        pullDownY.value = withSpring(0, OPEN_SPRING);
                    }
                },
                onFinalize: () => {
                    'worklet';
                    if (!dismissingShared.value && pullDownY.value > 0) {
                        pullDownY.value = withSpring(0, OPEN_SPRING);
                    }
                },
            }),
            [
                dismissingShared,
                dismissPlayer,
                pullAllowed,
                pullDownY,
                pullStartY,
                viewportHShared,
            ],
        ),
    );

    const sheetPullStyle = useAnimatedStyle(() => {
        const dy = pullDownY.value;
        return {
            transform: [
                { translateY: dy },
                {
                    scale: interpolate(
                        dy,
                        [0, 180],
                        [1, 0.965],
                        Extrapolation.CLAMP,
                    ),
                },
            ],
        };
    });

    const title = firstNonBlank(current?.title) ?? t('media.unknownTitle');
    const artist = firstNonBlank(current?.artist);
    const album = firstNonBlank(current?.album);
    const sourcePillLabel =
        album ??
        routeInfo?.sourcePlatform ??
        firstNonBlank(current?.platform) ??
        '正在播放';

    const handleFavoritePress = useCallback(() => {
        if (!current) {
            return;
        }
        triggerHaptic('click');
        setFavoritePulseSeq(n => n + 1);
        rawToggleFavorite();
    }, [current, rawToggleFavorite]);

    const handleStrategyChange = useCallback(
        (next: PlaybackPriorityStrategy) => {
            setPlaybackPriorityStrategy(next);
            showToast('下次切歌生效', { type: 'info' });
        },
        [],
    );

    const handleQualitySelect = useCallback((next: QualityKey) => {
        player.setPreferredQuality(next).catch(() => {});
        showToast(`已切换偏好音质：${QUALITY_TEXT[next]}`, { type: 'info' });
    }, []);

    const stageViewportWidth = Math.max(
        320,
        width - insets.left - insets.right - contentInset * 2,
    );
    const horizontalInsetStyle = useMemo(
        () =>
            contentInset > 0 ? { paddingHorizontal: contentInset } : undefined,
        [contentInset],
    );

    return (
        <Screen background="coverVeil" edges={[]}>
            <KeepScreenAwake />
            <Backdrop artwork={current?.artwork} />

            <Animated.View
                style={[
                    styles.content,
                    { paddingTop: insets.top, paddingBottom: insets.bottom },
                    horizontalInsetStyle,
                    sheetPullStyle,
                ]}
            >
                <GestureDetector gesture={headerPullGesture}>
                    <View style={styles.headerZone}>
                        <IconButton
                            icon="chevron-down"
                            tone="coverText"
                            accessibilityLabel="收起播放页"
                            onPress={dismissPlayer}
                        />
                        <Pressable
                            onPress={() => {
                                handleJumpAlbum().catch(() => {});
                            }}
                            accessibilityRole="button"
                            accessibilityLabel={`播放来源 ${sourcePillLabel}`}
                            style={styles.sourcePill}
                        >
                            <Icon
                                name={inNas ? 'database' : 'disc-3'}
                                size={13}
                                color={inNas ? 'success' : 'coverTextSecondary'}
                            />
                            <Text
                                size="xs"
                                weight="medium"
                                color="coverText"
                                numberOfLines={1}
                                style={styles.sourcePillText}
                            >
                                {sourcePillLabel}
                            </Text>
                        </Pressable>
                        <IconButton
                            icon={fullscreenLyrics ? 'disc-3' : 'captions'}
                            tone={
                                fullscreenLyrics ? 'coverAccent' : 'coverText'
                            }
                            checked={fullscreenLyrics}
                            accessibilityLabel={
                                fullscreenLyrics
                                    ? '返回局部放大光盘视图'
                                    : '切换全屏歌词'
                            }
                            onPress={() => {
                                triggerHaptic('click');
                                setFullscreenLyrics(v => !v);
                            }}
                        />
                    </View>
                </GestureDetector>

                {fullscreenLyrics ? (
                    <FullLyricPanel
                        trackKey={trackKey}
                        visible={isFocused && fullscreenLyrics}
                        lyricTimed={lyricTimed}
                        floatingLyricEnabled={floatingLyricEnabled}
                        keepAwakeEnabled={keepAwakeEnabled}
                        onSearchLyric={openSearchLyric}
                        onEditLyric={openEditLyric}
                        onToggleFloatingLyric={toggleFloatingLyric}
                    />
                ) : (
                    <View style={styles.stageCenter}>
                        <MacroJewelCaseStage
                            viewportWidth={stageViewportWidth}
                            viewportHeight={height}
                            track={current}
                            trackKey={trackKey}
                            isPlaying={isPlaying}
                            isFocused={isFocused && !fullscreenLyrics}
                            routeInfo={routeInfo}
                            inNas={inNas}
                            nasStatus={nasStatus}
                            qualityLabel={pureQualityText}
                            durationSec={durationSec}
                            anchor={anchor}
                            onAnchorChange={handleAnchorChange}
                            openProgress={openProgress}
                            favoritePulseSeq={favoritePulseSeq}
                            onExpandFullLyrics={() => {
                                triggerHaptic('click');
                                setFullscreenLyrics(true);
                            }}
                            onPressArtist={() => {
                                handleJumpArtist().catch(() => {});
                            }}
                            onPressAlbum={() => {
                                handleJumpAlbum().catch(() => {});
                            }}
                            onSearchLyric={openSearchLyric}
                            onOpenQueue={() => showPlayQueuePanel()}
                        />
                    </View>
                )}

                <MacroThumbDeck
                    trackKey={trackKey}
                    hasTrack={Boolean(current)}
                    title={title}
                    artist={artist}
                    album={album}
                    isFavorited={isFavorited}
                    qualityRouteBadge={qualityRouteBadge}
                    compact={compact}
                    onPressArtist={() => {
                        handleJumpArtist().catch(() => {});
                    }}
                    onPressAlbum={() => {
                        handleJumpAlbum().catch(() => {});
                    }}
                    onPressFavorite={handleFavoritePress}
                    onPressMore={openMoreMenu}
                    onPressQualityBadge={() => setRouteSheetVisible(true)}
                />
            </Animated.View>

            <RouteQualitySheet
                visible={routeSheetVisible}
                subtitle={
                    routeInfo
                        ? `${routeInfo.sourcePlatform} | ${qualityRouteBadge}`
                        : current?.platform ?? '默认音源'
                }
                isLocal={isLocal}
                quality={quality}
                strategy={strategy}
                onSelectQuality={handleQualitySelect}
                onSelectStrategy={handleStrategyChange}
                onClose={() => setRouteSheetVisible(false)}
            />
        </Screen>
    );
}
