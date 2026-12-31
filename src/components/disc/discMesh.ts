import { couiDimens } from '@/theme/coui17/dimens';

type Vec3 = readonly [number, number, number];
interface CaseFace {
    name: 'back' | 'top' | 'bottom' | 'left' | 'right';
    width: number;
    height: number;
    center: Vec3;
    u: Vec3;
    v: Vec3;
    normal: Vec3;
}

// 加厚至 14.2 mm 的展示盒，前面位于 z=0，盒腔沿负 z 延伸。
function caseFaces(width: number, height: number): CaseFace[] {
    const d = width * couiDimens.discCaseDepthFraction;
    return [
        {
            name: 'back',
            width,
            height,
            center: [0, 0, -d],
            u: [-1, 0, 0],
            v: [0, 1, 0],
            normal: [0, 0, -1],
        },
        {
            name: 'top',
            width,
            height: d,
            center: [0, -height / 2, -d / 2],
            u: [1, 0, 0],
            v: [0, 0, 1],
            normal: [0, -1, 0],
        },
        {
            name: 'bottom',
            width,
            height: d,
            center: [0, height / 2, -d / 2],
            u: [1, 0, 0],
            v: [0, 0, -1],
            normal: [0, 1, 0],
        },
        {
            name: 'left',
            width: d,
            height,
            center: [-width / 2, 0, -d / 2],
            u: [0, 0, 1],
            v: [0, 1, 0],
            normal: [-1, 0, 0],
        },
        {
            name: 'right',
            width: d,
            height,
            center: [width / 2, 0, -d / 2],
            u: [0, 0, -1],
            v: [0, 1, 0],
            normal: [1, 0, 0],
        },
    ];
}

function rotateVertex(p: Vec3, yaw: number, pitch: number): Vec3 {
    'worklet';
    const y = (yaw * Math.PI) / 180;
    const x = (pitch * Math.PI) / 180;
    const a = p[0] * Math.cos(y) + p[2] * Math.sin(y);
    const b = -p[0] * Math.sin(y) + p[2] * Math.cos(y);
    return [
        a,
        p[1] * Math.cos(x) - b * Math.sin(x),
        p[1] * Math.sin(x) + b * Math.cos(x),
    ];
}

function faceMatrix(
    width: number,
    yaw: number,
    pitch: number,
    center: Vec3 = [0, 0, 0],
    u: Vec3 = [1, 0, 0],
    v: Vec3 = [0, 1, 0],
) {
    'worklet';
    const a = rotateVertex(u, yaw, pitch);
    const b = rotateVertex(v, yaw, pitch);
    const c = rotateVertex(center, yaw, pitch);
    const camera = width * 3.9;
    return [
        a[0],
        a[1],
        a[2],
        -a[2] / camera,
        b[0],
        b[1],
        b[2],
        -b[2] / camera,
        0,
        0,
        1,
        -1 / camera,
        c[0],
        c[1],
        c[2],
        1 - c[2] / camera,
    ];
}

export { caseFaces, rotateVertex, faceMatrix };
export type { CaseFace };
