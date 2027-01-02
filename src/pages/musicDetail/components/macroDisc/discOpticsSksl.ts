/**
 * 1600nm 三灯三阶光栅衍射 CD 光盘 SkSL 运行时着色器
 *
 * 完整忠实移植自 web-stage/src/optics.js:22-66：
 * - 恒定 3 盏工作室条形主光 × 3 阶 1600nm CD 刻槽衍射彩虹循环
 * - 基于二维倾角 (uTiltX, uTiltY) 的解析 3D 法线与观察向量，驱动长按微倾的真实领结高光流动
 * - 径向金属拉丝各向异性高光 + 高频同心微槽纹理
 * - 120mm 物理比例透明聚碳酸酯内圈夹持环 + 12 齿轴心花瓣卡扣 + 外部透明晶格托盘倒角高光
 * - uEtched 仅在 if (uMetal > 0.001) 分支内门控采样，常规印画态零采样开销
 * - ACES 电影色调映射 + 线性到 sRGB 转换 + Skia 预乘 Alpha 输出
 * - 通过 uOpacity / uMetal / uTrayVisible 统一驱动淡入淡出与翻面，绕开 Skia 2.14 <Group opacity> 失效缺陷
 */
import { Skia, type SkRuntimeEffect } from '@shopify/react-native-skia';

/** 4 组与 optics.js:68 一致的阳极金属基准色调（RGB 归一化 [0..1]） */
export const DISC_METAL_BASE_PALETTE: readonly [number, number, number][] = [
    [0xa2 / 255, 0xba / 255, 0xca / 255],
    [0xcc / 255, 0xc2 / 255, 0xa1 / 255],
    [0xb6 / 255, 0xc1 / 255, 0xca / 255],
    [0xb6 / 255, 0xa8 / 255, 0xc1 / 255],
];

/** 根据曲目键稳定选择一组阳极金属底色 */
export function pickDiscMetalBase(seed: string): [number, number, number] {
    let hash = 0;
    for (let i = 0; i < seed.length; i++) {
        hash = (hash * 31 + seed.charCodeAt(i)) % 1000003;
    }
    const idx = Math.abs(hash) % DISC_METAL_BASE_PALETTE.length;
    return DISC_METAL_BASE_PALETTE[idx] ?? DISC_METAL_BASE_PALETTE[0]!;
}

/** 1600nm 三灯三阶 CD 光学衍射 SkSL 源码 */
export const DISC_OPTICS_SKSL = `
uniform shader uArt;
uniform shader uEtched;
uniform float uSize;
uniform float uAngle;
uniform float uTiltX;
uniform float uTiltY;
uniform float uMetal;
uniform float uOpacity;
uniform float uHasArt;
uniform float uTrayVisible;
uniform float3 uBase;

// CIE 高斯近似可见光谱（忠实对应 optics.js:27-30）
float3 spectrum(float wavelength) {
    float r = (wavelength - 615.0) / 49.0;
    float g = (wavelength - 540.0) / 39.0;
    float b = (wavelength - 451.0) / 32.0;
    return float3(exp(-r * r), exp(-g * g), exp(-b * b));
}

// ACES 电影级色调映射，防止三灯高光与彩虹衍射过曝
float3 acesToneMap(float3 x) {
    const float a = 2.51;
    const float b = 0.03;
    const float c = 2.43;
    const float d = 0.59;
    const float e = 0.14;
    return clamp((x * (a * x + b)) / (x * (c * x + d) + e), 0.0, 1.0);
}

float3 srgbToLinear(float3 c) {
    return pow(max(c, float3(1e-5)), float3(2.2));
}

float3 linearToSrgb(float3 c) {
    return pow(max(c, float3(1e-5)), float3(1.0 / 2.2));
}

half4 main(float2 fragCoord) {
    float safeSize = max(1.0, uSize);
    float px = 1.0 / safeSize;
    float2 p = fragCoord / safeSize - float2(0.5);

    // 轻微透视微缩：把玩倾角下盘面边缘呈现自然空间深度
    float sx = sin(uTiltX);
    float sy = sin(uTiltY);
    float cx = cos(uTiltX);
    float cy = cos(uTiltY);
    float persp = 1.0 + (p.x * sx - p.y * sy) * 0.18;
    float2 pt = p * persp;
    float r = length(pt);

    // 120mm 光盘物理分区半径（留出外围透明晶格托盘倒角高光区）
    const float R_HOLE = 0.058;
    const float R_HUB = 0.146;
    const float R_DISC = 0.456;
    const float R_TRAY = 0.494;

    if (r > R_TRAY + 2.0 * px || uOpacity <= 0.001) {
        return half4(0.0);
    }

    // 解析倾斜法线与世界观察向量
    float3 N = normalize(float3(sx, -sy, max(0.2, cx * cy)));
    float3 vPos = float3(pt.x * 4.0, -pt.y * 4.0, -(pt.x * sx - pt.y * sy) * 1.9);
    float3 camPos = float3(0.0, 0.0, 6.2);
    float3 V = normalize(camPos - vPos);
    float3 radial = normalize(float3(
        pt.x,
        -pt.y,
        -(pt.x * sx - pt.y * sy) * 0.42 + 0.0001
    ));

    // 3 盏工作室条形主光 × 3 阶 1600nm CD 刻槽衍射循环（optics.js:36-48）
    float3 rain = float3(0.0);
    float silver = 0.0;
    for (int i = 0; i < 3; i++) {
        float3 lamp = (i == 0)
            ? float3(-4.0, 5.0, 7.0)
            : ((i == 1) ? float3(5.0, 2.0, 6.0) : float3(-2.0, -5.0, 4.0));
        float3 L = normalize(lamp - vPos);
        float3 directions = L + V;
        float pathDifferenceNm = 1600.0 * abs(dot(directions, radial));
        for (int order = 1; order <= 3; order++) {
            float fOrder = float(order);
            float wavelength = pathDifferenceNm / fOrder;
            rain += spectrum(wavelength) * (0.62 / fOrder);
        }
        float3 H = normalize(L + V);
        float strip = pow(max(1e-5, dot(N, H)), 38.0);
        silver += strip * 0.30;
    }

    // 旋转采样坐标（驱动封面、激光蚀刻与微槽自转）
    float ca = cos(uAngle);
    float sa = sin(uAngle);
    float2 pr = float2(pt.x * ca + pt.y * sa, -pt.x * sa + pt.y * ca);
    float2 artUv = pr / (2.0 * R_DISC) + float2(0.5);
    float2 samplePos = clamp(artUv, float2(0.002), float2(0.998)) * safeSize;

    // 外圈透明晶格托盘倒角高光（仅在托盘可见且位于盘沿之外绘制）
    if (r > R_DISC) {
        if (uTrayVisible <= 0.001) {
            return half4(0.0);
        }
        float trayOuterMask = 1.0 - smoothstep(R_TRAY - 1.8 * px, R_TRAY, r);
        float trayInnerEdge = smoothstep(R_DISC, R_DISC + 3.2 * px, r);
        float angleTray = atan(pt.y, pt.x + 1e-6);
        float rimSpec = pow(max(1e-5, cos(angleTray + 2.35)), 6.0) * 0.55
            + pow(max(1e-5, cos(angleTray - 0.78)), 8.0) * 0.36;
        float bezelRing = smoothstep(R_TRAY - 0.011, R_TRAY - 0.003, r);
        float cradleShadow = (1.0 - trayInnerEdge) * 0.45;
        float3 trayCol = mix(
            float3(0.06, 0.075, 0.095),
            float3(0.56, 0.62, 0.70) + rain * 0.10,
            clamp(bezelRing * 0.65 + rimSpec * 0.55, 0.0, 1.0)
        );
        trayCol *= (1.0 - cradleShadow * 0.45);
        float trayAlpha = clamp(
            trayOuterMask * uTrayVisible * (0.28 + bezelRing * 0.38 + rimSpec * 0.22) * uOpacity,
            0.0,
            1.0
        );
        float3 traySrgb = linearToSrgb(acesToneMap(trayCol));
        return half4(traySrgb * trayAlpha, trayAlpha);
    }

    // 中心 15mm 轴孔与 12 齿聚碳酸酯花瓣卡扣（托盘可见时清晰展现卡齿立体折光）
    if (r < R_HOLE) {
        if (uTrayVisible <= 0.001) {
            return half4(0.0);
        }
        float theta = atan(pt.y, pt.x + 1e-6);
        float toothWave = 0.5 + 0.5 * sin(theta * 12.0);
        float teethBand = smoothstep(0.022, 0.032, r) * (1.0 - smoothstep(R_HOLE - 0.006, R_HOLE, r));
        float centerCap = 1.0 - smoothstep(0.020, 0.025, r);
        float toothLit = teethBand * (0.35 + 0.65 * toothWave);
        float3 spindleCol = float3(0.055, 0.065, 0.082)
            + float3(0.28, 0.31, 0.36) * toothLit * (0.75 + silver * 0.55)
            + float3(0.16, 0.18, 0.22) * centerCap;
        float holeAlpha = clamp(
            uTrayVisible * (0.86 * (1.0 - smoothstep(R_HOLE - 1.5 * px, R_HOLE, r)) + 0.12) * uOpacity,
            0.0,
            1.0
        );
        float3 spindleSrgb = linearToSrgb(acesToneMap(spindleCol));
        return half4(spindleSrgb * holeAlpha, holeAlpha);
    }

    // 透明聚碳酸酯内夹持环（15mm 至 38mm：含堆叠防磨脊线与微弱折射；用乘法平方规避 Mali pow(负数) NaN）
    if (r < R_HUB) {
        float innerEdge = 1.0 - smoothstep(R_HOLE, R_HOLE + 0.009, r);
        float dStack = (r - 0.128) / 0.0045;
        float stackRing = exp(-(dStack * dStack));
        float dClamp = (r - (R_HUB - 0.004)) / 0.004;
        float clampBoundary = exp(-(dClamp * dClamp));
        float frostSheen = 0.5 + 0.5 * sin(atan(pt.y, pt.x + 1e-6) * 2.0 + 0.8);
        float3 polyCol = float3(0.18, 0.20, 0.24) * (0.55 + 0.35 * frostSheen)
            + float3(0.55, 0.60, 0.68) * (stackRing * 0.62 + clampBoundary * 0.45 + innerEdge * 0.35)
            + float3(silver * 0.72)
            + rain * 0.20;
        float polyAlpha = clamp(
            (0.46 + stackRing * 0.34 + clampBoundary * 0.28 + innerEdge * 0.25) * uOpacity,
            0.0,
            1.0
        );
        float3 polySrgb = linearToSrgb(acesToneMap(polyCol * 1.08));
        return half4(polySrgb * polyAlpha, polyAlpha);
    }

    // 主盘面数据区（38mm 至 120mm）：微槽 + 径向拉丝 + 1600nm 三阶衍射 + 印画/金属蚀刻
    float grooves = 0.5 + 0.5 * sin(r * 15500.0);
    float brushed = 0.5 + 0.5 * sin(atan(pt.y, pt.x) * 2.0 + 1.0);
    float spinShimmer = 0.5 + 0.5 * sin(atan(pr.y, pr.x) * 6.0);

    float3 metal = uBase * (0.79 + 0.15 * brushed + 0.025 * spinShimmer)
        + float3(silver)
        + rain * 0.44
        + float3(grooves * 0.015);

    float3 printed;
    if (uHasArt > 0.5) {
        half4 artRaw = uArt.eval(samplePos);
        float3 artLin = srgbToLinear(float3(artRaw.rgb));
        printed = artLin * (0.96 + silver * 0.19) + rain * 0.18 + float3(grooves * 0.008);
    } else {
        // 无封面或解码过渡态呈现高级哑光石墨银盘面，杜绝黑洞感
        float3 blankInk = float3(0.11, 0.13, 0.16) * (0.88 + 0.16 * brushed);
        printed = blankInk + float3(silver * 0.45) + rain * 0.24 + float3(grooves * 0.012);
    }

    float3 color = mix(printed, metal, uMetal);

    // 仅进入金属态时门控采样 uEtched，印画态零纹理采样损耗
    if (uMetal > 0.001) {
        half4 label = uEtched.eval(samplePos);
        float labelA = clamp(float(label.a), 0.0, 1.0);
        if (labelA > 0.001) {
            float3 labelStraight = float3(label.rgb) / max(labelA, 0.001);
            float3 labelLin = srgbToLinear(labelStraight);
            color = mix(color, labelLin * 0.35, labelA * uMetal * 0.96);
        }
    }

    // 盘面内圈金属过渡银环与外缘聚碳酸酯倒角反光
    float innerCollar = 1.0 - smoothstep(R_HUB, R_HUB + 0.014, r);
    color = mix(color, float3(0.70, 0.75, 0.80) + rain * 0.22, innerCollar * 0.52);

    float outerEdge = smoothstep(R_DISC - 0.012, R_DISC - 0.002, r);
    color = mix(color, float3(0.69, 0.75, 0.79) + rain * 0.18, outerEdge * 0.90);

    float discAa = 1.0 - smoothstep(R_DISC - 1.6 * px, R_DISC, r);
    float finalAlpha = clamp(discAa * uOpacity, 0.0, 1.0);

    float3 mapped = linearToSrgb(acesToneMap(color * 1.10));
    return half4(mapped * finalAlpha, finalAlpha);
}
`;

let cachedDiscOpticsEffect: SkRuntimeEffect | null | undefined;

/** 懒编译并缓存全局唯一的 1600nm CD 光学 SkSL RuntimeEffect */
export function getDiscOpticsEffect(): SkRuntimeEffect | null {
    if (cachedDiscOpticsEffect !== undefined) {
        return cachedDiscOpticsEffect;
    }
    try {
        cachedDiscOpticsEffect = Skia.RuntimeEffect.Make(DISC_OPTICS_SKSL);
    } catch {
        cachedDiscOpticsEffect = null;
    }
    return cachedDiscOpticsEffect;
}
