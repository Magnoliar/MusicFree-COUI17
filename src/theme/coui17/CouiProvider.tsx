/**
 * ColorOS 17 主题上下文 Provider
 * 与 MusicFree 现有 colorSchemeAtom / colorsAtom / appearance.accentColor 响应式全站联动
 */
import { useAtomValue } from 'jotai';
import {
    createContext,
    useContext,
    useEffect,
    useMemo,
    useState,
    type ReactNode,
} from 'react';
import { useColorScheme } from 'react-native';

import { useConfig } from '@/core/config';
import {
    colorSchemeAtom,
    colorsAtom,
    setCustomAccent,
} from '@/design/colorScheme';
import { colord } from '@/utils/color';

import {
    couiDarkColors,
    couiLightColors,
    type CouiColorSchemeMode,
    type CouiColors,
} from './colors';
import { couiDimens, type CouiDimens } from './dimens';
import { couiTypography, type CouiTypography } from './typography';

export interface CouiThemeContextValue {
    /** 用户选择的主题模式 */
    mode: CouiColorSchemeMode;
    /** 当前实际生效的浅深方向 */
    resolvedScheme: 'light' | 'dark';
    isDark: boolean;
    colors: CouiColors;
    typography: CouiTypography;
    dimens: CouiDimens;
    setMode: (mode: CouiColorSchemeMode) => void;
}

const defaultValue: CouiThemeContextValue = {
    mode: 'system',
    resolvedScheme: 'light',
    isDark: false,
    colors: couiLightColors,
    typography: couiTypography,
    dimens: couiDimens,
    setMode: () => undefined,
};

const CouiThemeContext = createContext<CouiThemeContextValue>(defaultValue);

interface CouiProviderProps {
    initialMode?: CouiColorSchemeMode;
    children: ReactNode;
}

function buildCouiColors(
    isDark: boolean,
    primaryHex: string,
    onPrimaryHex: string,
): CouiColors {
    const base = isDark ? couiDarkColors : couiLightColors;
    if (primaryHex.toLowerCase() === base.primary.toLowerCase()) {
        return base;
    }
    const p = colord(primaryHex);
    const soft15 = p.alpha(isDark ? 0.25 : 0.15).toRgbString();
    const soft12 = p.alpha(isDark ? 0.2 : 0.12).toRgbString();
    const soft30 = p.alpha(0.3).toRgbString();
    const soft40 = p.alpha(0.4).toRgbString();
    return {
        ...base,
        primary: primaryHex,
        onPrimary: onPrimaryHex,
        primaryVariant: primaryHex,
        primaryContainer: primaryHex,
        onPrimaryContainer: onPrimaryHex,
        containerTheme: primaryHex,
        disabledPrimary: soft30,
        disabledPrimaryButton: soft30,
        disabledPrimarySlider: soft30,
        tertiaryContainer: soft15,
        tertiaryContainerVariant: soft15,
        onTertiaryContainer: isDark ? p.lighten(0.22).toHex() : primaryHex,
        focus: soft12,
        focusOutline: soft40,
        sliderKeyPointForeground: p.lighten(0.18).toHex(),
    };
}

/** 挂载于应用根部，自动跟随 MusicFree 内置主题切换与自定义强调色 */
export function CouiProvider({
    initialMode = 'system',
    children,
}: CouiProviderProps) {
    const [mode, setMode] = useState<CouiColorSchemeMode>(initialMode);
    const appScheme = useAtomValue(colorSchemeAtom);
    const appColors = useAtomValue(colorsAtom);
    const systemScheme = useColorScheme();
    const configuredAccent = useConfig('appearance.accentColor');

    useEffect(() => {
        setCustomAccent(configuredAccent);
    }, [configuredAccent]);

    const resolvedScheme: 'light' | 'dark' =
        mode === 'light'
            ? 'light'
            : mode === 'dark'
            ? 'dark'
            : appScheme ?? (systemScheme === 'dark' ? 'dark' : 'light');

    const value = useMemo<CouiThemeContextValue>(() => {
        const isDark = resolvedScheme === 'dark';
        return {
            mode,
            resolvedScheme,
            isDark,
            colors: buildCouiColors(
                isDark,
                appColors.primary,
                appColors.onPrimary,
            ),
            typography: couiTypography,
            dimens: couiDimens,
            setMode,
        };
    }, [appColors.onPrimary, appColors.primary, mode, resolvedScheme]);

    return (
        <CouiThemeContext.Provider value={value}>
            {children}
        </CouiThemeContext.Provider>
    );
}

/** 读取完整 COUI 17 主题对象 */
export function useCouiTheme(): CouiThemeContextValue {
    return useContext(CouiThemeContext);
}

/** 快捷读取当前 COUI 17 色槽 */
export function useCouiColors(): CouiColors {
    return useContext(CouiThemeContext).colors;
}

/** 快捷读取当前是否为暗色主题 */
export function useCouiIsDark(): boolean {
    return useContext(CouiThemeContext).isDark;
}
