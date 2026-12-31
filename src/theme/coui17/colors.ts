/**
 * COUI 17 亮暗主题与唱片材质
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
    archiveCanvas: string;
    archiveHairline: string;
    archiveHairlineStrong: string;
    archiveSpinePaper: string;
    archiveSpineInk: string;
    jewelPlasticEdge: string;
    jewelPlasticGlint: string;
    jewelTray: string;
    jewelSpectrum: readonly [string, string, string, string, string];
}

const jewelSpectrum = Object.freeze([
    '#B1C8FA',
    '#E7BCE8',
    '#FFD8AF',
    '#BBEDBF',
    '#B9DDEF',
] as const);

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
    onBackground: '#000000',
    onBackgroundVariant: 'rgba(0, 0, 0, 0.56)',
    surface: '#F7F7F7',
    onSurface: '#000000',
    surfaceVariant: '#FFFFFF',
    onSurfaceSecondary: 'rgba(0, 0, 0, 0.56)',
    onSurfaceVariantSummary: '#858585',
    onSurfaceVariantActions: '#A2A2A2',
    disabledOnSurface: 'rgba(0, 0, 0, 0.26)',
    surfaceContainer: '#FFFFFF',
    onSurfaceContainer: '#000000',
    onSurfaceContainerVariant: '#858585',
    surfaceContainerHigh: '#F7F7F7',
    onSurfaceContainerHigh: '#A2A2A2',
    surfaceContainerHighest: '#FFFFFF',
    onSurfaceContainerHighest: '#000000',
    outline: '#D5D5D5',
    dividerLine: '#E7E7E7',
    windowDimming: 'rgba(0, 0, 0, 0.20)',
    sliderKeyPoint: '#F2F2F2',
    sliderKeyPointForeground: '#6EB5FF',
    sliderBackground: 'rgba(0, 0, 0, 0.12)',
    bar: '#FFFFFF',
    labelPrimaryVariant: 'rgba(0, 0, 0, 0.72)',
    controls: 'rgba(0, 0, 0, 0.16)',
    labelTertiary: '#A2A2A2',
    pressBackground: 'rgba(0, 0, 0, 0.08)',
    quarternaryNeutral: 'rgba(0, 0, 0, 0.08)',
    containerTheme: '#0080FF',
    focus: 'rgba(0, 128, 255, 0.12)',
    focusOutline: 'rgba(0, 128, 255, 0.40)',
    success: '#4DBD26',
    successContainer: 'rgba(77, 189, 38, 0.13)',
    warning: '#D97706',
    warningContainer: 'rgba(217, 119, 6, 0.13)',
    glassFill: 'rgba(255, 255, 255, 0.82)',
    glassBorder: 'rgba(0, 0, 0, 0.16)',
    cardHairline: 'transparent',
    segmentedContainer: '#EBEBEB',
    segmentedIndicator: '#FFFFFF',
    archiveCanvas: '#FFFFFF',
    archiveHairline: '#E7E7E7',
    archiveHairlineStrong: '#D5D5D5',
    archiveSpinePaper: '#E9E5DC',
    archiveSpineInk: '#474440',
    jewelPlasticEdge: 'rgba(37, 32, 29, 0.32)',
    jewelPlasticGlint: 'rgba(255, 255, 255, 0.92)',
    jewelTray: 'rgba(206, 203, 197, 0.33)',
    jewelSpectrum,
    hoverTint: 'rgba(0, 0, 0, 0.08)',
    pressTint: 'rgba(0, 0, 0, 0.12)',
    causticLight: 'rgba(255, 255, 255, 0.26)',
});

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
    background: '#000000',
    onBackground: '#FFFFFF',
    onBackgroundVariant: 'rgba(255, 255, 255, 0.58)',
    surface: '#000000',
    onSurface: '#FFFFFF',
    surfaceVariant: '#0C0C0C',
    onSurfaceSecondary: 'rgba(255, 255, 255, 0.58)',
    onSurfaceVariantSummary: '#858585',
    onSurfaceVariantActions: '#5A5A5A',
    disabledOnSurface: 'rgba(255, 255, 255, 0.30)',
    surfaceContainer: '#0C0C0C',
    onSurfaceContainer: '#FFFFFF',
    onSurfaceContainerVariant: '#858585',
    surfaceContainerHigh: '#141414',
    onSurfaceContainerHigh: '#5A5A5A',
    surfaceContainerHighest: '#161618',
    onSurfaceContainerHighest: '#FFFFFF',
    outline: '#3A3A3A',
    dividerLine: '#222222',
    windowDimming: 'rgba(0, 0, 0, 0.60)',
    sliderKeyPoint: '#595959',
    sliderKeyPointForeground: '#5DAAFF',
    sliderBackground: 'rgba(255, 255, 255, 0.20)',
    bar: '#0C0C0C',
    labelPrimaryVariant: 'rgba(255, 255, 255, 0.72)',
    controls: 'rgba(255, 255, 255, 0.25)',
    labelTertiary: '#5A5A5A',
    pressBackground: 'rgba(255, 255, 255, 0.15)',
    quarternaryNeutral: 'rgba(255, 255, 255, 0.15)',
    containerTheme: '#1A8CFF',
    focus: 'rgba(26, 140, 255, 0.20)',
    focusOutline: 'rgba(92, 157, 255, 0.40)',
    success: '#6EE747',
    successContainer: 'rgba(110, 231, 71, 0.20)',
    warning: '#FFA033',
    warningContainer: 'rgba(255, 160, 51, 0.20)',
    glassFill: 'rgba(12, 12, 12, 0.80)',
    glassBorder: 'rgba(255, 255, 255, 0.22)',
    cardHairline: 'transparent',
    segmentedContainer: '#161618',
    segmentedIndicator: '#2C2C30',
    archiveCanvas: '#000000',
    archiveHairline: '#222222',
    archiveHairlineStrong: '#3A3A3A',
    archiveSpinePaper: '#D6D0C4',
    archiveSpineInk: '#383533',
    jewelPlasticEdge: 'rgba(234, 241, 250, 0.48)',
    jewelPlasticGlint: 'rgba(255, 255, 255, 0.83)',
    jewelTray: 'rgba(57, 60, 64, 0.36)',
    jewelSpectrum,
    hoverTint: 'rgba(255, 255, 255, 0.15)',
    pressTint: 'rgba(255, 255, 255, 0.20)',
    causticLight: 'rgba(255, 255, 255, 0.26)',
});
