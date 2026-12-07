/**
 * ColorOS 17 主题上下文 Provider
 * 与 MusicFree 现有 colorSchemeAtom 响应式桥接，同时支持显式覆写亮/暗/跟随系统模式
 */
import { useAtomValue } from 'jotai';
import {
    createContext,
    useContext,
    useMemo,
    useState,
    type ReactNode,
} from 'react';
import { useColorScheme } from 'react-native';

import { colorSchemeAtom } from '@/design/colorScheme';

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

/** 挂载于应用根部，自动跟随 MusicFree 内置主题切换 */
export function CouiProvider({
    initialMode = 'system',
    children,
}: CouiProviderProps) {
    const [mode, setMode] = useState<CouiColorSchemeMode>(initialMode);
    const appScheme = useAtomValue(colorSchemeAtom);
    const systemScheme = useColorScheme();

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
            colors: isDark ? couiDarkColors : couiLightColors,
            typography: couiTypography,
            dimens: couiDimens,
            setMode,
        };
    }, [mode, resolvedScheme]);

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
