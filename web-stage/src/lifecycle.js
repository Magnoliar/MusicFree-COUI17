function installStageLifecycle({
    windowRef,
    documentRef,
    canvas,
    renderer,
    camera,
    ruler,
    lighting,
    state,
    errors,
    clamp,
    wake,
    stopLoop,
    emit,
    onViewportResize,
}) {
    let viewportWidth = 1;
    let viewportHeight = 1;

    function resize() {
        viewportWidth = Math.max(1, windowRef.innerWidth);
        viewportHeight = Math.max(1, windowRef.innerHeight);
        const aspect = viewportWidth / viewportHeight;
        onViewportResize(viewportWidth, viewportHeight);
        renderer.setSize(viewportWidth, viewportHeight, false);
        camera.aspect = aspect;
        camera.position.z = Math.min(
            11.2,
            Math.max(7.8, 3.3 / Math.max(aspect * 0.6306, 0.28)),
        );
        const yFactor = clamp((aspect - 0.55) / 0.25, 0, 1);
        camera.position.y = 0.24 + (0.14 - 0.24) * yFactor;
        camera.updateProjectionMatrix();
        ruler.markDirty();
        wake();
    }

    windowRef.addEventListener('resize', resize);
    resize();
    windowRef.addEventListener('error', event => {
        errors.push(event.message);
        emit('error', { message: event.message });
    });
    documentRef.addEventListener('visibilitychange', () => {
        if (documentRef.hidden) stopLoop();
        else if (!state.paused) wake();
    });
    canvas.addEventListener('webglcontextlost', event => {
        event.preventDefault();
        stopLoop();
        emit('contextLost');
    });
    canvas.addEventListener('webglcontextrestored', () => {
        lighting.rebuildEnv(!state.isDark);
        if (!state.paused) wake();
        emit('contextRestored');
    });
}

export { installStageLifecycle };
