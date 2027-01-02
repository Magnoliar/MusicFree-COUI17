function createStageLayout({ state, getFrames, getMotion, getRuler, wake }) {
    function setLayout(mode) {
        if ((mode !== 'wave' && mode !== 'shelf') || state.layoutMode === mode)
            return;
        state.layoutMode = mode;
        if (getFrames() === 0) {
            getMotion().shelf = mode === 'shelf' ? 1 : 0;
        }
        getRuler().markDirty();
        wake();
    }

    return { setLayout };
}

export { createStageLayout };
