/**
 * 局部放大双宽透明 CD 盒舞台防冲突手势编排 Hook（RNGH3 + Reanimated 4）
 *
 * 将双宽轨道横向平推、歌词原生滚动协同、长按 200ms 拖曳微倾把玩、
 * Anchor M 自由二维把玩与盘面自控双击（<280ms, <24px）独立封装
 */
import { useCallback, useEffect, useMemo, useRef } from 'react';
import {
    useNativeGesture,
    usePanGesture,
    useSimultaneousGestures,
    useTapGesture,
} from 'react-native-gesture-handler';
import {
    useSharedValue,
    withSpring,
    type SharedValue,
} from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';

import { triggerHaptic } from '@/infra/haptics';

import {
    clampTrackTranslateX,
    computeClampedDiscTilt,
    EDGE_BACK_GUARD_DP,
    evaluateDiscDoubleTap,
    isInEdgeBackGuard,
    PAN_ACTIVE_OFFSET_X,
    PAN_FAIL_OFFSET_Y,
    resolveTrackSnapAnchor,
    type DiscHitBounds,
    type MacroAnchor,
    type MacroCaseLayout,
    type TapSample,
} from './macroGestureMath';

export const TRACK_SPRING = {
    damping: 22,
    stiffness: 215,
    mass: 0.9,
};

export const TILT_SPRING = {
    damping: 14,
    stiffness: 120,
    mass: 0.85,
};

export interface UseMacroCaseGesturesParams {
    layout: MacroCaseLayout;
    anchor: MacroAnchor;
    baseAnchor: 'lyrics' | 'disc';
    isMetallic: boolean;
    translateX: SharedValue<number>;
    tiltX: SharedValue<number>;
    tiltY: SharedValue<number>;
    onAnchorChange: (next: MacroAnchor, manual: boolean) => void;
}

/** 构造双宽开盒舞台的零冲突 RNGH3 手势集合 */
export function useMacroCaseGestures({
    layout,
    anchor,
    baseAnchor,
    isMetallic,
    translateX,
    tiltX,
    tiltY,
    onAnchorChange,
}: UseMacroCaseGesturesParams) {
    const anchorAShared = useSharedValue(layout.anchorATranslateX);
    const anchorBShared = useSharedValue(layout.anchorBTranslateX);
    const viewportWShared = useSharedValue(layout.viewportWidth);
    const currentBaseAnchorShared = useSharedValue<'lyrics' | 'disc'>(
        baseAnchor,
    );
    const isMetallicShared = useSharedValue(isMetallic);
    const panStartX = useSharedValue(0);
    const panBlockedByEdge = useSharedValue(false);

    useEffect(() => {
        anchorAShared.value = layout.anchorATranslateX;
        anchorBShared.value = layout.anchorBTranslateX;
        viewportWShared.value = layout.viewportWidth;
    }, [layout, anchorAShared, anchorBShared, viewportWShared]);

    useEffect(() => {
        currentBaseAnchorShared.value = baseAnchor;
        isMetallicShared.value = isMetallic;
    }, [baseAnchor, isMetallic, currentBaseAnchorShared, isMetallicShared]);

    const commitAnchor = useCallback(
        (next: MacroAnchor, manual: boolean) => {
            onAnchorChange(next, manual);
        },
        [onAnchorChange],
    );

    // 1. 歌词区原生滚动手势，与水平轨道平推声明协同关系
    const lyricNativeGesture = useNativeGesture();

    // 2. 双宽轨道水平平推（activeOffsetX=[-14,14], failOffsetY=[-12,12], 左右 24dp 系统侧滑返回保护）
    const trackPanGesture = usePanGesture(
        useMemo(
            () => ({
                enabled: !isMetallic,
                activeOffsetX: [-PAN_ACTIVE_OFFSET_X, PAN_ACTIVE_OFFSET_X],
                failOffsetY: [-PAN_FAIL_OFFSET_Y, PAN_FAIL_OFFSET_Y],
                hitSlop: {
                    left: -EDGE_BACK_GUARD_DP,
                    right: -EDGE_BACK_GUARD_DP,
                },
                simultaneousWith: lyricNativeGesture,
                onBegin: e => {
                    'worklet';
                    panBlockedByEdge.value = isInEdgeBackGuard(
                        e.x,
                        viewportWShared.value,
                        EDGE_BACK_GUARD_DP,
                    );
                    panStartX.value = translateX.value;
                },
                onUpdate: e => {
                    'worklet';
                    if (panBlockedByEdge.value || isMetallicShared.value) {
                        return;
                    }
                    translateX.value = clampTrackTranslateX(
                        panStartX.value + e.translationX,
                        {
                            anchorATranslateX: anchorAShared.value,
                            anchorBTranslateX: anchorBShared.value,
                        },
                    );
                },
                onDeactivate: e => {
                    'worklet';
                    if (panBlockedByEdge.value || isMetallicShared.value) {
                        return;
                    }
                    if (e.canceled) {
                        const restX =
                            currentBaseAnchorShared.value === 'lyrics'
                                ? anchorAShared.value
                                : anchorBShared.value;
                        translateX.value = withSpring(restX, TRACK_SPRING);
                        return;
                    }
                    const snapped = resolveTrackSnapAnchor(
                        currentBaseAnchorShared.value,
                        translateX.value,
                        e.velocityX,
                        {
                            anchorATranslateX: anchorAShared.value,
                            anchorBTranslateX: anchorBShared.value,
                        },
                    );
                    const targetX =
                        snapped === 'lyrics'
                            ? anchorAShared.value
                            : anchorBShared.value;
                    translateX.value = withSpring(targetX, TRACK_SPRING);
                    if (snapped !== currentBaseAnchorShared.value) {
                        scheduleOnRN(triggerHaptic, 'tick');
                        scheduleOnRN(commitAnchor, snapped, true);
                    }
                },
            }),
            [
                anchorAShared,
                anchorBShared,
                commitAnchor,
                currentBaseAnchorShared,
                isMetallic,
                isMetallicShared,
                lyricNativeGesture,
                panBlockedByEdge,
                panStartX,
                translateX,
                viewportWShared,
            ],
        ),
    );

    // 3. 右盘面长按 >200ms 拖动 3D 微倾把玩（Anchor B）与金属态自由二维把玩（Anchor M）
    // minDistance 设 9999：确保在 200ms 长按触发前移动绝不提前激活（彻底避免抢走 Anchor B 滑回歌词的横滑）
    const discRadius = layout.discDiameter / 2;
    const discTiltHoldPan = usePanGesture(
        useMemo(
            () => ({
                enabled: anchor === 'disc',
                activateAfterLongPress: 200,
                minDistance: 9999,
                onActivate: () => {
                    'worklet';
                    scheduleOnRN(triggerHaptic, 'tick');
                },
                onUpdate: e => {
                    'worklet';
                    const { tiltX: tx, tiltY: ty } = computeClampedDiscTilt(
                        e.translationX,
                        e.translationY,
                        discRadius,
                    );
                    tiltX.value = tx;
                    tiltY.value = ty;
                },
                onFinalize: () => {
                    'worklet';
                    tiltX.value = withSpring(0, TILT_SPRING);
                    tiltY.value = withSpring(0, TILT_SPRING);
                },
            }),
            [anchor, discRadius, tiltX, tiltY],
        ),
    );

    const metallicTiltPan = usePanGesture(
        useMemo(
            () => ({
                enabled: isMetallic,
                minDistance: 4,
                onUpdate: e => {
                    'worklet';
                    const { tiltX: tx, tiltY: ty } = computeClampedDiscTilt(
                        e.translationX,
                        e.translationY,
                        discRadius,
                    );
                    tiltX.value = tx;
                    tiltY.value = ty;
                },
                onFinalize: () => {
                    'worklet';
                    tiltX.value = withSpring(0, TILT_SPRING);
                    tiltY.value = withSpring(0, TILT_SPRING);
                },
            }),
            [discRadius, isMetallic, tiltX, tiltY],
        ),
    );

    // 4. 右盘面点击：Anchor A 点露出盘弧滑至 Anchor B；Anchor B/M 自控双击（<280ms, <24px）3D 翻面
    const lastDiscTapRef = useRef<TapSample | null>(null);
    const discBounds = useMemo<DiscHitBounds>(
        () => ({
            centerX: layout.rightTrayWidth / 2,
            centerY: layout.caseHeight / 2,
            radius: layout.discDiameter * 0.52,
        }),
        [layout.rightTrayWidth, layout.caseHeight, layout.discDiameter],
    );

    const handleDiscZoneTap = useCallback(
        (x: number, y: number) => {
            if (anchor === 'lyrics') {
                lastDiscTapRef.current = null;
                triggerHaptic('click');
                onAnchorChange('disc', true);
                return;
            }
            const res = evaluateDiscDoubleTap(
                lastDiscTapRef.current,
                { x, y, timestamp: Date.now() },
                discBounds,
            );
            lastDiscTapRef.current = res.nextLastTap;
            if (res.triggered) {
                triggerHaptic('heavy');
                onAnchorChange(
                    anchor === 'metallic' ? 'disc' : 'metallic',
                    false,
                );
            }
        },
        [anchor, discBounds, onAnchorChange],
    );

    const discTapGesture = useTapGesture(
        useMemo(
            () => ({
                maxDistance: 18,
                onDeactivate: e => {
                    'worklet';
                    if (!e.canceled) {
                        scheduleOnRN(handleDiscZoneTap, e.x, e.y);
                    }
                },
            }),
            [handleDiscZoneTap],
        ),
    );

    const discComposedGesture = useSimultaneousGestures(
        discTapGesture,
        discTiltHoldPan,
        metallicTiltPan,
    );

    return {
        lyricNativeGesture,
        trackPanGesture,
        discComposedGesture,
    };
}
