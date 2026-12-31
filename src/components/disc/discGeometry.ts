import { couiDimens } from '@/theme/coui17/dimens';

interface DiscPose {
    x: number;
    y: number;
    pitch: number;
    yaw: number;
    roll: number;
    scale: number;
    highlight: number;
}

function clampIndex(index: number, count: number) {
    'worklet';
    return Math.max(0, Math.min(count - 1, index));
}

// 位移单位为盒宽，角度单位为度。书脊是 Shelf 模式的旋转轴。
function discPose(offset: number, morph: number): DiscPose {
    'worklet';
    const shelf = Math.min(1, Math.max(0, morph));
    const wave = 1 - shelf;
    const distance = Math.abs(offset);
    const focus = Math.max(0, 1 - distance);
    const arc = Math.sin(offset * 0.94);
    const spread = Math.min(1, distance);
    const shelfAngle = 90 - spread * (13 + Math.min(15, distance * 4));
    return {
        x: offset * (0.415 * wave + 0.337 * shelf),
        y: (offset * 0.194 - arc * 0.128) * wave,
        pitch: (16 - 13 * arc) * wave,
        yaw:
            (49 + arc * 10) * wave +
            (offset > 0 ? 180 - shelfAngle : shelfAngle) * shelf,
        roll: (-24 - 17 * arc) * wave,
        scale: 0.94 + focus * 0.115 - Math.min(0.09, distance * 0.021),
        highlight: 0.54 + focus * 0.46,
    };
}

function snapDiscIndex(position: number, velocity: number, count: number) {
    'worklet';
    const coast = Math.min(3, Math.max(-3, velocity * 0.145));
    return clampIndex(Math.round(position + coast), count);
}

function discLayout(width: number) {
    const height = width / couiDimens.discCaseRatio;
    const spine = width * couiDimens.discSpineFraction;
    const diameter = Math.min(height, width - spine) * 0.945;
    return {
        width,
        height,
        spine,
        diameter,
        left: (width + spine - diameter) / 2,
        top: (height - diameter) / 2,
        radius: width * 0.023,
    };
}

// 三个尺度的平滑噪声叠加。按归一化位置采样，横竖屏切换时保留峰谷位置。
function discWaveform(seed: string | number, columns: number, rows: number) {
    let hash = 17;
    for (const char of String(seed)) {
        hash = (hash * 31 + char.charCodeAt(0)) % 2147483647;
    }
    const noise = (n: number) => {
        const x = Math.sin(hash + n * 79.23) * 43758.5453;
        return x - Math.floor(x);
    };
    const smooth = (x: number) => {
        const i = Math.floor(x);
        const f = x - i;
        return noise(i) + (noise(i + 1) - noise(i)) * f * f * (3 - 2 * f);
    };
    return Array.from({ length: columns }, (_, i) => {
        const x = i / Math.max(1, columns - 1);
        const amplitude =
            0.12 +
            0.52 * smooth(8 * x) +
            0.23 * smooth(17 + 38 * x) +
            0.13 * noise(100 + i);
        return Math.round(rows * amplitude);
    });
}

export { clampIndex, discPose, snapDiscIndex, discLayout, discWaveform };
export type { DiscPose };
