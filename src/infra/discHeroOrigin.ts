interface DiscHeroOrigin {
    x: number;
    y: number;
    width: number;
    height: number;
    source: string;
}

let origin: (DiscHeroOrigin & { capturedAt: number }) | null = null;

function setDiscHeroOrigin(rect: DiscHeroOrigin) {
    origin =
        rect.width > 0 && rect.height > 0
            ? { ...rect, capturedAt: performance.now() }
            : null;
}

// 起点只交给紧接着打开的播放页，避免外部点播误用旧坐标。
function takeDiscHeroOrigin(): DiscHeroOrigin | null {
    const current = origin;
    origin = null;
    return current && performance.now() - current.capturedAt < 2500
        ? current
        : null;
}

export { setDiscHeroOrigin, takeDiscHeroOrigin };
export type { DiscHeroOrigin };
