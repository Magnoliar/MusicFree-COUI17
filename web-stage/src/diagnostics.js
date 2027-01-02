function percentile(sorted, ratio) {
    if (sorted.length === 0) return 0;
    return sorted[
        Math.min(sorted.length - 1, Math.floor(sorted.length * ratio))
    ];
}

function createDiagnostics({
    renderer,
    scene,
    camera,
    state,
    getItems,
    getRecordPool,
    getFrames,
    getSleeping,
    getSettledFrames,
    getErrors,
    clamp,
    wake,
    stopLoop,
    emit,
}) {
    let probe = null;

    function getDiagnostics() {
        const gl = renderer.getContext();
        const recordPool = getRecordPool();
        return {
            ready: state.ready,
            webgl2: renderer.capabilities.isWebGL2,
            renderer: gl.getParameter(gl.RENDERER),
            frames: getFrames(),
            drawCalls: renderer.info.render.calls,
            triangles: renderer.info.render.triangles,
            textures: renderer.info.memory.textures,
            geometries: renderer.info.memory.geometries,
            paused: state.paused,
            sleeping: getSleeping(),
            settledFrames: getSettledFrames(),
            poolSize: recordPool ? recordPool.slots.length : 0,
            itemCount: getItems().length,
            active: state.active,
            layoutMode: state.layoutMode,
            isDark: state.isDark,
            playingMediaKey: state.playingMediaKey,
            background: `#${scene.background.getHexString()}`,
            errors: [...getErrors()],
        };
    }

    function measureFps(targetFrames = 120) {
        const count = clamp(Math.trunc(Number(targetFrames) || 120), 10, 600);
        if (probe) {
            probe.resolve({
                fps: 0,
                p50: 0,
                p95: 0,
                max: 0,
                drawCalls: renderer.info.render.calls,
                textures: renderer.info.memory.textures,
                paused: state.paused,
            });
            probe = null;
        }
        return new Promise(resolve => {
            const restorePaused = state.paused;
            probe = {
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

    function sampleFrame(ms, frameNumber) {
        if (!probe) return;
        if (probe.lastStamp > 0) probe.deltas.push(ms - probe.lastStamp);
        probe.lastStamp = ms;
        camera.position.x = Math.sin(frameNumber * 0.7) * 0.0004;
    }

    function afterRender() {
        if (!probe) return { active: false, done: false };
        probe.remaining -= 1;
        if (probe.remaining > 0) return { active: true, done: false };

        const current = probe;
        probe = null;
        camera.position.x = 0;
        const sorted = [...current.deltas].sort((a, b) => a - b);
        const mean = sorted.length
            ? sorted.reduce((acc, value) => acc + value, 0) / sorted.length
            : 16.67;
        const report = {
            fps: Math.round((1000 / Math.max(0.1, mean)) * 10) / 10,
            p50: Math.round(percentile(sorted, 0.5) * 100) / 100,
            p95: Math.round(percentile(sorted, 0.95) * 100) / 100,
            max: Math.round((sorted.at(-1) ?? 0) * 100) / 100,
            drawCalls: renderer.info.render.calls,
            textures: renderer.info.memory.textures,
            paused: Boolean(current.restorePaused),
        };
        if (current.restorePaused) {
            state.paused = true;
            stopLoop();
        }
        emit('fpsReport', report);
        current.resolve(report);
        return { active: true, done: true };
    }

    return { getDiagnostics, measureFps, sampleFrame, afterRender };
}

export { createDiagnostics };
