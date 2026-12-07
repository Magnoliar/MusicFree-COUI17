/**
 * 迷你悬浮毛玻璃播放胶囊（COUI 17 视觉移植版）
 * 保留原版横滑切歌与点按进入播放页全部交互，接入 usePlaybackRouteInfo 展示极简音源状态点
 */
import { useNavigation } from '@react-navigation/native';
import { BlurView } from 'expo-blur';
import { useCallback, useEffect } from 'react';
import {
    StyleSheet,
    Text as RNText,
    View,
    type LayoutChangeEvent,
    type ViewStyle,
} from 'react-native';
import {
    GestureDetector,
    useExclusiveGestures,
    usePanGesture,
    useTapGesture,
} from 'react-native-gesture-handler';
import Animated, {
    useAnimatedStyle,
    useSharedValue,
    withSpring,
} from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { scheduleOnRN } from 'react-native-worklets';

import { IconButton } from '@/components/ui/IconButton';
import { MediaCover } from '@/components/ui/MediaCover';
import { usePlaybackRouteInfo } from '@/core/playbackRouter';
import {
    PlaybackState,
    player,
    useCanSkipInQueue,
    useCurrentMusic,
    usePlaybackState,
    useProgress,
} from '@/core/player';
import { layout, space } from '@/design';
import { useLayoutClass, type LayoutClass } from '@/hooks/useLayoutClass';
import { useT } from '@/i18n';
import { useCouiTheme } from '@/theme/coui17';
import { firstNonBlank } from '@/utils/text';

import { showPlayQueuePanel } from './overlays/PlayQueuePanel';

const COVER = 40;
const ACTIVATE_X = 12;
const FAIL_Y = 8;
const TRIGGER_VELOCITY = 650;
const TRIGGER_MAX_DIST = 80;

/** 独立订阅播放进度，避免 500ms tick 带动整条胶囊重渲染 */
function MiniCapsuleProgress() {
    const { colors } = useCouiTheme();
    const progress = useProgress();
    const fraction =
        progress.duration > 0
            ? Math.min(1, Math.max(0, progress.position / progress.duration))
            : 0;
    if (fraction <= 0) {
        return null;
    }
    return (
        <View
            pointerEvents="none"
            style={[styles.track, { backgroundColor: colors.dividerLine }]}
        >
            <View
                style={[
                    styles.trackFill,
                    {
                        backgroundColor: colors.primary,
                        width: `${fraction * 100}%`,
                    },
                ]}
            />
        </View>
    );
}

interface MusicBarProps {
    /** 底部额外抬升高度，供首页底部悬浮胶囊导航栏避让 */
    floatingOffset?: number;
}

/** 迷你悬浮毛玻璃播放胶囊 */
export function MusicBar({ floatingOffset = 0 }: MusicBarProps) {
    const t = useT();
    const { colors, dimens, isDark } = useCouiTheme();
    const insets = useSafeAreaInsets();
    const navigation = useNavigation();
    const current = useCurrentMusic();
    const routeInfo = usePlaybackRouteInfo();
    const rowLayout = musicBarRowLayoutFor(useLayoutClass());
    const state = usePlaybackState();
    const canSkip = useCanSkipInQueue();

    const translateX = useSharedValue(0);
    const mainWidth = useSharedValue(0);
    const canSkipShared = useSharedValue(canSkip);

    useEffect(() => {
        canSkipShared.value = canSkip;
    }, [canSkip, canSkipShared]);

    const openDetail = useCallback(
        () => navigation.navigate('MusicDetail'),
        [navigation],
    );
    const skipNext = useCallback(() => {
        player.skipToNext().catch(() => {});
    }, []);
    const skipPrev = useCallback(() => {
        player.skipToPrevious().catch(() => {});
    }, []);
    const openQueue = useCallback(() => {
        showPlayQueuePanel();
    }, []);

    const pan = usePanGesture({
        activeOffsetX: [-ACTIVATE_X, ACTIVATE_X],
        failOffsetY: [-FAIL_Y, FAIL_Y],
        onUpdate: e => {
            'worklet';
            translateX.value = canSkipShared.value
                ? e.translationX
                : e.translationX * 0.15;
        },
        onDeactivate: e => {
            'worklet';
            if (e.canceled || !canSkipShared.value) {
                return;
            }
            const w = mainWidth.value || 1;
            const farEnough =
                Math.abs(e.translationX) >=
                Math.min(0.25 * w, TRIGGER_MAX_DIST);
            const fastEnough = Math.abs(e.velocityX) >= TRIGGER_VELOCITY;
            const horizontal =
                Math.abs(e.velocityX) >= 1.5 * Math.abs(e.velocityY);
            if ((farEnough || fastEnough) && horizontal) {
                if (e.translationX < 0) {
                    scheduleOnRN(skipNext);
                } else {
                    scheduleOnRN(skipPrev);
                }
            }
        },
        onFinalize: () => {
            'worklet';
            translateX.value = withSpring(0, {
                damping: 30,
                stiffness: 220,
                overshootClamping: true,
            });
        },
    });
    const tap = useTapGesture({
        maxDistance: 8,
        onActivate: () => {
            'worklet';
            scheduleOnRN(openDetail);
        },
    });
    const gesture = useExclusiveGestures(pan, tap);

    const mainAnimated = useAnimatedStyle(() => ({
        transform: [{ translateX: translateX.value }],
    }));

    if (!current) {
        return null;
    }

    const inPlayback =
        state === PlaybackState.Playing ||
        state === PlaybackState.Buffering ||
        state === PlaybackState.Loading;
    const isBuffering =
        state === PlaybackState.Buffering || state === PlaybackState.Loading;
    const title = firstNonBlank(current.title) ?? t('media.unknownTitle');
    const artist = firstNonBlank(current.artist);

    const isNasRoute =
        routeInfo?.route === 'nas_direct' ||
        routeInfo?.route === 'nas_fallback';
    const routeTag = routeInfo
        ? routeInfo.route === 'nas_direct'
            ? 'NAS 原盘'
            : routeInfo.route === 'nas_fallback'
            ? 'NAS 兜底'
            : routeInfo.quality === 'super'
            ? '线上无损'
            : '线上直连'
        : undefined;
    const dotColor = isNasRoute ? colors.success : colors.primary;
    const metaLine = [artist, routeTag].filter(Boolean).join(' | ');

    const playIcon = state === PlaybackState.Playing ? 'pause' : 'play';
    const mainLabel = isBuffering
        ? t('musicBar.a11y.buffering', { title })
        : state === PlaybackState.Playing
        ? t('musicBar.a11y.playing', { title })
        : state === PlaybackState.Paused
        ? t('musicBar.a11y.paused', { title })
        : t('musicBar.a11y.current', { title });

    const bottomSpace =
        floatingOffset > 0 ? floatingOffset : Math.max(insets.bottom, 10) + 6;

    return (
        <View
            pointerEvents="box-none"
            style={[
                styles.dockOuter,
                { paddingBottom: bottomSpace },
                rowLayout,
            ]}
        >
            <View
                style={[
                    styles.capsuleShadow,
                    {
                        height: dimens.miniPlayerHeight,
                        borderRadius: dimens.miniPlayerRadius,
                        shadowOpacity: isDark ? 0.48 : 0.1,
                    },
                ]}
            >
                <View
                    style={[
                        styles.capsuleClip,
                        {
                            borderRadius: dimens.miniPlayerRadius,
                            borderColor: colors.glassBorder,
                            backgroundColor: colors.glassFill,
                        },
                    ]}
                >
                    <BlurView
                        intensity={isDark ? 46 : 56}
                        tint={isDark ? 'dark' : 'light'}
                        style={StyleSheet.absoluteFill}
                    />
                    <View style={styles.row}>
                        <GestureDetector gesture={gesture}>
                            <Animated.View
                                style={[styles.main, mainAnimated]}
                                onLayout={(e: LayoutChangeEvent) => {
                                    mainWidth.value =
                                        e.nativeEvent.layout.width;
                                }}
                                accessible
                                accessibilityRole="button"
                                accessibilityLabel={mainLabel}
                                accessibilityActions={[
                                    {
                                        name: 'activate',
                                        label: t('musicBar.a11y.openPlayer'),
                                    },
                                    ...(canSkip
                                        ? [
                                              {
                                                  name: 'previous',
                                                  label: t(
                                                      'musicBar.a11y.previous',
                                                  ),
                                              },
                                              {
                                                  name: 'next',
                                                  label: t(
                                                      'musicBar.a11y.next',
                                                  ),
                                              },
                                          ]
                                        : []),
                                ]}
                                onAccessibilityAction={e => {
                                    const action = e.nativeEvent.actionName;
                                    if (action === 'next') {
                                        skipNext();
                                    } else if (action === 'previous') {
                                        skipPrev();
                                    } else {
                                        openDetail();
                                    }
                                }}
                            >
                                <MediaCover
                                    source={current.artwork}
                                    fallbackIcon="disc-3"
                                    radius={dimens.coverSmallCornerRadius}
                                    size={COVER}
                                />
                                <View style={styles.textCol}>
                                    <RNText
                                        numberOfLines={1}
                                        style={[
                                            styles.titleText,
                                            { color: colors.onSurface },
                                        ]}
                                    >
                                        {title}
                                    </RNText>
                                    {metaLine ? (
                                        <View style={styles.metaRow}>
                                            <View
                                                style={[
                                                    styles.routeDot,
                                                    {
                                                        backgroundColor:
                                                            dotColor,
                                                    },
                                                ]}
                                            />
                                            <RNText
                                                numberOfLines={1}
                                                style={[
                                                    styles.metaText,
                                                    {
                                                        color: colors.onSurfaceSecondary,
                                                    },
                                                ]}
                                            >
                                                {metaLine}
                                            </RNText>
                                        </View>
                                    ) : null}
                                </View>
                            </Animated.View>
                        </GestureDetector>
                        <IconButton
                            icon={playIcon}
                            busy={isBuffering}
                            accessibilityLabel={
                                inPlayback
                                    ? t('musicBar.a11y.pause')
                                    : t('common.play')
                            }
                            onPress={() => {
                                if (inPlayback) {
                                    player.pause().catch(() => {});
                                } else {
                                    player.play().catch(() => {});
                                }
                            }}
                        />
                        <IconButton
                            icon="list-music"
                            accessibilityLabel={t('musicBar.a11y.queue')}
                            onPress={openQueue}
                        />
                    </View>
                    <MiniCapsuleProgress />
                </View>
            </View>
        </View>
    );
}

/** 平板与宽屏居中列宽对齐工具，保留上游导出签名 */
export function musicBarRowLayoutFor(
    layoutClass: LayoutClass,
): ViewStyle | undefined {
    if (layoutClass === 'phone') {
        return undefined;
    }
    return {
        width: '100%',
        maxWidth: layout.listMaxWidth + layout.gutter.tablet * 2,
        alignSelf: 'center',
        paddingHorizontal: layout.gutter.tablet,
    };
}

const styles = StyleSheet.create({
    dockOuter: {
        paddingHorizontal: space.md,
        paddingTop: 6,
    },
    capsuleShadow: {
        shadowColor: '#000000',
        shadowOffset: { width: 0, height: 10 },
        shadowRadius: 24,
        elevation: 8,
    },
    capsuleClip: {
        flex: 1,
        overflow: 'hidden',
        borderWidth: 1,
    },
    row: {
        flex: 1,
        flexDirection: 'row',
        alignItems: 'center',
        paddingLeft: 9,
        paddingRight: 4,
        gap: 2,
    },
    main: {
        flex: 1,
        flexDirection: 'row',
        alignItems: 'center',
        alignSelf: 'stretch',
        gap: 10,
        minWidth: 0,
    },
    textCol: {
        flex: 1,
        minWidth: 0,
        justifyContent: 'center',
    },
    titleText: {
        fontSize: 14,
        fontWeight: '600',
        lineHeight: 18,
    },
    metaRow: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 6,
        marginTop: 2,
    },
    routeDot: {
        width: 6,
        height: 6,
        borderRadius: 3,
        flexShrink: 0,
    },
    metaText: {
        fontSize: 11,
        lineHeight: 14,
        flexShrink: 1,
    },
    track: {
        position: 'absolute',
        left: 20,
        right: 20,
        bottom: 0,
        height: 2,
        borderRadius: 1,
        overflow: 'hidden',
    },
    trackFill: {
        height: '100%',
        borderRadius: 1,
    },
});
