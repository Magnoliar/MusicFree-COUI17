/**
 * ColorOS 17 亮暗双套色槽定义
 * 1:1 对齐 Costben/coui17 上游源码 Colors.kt 中 lightColorScheme 与 darkColorScheme 数值
 */

export type CouiColorSchemeMode = 'light' | 'dark' | 'system';

export interface CouiColors {
    primary: string;
    onPrimary: string;
    primaryVariant: string;
    onPrimaryVariant: string;
    error: string;
    onError: string;
    errorContainer: string;
    onErrorContainer: string;
    disabledPrimary: string;
    disabledOnPrimary: string;
    disabledPrimaryButton: string;
    disabledOnPrimaryButton: string;
    disabledPrimarySlider: string;
    primaryContainer: string;
    onPrimaryContainer: string;
    secondary: string;
    onSecondary: string;
    secondaryVariant: string;
    onSecondaryVariant: string;
    disabledSecondary: string;
    disabledOnSecondary: string;
    disabledSecondaryVariant: string;
    disabledOnSecondaryVariant: string;
    secondaryContainer: string;
    onSecondaryContainer: string;
    secondaryContainerVariant: string;
    onSecondaryContainerVariant: string;
    tertiaryContainer: string;
    onTertiaryContainer: string;
    tertiaryContainerVariant: string;
    background: string;
    onBackground: string;
    onBackgroundVariant: string;
    surface: string;
    onSurface: string;
    surfaceVariant: string;
    onSurfaceSecondary: string;
    onSurfaceVariantSummary: string;
    onSurfaceVariantActions: string;
    disabledOnSurface: string;
    surfaceContainer: string;
    onSurfaceContainer: string;
    onSurfaceContainerVariant: string;
    surfaceContainerHigh: string;
    onSurfaceContainerHigh: string;
    surfaceContainerHighest: string;
    onSurfaceContainerHighest: string;
    outline: string;
    dividerLine: string;
    windowDimming: string;
    sliderKeyPoint: string;
    sliderKeyPointForeground: string;
    sliderBackground: string;
    bar: string;
    labelPrimaryVariant: string;
    controls: string;
    labelTertiary: string;
    pressBackground: string;
    quarternaryNeutral: string;
    containerTheme: string;
    focus: string;
    focusOutline: string;
    /** 音乐场景克制语义扩展色槽 */
    success: string;
    successContainer: string;
    warning: string;
    warningContainer: string;
    /** 底部悬浮胶囊与分段控件材质层色槽 */
    glassFill: string;
    glassBorder: string;
    cardHairline: string;
    segmentedContainer: string;
    segmentedIndicator: string;
    hoverTint: string;
    pressTint: string;
    causticLight: string;
}

/** COUI 17 亮色主题：浅灰页面底 #F0F1F2，纯白卡片 #FFFFFF，主题蓝 #0080FF */
export const couiLightColors: CouiColors = Object.freeze({
    primary: '#0080FF',
    onPrimary: '#FFFFFF',
    primaryVariant: '#0080FF',
    onPrimaryVariant: '#AECDFF',
    error: '#DB382C',
    onError: '#FFFFFF',
    errorContainer: 'rgba(235, 59, 47, 0.15)',
    onErrorContainer: '#DB382C',
    disabledPrimary: 'rgba(0, 128, 255, 0.30)',
    disabledOnPrimary: '#FFFFFF',
    disabledPrimaryButton: 'rgba(0, 128, 255, 0.30)',
    disabledOnPrimaryButton: 'rgba(255, 255, 255, 0.54)',
    disabledPrimarySlider: 'rgba(0, 128, 255, 0.30)',
    primaryContainer: '#0080FF',
    onPrimaryContainer: '#FFFFFF',
    secondary: '#E5E5E5',
    onSecondary: '#FFFFFF',
    secondaryVariant: 'rgba(0, 0, 0, 0.08)',
    onSecondaryVariant: 'rgba(0, 0, 0, 0.90)',
    disabledSecondary: '#F2F2F2',
    disabledOnSecondary: 'rgba(0, 0, 0, 0.26)',
    disabledSecondaryVariant: 'rgba(0, 0, 0, 0.08)',
    disabledOnSecondaryVariant: 'rgba(0, 0, 0, 0.26)',
    secondaryContainer: 'rgba(0, 0, 0, 0.08)',
    onSecondaryContainer: 'rgba(0, 0, 0, 0.40)',
    secondaryContainerVariant: 'rgba(0, 0, 0, 0.08)',
    onSecondaryContainerVariant: 'rgba(0, 0, 0, 0.40)',
    tertiaryContainer: 'rgba(0, 128, 255, 0.15)',
    onTertiaryContainer: '#0080FF',
    tertiaryContainerVariant: 'rgba(0, 128, 255, 0.15)',
    background: '#FFFFFF',
    onBackground: 'rgba(0, 0, 0, 0.90)',
    onBackgroundVariant: 'rgba(0, 0, 0, 0.54)',
    surface: '#F0F1F2',
    onSurface: 'rgba(0, 0, 0, 0.90)',
    surfaceVariant: '#FFFFFF',
    onSurfaceSecondary: 'rgba(0, 0, 0, 0.54)',
    onSurfaceVariantSummary: 'rgba(0, 0, 0, 0.40)',
    onSurfaceVariantActions: 'rgba(0, 0, 0, 0.26)',
    disabledOnSurface: 'rgba(0, 0, 0, 0.26)',
    surfaceContainer: '#FFFFFF',
    onSurfaceContainer: 'rgba(0, 0, 0, 0.90)',
    onSurfaceContainerVariant: 'rgba(0, 0, 0, 0.40)',
    surfaceContainerHigh: '#E6E6E6',
    onSurfaceContainerHigh: 'rgba(0, 0, 0, 0.26)',
    surfaceContainerHighest: '#FFFFFF',
    onSurfaceContainerHighest: 'rgba(0, 0, 0, 0.90)',
    outline: 'rgba(0, 0, 0, 0.15)',
    dividerLine: 'rgba(0, 0, 0, 0.09)',
    windowDimming: 'rgba(0, 0, 0, 0.20)',
    sliderKeyPoint: '#F2F2F2',
    sliderKeyPointForeground: '#6EB5FF',
    sliderBackground: 'rgba(0, 0, 0, 0.12)',
    bar: '#FAFAFA',
    labelPrimaryVariant: 'rgba(0, 0, 0, 0.72)',
    controls: 'rgba(0, 0, 0, 0.16)',
    labelTertiary: 'rgba(0, 0, 0, 0.26)',
    pressBackground: 'rgba(0, 0, 0, 0.08)',
    quarternaryNeutral: 'rgba(0, 0, 0, 0.08)',
    containerTheme: '#0080FF',
    focus: 'rgba(0, 128, 255, 0.12)',
    focusOutline: 'rgba(0, 128, 255, 0.40)',
    success: '#1EA85A',
    successContainer: 'rgba(30, 168, 90, 0.13)',
    warning: '#D97706',
    warningContainer: 'rgba(217, 119, 6, 0.13)',
    glassFill: 'rgba(250, 250, 250, 0.82)',
    glassBorder: 'rgba(255, 255, 255, 0.86)',
    cardHairline: 'transparent',
    segmentedContainer: 'rgba(0, 0, 0, 0.06)',
    segmentedIndicator: 'rgba(255, 255, 255, 0.92)',
    hoverTint: 'rgba(0, 0, 0, 0.08)',
    pressTint: 'rgba(0, 0, 0, 0.12)',
    causticLight: 'rgba(255, 255, 255, 0.26)',
});

/** COUI 17 暗色主题：纯黑页面底 #000000，半透白卡片 10% 白，主题蓝 #1A8CFF */
export const couiDarkColors: CouiColors = Object.freeze({
    primary: '#1A8CFF',
    onPrimary: '#FFFFFF',
    primaryVariant: '#1A8CFF',
    onPrimaryVariant: '#99C7F1',
    error: '#FF6C61',
    onError: '#FFFFFF',
    errorContainer: 'rgba(235, 73, 61, 0.25)',
    onErrorContainer: '#FF6C61',
    disabledPrimary: 'rgba(26, 140, 255, 0.30)',
    disabledOnPrimary: '#404040',
    disabledPrimaryButton: 'rgba(26, 140, 255, 0.30)',
    disabledOnPrimaryButton: 'rgba(255, 255, 255, 0.16)',
    disabledPrimarySlider: 'rgba(26, 140, 255, 0.30)',
    primaryContainer: '#5C9DFF',
    onPrimaryContainer: '#FFFFFF',
    secondary: '#757575',
    onSecondary: '#FFFFFF',
    secondaryVariant: 'rgba(255, 255, 255, 0.10)',
    onSecondaryVariant: 'rgba(255, 255, 255, 0.90)',
    disabledSecondary: 'rgba(117, 117, 117, 0.30)',
    disabledOnSecondary: 'rgba(255, 255, 255, 0.30)',
    disabledSecondaryVariant: 'rgba(255, 255, 255, 0.10)',
    disabledOnSecondaryVariant: 'rgba(255, 255, 255, 0.16)',
    secondaryContainer: 'rgba(255, 255, 255, 0.15)',
    onSecondaryContainer: 'rgba(255, 255, 255, 0.40)',
    secondaryContainerVariant: 'rgba(255, 255, 255, 0.15)',
    onSecondaryContainerVariant: 'rgba(255, 255, 255, 0.40)',
    tertiaryContainer: 'rgba(26, 140, 255, 0.25)',
    onTertiaryContainer: '#5DAAFF',
    tertiaryContainerVariant: 'rgba(26, 140, 255, 0.25)',
    background: '#1E1E1E',
    onBackground: 'rgba(255, 255, 255, 0.90)',
    onBackgroundVariant: 'rgba(255, 255, 255, 0.54)',
    surface: '#000000',
    onSurface: 'rgba(255, 255, 255, 0.90)',
    surfaceVariant: 'rgba(255, 255, 255, 0.10)',
    onSurfaceSecondary: 'rgba(255, 255, 255, 0.54)',
    onSurfaceVariantSummary: 'rgba(255, 255, 255, 0.40)',
    onSurfaceVariantActions: 'rgba(255, 255, 255, 0.30)',
    disabledOnSurface: 'rgba(255, 255, 255, 0.30)',
    surfaceContainer: 'rgba(255, 255, 255, 0.10)',
    onSurfaceContainer: 'rgba(255, 255, 255, 0.90)',
    onSurfaceContainerVariant: 'rgba(255, 255, 255, 0.40)',
    surfaceContainerHigh: 'rgba(255, 255, 255, 0.20)',
    onSurfaceContainerHigh: 'rgba(255, 255, 255, 0.30)',
    surfaceContainerHighest: '#1E1E1E',
    onSurfaceContainerHighest: 'rgba(255, 255, 255, 0.90)',
    outline: 'rgba(255, 255, 255, 0.15)',
    dividerLine: 'rgba(255, 255, 255, 0.14)',
    windowDimming: 'rgba(0, 0, 0, 0.60)',
    sliderKeyPoint: '#595959',
    sliderKeyPointForeground: '#5DAAFF',
    sliderBackground: 'rgba(255, 255, 255, 0.20)',
    bar: '#1E1E1E',
    labelPrimaryVariant: 'rgba(255, 255, 255, 0.72)',
    controls: 'rgba(255, 255, 255, 0.25)',
    labelTertiary: 'rgba(255, 255, 255, 0.30)',
    pressBackground: 'rgba(255, 255, 255, 0.15)',
    quarternaryNeutral: 'rgba(255, 255, 255, 0.15)',
    containerTheme: '#1A8CFF',
    focus: 'rgba(26, 140, 255, 0.20)',
    focusOutline: 'rgba(92, 157, 255, 0.40)',
    success: '#34C774',
    successContainer: 'rgba(52, 199, 116, 0.20)',
    warning: '#FFA033',
    warningContainer: 'rgba(255, 160, 51, 0.20)',
    glassFill: 'rgba(34, 34, 38, 0.80)',
    glassBorder: 'rgba(255, 255, 255, 0.16)',
    cardHairline: 'rgba(255, 255, 255, 0.06)',
    segmentedContainer: 'rgba(255, 255, 255, 0.12)',
    segmentedIndicator: 'rgba(255, 255, 255, 0.22)',
    hoverTint: 'rgba(255, 255, 255, 0.15)',
    pressTint: 'rgba(255, 255, 255, 0.20)',
    causticLight: 'rgba(255, 255, 255, 0.26)',
});
