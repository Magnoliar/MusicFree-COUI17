function createStageStateBridge({
    state,
    getItems,
    getRecordPool,
    getQueuedItems,
    setQueuedItems,
    getArtworkPipeline,
    getRuler,
    getLighting,
    wake,
    stopLoop,
}) {
    function setPlayingKey(mediaKey) {
        const normalized =
            typeof mediaKey === 'string' && mediaKey.length > 0
                ? mediaKey
                : null;
        if (state.playingMediaKey === normalized) return;
        state.playingMediaKey = normalized;
        getRecordPool()?.updatePlayingKey(getItems(), normalized);
        getRuler().markDirty();
        wake();
    }

    function setTheme(isDarkInput) {
        const nextDark =
            typeof isDarkInput === 'string'
                ? isDarkInput !== 'light'
                : Boolean(isDarkInput);
        if (state.isDark === nextDark) return;
        state.isDark = nextDark;
        getRuler().setTheme(nextDark);
        getLighting().applyTheme(nextDark);
        getRecordPool()?.setTheme(!nextDark);
        getRuler().markDirty();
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
        const recordPool = getRecordPool();
        const queuedItems = getQueuedItems();
        if (!state.ready || !recordPool) {
            if (queuedItems) {
                const queuedIndex = queuedItems.findIndex(
                    entry => entry.id === id,
                );
                if (queuedIndex >= 0) queuedItems[queuedIndex].artwork = uri;
            }
            return;
        }
        const items = getItems();
        const matchedIndex = items.findIndex(entry => entry.id === id);
        if (matchedIndex < 0) return;
        items[matchedIndex].artwork = uri;
        const artworkPipeline = getArtworkPipeline();
        artworkPipeline.clearFailed(uri);
        const cached = artworkPipeline.getCachedCover(uri);
        if (cached) recordPool.onCoverUploaded(uri, cached);
        else
            artworkPipeline.requestCover(
                uri,
                Math.abs(matchedIndex - state.active),
            );
        recordPool.syncWindow(
            items,
            state.active,
            state.scroll,
            state.playingMediaKey,
            false,
        );
        wake();
    }

    return { setPlayingKey, setTheme, setPaused, updateArtwork };
}

export { createStageStateBridge };
