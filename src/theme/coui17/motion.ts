/**
 * ColorOS 17 阻尼弹簧物理动效参数
 * 对应上游 folmeSpring(damping, response) 换算为 react-native-reanimated 弹簧配置
 */
import { Easing, type WithSpringConfig } from 'react-native-reanimated';

const DISC_WAVE_SNAP_SPRING = folmeToReanimatedSpring(0.91, 0.34);
const DISC_CASE_HINGE_SPRING = folmeToReanimatedSpring(1, 0.39);
const DISC_TILT_RETURN_SPRING = folmeToReanimatedSpring(0.79, 0.32);
const DISC_MODE_MORPH_SPRING = folmeToReanimatedSpring(0.96, 0.43);
const DISC_EASE_OUT_EXPO = Easing.bezier(0.22, 1, 0.36, 1);

/**
 * 将 ColorOS folmeSpring(damping, response) 近似换算为 Reanimated 弹簧参数
 * stiffness = (2 * PI / response)^2，damping = 2 * dampingRatio * sqrt(stiffness)
 */
export function folmeToReanimatedSpring(
    dampingRatio: number,
    responseSec: number,
): WithSpringConfig {
    const omega = (2 * Math.PI) / Math.max(0.08, responseSec);
    const stiffness = Math.round(omega * omega);
    const damping = Math.round(2 * dampingRatio * omega);
    return {
        mass: 1,
        stiffness,
        damping,
        overshootClamping: dampingRatio >= 1,
    };
}

/** 卡片与胶囊按下无过冲干脆下沉：damping=1.0, response=0.3s */
export const COUI_PRESS_SPRING: WithSpringConfig = folmeToReanimatedSpring(
    1.0,
    0.3,
);

/** 松手柔韧回弹：damping=0.65, response=0.45s */
export const COUI_RELEASE_SPRING: WithSpringConfig = folmeToReanimatedSpring(
    0.65,
    0.45,
);

/** 开关切换弹簧：COUISwitchParams bounce=0.3 -> damping=0.7, response=0.4s */
export const COUI_SWITCH_SPRING: WithSpringConfig = folmeToReanimatedSpring(
    0.7,
    0.4,
);

/** 分段胶囊指示块滑移弹簧 */
export const COUI_SEGMENT_SPRING: WithSpringConfig = folmeToReanimatedSpring(
    0.82,
    0.36,
);

/** 底部抽屉与面板展开弹簧：response=0.55s, bounce=0.35 -> damping=0.75 */
export const COUI_SHEET_SPRING: WithSpringConfig = folmeToReanimatedSpring(
    0.78,
    0.48,
);

/** 播放页封面呼吸缩放弹簧 */
export const COUI_COVER_SPRING: WithSpringConfig = folmeToReanimatedSpring(
    0.76,
    0.42,
);

/** 滑块按压扩张弹簧 */
export const COUI_SLIDER_SPRING: WithSpringConfig = folmeToReanimatedSpring(
    0.85,
    0.35,
);

/**
 * ColorOS 17 面积自适应按压缩放算法
 * 对齐 BottomFloatingNavigationBarDefaults.pressScale
 */
export function computeCouiPressScale(width: number, height: number): number {
    if (width <= 0 || height <= 0) {
        return 0.96;
    }
    const minArea = 20 * 20;
    const maxArea = 150 * 150;
    const area = Math.min(maxArea, Math.max(minArea, width * height));
    const areaScale =
        0.85 + (0.97 - 0.85) * ((area - minArea) / (maxArea - minArea));
    const aspect = Math.max(width / height, height / width);
    if (aspect <= 2) {
        return Math.min(1, Math.max(0.85, areaScale));
    }
    const aspectProgress = Math.min(1, Math.max(0, (aspect - 2) / (15 - 2)));
    const aspectScale = 0.85 + (1 - 0.85) * aspectProgress;
    return Math.min(1, Math.max(0.85, (areaScale + aspectScale) / 2));
}

export {
    DISC_WAVE_SNAP_SPRING,
    DISC_CASE_HINGE_SPRING,
    DISC_TILT_RETURN_SPRING,
    DISC_MODE_MORPH_SPRING,
    DISC_EASE_OUT_EXPO,
};
