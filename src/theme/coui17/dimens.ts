/**
 * ColorOS 17 尺寸、圆角、超椭圆与模糊半径常量
 * 1:1 对齐 Costben/coui17 上游 Dimens.kt、Card.kt、Switch.kt、SquirclePath.kt、BlurDefaults.kt 与 Coui17Dimens.kt
 */

export const couiDimens = Object.freeze({
    /** 页面内容水平边距 */
    pageHorizontalPadding: 16,
    /** 分组头垂直间距与文字缩进 */
    sectionTopGap: 20,
    sectionBottomGap: 8,
    sectionTitleIndent: 16,
    /** 顶栏展开与折叠高度 */
    topBarExpandedHeight: 110,
    topBarCollapsedHeight: 52,
    topBarLargeTitleMarginTop: 54,
    topBarActionButtonSize: 40,
    /** 搜索胶囊几何 */
    searchPillHeight: 40,
    searchPillRadius: 20,
    /** 卡片超椭圆圆角与曲率参数 */
    cardCornerRadius: 17,
    cardGroupCornerRadius: 24,
    sheetCornerRadius: 28,
    coverHeroCornerRadius: 24,
    coverMediumCornerRadius: 14,
    coverSmallCornerRadius: 10,
    /** 超椭圆曲线指数与三次贝塞尔控制点比例 */
    squircleExtension: 1.0,
    squircleWeightNormal: 2.5,
    squircleWeightLarge: 3.0,
    squircleControlNormal: 0.6877,
    squircleControlLarge: 0.7832,
    /** 按钮三档几何 */
    buttonRegularHeight: 44,
    buttonRegularRadius: 22,
    buttonSmallHeight: 32,
    buttonSmallRadius: 16,
    buttonTinyHeight: 20,
    buttonTinyRadius: 10,
    /** 芯片与输入框几何 */
    chipHeight: 32,
    chipRadius: 16,
    textFieldMinHeight: 48,
    textFieldRadius: 12,
    /** 开关几何 */
    switchTrackWidth: 44,
    switchTrackHeight: 24,
    switchThumbSize: 18,
    switchThumbInset: 3,
    switchThumbTravel: 20,
    /** 分段胶囊几何 */
    segmentedHeight: 40,
    segmentedSmallHeight: 32,
    segmentedPadding: 4,
    /** 底部悬浮毛玻璃胶囊导航栏几何 */
    floatingNavHeight: 56,
    floatingNavRadius: 28,
    floatingNavItemHeight: 48,
    floatingNavItemMaxWidth: 76,
    floatingNavIconSize: 22,
    floatingNavBottomGap: 10,
    /** 迷你悬浮播放胶囊几何 */
    miniPlayerHeight: 58,
    miniPlayerRadius: 29,
    miniPlayerCoverSize: 40,
    /** 滑块几何 */
    sliderTrackRestHeight: 4,
    sliderTrackActiveHeight: 8,
    sliderThumbRestRadius: 6,
    sliderThumbActiveRadius: 8,
    /** 玻璃模糊参数 */
    blurRadius: 20,
    floatingBarBlurPx: 25,
    segmentedBlurPx: 25,
    /** 列表行与细分隔线 */
    listRowMinHeight: 56,
    dividerHairline: 0.5,
    discCaseRatio: 714 / 628,
    discCaseDepthFraction: 14.2 / 142,
    discSpineFraction: 78 / 714,
    discCaseWidth: 196,
    discStageWidth: 380,
    discStageFooter: 68,
    discScalePitch: 54,
    discScaleHeight: 40,
    discDotPitch: 3,
    discDotRadius: 0.92,
    discWaveformHeight: 44,
});

export type CouiDimens = typeof couiDimens;
