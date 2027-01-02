/**
 * 局部放大开盒播放页几何布局、手势仲裁与状态机纯计算模块
 *
 * 集中收敛以下纯函数，确保 Reanimated 手势层与 Jest 单测共用同一套数学真相源：
 * 1. 双宽透明 CD 盒（282:125 物理展开比）在任意手机视口下的 Anchor A / B / M 精确几何
 * 2. 24dp 侧滑返回保护带与 14dp/12dp 方向轴锁手势分类
 * 3. 顶部 18% 安全区下拉合盖退出判定（根除旧版全屏误退缺陷）
 * 4. 右盘双击翻金属面（<280ms 且 <24px）与长按 3D 倾角钳位（±0.30 rad）
 * 5. 默认开盒视角（外观配置 + 会话记忆）与 Android 物理返回栈状态机
 */

/** 播放页局部放大开盒视角锚点：lyrics=Anchor A 歌词本，disc=Anchor B 巨幅光盘，metallic=Anchor M 金属蚀刻面 */
export type MacroAnchor = 'lyrics' | 'disc' | 'metallic';

/** 持久化外观配置中的播放页默认开盒视角选项 */
export type PlayerDefaultAnchorPref = 'auto' | 'lyrics' | 'disc';

/** 播放页顶层视图态（供 Android 返回键与手势状态机共享） */
export type MacroPlayerViewState =
    | 'macro_case'
    | 'metallic'
    | 'fullscreen_lyrics';

/** 返回键动作决议 */
export type MacroBackAction =
    | 'exit_fullscreen_lyrics'
    | 'exit_metallic'
    | 'dismiss_player';

/** 盒内双宽轨道触摸意图分类 */
export type TrackGestureIntent =
    | 'edge_guard'
    | 'vertical_lyric_scroll'
    | 'horizontal_track_pan'
    | 'undecided';

/** 双宽透明 CD 盒精确几何指标（单位 dp） */
export interface MacroCaseLayout {
    viewportWidth: number;
    viewportHeight: number;
    /** 展开总轨道宽（约 1.96 * vw，保证 282:125 物理展开比与 82%-86% 巨幅盘径） */
    trackWidth: number;
    /** 盒体物理高（严格服从 282:125 并封顶于视口高 48%） */
    caseHeight: number;
    /** 左半透明盒盖宽（歌词本 / 曲目档案卡） */
    leftLidWidth: number;
    /** 中央物理铰链书脊宽 */
    spineWidth: number;
    /** 右半透明盘托宽 */
    rightTrayWidth: number;
    /** 120mm 光盘渲染直径（约 82%-86% 屏宽） */
    discDiameter: number;
    /** Anchor A 下左盖内有效歌词安全列的左内距（抵消左盖伸出屏外的部分） */
    lyricSafePaddingLeft: number;
    /** Anchor A 下左盖内有效歌词安全列的右内距 */
    lyricSafePaddingRight: number;
    /** Anchor A（歌词本主视角：左 76% 歌词 + 中脊 + 右侧 16%-20% 光盘弧面）的轨道位移 */
    anchorATranslateX: number;
    /** Anchor B（光盘本体主视角：左露书脊与边角 + 82%-86% 巨幅光盘）的轨道位移 */
    anchorBTranslateX: number;
    /** Anchor M（金属激光蚀刻居中态）的轨道位移 */
    anchorMTranslateX: number;
    /** Anchor M 相对 Anchor B 的放大倍率（使金属面光盘达到约 86% 屏宽） */
    metallicScale: number;
}

/** 盘面双击检测用的单次点击采样 */
export interface TapSample {
    x: number;
    y: number;
    timestamp: number;
}

/** 圆形光盘热区边界（相对所在手势视图局部坐标） */
export interface DiscHitBounds {
    centerX: number;
    centerY: number;
    radius: number;
}

/** 双宽透明 CD 盒物理展开宽高比：282mm / 125mm */
export const JEWEL_CASE_ASPECT_RATIO = 282 / 125;
/** Android 系统侧滑返回左右边缘保护带宽度（dp） */
export const EDGE_BACK_GUARD_DP = 24;
/** 轨道横向平推激活阈值（dp） */
export const PAN_ACTIVE_OFFSET_X = 14;
/** 轨道横向平推遇竖滑立即失败交权阈值（dp） */
export const PAN_FAIL_OFFSET_Y = 12;
/** 顶部下拉合盖退出的有效起始区占屏高比例 */
export const HEADER_DISMISS_ZONE_RATIO = 0.18;
/** 顶部下拉合盖退出的纵向位移阈值（dp） */
export const HEADER_DISMISS_DY = 75;
/** 顶部快速轻甩合盖退出的速度与最小位移阈值 */
export const HEADER_DISMISS_FAST_DY = 42;
export const HEADER_DISMISS_FAST_VY = 650;
/** 右盘双击翻金属面的最大时间间隔（ms）与最大位移（px/dp） */
export const DOUBLE_TAP_MAX_INTERVAL_MS = 280;
export const DOUBLE_TAP_MAX_DISTANCE_PX = 24;
/** 长按拖曳把玩光盘的最大 3D 倾角（弧度），严格钳位防止翻车 */
export const TILT_MAX_RAD = 0.3;
/** 快速横滑切换锚点的水平速度阈值（dp/s） */
export const TRACK_SNAP_VELOCITY_X = 420;
/** 慢速拖动时切换锚点所需的行程比例 */
export const TRACK_SNAP_TRAVEL_RATIO = 0.35;

/** 数值钳位（兼容 Reanimated worklet） */
export function clampValue(value: number, min: number, max: number): number {
    'worklet';
    return Math.min(max, Math.max(min, value));
}

/**
 * 计算局部放大开盒舞台的精确物理几何（纯计算，支持任意手机竖屏与竖屏平板内容列）
 *
 * 以 Find X10 Pro Max（412x915dp）为例：
 * - 轨道总宽 808dp（1.96x 屏宽），盒高 358dp（精确 282:125，占视口 39.1% 且 <=48%）
 * - 盘径 340dp（82.5% 屏宽），Anchor M 放大至 86% 屏宽（354dp）
 * - Anchor A：左盖可见 313dp（76% 屏宽）+ 20dp 中脊 + 右侧 79dp（19.2% 屏宽，含 52dp 旋转光盘弧面）
 * - Anchor B：左露 8dp 书页唇边 + 20dp 书脊 + 右侧 340dp 完整无裁切旋转光盘
 */
export function computeMacroCaseLayout(
    viewportWidth: number,
    viewportHeight: number,
): MacroCaseLayout {
    const vw = Math.max(320, viewportWidth);
    const vh = Math.max(520, viewportHeight);

    const spineWidth = clampValue(Math.round(vw * 0.048), 18, 24);
    const targetTrackWidth = Math.round(vw * 1.96);
    const maxCaseHeight = Math.round(vh * 0.48);
    const idealCaseHeight = Math.round(
        targetTrackWidth / JEWEL_CASE_ASPECT_RATIO,
    );
    const caseHeight = Math.max(240, Math.min(maxCaseHeight, idealCaseHeight));

    // 若屏幕较矮导致盒高受 48% 封顶，按 282:125 同步收拢盒宽，始终保持真实 CD 盒展开比例
    const trackWidth = Math.round(
        Math.min(targetTrackWidth, caseHeight * JEWEL_CASE_ASPECT_RATIO),
    );
    const halfWidth = Math.round((trackWidth - spineWidth) / 2);
    const leftLidWidth = halfWidth;
    const rightTrayWidth = trackWidth - spineWidth - leftLidWidth;

    const discDiameter = Math.round(
        Math.min(caseHeight * 0.945, rightTrayWidth * 0.88, vw * 0.84),
    );

    // Anchor A：将中脊左缘精准落在 76% 屏宽处，使左 76% 为清晰大字歌词列，右 19% 露出旋转光盘弧面
    const spineScreenXInA = Math.round(vw * 0.76);
    const anchorATranslateX = spineScreenXInA - leftLidWidth;

    // 左盖左缘伸出屏外的溢出量：歌词内容区左侧加补该溢出量 + 18dp 留白，确保歌词紧贴视口左安全线
    const leftOverhangInA = Math.max(0, -anchorATranslateX);
    const lyricSafePaddingLeft = leftOverhangInA + 18;
    const lyricSafePaddingRight = 14;

    // Anchor B：左露微幅书页与中脊，巨幅光盘在右侧空间完整居中且保留 >=12dp 右边缘呼吸感
    const discCenterInTrack = leftLidWidth + spineWidth + rightTrayWidth / 2;
    const spineEndTargetInB = Math.round(vw * 0.045) + spineWidth;
    const idealDiscCenterInB = spineEndTargetInB + (vw - spineEndTargetInB) / 2;
    const maxDiscCenterInB = vw - 12 - discDiameter / 2;
    const minDiscCenterInB = spineWidth + 8 + discDiameter / 2;
    const discCenterInB = clampValue(
        idealDiscCenterInB,
        Math.min(minDiscCenterInB, maxDiscCenterInB),
        maxDiscCenterInB,
    );
    const anchorBTranslateX = Math.round(discCenterInB - discCenterInTrack);

    // Anchor M：双击翻金属面后，光盘水平居中于屏幕并柔和放大至 86% 屏宽
    const anchorMTranslateX = Math.round(vw / 2 - discCenterInTrack);
    const targetMetallicDiameter = Math.min(vw * 0.86, vh * 0.48);
    const metallicScale = clampValue(
        targetMetallicDiameter / Math.max(1, discDiameter),
        1,
        1.14,
    );

    return {
        viewportWidth: vw,
        viewportHeight: vh,
        trackWidth,
        caseHeight,
        leftLidWidth,
        spineWidth,
        rightTrayWidth,
        discDiameter,
        lyricSafePaddingLeft,
        lyricSafePaddingRight,
        anchorATranslateX,
        anchorBTranslateX,
        anchorMTranslateX,
        metallicScale,
    };
}

/** 落点是否位于左右 24dp 系统侧滑返回保护带内 */
export function isInEdgeBackGuard(
    startX: number,
    viewportWidth: number,
    guardDp = EDGE_BACK_GUARD_DP,
): boolean {
    'worklet';
    return startX < guardDp || startX > viewportWidth - guardDp;
}

/**
 * 分类盒内触摸意图（14dp 水平激活 / 12dp 竖直交权 + 24dp 系统边缘返回保护）
 * 斜滑优先保护竖向歌词滚动，防止误触发横向平推
 */
export function classifyTrackGestureIntent(
    dx: number,
    dy: number,
    startX: number,
    viewportWidth: number,
): TrackGestureIntent {
    'worklet';
    if (isInEdgeBackGuard(startX, viewportWidth)) {
        return 'edge_guard';
    }
    const absX = Math.abs(dx);
    const absY = Math.abs(dy);
    if (absY >= PAN_FAIL_OFFSET_Y && absY >= absX) {
        return 'vertical_lyric_scroll';
    }
    if (absX >= PAN_ACTIVE_OFFSET_X && absY < PAN_FAIL_OFFSET_Y) {
        return 'horizontal_track_pan';
    }
    if (absX >= PAN_ACTIVE_OFFSET_X && absX > absY * 1.25) {
        return 'horizontal_track_pan';
    }
    if (absY >= PAN_FAIL_OFFSET_Y) {
        return 'vertical_lyric_scroll';
    }
    return 'undecided';
}

/**
 * 顶部安全区下拉合盖退出判定
 * 仅允许起手点落在顶栏 18% 安全区内的明显下拉（dy > 75 或快甩 dy > 42 且 vy > 650），
 * 彻底杜绝中屏把玩唱片或滚动歌词时误触合盖退回
 */
export function shouldDismissFromHeaderPull(
    startY: number,
    viewportHeight: number,
    dy: number,
    vy = 0,
): boolean {
    'worklet';
    if (viewportHeight <= 0) {
        return false;
    }
    const inHeaderZone = startY <= viewportHeight * HEADER_DISMISS_ZONE_RATIO;
    if (!inHeaderZone) {
        return false;
    }
    return (
        dy > HEADER_DISMISS_DY ||
        (dy > HEADER_DISMISS_FAST_DY && vy > HEADER_DISMISS_FAST_VY)
    );
}

/** 带阻尼橡皮筋的轨道平移钳位 */
export function clampTrackTranslateX(
    rawX: number,
    layout: Pick<MacroCaseLayout, 'anchorATranslateX' | 'anchorBTranslateX'>,
): number {
    'worklet';
    const minX = Math.min(layout.anchorATranslateX, layout.anchorBTranslateX);
    const maxX = Math.max(layout.anchorATranslateX, layout.anchorBTranslateX);
    if (rawX > maxX) {
        return maxX + (rawX - maxX) * 0.22;
    }
    if (rawX < minX) {
        return minX + (rawX - minX) * 0.22;
    }
    return rawX;
}

/** 松手后根据当前位移与速度裁决吸附到 Anchor A（lyrics）还是 Anchor B（disc） */
export function resolveTrackSnapAnchor(
    currentAnchor: 'lyrics' | 'disc',
    translateX: number,
    velocityX: number,
    layout: Pick<MacroCaseLayout, 'anchorATranslateX' | 'anchorBTranslateX'>,
): 'lyrics' | 'disc' {
    'worklet';
    if (velocityX <= -TRACK_SNAP_VELOCITY_X) {
        return 'disc';
    }
    if (velocityX >= TRACK_SNAP_VELOCITY_X) {
        return 'lyrics';
    }
    const span = layout.anchorATranslateX - layout.anchorBTranslateX;
    if (Math.abs(span) < 1) {
        return currentAnchor;
    }
    // progress: 0 表示在 Anchor A（lyrics），1 表示在 Anchor B（disc）
    const progress = (layout.anchorATranslateX - translateX) / span;
    if (currentAnchor === 'lyrics') {
        return progress >= TRACK_SNAP_TRAVEL_RATIO ? 'disc' : 'lyrics';
    }
    return progress <= 1 - TRACK_SNAP_TRAVEL_RATIO ? 'lyrics' : 'disc';
}

/** 判断触点是否落在圆形光盘有效热区内 */
export function isPointInsideDiscZone(
    x: number,
    y: number,
    bounds: DiscHitBounds,
): boolean {
    const dx = x - bounds.centerX;
    const dy = y - bounds.centerY;
    return dx * dx + dy * dy <= bounds.radius * bounds.radius;
}

/**
 * 盘面自控双击检测（严格满足 <280ms 且位移 <24px 且两次落点均在光盘圆内）
 * 命中双击后清空上一次采样，避免三连击误触发两次翻面
 */
export function evaluateDiscDoubleTap(
    lastTap: TapSample | null,
    nextTap: TapSample,
    discBounds: DiscHitBounds,
): { triggered: boolean; nextLastTap: TapSample | null } {
    if (!isPointInsideDiscZone(nextTap.x, nextTap.y, discBounds)) {
        return { triggered: false, nextLastTap: null };
    }
    if (lastTap) {
        const dt = nextTap.timestamp - lastTap.timestamp;
        const dist = Math.hypot(nextTap.x - lastTap.x, nextTap.y - lastTap.y);
        if (
            dt > 0 &&
            dt < DOUBLE_TAP_MAX_INTERVAL_MS &&
            dist < DOUBLE_TAP_MAX_DISTANCE_PX
        ) {
            return { triggered: true, nextLastTap: null };
        }
    }
    return { triggered: false, nextLastTap: nextTap };
}

/**
 * 计算长按拖动或金属把玩时的 3D 倾角（严格钳位在 ±0.30 rad）
 */
export function computeClampedDiscTilt(
    dx: number,
    dy: number,
    discRadius: number,
): { tiltX: number; tiltY: number } {
    'worklet';
    const safeRadius = Math.max(40, discRadius);
    const tiltX = clampValue(
        (dx / safeRadius) * 0.42,
        -TILT_MAX_RAD,
        TILT_MAX_RAD,
    );
    const tiltY = clampValue(
        (dy / safeRadius) * 0.42,
        -TILT_MAX_RAD,
        TILT_MAX_RAD,
    );
    return { tiltX, tiltY };
}

/**
 * 解析进入播放页时的初始开盒锚点：
 * - 若用户在本会话内已手动滑动过偏好锚点，优先记住该会话偏好
 * - 否则按 appearance.playerDefaultAnchor 配置裁决：auto 下有时间轴歌词进歌词本，无歌词进光盘
 */
export function resolveDefaultAnchor(
    pref: PlayerDefaultAnchorPref | undefined,
    hasTimedLyrics: boolean,
    sessionAnchor: 'lyrics' | 'disc' | null,
): 'lyrics' | 'disc' {
    if (sessionAnchor === 'lyrics' || sessionAnchor === 'disc') {
        return sessionAnchor;
    }
    if (pref === 'lyrics') {
        return 'lyrics';
    }
    if (pref === 'disc') {
        return 'disc';
    }
    return hasTimedLyrics ? 'lyrics' : 'disc';
}

/** 裁决 Android 物理返回键层级动作：FullLyric -> MacroPlayer / Metallic -> Anchor B -> goBack */
export function resolveBackAction(
    viewState: MacroPlayerViewState,
): MacroBackAction {
    if (viewState === 'fullscreen_lyrics') {
        return 'exit_fullscreen_lyrics';
    }
    if (viewState === 'metallic') {
        return 'exit_metallic';
    }
    return 'dismiss_player';
}
