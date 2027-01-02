import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

import { createArtworkPipeline, loadBinaryAsset } from './artwork.js';
import { createStageLighting } from './optics.js';
import { createRecordPool } from './records.js';
import { bindStageGestures, createRulerUI } from './ui.js';

const DARK_BG = '#08090B';
const LIGHT_BG = '#F6F5F1';
const GLB_ASSET_URL = './jewel_case.glb';
const SETTLE_THRESHOLD_FRAMES = 10;

const canvas = document.querySelector('#stage');
const state = {
    ready: false,
    layoutMode: 'wave',
    isDark: true,
    paused: false,
    active: 0,
    count: 0,
    scroll: 0,
    scrollVelocity: 0,
    playingMediaKey: null,
};
const motion = { shelf: 0, pullPreview: 0, pullTarget: 0 };

let items = [];
let recordPool = null;
let animationId = 0;
let sleeping = true;
let settledFrames = 0;
let lastTime = 0;
let frames = 0;
let lastTickIndex = -1;
let isScrubbing = false;
let openLiftAnim = null;
let fpsProbe = null;
let queuedItems = null;
let queuedFocus = null;
let viewportWidth = 1;
let viewportHeight = 1;

const errors = [];

const clamp = (value, lo, hi) => Math.max(lo, Math.min(hi, value));
const ease = (cur, target, dt, speed) =>
    THREE.MathUtils.lerp(cur, target, 1 - Math.exp(-speed * dt));

function emit(type, payload = {}) {
    window.ReactNativeWebView?.postMessage(JSON.stringify({ type, payload }));
    window.dispatchEvent(
        new CustomEvent('discstage', { detail: { type, ...payload } }),
    );
}
const haptic = style => emit('haptic', { style, kind: style });
function emitFocusChange(index) {
    const current = items[index];
    if (current) emit('focusChange', { index, item: current });
}

function findPlayingIndex() {
    if (!state.playingMediaKey || !items.length) return -1;
    for (let i = 0; i < items.length; i += 1) {
        if (
            items[i].mediaKey === state.playingMediaKey ||
            items[i].id === state.playingMediaKey
        )
            return i;
    }
    return -1;
}

function stopLoop() {
    if (animationId) {
        cancelAnimationFrame(animationId);
        animationId = 0;
    }
    lastTime = 0;
    sleeping = true;
}

function wake() {
    if (!state.ready || state.paused || document.hidden) return;
    settledFrames = 0;
    if (!animationId) {
        sleeping = false;
        lastTime = 0;
        animationId = requestAnimationFrame(frame);
    }
}

const renderer = new THREE.WebGLRenderer({
    canvas,
    antialias: true,
    alpha: false,
    powerPreference: 'high-performance',
});
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 0.98;
renderer.outputColorSpace = THREE.SRGBColorSpace;

const scene = new THREE.Scene();
scene.background = new THREE.Color(DARK_BG);
const camera = new THREE.PerspectiveCamera(35, 1, 0.1, 70);
camera.position.set(0, 0.18, 9.6);

const lighting = createStageLighting(scene, renderer, DARK_BG, LIGHT_BG);
const artworkPipeline = createArtworkPipeline(renderer, wake);

function applyLiveScroll(nextScroll, minBound, maxBound) {
    state.scroll = clamp(nextScroll, minBound, maxBound);
    const idx = clamp(Math.round(state.scroll), 0, items.length - 1);
    if (idx !== lastTickIndex) {
        lastTickIndex = idx;
        haptic('tick');
    }
    if (idx !== state.active) {
        state.active = idx;
        emitFocusChange(idx);
    }
    ruler.markDirty();
    wake();
}

const ruler = createRulerUI({
    getCount: () => items.length,
    getScroll: () => state.scroll,
    onResize: () => wake(),
    onScrubStart: () => {
        isScrubbing = true;
        state.scrollVelocity = 0;
        lastTickIndex = state.active;
        wake();
    },
    onScrubMove: nextScroll => {
        if (items.length) applyLiveScroll(nextScroll, 0, items.length - 1);
    },
    onScrubTap: offsetSteps => {
        isScrubbing = false;
        if (!items.length) return;
        const nextIdx = clamp(state.active + offsetSteps, 0, items.length - 1);
        if (nextIdx !== state.active) {
            state.active = nextIdx;
            lastTickIndex = nextIdx;
            haptic('tick');
            emitFocusChange(nextIdx);
        }
        ruler.markDirty();
        wake();
    },
    onScrubEnd: () => {
        isScrubbing = false;
        if (!items.length) return;
        const snapped = clamp(Math.round(state.scroll), 0, items.length - 1);
        if (snapped !== state.active) {
            state.active = snapped;
            emitFocusChange(snapped);
        }
        ruler.markDirty();
        wake();
    },
});

const gestures = bindStageGestures(canvas, {
    getCount: () => items.length,
    getScroll: () => state.scroll,
    getActive: () => state.active,
    getViewportHeight: () => viewportHeight,
    pickItemIndex: (x, y) =>
        recordPool
            ? recordPool.pickItemIndex(
                  x,
                  y,
                  viewportWidth,
                  viewportHeight,
                  camera,
              )
            : -1,
    haptic,
    onDragStart: () => {
        state.scrollVelocity = 0;
        lastTickIndex = state.active;
        wake();
    },
    onHorizontalScroll: nextScroll => {
        if (items.length)
            applyLiveScroll(
                nextScroll,
                -0.25,
                Math.max(0, items.length - 0.75),
            );
    },
    onDislikePreview: preview => {
        const slot = recordPool?.getSlotByItemIndex(state.active);
        if (slot) slot.liftOffset = preview;
        wake();
    },
    onRefreshPreview: pull => {
        motion.pullTarget = pull;
        wake();
    },
    onDragEnd: (dragState, dy, cancelled) => {
        motion.pullTarget = 0;
        if (!cancelled && items.length > 0) {
            if (dragState.moved < 10 && dragState.lock === 'none') {
                if (
                    dragState.hitIndex >= 0 &&
                    dragState.hitIndex < items.length
                ) {
                    if (dragState.hitIndex !== state.active) {
                        state.active = dragState.hitIndex;
                        lastTickIndex = dragState.hitIndex;
                        haptic('tick');
                        emitFocusChange(dragState.hitIndex);
                    } else {
                        openLiftAnim = { elapsed: 0, duration: 0.1 };
                        haptic('click');
                        emit('openItem', {
                            index: state.active,
                            item: items[state.active],
                        });
                    }
                }
            } else if (dragState.lock === 'x') {
                state.scrollVelocity = clamp(dragState.velocityX * 72, -6, 6);
                const target = clamp(
                    Math.round(state.scroll + state.scrollVelocity * 0.22),
                    0,
                    items.length - 1,
                );
                if (target !== state.active) {
                    state.active = target;
                    lastTickIndex = target;
                    emitFocusChange(target);
                }
            } else if (
                dragState.lock === 'dislike' &&
                dy < -95 &&
                items[state.active]
            ) {
                haptic('heavy');
                emit('dislikeItem', {
                    index: state.active,
                    item: items[state.active],
                });
            } else if (dragState.lock === 'refresh' && dy > 75) {
                haptic('tick');
                emit('refresh');
            }
        }
        ruler.markDirty();
        wake();
    },
    onWheelStep: step => {
        if (!items.length) return;
        const next = clamp(state.active + step, 0, items.length - 1);
        if (next !== state.active) {
            state.active = next;
            lastTickIndex = next;
            haptic('tick');
            emitFocusChange(next);
            ruler.markDirty();
            wake();
        }
    },
});

function resize() {
    viewportWidth = Math.max(1, window.innerWidth);
    viewportHeight = Math.max(1, window.innerHeight);
    const aspect = viewportWidth / viewportHeight;
    renderer.setSize(viewportWidth, viewportHeight, false);
    camera.aspect = aspect;
    camera.position.z = THREE.MathUtils.clamp(
        3.3 / Math.max(aspect * 0.6306, 0.28),
        7.8,
        11.2,
    );
    // 按画布宽高比平滑插值相机高度，避免高度微调（如撤销条或软键盘）跨过阈值产生阶跃跳变
    const yFactor = clamp((aspect - 0.55) / 0.25, 0, 1);
    camera.position.y = THREE.MathUtils.lerp(0.24, 0.14, yFactor);
    camera.updateProjectionMatrix();
    ruler.markDirty();
    wake();
}
window.addEventListener('resize', resize);
resize();

window.addEventListener('error', e => {
    errors.push(e.message);
    emit('error', { message: e.message });
});
document.addEventListener('visibilitychange', () => {
    if (document.hidden) stopLoop();
    else if (!state.paused) wake();
});
canvas.addEventListener('webglcontextlost', e => {
    e.preventDefault();
    stopLoop();
    emit('contextLost');
});
canvas.addEventListener('webglcontextrestored', () => {
    lighting.rebuildEnv(!state.isDark);
    if (!state.paused) wake();
    emit('contextRestored');
});

// ---------------- 对外冻结桥接接口 window.DiscStageBridge ----------------

function normalizeItem(raw) {
    return {
        id: String(raw.id),
        mediaKey: raw.mediaKey ? String(raw.mediaKey) : undefined,
        kind: raw.kind || 'track',
        title: String(raw.title || ''),
        artist: String(raw.artist || ''),
        album: raw.album ? String(raw.album) : undefined,
        year:
            raw.year !== undefined && raw.year !== null
                ? String(raw.year)
                : undefined,
        artwork: typeof raw.artwork === 'string' ? raw.artwork : undefined,
        inNas: Boolean(raw.inNas),
        qualityLabel: raw.qualityLabel ? String(raw.qualityLabel) : undefined,
        count: typeof raw.count === 'number' ? raw.count : undefined,
    };
}

function setItems(nextList, focusIndex) {
    const safeList = Array.isArray(nextList)
        ? nextList.filter(o => o && typeof o.id === 'string').map(normalizeItem)
        : [];
    const hasExplicitFocus = Number.isFinite(focusIndex);
    if (!state.ready || !recordPool) {
        queuedItems = safeList;
        if (hasExplicitFocus) queuedFocus = Math.trunc(focusIndex);
        return;
    }

    // 幂等保护：同顺序同 ID 列表原地刷新元数据与封面，绝不重建对象池或打断滑动
    if (
        items.length === safeList.length &&
        safeList.every((e, i) => items[i]?.id === e.id)
    ) {
        items = safeList;
        if (hasExplicitFocus && items.length > 0) {
            const clamped = clamp(Math.trunc(focusIndex), 0, items.length - 1);
            if (clamped !== state.active) {
                state.active = clamped;
                lastTickIndex = clamped;
            }
        }
        recordPool.syncWindow(
            items,
            state.active,
            state.scroll,
            state.playingMediaKey,
            false,
        );
        ruler.markDirty();
        wake();
        return;
    }

    const prevIds = new Set(items.map(o => o.id));
    const isFullSwap =
        items.length === 0 || !safeList.some(o => prevIds.has(o.id));
    items = safeList;
    state.count = items.length;
    if (!items.length) {
        state.active = 0;
        state.scroll = 0;
        state.scrollVelocity = 0;
        lastTickIndex = -1;
    } else {
        const desiredFocus = hasExplicitFocus
            ? Math.trunc(focusIndex)
            : state.active;
        state.active = clamp(desiredFocus, 0, items.length - 1);
        const shouldSnap = isFullSwap || frames === 0;
        state.scroll = shouldSnap
            ? state.active
            : clamp(state.scroll, 0, items.length - 1);
        if (shouldSnap) state.scrollVelocity = 0;
        lastTickIndex = state.active;
    }
    if (frames === 0) motion.shelf = state.layoutMode === 'shelf' ? 1 : 0;
    recordPool.syncWindow(
        items,
        state.active,
        state.scroll,
        state.playingMediaKey,
        isFullSwap || frames === 0,
    );
    ruler.markDirty();
    wake();
}

function setLayout(mode) {
    if ((mode !== 'wave' && mode !== 'shelf') || state.layoutMode === mode)
        return;
    state.layoutMode = mode;
    // 首次真正绘制前直接落位目标布局，消除冷启 wave 到 shelf 首帧形变闪烁
    if (frames === 0) motion.shelf = mode === 'shelf' ? 1 : 0;
    ruler.markDirty();
    wake();
}

function setFocusedIndex(index, snapImmediately = false) {
    if (!Number.isFinite(index)) return;
    if (!state.ready || !recordPool) {
        queuedFocus = Math.trunc(index);
        return;
    }
    if (!items.length) return;
    const clamped = clamp(Math.trunc(index), 0, items.length - 1);
    if (clamped === state.active && Math.abs(state.scroll - clamped) < 0.01)
        return;
    state.active = clamped;
    lastTickIndex = clamped;
    state.scrollVelocity = 0;
    if (snapImmediately || frames === 0) state.scroll = clamped;
    else if (Math.abs(state.scroll - clamped) > 6)
        state.scroll = clamped + Math.sign(state.scroll - clamped) * 2.2;
    recordPool.syncWindow(
        items,
        state.active,
        state.scroll,
        state.playingMediaKey,
        snapImmediately || frames === 0,
    );
    ruler.markDirty();
    wake();
}

function setPlayingKey(mediaKey) {
    const normalized =
        typeof mediaKey === 'string' && mediaKey.length > 0 ? mediaKey : null;
    if (state.playingMediaKey === normalized) return;
    // 严守 I1：仅刷新匹配唱片的克制播放微标，绝不改写 active 或覆盖元数据
    state.playingMediaKey = normalized;
    recordPool?.updatePlayingKey(items, normalized);
    ruler.markDirty();
    wake();
}

function setTheme(isDarkInput) {
    const nextDark =
        typeof isDarkInput === 'string'
            ? isDarkInput !== 'light'
            : Boolean(isDarkInput);
    if (state.isDark === nextDark) return;
    state.isDark = nextDark;
    ruler.setTheme(nextDark);
    lighting.applyTheme(nextDark);
    recordPool?.setTheme(!nextDark);
    ruler.markDirty();
    wake();
}

function setPaused(paused) {
    const nextPaused = Boolean(paused);
    if (state.paused === nextPaused) return;
    state.paused = nextPaused;
    if (nextPaused) stopLoop();
    else wake();
}

function updateArtwork(id, uri) {
    if (typeof id !== 'string' || typeof uri !== 'string' || !uri) return;
    // 舞台尚未就绪时将预到达的封面补丁写入 queuedItems，避免静默丢失
    if (!state.ready || !recordPool) {
        if (queuedItems) {
            const queuedIdx = queuedItems.findIndex(entry => entry.id === id);
            if (queuedIdx >= 0) queuedItems[queuedIdx].artwork = uri;
        }
        return;
    }
    const matchedIndex = items.findIndex(entry => entry.id === id);
    if (matchedIndex < 0) return;
    items[matchedIndex].artwork = uri;
    artworkPipeline.clearFailed(uri);
    const cached = artworkPipeline.getCachedCover(uri);
    if (cached) recordPool?.onCoverUploaded(uri, cached);
    else
        artworkPipeline.requestCover(
            uri,
            Math.abs(matchedIndex - state.active),
        );
    recordPool?.syncWindow(
        items,
        state.active,
        state.scroll,
        state.playingMediaKey,
        false,
    );
    wake();
}

function getDiagnostics() {
    const gl = renderer.getContext();
    return {
        ready: state.ready,
        webgl2: renderer.capabilities.isWebGL2,
        renderer: gl.getParameter(gl.RENDERER),
        frames,
        drawCalls: renderer.info.render.calls,
        triangles: renderer.info.render.triangles,
        textures: renderer.info.memory.textures,
        geometries: renderer.info.memory.geometries,
        paused: state.paused,
        sleeping,
        settledFrames,
        poolSize: recordPool ? recordPool.slots.length : 0,
        itemCount: items.length,
        active: state.active,
        layoutMode: state.layoutMode,
        isDark: state.isDark,
        playingMediaKey: state.playingMediaKey,
        background: `#${scene.background.getHexString()}`,
        errors: [...errors],
    };
}

/** 内置 Spike 1 ColorOS 120Hz 刷新率探针，统计真实渲染帧率与 P50/P95/Max 帧耗时 */
function measureFps(targetFrames = 120) {
    const count = clamp(Math.trunc(Number(targetFrames) || 120), 10, 600);
    if (fpsProbe) {
        fpsProbe.resolve({
            fps: 0,
            p50: 0,
            p95: 0,
            max: 0,
            drawCalls: renderer.info.render.calls,
            textures: renderer.info.memory.textures,
            paused: state.paused,
        });
        fpsProbe = null;
    }
    return new Promise(resolve => {
        const restorePaused = state.paused;
        fpsProbe = {
            remaining: count,
            lastStamp: 0,
            deltas: [],
            resolve,
            restorePaused,
        };
        if (restorePaused) state.paused = false;
        wake();
    });
}

window.DiscStageBridge = {
    setItems,
    setLayout,
    setFocusedIndex,
    setPlayingKey,
    setTheme,
    setPaused,
    updateArtwork,
    getDiagnostics,
    measureFps,
};

// ---------------- 零 GC 渲染循环与按需休眠 ----------------

function finalizeFpsProbe() {
    const probe = fpsProbe;
    fpsProbe = null;
    camera.position.x = 0;
    const sorted = [...probe.deltas].sort((a, b) => a - b);
    const mean = sorted.length
        ? sorted.reduce((acc, v) => acc + v, 0) / sorted.length
        : 16.67;
    const p50 = sorted.length ? sorted[Math.floor(sorted.length * 0.5)] : 0;
    const p95 = sorted.length
        ? sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * 0.95))]
        : 0;
    const max = sorted.length ? sorted[sorted.length - 1] : 0;
    const report = {
        fps: Math.round((1000 / Math.max(0.1, mean)) * 10) / 10,
        p50: Math.round(p50 * 100) / 100,
        p95: Math.round(p95 * 100) / 100,
        max: Math.round(max * 100) / 100,
        drawCalls: renderer.info.render.calls,
        textures: renderer.info.memory.textures,
        paused: Boolean(probe.restorePaused),
    };
    if (probe.restorePaused) {
        state.paused = true;
        stopLoop();
    }
    emit('fpsReport', report);
    probe.resolve(report);
}

function frame(ms) {
    animationId = 0;
    if (state.paused || document.hidden) {
        sleeping = true;
        return;
    }
    const dt = lastTime ? Math.min((ms - lastTime) / 1000, 0.05) : 0.016;
    lastTime = ms;

    if (fpsProbe) {
        if (fpsProbe.lastStamp > 0)
            fpsProbe.deltas.push(ms - fpsProbe.lastStamp);
        fpsProbe.lastStamp = ms;
        camera.position.x = Math.sin(frames * 0.7) * 0.0004;
    }

    const targetShelf = state.layoutMode === 'shelf' ? 1 : 0;
    motion.shelf = ease(motion.shelf, targetShelf, dt, 7);
    motion.pullPreview = ease(motion.pullPreview, motion.pullTarget, dt, 14);

    if (!gestures.isActive() && !isScrubbing && items.length > 0) {
        state.scroll = ease(state.scroll, state.active, dt, 8);
        state.scrollVelocity *= Math.exp(-dt * 7);
        if (Math.abs(state.scrollVelocity) < 0.004) state.scrollVelocity = 0;
    }

    if (recordPool && items.length > 0) {
        recordPool.syncWindow(
            items,
            state.active,
            state.scroll,
            state.playingMediaKey,
            false,
        );
    }
    const uploadedCover = artworkPipeline.flushOneUpload(
        state.active,
        items,
        (uri, tex) => {
            recordPool?.onCoverUploaded(uri, tex);
        },
    );
    const renderedSpine = recordPool
        ? recordPool.flushOneSpine(state.active, items)
        : false;

    let activeLift = 0;
    if (openLiftAnim) {
        openLiftAnim.elapsed += dt;
        const progress = clamp(
            openLiftAnim.elapsed / openLiftAnim.duration,
            0,
            1,
        );
        activeLift = Math.sin(progress * Math.PI);
        if (progress >= 1) openLiftAnim = null;
    }

    let anyUnsettled = false;
    if (recordPool) {
        const dislikeLocked = gestures.getLock() === 'dislike';
        for (let i = 0; i < recordPool.slots.length; i += 1) {
            const slot = recordPool.slots[i];
            recordPool.animateSlot(
                slot,
                dt,
                state.scroll,
                state.active,
                motion.shelf,
                activeLift,
                motion.pullPreview,
                dislikeLocked,
            );
            if (slot.root.visible && !slot.settled) anyUnsettled = true;
        }
    }

    ruler.draw(state, findPlayingIndex());
    renderer.render(scene, camera);
    frames += 1;

    if (fpsProbe) {
        fpsProbe.remaining -= 1;
        if (fpsProbe.remaining <= 0) {
            finalizeFpsProbe();
            if (state.paused) return;
        } else {
            animationId = requestAnimationFrame(frame);
            return;
        }
    }

    if (items.length === 0) {
        settledFrames = SETTLE_THRESHOLD_FRAMES;
        stopLoop();
        return;
    }

    const hasPendingWork =
        uploadedCover ||
        renderedSpine ||
        artworkPipeline.hasPendingUploads() ||
        Boolean(recordPool?.hasPendingSpines());
    const isAnimating =
        gestures.isActive() ||
        isScrubbing ||
        openLiftAnim !== null ||
        hasPendingWork ||
        anyUnsettled ||
        Math.abs(state.scroll - state.active) > 0.001 ||
        Math.abs(state.scrollVelocity) > 0.004 ||
        Math.abs(motion.shelf - targetShelf) > 0.001 ||
        Math.abs(motion.pullPreview - motion.pullTarget) > 0.001;

    settledFrames = isAnimating ? 0 : settledFrames + 1;
    if (settledFrames >= SETTLE_THRESHOLD_FRAMES) {
        state.scroll = state.active;
        motion.shelf = targetShelf;
        motion.pullPreview = motion.pullTarget;
        ruler.draw(state, findPlayingIndex());
        renderer.render(scene, camera);
        stopLoop();
        return;
    }
    animationId = requestAnimationFrame(frame);
}

async function init() {
    try {
        const buffer = await loadBinaryAsset(GLB_ASSET_URL);
        const gltf = await new GLTFLoader().parseAsync(buffer, '');
        recordPool = createRecordPool(
            gltf.scene,
            scene,
            renderer,
            artworkPipeline,
        );
        recordPool.setTheme(!state.isDark);
        motion.shelf = state.layoutMode === 'shelf' ? 1 : 0;
        state.ready = true;
        if (queuedItems !== null) {
            const pending = queuedItems;
            const targetFocus = queuedFocus;
            queuedItems = null;
            queuedFocus = null;
            setItems(pending, targetFocus);
            for (let i = 0; i < recordPool.slots.length; i += 1) {
                recordPool.animateSlot(
                    recordPool.slots[i],
                    0.016,
                    state.scroll,
                    state.active,
                    motion.shelf,
                    0,
                    0,
                    false,
                );
            }
        } else if (queuedFocus !== null) {
            const targetFocus = queuedFocus;
            queuedFocus = null;
            setFocusedIndex(targetFocus, true);
        }
        ruler.draw(state, findPlayingIndex());
        renderer.render(scene, camera);
        emit('ready', { version: 2, webgl2: renderer.capabilities.isWebGL2 });
        if (items.length > 0 && !state.paused) wake();
    } catch (err) {
        const message = err instanceof Error ? err.message : String(err);
        errors.push(message);
        emit('error', { message });
    }
}

init();
