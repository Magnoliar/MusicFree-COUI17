import type { SkRuntimeEffect } from '@shopify/react-native-skia';

type SkiaModule = typeof import('@shopify/react-native-skia');
interface DiscOptics {
    skia: SkiaModule;
    disc: SkRuntimeEffect;
    plastic: SkRuntimeEffect;
}

const diffraction = `
uniform float2 resolution;
uniform float2 tilt;
uniform float rotation;
uniform float intensity;

// 可见波段的三通道响应，宽度包含条形灯的角扩散。
float3 spectrum(float nm) {
    float3 d = (nm - float3(628., 537., 451.)) / float3(91., 74., 66.);
    return max(float3(0.), 1. - d*d);
}

float3 strip(float2 directions, float2 acrossTrack, float width) {
    float pathDifferenceNm = 1600.0 * abs(dot(directions, acrossTrack));
    float3 bands = spectrum(pathDifferenceNm)
        + 0.48 * spectrum(pathDifferenceNm * 0.5)
        + 0.21 * spectrum(pathDifferenceNm / 3.);
    float tangent = dot(directions, float2(-acrossTrack.y, acrossTrack.x));
    return bands / (1. + width * tangent * tangent);
}

half4 main(float2 xy) {
    float2 p = 2. * xy / resolution - 1.;
    float r = length(p);
    if (r > 1. || r < 0.253) return half4(0.);
    float2 acrossTrack = p / r;
    float2 eye = tilt * 0.24 - p * 0.055;
    float2 eccentric = float2(cos(rotation), sin(rotation));
    eye += eccentric * 0.022;
    float3 light = strip(float2(0.42, -0.14) + eye, acrossTrack, 5.)
        + 0.72 * strip(float2(-0.52, -0.47) + eye, acrossTrack, 3.)
        + 0.54 * strip(float2(-0.23, 0.94) + eye, acrossTrack, 4.);
    float rings = sin(6.283185 * (r * min(130., resolution.x * 0.36)
        + 0.35 * dot(acrossTrack, eccentric)));
    float peak = max(max(light.r, light.g), light.b);
    float a = intensity * (0.055 + 0.024 * rings + 0.52 * min(1., peak));
    float3 color = mix(float3(0.92), light / max(0.001, peak), 0.75);
    return half4(color * a, a);
}`;

const plasticReflection = `
uniform float2 resolution;
uniform float2 tilt;
uniform float dark;
uniform float intensity;

float grain(float2 cell) {
    float3 p = fract(cell.xyx * float3(.1031, .1030, .0973));
    p += dot(p, p.yzx + 31.32);
    return fract((p.x + p.y) * p.z);
}

half4 main(float2 xy) {
    float2 uv = xy / resolution;
    float2 rim = min(xy, resolution - xy);
    float edge = min(rim.x, rim.y);
    float lip = 1. - smoothstep(.15, .83, abs(edge - .7));
    lip += .62 * (1. - smoothstep(.12, .68, abs(edge - 2.6)));
    float beam = uv.x + uv.y * (.51 + .19 * tilt.y) - .68 + .53 * tilt.x + .31 * tilt.y;
    float shine = .13 / (1. + 53. * beam * beam)
        + .06 / (1. + 920. * (beam - .26) * (beam - .26));

    float2 grid = xy * .088;
    float rand = grain(floor(grid));
    float2 local = fract(grid) - .5;
    float2 axis = normalize(float2(rand - .5, fract(rand * 23.) - .5) + .0001);
    float cut = abs(dot(local, axis));
    float scratch = (1. - smoothstep(.002, .032, cut))
        * (1. - smoothstep(.06, .39, length(local))) * step(.73, rand);
    float a = intensity * (.014 + shine + .46 * lip + .16 * scratch);
    float3 tint = mix(float3(.38, .36, .32), float3(.94, .97, 1.), dark);
    tint = mix(tint, float3(1.), smoothstep(.045, .14, shine));
    return half4(tint * a, a);
}`;

let cached: DiscOptics | null | undefined;

function getDiscOptics(): DiscOptics | null {
    if (cached !== undefined) return cached;
    // 缺少 JSI 的环境可能在加载 Skia 模块时就抛错。
    try {
        const skia: SkiaModule = require('@shopify/react-native-skia');
        const { Skia } = skia;
        if (!Skia?.RuntimeEffect?.Make) {
            cached = null;
            return null;
        }
        const disc = Skia.RuntimeEffect.Make(diffraction);
        const plastic = Skia.RuntimeEffect.Make(plasticReflection);
        cached = disc && plastic ? { skia, disc, plastic } : null;
    } catch {
        cached = null;
    }
    return cached;
}

export { getDiscOptics };
export type { DiscOptics };
