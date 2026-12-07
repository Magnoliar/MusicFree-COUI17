/**
 * 原始色阶：语义层取值来源
 * UI 一律禁止直接引用（只认 @/design 的语义颜色）
 */
export const palette = {
    /* 中性阶：两端保持纯白与纯黑供 alpha 运算，亮色 #fafafa 保底兼容上游对比度基线，COUI 17 表面色由 src/theme/coui17 精控 */
    neutral0: '#ffffff',
    neutral50: '#fafafa',
    neutral100: '#f0f1f2',
    neutral150: '#e6e6e6',
    neutral200: '#e0e0e0',
    neutral300: '#c4c4c4',
    neutral400: '#aaaaaa',
    neutral500: '#888888',
    neutral600: '#666666',
    neutral700: '#444444',
    neutral750: '#1a1a1a',
    neutral800: '#262626',
    neutral850: '#1a1a1a',
    neutral900: '#141414',
    neutral950: '#000000',
    neutral1000: '#000000',

    /* ColorOS 17 主题蓝阶：亮色 #0080FF，暗色 #1A8CFF，沉浸高对比辅阶 #3D99FF */
    brandOrange400: '#3d99ff',
    brandOrange500: '#0080ff',
    brandOrange550: '#1a8cff',
    brandOrange600: '#0066cc',

    red: '#db382c',
    redBright: '#ff6c61',
    green: '#1ea85a',
    greenBright: '#34c774',
    amber: '#d97706',
    amberBright: '#ffa033',
    blue: '#0080ff',
    blueBright: '#1a8cff',

    /** 沉浸式正在播放页的遮罩基色（onCover 恒定深色） */
    coverVeilDark: '#0a0e17',
} as const;
