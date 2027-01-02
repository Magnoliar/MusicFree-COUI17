/**
 * 浏览舞台底部可交互弧形标尺：
 * 1. 通过 ResizeObserver 缓存尺寸，rAF 内零 getBoundingClientRect 调用、零强制同步回流；
 * 2. 脏标记驱动重绘，静止帧 0 次 Canvas 绘制；
 * 3. 内置 2.5 倍速跟手扫碟手势，每跨过一张唱片立即触发 tick 触觉反馈。
 */
function createRulerUI(actions) {
    const rulerEl = document.querySelector('#ruler');
    const ticksCanvas = document.querySelector('#ticks');
    const ctx = ticksCanvas.getContext('2d');

    let cachedWidth = 0;
    let cachedHeight = 0;
    let cachedLeft = 0;
    let cachedDpr = Math.min(window.devicePixelRatio || 1, 2);
    let dirty = true;

    // 缓存上次绘制快照，完全一致时跳过绘制
    let lastScroll = Number.NaN;
    let lastActive = -1;
    let lastCount = -1;
    let lastLayout = '';
    let lastDark = null;
    let lastPlayingIndex = -2;

    function updateCachedBounds(width, height) {
        const dpr = Math.min(window.devicePixelRatio || 1, 2);
        const w = Math.max(0, Math.round(width));
        const h = Math.max(0, Math.round(height));
        const pixelW = Math.round(w * dpr);
        const pixelH = Math.round(h * dpr);
        if (ticksCanvas.width !== pixelW || ticksCanvas.height !== pixelH) {
            ticksCanvas.width = pixelW;
            ticksCanvas.height = pixelH;
        }
        cachedWidth = w;
        cachedHeight = h;
        cachedDpr = dpr;
        dirty = true;
    }

    if (typeof ResizeObserver === 'function') {
        const observer = new ResizeObserver(entries => {
            const entry = entries[0];
            if (!entry) return;
            updateCachedBounds(
                entry.contentRect.width,
                entry.contentRect.height,
            );
            actions.onResize?.();
        });
        observer.observe(rulerEl);
    } else {
        updateCachedBounds(window.innerWidth, 54);
        window.addEventListener('resize', () => {
            updateCachedBounds(window.innerWidth, 54);
            actions.onResize?.();
        });
    }

    // 2.5 倍速交互扫碟手势状态（常规舞台 95px/张，标尺 38px/张）
    let scrub = null;
    const SCRUB_PX_PER_RECORD = 38;
    const TICK_SPACING = 40;

    rulerEl.addEventListener('pointerdown', e => {
        const count = actions.getCount();
        if (count <= 0) return;
        e.stopPropagation();
        rulerEl.setPointerCapture(e.pointerId);
        // 仅在交互起点读一次 left，绝不在 rAF 或 pointermove 中触发回流
        cachedLeft = rulerEl.getBoundingClientRect().left;
        scrub = {
            pointerId: e.pointerId,
            startX: e.clientX,
            moved: 0,
            startScroll: actions.getScroll(),
        };
        actions.onScrubStart();
    });

    rulerEl.addEventListener('pointermove', e => {
        if (!scrub || e.pointerId !== scrub.pointerId) return;
        e.stopPropagation();
        const dx = e.clientX - scrub.startX;
        scrub.moved = Math.max(scrub.moved, Math.abs(dx));
        const nextScroll =
            scrub.startScroll +
            (scrub.startX - e.clientX) / SCRUB_PX_PER_RECORD;
        actions.onScrubMove(nextScroll);
    });

    function finishScrub(e, cancelled) {
        if (!scrub || e.pointerId !== scrub.pointerId) return;
        e.stopPropagation();
        const wasTap = !cancelled && scrub.moved < 6;
        const tapX = e.clientX;
        scrub = null;
        if (wasTap && cachedWidth > 0) {
            const offsetSteps = Math.round(
                (tapX - cachedLeft - cachedWidth * 0.5) / TICK_SPACING,
            );
            actions.onScrubTap(offsetSteps);
        } else {
            actions.onScrubEnd();
        }
    }

    rulerEl.addEventListener('pointerup', e => finishScrub(e, false));
    rulerEl.addEventListener('pointercancel', e => finishScrub(e, true));

    return {
        setTheme(isDark) {
            document.documentElement.dataset.theme = isDark ? 'dark' : 'light';
            const meta = document.querySelector('meta[name="theme-color"]');
            if (meta)
                meta.setAttribute('content', isDark ? '#08090B' : '#F6F5F1');
            dirty = true;
        },

        markDirty() {
            dirty = true;
        },

        draw(state, playingIndex) {
            const count = state.count;
            rulerEl.hidden = count <= 0;
            if (count <= 0 || cachedWidth <= 0 || cachedHeight <= 0) return;

            const changed =
                dirty ||
                Math.abs(state.scroll - lastScroll) > 0.0005 ||
                state.active !== lastActive ||
                count !== lastCount ||
                state.layoutMode !== lastLayout ||
                state.isDark !== lastDark ||
                playingIndex !== lastPlayingIndex;

            if (!changed) return;

            dirty = false;
            lastScroll = state.scroll;
            lastActive = state.active;
            lastCount = count;
            lastLayout = state.layoutMode;
            lastDark = state.isDark;
            lastPlayingIndex = playingIndex;

            const w = cachedWidth;
            const h = cachedHeight;
            const halfW = w * 0.5;
            const light = !state.isDark;

            ctx.setTransform(cachedDpr, 0, 0, cachedDpr, 0, 0);
            ctx.clearRect(0, 0, w, h);

            const spacing = TICK_SPACING;
            const baseIndex = Math.round(state.scroll);
            const fracOffset = (state.scroll - baseIndex) * spacing;
            const baseY = h - 7;
            const accentColor = light ? '#243122' : '#D8ED9C';
            const majorColor = light ? '#A6AAA3' : '#4E524C';
            const minorColor = light ? '#C9CCC6' : '#323531';
            const textActiveColor = light ? '#181A18' : '#F4F3EF';
            const textMutedColor = light ? '#8E928A' : '#6D7169';

            ctx.lineWidth = 1;
            ctx.textAlign = 'center';
            ctx.font = '600 9px monospace';

            const halfSubTicks = Math.min(
                25,
                Math.ceil(halfW / (spacing / 5)) + 2,
            );
            for (let i = -halfSubTicks; i <= halfSubTicks; i += 1) {
                const x = halfW + (i * spacing) / 5 - fracOffset;
                if (x < -12 || x > w + 12) continue;
                const norm = (x - halfW) / Math.max(1, halfW);
                const curve = 9 * norm * norm;
                const isMajor = i % 5 === 0;
                const recordIndex = isMajor ? baseIndex + i / 5 : -1;
                const isCenter = isMajor && recordIndex === state.active;

                if (isMajor && (recordIndex < 0 || recordIndex >= count)) {
                    continue;
                }

                ctx.strokeStyle = isCenter
                    ? accentColor
                    : isMajor
                    ? majorColor
                    : minorColor;
                ctx.beginPath();
                ctx.moveTo(x, baseY - curve);
                ctx.lineTo(
                    x,
                    baseY - curve - (isCenter ? 14 : isMajor ? 11 : 5),
                );
                ctx.stroke();

                if (isMajor) {
                    ctx.fillStyle = isCenter ? textActiveColor : textMutedColor;
                    ctx.fillText(
                        String(recordIndex + 1).padStart(2, '0'),
                        x,
                        baseY - 22 - curve,
                    );

                    // 正在播放的曲目仅在对应刻度上方点缀一枚极克制的微圆点，绝不劫持焦点
                    if (recordIndex === playingIndex) {
                        ctx.fillStyle = accentColor;
                        ctx.beginPath();
                        ctx.arc(x, baseY - 33 - curve, 2.2, 0, Math.PI * 2);
                        ctx.fill();
                    }
                }
            }

            // 弧形基线
            ctx.strokeStyle = light ? '#DCDED9' : '#252825';
            ctx.beginPath();
            for (let x = 0; x <= w; x += 4) {
                const norm = (x - halfW) / Math.max(1, halfW);
                const y = baseY + 1 - 9 * norm * norm;
                if (x === 0) ctx.moveTo(x, y);
                else ctx.lineTo(x, y);
            }
            ctx.stroke();
        },
    };
}

/**
 * 10px 方向轴锁浏览手势状态机：
 * 水平拖动 = 1:1 跟手滑碟与惯性甩动；轻点侧碟 = 聚焦；轻点居中碟 = 100ms 轻抬反馈 + openItem；
 * 上甩居中碟 (dy < -95) = 实时上抬预览 + dislikeItem；顶部下拉 (startY < 25%H, dy > 75) = refresh。
 */
function bindStageGestures(canvas, hooks) {
    let drag = null;

    canvas.addEventListener('pointerdown', e => {
        if (drag || hooks.getCount() <= 0) return;
        canvas.setPointerCapture(e.pointerId);
        const hitIdx = hooks.pickItemIndex(e.clientX, e.clientY);
        drag = {
            pointerId: e.pointerId,
            startX: e.clientX,
            startY: e.clientY,
            lastX: e.clientX,
            lastTime: e.timeStamp,
            moved: 0,
            lock: 'none',
            velocityX: 0,
            startScroll: hooks.getScroll(),
            hitIndex: hitIdx,
            isTopZone: e.clientY < hooks.getViewportHeight() * 0.25,
            dislikeArmed: false,
            refreshArmed: false,
        };
        hooks.onDragStart();
    });

    canvas.addEventListener('pointermove', e => {
        if (!drag || e.pointerId !== drag.pointerId) return;
        const dx = e.clientX - drag.startX;
        const dy = e.clientY - drag.startY;
        const dist = Math.hypot(dx, dy);
        drag.moved = Math.max(drag.moved, dist);

        if (drag.lock === 'none' && dist >= 10) {
            if (Math.abs(dx) >= Math.abs(dy)) {
                drag.lock = 'x';
            } else if (dy > 0 && drag.isTopZone) {
                drag.lock = 'refresh';
            } else if (dy < 0 && drag.hitIndex === hooks.getActive()) {
                drag.lock = 'dislike';
            } else {
                drag.lock = 'ignore';
            }
        }

        if (drag.lock === 'x') {
            const dt = Math.max(8, e.timeStamp - drag.lastTime);
            const instantVel = ((drag.lastX - e.clientX) / dt) * 0.012;
            drag.velocityX = drag.velocityX * 0.45 + instantVel * 0.55;
            hooks.onHorizontalScroll(
                drag.startScroll + (drag.startX - e.clientX) / 95,
            );
        } else if (drag.lock === 'dislike') {
            const preview = Math.max(0, Math.min(1.35, -dy / 160));
            hooks.onDislikePreview(preview);
            if (!drag.dislikeArmed && dy < -95) {
                drag.dislikeArmed = true;
                hooks.haptic('tick');
            } else if (drag.dislikeArmed && dy >= -85) {
                drag.dislikeArmed = false;
            }
        } else if (drag.lock === 'refresh') {
            const pull = Math.max(0, Math.min(0.55, dy / 170));
            hooks.onRefreshPreview(pull);
            if (!drag.refreshArmed && dy > 75) {
                drag.refreshArmed = true;
                hooks.haptic('tick');
            } else if (drag.refreshArmed && dy <= 65) {
                drag.refreshArmed = false;
            }
        }

        drag.lastX = e.clientX;
        drag.lastTime = e.timeStamp;
    });

    function finishDrag(e, cancelled) {
        if (!drag || e.pointerId !== drag.pointerId) return;
        const current = drag;
        drag = null;
        const dy = e.clientY - current.startY;
        hooks.onDragEnd(current, dy, cancelled);
    }

    canvas.addEventListener('pointerup', e => finishDrag(e, false));
    canvas.addEventListener('pointercancel', e => finishDrag(e, true));

    canvas.addEventListener(
        'wheel',
        e => {
            e.preventDefault();
            const step = Math.sign(e.deltaY || e.deltaX);
            if (step) hooks.onWheelStep(step);
        },
        { passive: false },
    );

    return {
        isActive: () => drag !== null,
        getLock: () => (drag ? drag.lock : 'none'),
    };
}

export { createRulerUI, bindStageGestures };
