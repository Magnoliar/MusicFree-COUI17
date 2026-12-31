/**
 * ColorOS 17 字体排印阶梯
 * 1:1 对齐 Costben/coui17 上游源码 TextStyles.kt 字号、字重与行高倍率
 */
import { Platform, type TextStyle } from 'react-native';

export interface CouiTextStyleSpec {
    readonly fontSize: number;
    readonly fontWeight: TextStyle['fontWeight'];
    readonly lineHeight: number;
    readonly letterSpacing?: number;
    readonly fontFamily?: string;
    readonly fontVariant?: TextStyle['fontVariant'];
}

export interface CouiTypography {
    readonly editorialHero: CouiTextStyleSpec;
    readonly editorialTrack: CouiTextStyleSpec;
    readonly editorialIndex: CouiTextStyleSpec;
    readonly editorialMeta: CouiTextStyleSpec;
    readonly title1: CouiTextStyleSpec;
    readonly title2: CouiTextStyleSpec;
    readonly title3: CouiTextStyleSpec;
    readonly title4: CouiTextStyleSpec;
    readonly main: CouiTextStyleSpec;
    readonly paragraph: CouiTextStyleSpec;
    readonly headline1: CouiTextStyleSpec;
    readonly headline2: CouiTextStyleSpec;
    readonly body1: CouiTextStyleSpec;
    readonly body2: CouiTextStyleSpec;
    readonly button: CouiTextStyleSpec;
    readonly subtitle: CouiTextStyleSpec;
    readonly footnote1: CouiTextStyleSpec;
    readonly footnote2: CouiTextStyleSpec;
    readonly navLabel: CouiTextStyleSpec;
}

const mono: CouiTextStyleSpec = {
    fontFamily: Platform.OS === 'ios' ? 'Menlo' : 'monospace',
    fontVariant: ['tabular-nums'],
    fontSize: 12,
    lineHeight: 16,
    fontWeight: '400',
};

export const couiTypography: CouiTypography = Object.freeze({
    editorialHero: Object.freeze({
        fontSize: 32,
        lineHeight: 37,
        fontWeight: '700',
        letterSpacing: -1.2,
    }),
    editorialTrack: Object.freeze({
        fontSize: 20,
        lineHeight: 25,
        fontWeight: '600',
        letterSpacing: -0.6,
    }),
    editorialIndex: Object.freeze({ ...mono, fontSize: 11, lineHeight: 14 }),
    editorialMeta: Object.freeze(mono),
    title1: Object.freeze({
        fontSize: 32,
        fontWeight: '600',
        lineHeight: 39,
        letterSpacing: -0.4,
    }),
    title2: Object.freeze({
        fontSize: 24,
        fontWeight: '600',
        lineHeight: 29,
        letterSpacing: -0.2,
    }),
    title3: Object.freeze({
        fontSize: 20,
        fontWeight: '500',
        lineHeight: 24,
    }),
    title4: Object.freeze({
        fontSize: 18,
        fontWeight: '500',
        lineHeight: 22,
    }),
    main: Object.freeze({
        fontSize: 17,
        fontWeight: '400',
        lineHeight: 20,
    }),
    paragraph: Object.freeze({
        fontSize: 17,
        fontWeight: '400',
        lineHeight: 20,
    }),
    headline1: Object.freeze({
        fontSize: 16,
        fontWeight: '500',
        lineHeight: 19,
    }),
    headline2: Object.freeze({
        fontSize: 16,
        fontWeight: '500',
        lineHeight: 19,
    }),
    body1: Object.freeze({
        fontSize: 16,
        fontWeight: '400',
        lineHeight: 19,
    }),
    body2: Object.freeze({
        fontSize: 14,
        fontWeight: '400',
        lineHeight: 17,
    }),
    button: Object.freeze({
        fontSize: 16,
        fontWeight: '500',
        lineHeight: 20,
    }),
    subtitle: Object.freeze({
        fontSize: 14,
        fontWeight: '700',
        lineHeight: 17,
    }),
    footnote1: Object.freeze({
        fontSize: 13,
        fontWeight: '400',
        lineHeight: 16,
    }),
    footnote2: Object.freeze({
        fontSize: 12,
        fontWeight: '400',
        lineHeight: 14,
    }),
    navLabel: Object.freeze({
        fontSize: 10,
        fontWeight: '500',
        lineHeight: 14,
    }),
});
