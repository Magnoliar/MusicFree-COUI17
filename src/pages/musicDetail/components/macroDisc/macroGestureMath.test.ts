/**
 * 局部放大开盒播放页几何、手势防冲突与状态机回归测试
 * 覆盖：斜滑歌词保护、横向 A/B 切换、24dp 系统侧滑返回保护、顶栏下拉退出隔离、
 * 盘面双击翻金属面、3D 倾角 ±0.30 rad 钳位、默认锚点与会话记忆、返回键层级状态机
 */
import {
    clampTrackTranslateX,
    classifyTrackGestureIntent,
    computeClampedDiscTilt,
    computeMacroCaseLayout,
    DOUBLE_TAP_MAX_DISTANCE_PX,
    DOUBLE_TAP_MAX_INTERVAL_MS,
    EDGE_BACK_GUARD_DP,
    evaluateDiscDoubleTap,
    HEADER_DISMISS_DY,
    isInEdgeBackGuard,
    JEWEL_CASE_ASPECT_RATIO,
    resolveBackAction,
    resolveDefaultAnchor,
    resolveTrackSnapAnchor,
    shouldDismissFromHeaderPull,
    TILT_MAX_RAD,
} from './macroGestureMath';

describe('computeMacroCaseLayout 精确几何（以 412x915dp 为基准）', () => {
    const layout = computeMacroCaseLayout(412, 915);

    it('保持 282:125 实体展开比例且盒高不超过视口 48%', () => {
        expect(layout.caseHeight).toBeLessThanOrEqual(Math.round(915 * 0.48));
        expect(layout.trackWidth / layout.caseHeight).toBeCloseTo(
            JEWEL_CASE_ASPECT_RATIO,
            1,
        );
    });

    it('Anchor A 左盖占约 76% 屏宽，右侧清晰露出书脊与旋转光盘弧面', () => {
        const spineLeftInA = layout.anchorATranslateX + layout.leftLidWidth;
        expect(spineLeftInA / layout.viewportWidth).toBeCloseTo(0.76, 2);

        const rightTrayStartInA = spineLeftInA + layout.spineWidth;
        const peekRatio =
            (layout.viewportWidth - rightTrayStartInA) / layout.viewportWidth;
        expect(peekRatio).toBeGreaterThanOrEqual(0.16);
        expect(peekRatio).toBeLessThanOrEqual(0.22);

        // 光盘左弧明确落入屏幕右侧可视区内
        const discMarginInTray =
            (layout.rightTrayWidth - layout.discDiameter) / 2;
        const discLeftInA = rightTrayStartInA + discMarginInTray;
        expect(discLeftInA).toBeLessThan(layout.viewportWidth - 36);
    });

    it('Anchor B 光盘直径占 80%-86% 屏宽、右侧不裁切，且左侧留有书脊可点回', () => {
        const ratio = layout.discDiameter / layout.viewportWidth;
        expect(ratio).toBeGreaterThanOrEqual(0.8);
        expect(ratio).toBeLessThanOrEqual(0.86);

        const discCenterInTrack =
            layout.leftLidWidth + layout.spineWidth + layout.rightTrayWidth / 2;
        const discCenterInB = layout.anchorBTranslateX + discCenterInTrack;
        const discRightInB = discCenterInB + layout.discDiameter / 2;
        expect(discRightInB).toBeLessThanOrEqual(layout.viewportWidth - 10);

        const spineRightInB =
            layout.anchorBTranslateX + layout.leftLidWidth + layout.spineWidth;
        expect(spineRightInB).toBeGreaterThan(16);
    });

    it('Anchor M 金属聚焦态将光盘水平居中并平滑放大至约 86% 屏宽', () => {
        const discCenterInTrack =
            layout.leftLidWidth + layout.spineWidth + layout.rightTrayWidth / 2;
        const discCenterInM = layout.anchorMTranslateX + discCenterInTrack;
        expect(
            Math.abs(discCenterInM - layout.viewportWidth / 2),
        ).toBeLessThanOrEqual(1);
        const metallicDiameter = layout.discDiameter * layout.metallicScale;
        expect(metallicDiameter / layout.viewportWidth).toBeCloseTo(0.86, 2);
    });
});

describe('防冲突手势分类与 24dp 边缘返回保护', () => {
    const vw = 412;

    it('左右 24dp 边缘保护带内一律返回 edge_guard，绝不抢占系统侧滑返回', () => {
        expect(isInEdgeBackGuard(0, vw)).toBe(true);
        expect(isInEdgeBackGuard(EDGE_BACK_GUARD_DP - 1, vw)).toBe(true);
        expect(isInEdgeBackGuard(vw - EDGE_BACK_GUARD_DP + 1, vw)).toBe(true);
        expect(isInEdgeBackGuard(vw, vw)).toBe(true);
        expect(isInEdgeBackGuard(EDGE_BACK_GUARD_DP, vw)).toBe(false);
        expect(isInEdgeBackGuard(vw - EDGE_BACK_GUARD_DP, vw)).toBe(false);

        expect(classifyTrackGestureIntent(36, 0, 12, vw)).toBe('edge_guard');
        expect(classifyTrackGestureIntent(-36, 0, vw - 10, vw)).toBe(
            'edge_guard',
        );
    });

    it('斜向滚歌词（dy >= 12 且竖向主导）优先交给竖向滚动，不误推双宽轨道', () => {
        expect(classifyTrackGestureIntent(10, 18, 180, vw)).toBe(
            'vertical_lyric_scroll',
        );
        expect(classifyTrackGestureIntent(-15, 22, 200, vw)).toBe(
            'vertical_lyric_scroll',
        );
        expect(classifyTrackGestureIntent(12, -14, 150, vw)).toBe(
            'vertical_lyric_scroll',
        );
    });

    it('清晰水平拖拽（|dx| >= 14 且 |dy| < 12）激活横向 A/B 平推', () => {
        expect(classifyTrackGestureIntent(-20, 4, 220, vw)).toBe(
            'horizontal_track_pan',
        );
        expect(classifyTrackGestureIntent(18, -8, 160, vw)).toBe(
            'horizontal_track_pan',
        );
    });

    it('微小抖动保持 undecided，避免误触发', () => {
        expect(classifyTrackGestureIntent(6, 5, 200, vw)).toBe('undecided');
    });
});

describe('顶部安全区下拉合盖退出隔离（根除全屏误退）', () => {
    const vh = 915;

    it('仅在顶部 18% 安全区下拉超过 75dp（或快甩）才退出', () => {
        expect(
            shouldDismissFromHeaderPull(80, vh, HEADER_DISMISS_DY + 1, 0),
        ).toBe(true);
        expect(shouldDismissFromHeaderPull(100, vh, 50, 720)).toBe(true);
        expect(shouldDismissFromHeaderPull(100, vh, 50, 120)).toBe(false);
    });

    it('起手在中屏（光盘 / 歌词区）无论下拉多少都绝不触发合盖退出', () => {
        expect(shouldDismissFromHeaderPull(240, vh, 220, 1200)).toBe(false);
        expect(shouldDismissFromHeaderPull(460, vh, 160, 900)).toBe(false);
    });
});

describe('轨道吸附与橡皮筋边界', () => {
    const layout = computeMacroCaseLayout(412, 915);

    it('快速左滑切到盘面、快速右滑切回歌词本', () => {
        expect(
            resolveTrackSnapAnchor(
                'lyrics',
                layout.anchorATranslateX - 20,
                -520,
                layout,
            ),
        ).toBe('disc');
        expect(
            resolveTrackSnapAnchor(
                'disc',
                layout.anchorBTranslateX + 20,
                520,
                layout,
            ),
        ).toBe('lyrics');
    });

    it('慢拖未过 35% 阈值时弹回原锚点，越过后切换', () => {
        const span = layout.anchorATranslateX - layout.anchorBTranslateX;
        expect(
            resolveTrackSnapAnchor(
                'lyrics',
                layout.anchorATranslateX - span * 0.2,
                0,
                layout,
            ),
        ).toBe('lyrics');
        expect(
            resolveTrackSnapAnchor(
                'lyrics',
                layout.anchorATranslateX - span * 0.4,
                0,
                layout,
            ),
        ).toBe('disc');
    });

    it('超出两端边界施加橡皮筋阻尼', () => {
        const overRight = clampTrackTranslateX(
            layout.anchorATranslateX + 100,
            layout,
        );
        expect(overRight).toBeCloseTo(layout.anchorATranslateX + 22, 4);
        const overLeft = clampTrackTranslateX(
            layout.anchorBTranslateX - 100,
            layout,
        );
        expect(overLeft).toBeCloseTo(layout.anchorBTranslateX - 22, 4);
    });
});

describe('右盘双击翻金属面与 3D 倾角钳位', () => {
    const discBounds = { centerX: 180, centerY: 180, radius: 165 };

    it('盘内 <280ms 且 <24px 的两次点击触发翻转，并清空缓存防三连击重入', () => {
        const first = evaluateDiscDoubleTap(
            null,
            { x: 190, y: 180, timestamp: 1000 },
            discBounds,
        );
        expect(first.triggered).toBe(false);
        expect(first.nextLastTap).not.toBeNull();

        const second = evaluateDiscDoubleTap(
            first.nextLastTap,
            {
                x: 198,
                y: 186,
                timestamp: 1000 + DOUBLE_TAP_MAX_INTERVAL_MS - 40,
            },
            discBounds,
        );
        expect(second.triggered).toBe(true);
        expect(second.nextLastTap).toBeNull();
    });

    it('间隔超时、位移超限或落点在盘外一律不触发翻转', () => {
        const t1 = { x: 180, y: 180, timestamp: 1000 };
        expect(
            evaluateDiscDoubleTap(
                t1,
                {
                    x: 182,
                    y: 182,
                    timestamp: 1000 + DOUBLE_TAP_MAX_INTERVAL_MS + 10,
                },
                discBounds,
            ).triggered,
        ).toBe(false);
        expect(
            evaluateDiscDoubleTap(
                t1,
                {
                    x: 180 + DOUBLE_TAP_MAX_DISTANCE_PX + 2,
                    y: 180,
                    timestamp: 1120,
                },
                discBounds,
            ).triggered,
        ).toBe(false);
        expect(
            evaluateDiscDoubleTap(
                t1,
                { x: 10, y: 10, timestamp: 1120 },
                discBounds,
            ).triggered,
        ).toBe(false);
    });

    it('3D 倾角在大幅拖拽下严格钳位在 ±0.30 rad', () => {
        const extreme = computeClampedDiscTilt(600, -600, 170);
        expect(extreme.tiltX).toBe(TILT_MAX_RAD);
        expect(extreme.tiltY).toBe(-TILT_MAX_RAD);

        const gentle = computeClampedDiscTilt(40, -20, 170);
        expect(Math.abs(gentle.tiltX)).toBeLessThan(TILT_MAX_RAD);
        expect(Math.abs(gentle.tiltY)).toBeLessThan(TILT_MAX_RAD);
    });
});

describe('默认锚点、会话记忆与返回键层级状态机', () => {
    it('auto 模式下有时间轴歌词默认进 Anchor A，纯音/无词进 Anchor B', () => {
        expect(resolveDefaultAnchor('auto', true, null)).toBe('lyrics');
        expect(resolveDefaultAnchor('auto', false, null)).toBe('disc');
        expect(resolveDefaultAnchor(undefined, true, null)).toBe('lyrics');
    });

    it('外观偏好 lyrics/disc 覆盖默认，但同会话内用户手动滑动优先记住', () => {
        expect(resolveDefaultAnchor('disc', true, null)).toBe('disc');
        expect(resolveDefaultAnchor('lyrics', false, null)).toBe('lyrics');
        expect(resolveDefaultAnchor('auto', true, 'disc')).toBe('disc');
        expect(resolveDefaultAnchor('disc', false, 'lyrics')).toBe('lyrics');
    });

    it('返回键严格按 FullLyric -> Metallic -> MacroPlayer 顺序逐层收敛', () => {
        expect(resolveBackAction('fullscreen_lyrics')).toBe(
            'exit_fullscreen_lyrics',
        );
        expect(resolveBackAction('metallic')).toBe('exit_metallic');
        expect(resolveBackAction('macro_case')).toBe('dismiss_player');
    });
});
