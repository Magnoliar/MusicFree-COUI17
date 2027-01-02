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

export { normalizeItem };
