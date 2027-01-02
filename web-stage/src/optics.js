import * as THREE from 'three';

/**
 * 构建当前主题专属的轻量化 PMREM 棚拍环境贴图。
 * 深色模式保留冷黑高反差柔光条；浅色模式切换暖瓷白柔光棚，彻底消除透明亚克力盒发灰发脏的问题。
 */
function studio(renderer, isLight = false) {
    const envScene = new THREE.Scene();
    envScene.background = new THREE.Color(isLight ? '#ECEAE3' : '#080A0E');

    const lamps = isLight
        ? [
              [-3.2, 3.4, 4.2, 2.2, 7.5, 4.2, '#FFFFFF'],
              [4.2, 1.4, 2.5, 1.4, 6.2, 3.2, '#F4F7FF'],
              [0, -4.0, 3.2, 6.5, 0.9, 2.6, '#FAF9F4'],
          ]
        : [
              [-3.0, 3.0, 4.0, 1.3, 7.0, 16.0, '#FFFFFF'],
              [4.0, 1.0, 2.0, 0.65, 6.0, 11.0, '#E1EAFF'],
              [0.0, -4.0, 3.0, 6.0, 0.45, 8.5, '#FFFFFF'],
          ];

    for (let i = 0; i < lamps.length; i += 1) {
        const [x, y, z, w, h, intensity, hex] = lamps[i];
        const lamp = new THREE.Mesh(
            new THREE.PlaneGeometry(w, h),
            new THREE.MeshBasicMaterial({
                color: new THREE.Color(hex).multiplyScalar(intensity),
                side: THREE.DoubleSide,
            }),
        );
        lamp.position.set(x, y, z);
        lamp.lookAt(0, 0, 0);
        envScene.add(lamp);
    }

    const pmrem = new THREE.PMREMGenerator(renderer);
    const target = pmrem.fromScene(envScene, 0.035, 0.1, 30);
    envScene.traverse(obj => {
        obj.geometry?.dispose();
        obj.material?.dispose();
    });
    pmrem.dispose();
    return target;
}

const vertex = `
varying vec2 vUv;
varying vec3 vPosition;
varying vec3 vNormal;
varying vec3 vRadial;
void main() {
  vUv = uv;
  vec4 world = modelMatrix * vec4(position, 1.0);
  vPosition = world.xyz;
  vNormal = normalize(mat3(modelMatrix) * normal);
  vec2 uvOff = uv - 0.5;
  vec2 safeUvOff = length(uvOff) < 1e-5 ? vec2(1.0, 0.0) : uvOff;
  vRadial = normalize(mat3(modelMatrix) * vec3(safeUvOff, 0.0));
  gl_Position = projectionMatrix * viewMatrix * world;
}
`;

// 浏览态专属轻量化三灯三阶 1600nm 光栅衍射着色器：彻底剔除未使用的 uEtched 采样，杜绝负数 pow 触发 Mali GPU NaN，支持 uLight 浅色瓷白补偿与 uPlaying 微光提示
const fragment = `
precision highp float;
uniform sampler2D uArt;
uniform float uLight;
uniform float uPlaying;
varying vec2 vUv;
varying vec3 vPosition;
varying vec3 vNormal;
varying vec3 vRadial;

vec3 spectrum(float wavelength) {
  float dr = (wavelength - 615.0) / 49.0;
  float dg = (wavelength - 540.0) / 39.0;
  float db = (wavelength - 451.0) / 32.0;
  return vec3(
    exp(-(dr * dr)),
    exp(-(dg * dg)),
    exp(-(db * db))
  );
}

void main() {
  vec2 p = vUv - 0.5;
  float r = length(p);
  vec3 N = normalize(vNormal);
  if (!gl_FrontFacing) N = -N;
  vec3 V = normalize(cameraPosition - vPosition);
  vec3 radial = normalize(vRadial + vec3(1e-6));

  vec3 rain = vec3(0.0);
  float silver = 0.0;
  for (int i = 0; i < 3; i++) {
    vec3 lamp = i == 0
      ? vec3(-4.0, 5.0, 7.0)
      : (i == 1 ? vec3(5.0, 2.0, 6.0) : vec3(-2.0, -5.0, 4.0));
    vec3 L = normalize(lamp - vPosition);
    vec3 directions = L + V;
    float pathDifferenceNm = 1600.0 * abs(dot(directions, radial));
    for (int order = 1; order <= 3; order++) {
      float wavelength = pathDifferenceNm / float(order);
      rain += spectrum(wavelength) * (0.62 / float(order));
    }
    vec3 H = normalize(L + V);
    silver += pow(max(1e-5, dot(N, H)), 38.0) * 0.28;
  }

  vec4 art = texture2D(uArt, vUv);
  float diffScale = mix(0.20, 0.14, uLight) + uPlaying * 0.08;
  float specScale = mix(0.18, 0.12, uLight);
  vec3 printed = art.rgb * (mix(0.96, 1.03, uLight) + silver * specScale) + rain * diffScale;

  // 外缘聚碳酸酯折光边，浅色模式保持透亮瓷白质感，正在播放曲目叠加克制高亮边
  float edge = smoothstep(0.491, 0.498, r);
  vec3 rimTint = mix(vec3(0.68, 0.75, 0.80), vec3(0.88, 0.90, 0.92), uLight);
  vec3 playTint = mix(vec3(0.85, 0.93, 0.61), vec3(0.26, 0.36, 0.25), uLight);
  vec3 finalEdge = mix(rimTint, playTint, uPlaying * 0.65) + rain * 0.15;
  vec3 color = mix(printed, finalEdge, edge * 0.92);

  gl_FragColor = vec4(color, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}
`;

/** 创建焦点及近邻唱片使用的全光学三灯衍射材质 */
function discMaterial(coverTexture, isLight = false) {
    return new THREE.ShaderMaterial({
        vertexShader: vertex,
        fragmentShader: fragment,
        uniforms: {
            uArt: { value: coverTexture },
            uLight: { value: isLight ? 1.0 : 0.0 },
            uPlaying: { value: 0.0 },
        },
        side: THREE.DoubleSide,
    });
}

/** 统一管理舞台四灯布光与 PMREM 棚拍环境，明暗主题一键无损切换 */
function createStageLighting(scene, renderer, darkBg, lightBg) {
    const ambientLight = new THREE.AmbientLight('#E2E8EE', 0.65);
    const keyLight = new THREE.DirectionalLight('#FFFFFF', 1.1);
    keyLight.position.set(-4, 6, 9);
    const fillLight = new THREE.DirectionalLight('#C6D9FC', 0.45);
    fillLight.position.set(5, 1, 6);
    const lowerLight = new THREE.DirectionalLight('#FFFFFF', 0.35);
    lowerLight.position.set(-2, -5, 4);
    scene.add(ambientLight, keyLight, fillLight, lowerLight);

    let envTarget = null;
    function rebuildEnv(isLight) {
        const prev = envTarget;
        envTarget = studio(renderer, isLight);
        scene.environment = envTarget.texture;
        scene.environmentIntensity = isLight ? 0.85 : 1.0;
        if (prev) prev.dispose();
    }

    function applyTheme(isDark) {
        const isLight = !isDark;
        scene.background.set(isDark ? darkBg : lightBg);
        rebuildEnv(isLight);
        ambientLight.color.set(isLight ? '#FFFFFF' : '#E2E8EE');
        ambientLight.intensity = isLight ? 1.02 : 0.65;
        keyLight.intensity = isLight ? 0.85 : 1.1;
        fillLight.color.set(isLight ? '#EAF0FA' : '#C6D9FC');
        fillLight.intensity = isLight ? 0.4 : 0.45;
        lowerLight.intensity = isLight ? 0.3 : 0.35;
        renderer.toneMappingExposure = isLight ? 1.04 : 0.98;
    }

    applyTheme(true);
    return { applyTheme, rebuildEnv };
}

export { studio, discMaterial, createStageLighting };
