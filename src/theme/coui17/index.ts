/**
 * ColorOS 17 设计体系 React Native 完整移植层
 */
export {
    couiDarkColors,
    couiLightColors,
    type CouiColors,
    type CouiColorSchemeMode,
} from './colors';
export * from './components';
export {
    CouiProvider,
    useCouiColors,
    useCouiIsDark,
    useCouiTheme,
    type CouiThemeContextValue,
} from './CouiProvider';
export { couiDimens, type CouiDimens } from './dimens';
export {
    COUI_COVER_SPRING,
    COUI_PRESS_SPRING,
    COUI_RELEASE_SPRING,
    COUI_SEGMENT_SPRING,
    COUI_SHEET_SPRING,
    COUI_SLIDER_SPRING,
    COUI_SWITCH_SPRING,
    DISC_WAVE_SNAP_SPRING,
    DISC_CASE_HINGE_SPRING,
    DISC_TILT_RETURN_SPRING,
    DISC_MODE_MORPH_SPRING,
    DISC_EASE_OUT_EXPO,
    computeCouiPressScale,
    folmeToReanimatedSpring,
} from './motion';
export {
    couiTypography,
    type CouiTextStyleSpec,
    type CouiTypography,
} from './typography';
