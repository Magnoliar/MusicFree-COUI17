/**
 * 局部放大 120mm 光学 CD 光盘原生 Skia 画布
 *
 * 严格遵守本仓 Skia 2.14 工程约束：
 * - 零 useImage()：封面走 useDisposableSkiaImage（<=1024px 且 <=2 张驻留），金属蚀刻走 useLazyEtchedMetallicImage 懒生成
 * - 零 <Group opacity> 动画：淡入淡出与翻面一律经 SkSL uniform (uOpacity / uMetal / uTrayVisible) 与外层 Animated.View 驱动
 * - Shader 子着色器严格恒定提供 2 路（uArt + uEtched），空图态用零显存 ColorShader 占位，绝不触发 makeShaderWithChildren 数量错配
 * - 失焦或暂停静置时停止帧回调更新，零后台 GPU 空转
 */
import {
    Canvas,
    ColorShader,
    Fill,
    ImageShader,
    Shader,
    type SkImage,
} from '@shopify/react-native-skia';
import { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AppState, StyleSheet, View } from 'react-native';
import Animated, {
    Easing,
    Extrapolation,
    interpolate,
    useAnimatedStyle,
    useDerivedValue,
    useFrameCallback,
    useSharedValue,
    withTiming,
    type FrameInfo,
    type SharedValue,
} from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';

import { MediaCover } from '@/components/ui/MediaCover';
import { triggerHaptic } from '@/infra/haptics';

import { getDiscOpticsEffect, pickDiscMetalBase } from './discOpticsSksl';
import {
    useDisposableSkiaImage,
    useLazyEtchedMetallicImage,
    type EtchedLabelMeta,
} from './useDisposableSkiaImage';

/** SkSL 内盘体直径占画布边长的比例（2 * R_DISC = 0.912），反算画布边长避免晶格托盘倒角被裁切 */
const DISC_TO_CANVAS_RATIO = 0.912;
/** 正常播放自转角速度（rad/s，约 11 秒一圈，清晰可见又不眩晕） */
const TARGET_SPIN_RAD_PER_SEC = 0.56;
/** 换碟落槽马达起转初始扭矩脉冲（rad/s） */
const SWAP_TORQUE_KICK_RAD_PER_SEC = 0.34;
/** 换碟落槽震动触发延迟（ms） */
const SWAP_SEAT_HAPTIC_DELAY_MS = 170;

export interface MacroDiscCanvasProps {
    /** 120mm 光盘本体视觉直径（dp） */
    discDiameter: number;
    /** 当前曲封面 URI */
    artworkUri?: string;
    /** 当前曲稳定唯一键（用于触发换碟仪式与金属底色哈希） */
    trackKey: string;
    /** 是否处于播放态 */
    isPlaying: boolean;
    /** 所在页面是否聚焦（失焦立刻冻结帧回调） */
    isFocused: boolean;
    /** 是否处于 Anchor M 阳极金属激光蚀刻聚焦态 */
    isMetallic: boolean;
    /** 二维 3D 把玩倾角 X（弧度，钳位于 ±0.30） */
    tiltX: SharedValue<number>;
    /** 二维 3D 把玩倾角 Y（弧度，钳位于 ±0.30） */
    tiltY: SharedValue<number>;
    /** 金属激光蚀刻所需真实元数据（仅进入金属态时懒烘焙） */
    etchedMeta: EtchedLabelMeta | null;
}

/** 换碟动画期间的离场旧盘层（使用外层 Animated.View 控制位移与淡出，零 Group opacity） */
const OutgoingDiscLayer = memo(function OutgoingDiscLayerBase({
    canvasSize,
    image,
    baseColor,
    isMetallic,
    angle,
    swapProgress,
}: {
    canvasSize: number;
    image: SkImage;
    baseColor: [number, number, number];
    isMetallic: boolean;
    angle: SharedValue<number>;
    swapProgress: SharedValue<number>;
}) {
    const effect = useMemo(() => getDiscOpticsEffect(), []);
    const rect = useMemo(
        () => ({ x: 0, y: 0, width: canvasSize, height: canvasSize }),
        [canvasSize],
    );

    const uniforms = useDerivedValue(() => ({
        uSize: canvasSize,
        uAngle: angle.value,
        uTiltX: 0,
        uTiltY: 0,
        uMetal: isMetallic ? 1 : 0,
        uOpacity: 1,
        uHasArt: 1,
        uTrayVisible: 0,
        uBase: baseColor,
    }));

    const layerStyle = useAnimatedStyle(() => {
        const p = swapProgress.value;
        return {
            opacity: interpolate(p, [0, 0.72], [1, 0], Extrapolation.CLAMP),
            transform: [
                { translateY: interpolate(p, [0, 1], [0, -34]) },
                { scale: interpolate(p, [0, 1], [1, 1.05]) },
            ],
        };
    });

    if (!effect) {
        return null;
    }

    return (
        <Animated.View
            pointerEvents="none"
            style={[
                styles.outgoingLayer,
                { width: canvasSize, height: canvasSize },
                layerStyle,
            ]}
        >
            <Canvas style={{ width: canvasSize, height: canvasSize }}>
                <Fill>
                    <Shader source={effect} uniforms={uniforms}>
                        <ImageShader
                            image={image}
                            fit="cover"
                            rect={rect}
                            tx="clamp"
                            ty="clamp"
                        />
                        <ColorShader color="#00000000" />
                    </Shader>
                </Fill>
            </Canvas>
        </Animated.View>
    );
});

/** 1600nm 三灯三阶 SkSL 光学旋转 CD 画布 */
export const MacroDiscCanvas = memo(function MacroDiscCanvasBase({
    discDiameter,
    artworkUri,
    trackKey,
    isPlaying,
    isFocused,
    isMetallic,
    tiltX,
    tiltY,
    etchedMeta,
}: MacroDiscCanvasProps) {
    const effect = useMemo(() => getDiscOpticsEffect(), []);
    const canvasSize = Math.max(
        120,
        Math.round(discDiameter / DISC_TO_CANVAS_RATIO),
    );
    const shaderRect = useMemo(
        () => ({ x: 0, y: 0, width: canvasSize, height: canvasSize }),
        [canvasSize],
    );
    const baseColor = useMemo(() => pickDiscMetalBase(trackKey), [trackKey]);

    const [appActive, setAppActive] = useState(
        () => AppState.currentState === 'active',
    );
    const shouldSpinActive = isFocused && appActive;

    useEffect(() => {
        const sub = AppState.addEventListener('change', nextState => {
            setAppActive(nextState === 'active');
        });
        return () => sub.remove();
    }, []);

    // 确定性内存管理：当前封面 <=1024px，换碟离场图严格 <=1 张，金属蚀刻图按需懒建
    const { image, outgoingImage, releaseOutgoing } = useDisposableSkiaImage(
        artworkUri,
        1024,
    );
    const etchedImage = useLazyEtchedMetallicImage(isMetallic, etchedMeta, 768);

    const spinAngle = useSharedValue(0);
    const angularVelocity = useSharedValue(
        isPlaying && shouldSpinActive ? TARGET_SPIN_RAD_PER_SEC : 0,
    );
    const isPlayingShared = useSharedValue(isPlaying);
    const isActiveShared = useSharedValue(shouldSpinActive);
    const hasArtShared = useSharedValue(image ? 1 : 0);
    // worklet 单次停帧派发守卫：防止连续 120Hz 帧重复往 JS 队列塞 pauseFrameCallbackOnJS
    const pauseDispatchedShared = useSharedValue(false);

    // 翻面进度：0=印画盘面，1=阳极金属激光蚀刻面（0.5 过 90 度立面切面）
    const flipProgress = useSharedValue(isMetallic ? 1 : 0);
    // 换碟动画进度：0=离场起抬 & 新盘待落，1=落槽稳态
    const swapProgress = useSharedValue(1);
    const prevTrackKeyRef = useRef<string | null>(null);
    const hapticTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
    const frameCallbackRef = useRef<ReturnType<typeof useFrameCallback> | null>(
        null,
    );
    const shouldSpinActiveRef = useRef(shouldSpinActive);
    const isPlayingRef = useRef(isPlaying);
    shouldSpinActiveRef.current = shouldSpinActive;
    isPlayingRef.current = isPlaying;

    // 仅在复核当前确实需要停帧时才执行 setActive(false)，彻底杜绝迟到异步回调冻住播放中光盘
    const pauseFrameCallbackOnJS = useCallback(() => {
        if (
            !shouldSpinActiveRef.current ||
            (!isPlayingRef.current && Math.abs(angularVelocity.value) < 0.002)
        ) {
            frameCallbackRef.current?.setActive(false);
        } else {
            pauseDispatchedShared.value = false;
        }
    }, [angularVelocity, pauseDispatchedShared]);

    useEffect(() => {
        isPlayingShared.value = isPlaying;
    }, [isPlaying, isPlayingShared]);

    useEffect(() => {
        isActiveShared.value = shouldSpinActive;
    }, [shouldSpinActive, isActiveShared]);

    useEffect(() => {
        hasArtShared.value = image ? 1 : 0;
    }, [image, hasArtShared]);

    // 3D 翻盘至 Anchor M 或落回 Anchor B 托盘
    useEffect(() => {
        flipProgress.value = withTiming(isMetallic ? 1 : 0, {
            duration: 480,
            easing: Easing.inOut(Easing.cubic),
        });
    }, [isMetallic, flipProgress]);

    // 播放页内切歌：旧盘上浮滑出 + 新盘落槽 12 齿轴心 + heavy 机械震感 + 马达起转脉冲
    useEffect(() => {
        if (prevTrackKeyRef.current === null) {
            prevTrackKeyRef.current = trackKey;
            return;
        }
        if (prevTrackKeyRef.current === trackKey) {
            return;
        }
        prevTrackKeyRef.current = trackKey;

        if (hapticTimerRef.current) {
            clearTimeout(hapticTimerRef.current);
        }
        hapticTimerRef.current = setTimeout(() => {
            hapticTimerRef.current = null;
            triggerHaptic('heavy');
        }, SWAP_SEAT_HAPTIC_DELAY_MS);

        swapProgress.value = 0;
        swapProgress.value = withTiming(
            1,
            {
                duration: 440,
                easing: Easing.out(Easing.cubic),
            },
            finished => {
                'worklet';
                if (finished) {
                    scheduleOnRN(releaseOutgoing);
                }
            },
        );
        // 新盘落上轴心时直接施加短暂扭矩脉冲，交由 frameCallback 自然指数阻尼回落至稳态转速
        angularVelocity.value =
            (isPlaying ? TARGET_SPIN_RAD_PER_SEC : 0) +
            SWAP_TORQUE_KICK_RAD_PER_SEC;
        if (shouldSpinActive) {
            pauseDispatchedShared.value = false;
            frameCallbackRef.current?.setActive(true);
        }
    }, [
        trackKey,
        swapProgress,
        angularVelocity,
        isPlaying,
        shouldSpinActive,
        releaseOutgoing,
        pauseDispatchedShared,
    ]);

    useEffect(() => {
        return () => {
            if (hapticTimerRef.current) {
                clearTimeout(hapticTimerRef.current);
                hapticTimerRef.current = null;
            }
        };
    }, []);

    // 稳定 worklet 回调引用防止每次重渲染向 UI 线程反覆注销重挂；完全停转后单次通知 JS 停帧零空转
    const onSpinFrame = useCallback(
        (info: FrameInfo) => {
            'worklet';
            if (!isActiveShared.value) {
                if (!pauseDispatchedShared.value) {
                    pauseDispatchedShared.value = true;
                    scheduleOnRN(pauseFrameCallbackOnJS);
                }
                return;
            }
            const dt = Math.min(
                0.05,
                (info.timeSincePreviousFrame ?? 16.67) / 1000,
            );
            const targetV = isPlayingShared.value ? TARGET_SPIN_RAD_PER_SEC : 0;
            const currentV = angularVelocity.value;

            if (targetV === 0 && Math.abs(currentV) < 0.002) {
                if (currentV !== 0) {
                    angularVelocity.value = 0;
                }
                if (!pauseDispatchedShared.value) {
                    pauseDispatchedShared.value = true;
                    scheduleOnRN(pauseFrameCallbackOnJS);
                }
                return;
            }

            const rate = targetV > currentV ? 3.2 : 4.4;
            const nextV =
                currentV + (targetV - currentV) * Math.min(1, dt * rate);
            angularVelocity.value = nextV;
            spinAngle.value = (spinAngle.value + nextV * dt) % (Math.PI * 2000);
        },
        [
            isActiveShared,
            isPlayingShared,
            angularVelocity,
            spinAngle,
            pauseDispatchedShared,
            pauseFrameCallbackOnJS,
        ],
    );

    const frameCallback = useFrameCallback(onSpinFrame, false);
    frameCallbackRef.current = frameCallback;

    useEffect(() => {
        if (!shouldSpinActive) {
            frameCallback.setActive(false);
            return;
        }
        if (isPlaying || Math.abs(angularVelocity.value) >= 0.002) {
            pauseDispatchedShared.value = false;
            frameCallback.setActive(true);
        }
    }, [
        frameCallback,
        shouldSpinActive,
        isPlaying,
        angularVelocity,
        pauseDispatchedShared,
    ]);

    // 驱动 SkSL 着色器的 120Hz 统一参数包（严格覆盖 DISC_OPTICS_SKSL 全部 9 个 uniform）
    const uniforms = useDerivedValue(() => {
        const flip = flipProgress.value;
        const metal = flip >= 0.5 ? 1 : 0;
        const trayVisible = interpolate(
            flip,
            [0, 0.36],
            [1, 0],
            Extrapolation.CLAMP,
        );
        const opacity = interpolate(
            swapProgress.value,
            [0, 0.42, 1],
            [0.2, 1, 1],
            Extrapolation.CLAMP,
        );
        return {
            uSize: canvasSize,
            uAngle: spinAngle.value,
            uTiltX: tiltX.value,
            uTiltY: tiltY.value,
            uMetal: metal,
            uOpacity: opacity,
            uHasArt: hasArtShared.value,
            uTrayVisible: trayVisible,
            uBase: baseColor,
        };
    });

    // 外层 3D 翻盘、换碟落槽与微倾透视姿态（使用翻转分段保证背面蚀刻字形正向不镜像）
    const discContainerStyle = useAnimatedStyle(() => {
        const flip = flipProgress.value;
        const rotateYDeg =
            flip < 0.5
                ? interpolate(flip, [0, 0.5], [0, 90])
                : interpolate(flip, [0.5, 1], [-90, 0]);
        const flipLiftScale = 1 + Math.sin(flip * Math.PI) * 0.06;
        const swapY = interpolate(
            swapProgress.value,
            [0, 1],
            [32, 0],
            Extrapolation.CLAMP,
        );
        const swapScale = interpolate(
            swapProgress.value,
            [0, 1],
            [0.93, 1],
            Extrapolation.CLAMP,
        );
        const tiltDegX = -tiltY.value * 24;
        const tiltDegY = tiltX.value * 24;

        return {
            transform: [
                { perspective: 980 },
                { translateY: swapY },
                { scale: flipLiftScale * swapScale },
                { rotateX: `${tiltDegX}deg` },
                { rotateY: `${rotateYDeg + tiltDegY}deg` },
            ],
        };
    });

    // 极端环境（如单测或 SkSL 编译回退）下优雅降级为圆形专辑封套
    if (!effect) {
        return (
            <View
                style={[
                    styles.fallbackWrap,
                    { width: canvasSize, height: canvasSize },
                ]}
            >
                <MediaCover
                    source={artworkUri}
                    fallbackIcon="disc-3"
                    size={discDiameter}
                    radius={discDiameter / 2}
                />
            </View>
        );
    }

    return (
        <View style={[styles.stage, { width: canvasSize, height: canvasSize }]}>
            <Animated.View
                style={[
                    { width: canvasSize, height: canvasSize },
                    discContainerStyle,
                ]}
            >
                <Canvas style={{ width: canvasSize, height: canvasSize }}>
                    <Fill>
                        <Shader source={effect} uniforms={uniforms}>
                            {image ? (
                                <ImageShader
                                    image={image}
                                    fit="cover"
                                    rect={shaderRect}
                                    tx="clamp"
                                    ty="clamp"
                                />
                            ) : (
                                <ColorShader color="#181C24" />
                            )}
                            {etchedImage ? (
                                <ImageShader
                                    image={etchedImage}
                                    fit="fill"
                                    rect={shaderRect}
                                    tx="clamp"
                                    ty="clamp"
                                />
                            ) : (
                                <ColorShader color="#00000000" />
                            )}
                        </Shader>
                    </Fill>
                </Canvas>
            </Animated.View>

            {outgoingImage ? (
                <OutgoingDiscLayer
                    canvasSize={canvasSize}
                    image={outgoingImage}
                    baseColor={baseColor}
                    isMetallic={isMetallic}
                    angle={spinAngle}
                    swapProgress={swapProgress}
                />
            ) : null}
        </View>
    );
});

const styles = StyleSheet.create({
    stage: {
        alignItems: 'center',
        justifyContent: 'center',
        position: 'relative',
    },
    outgoingLayer: {
        position: 'absolute',
        top: 0,
        left: 0,
    },
    fallbackWrap: {
        alignItems: 'center',
        justifyContent: 'center',
    },
});
