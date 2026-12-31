function discLabelIdentity(seed: string) {
    let hash = 17;
    for (const char of seed) {
        hash = (hash * 31 + char.charCodeAt(0)) % 2147483647;
    }
    return {
        finish: hash % 4,
        serial: hash.toString(16).toUpperCase().padStart(8, '0'),
        // 几何编码对应当前编号，不冒充商品条码。
        bars: Array.from({ length: 32 }, (_, i) =>
            Math.floor(hash / 2 ** i) % 2 ? `M${42 + i * 0.5} 85v3` : '',
        ).join(''),
    };
}

function discAnnulus(outer: number, inner: number) {
    return `M50 ${50 - outer}a${outer} ${outer} 0 1 1 0 ${
        2 * outer
    }a${outer} ${outer} 0 1 1 0 ${-2 * outer}Z M50 ${
        50 - inner
    }a${inner} ${inner} 0 1 0 0 ${2 * inner}a${inner} ${inner} 0 1 0 0 ${
        -2 * inner
    }Z`;
}

export { discLabelIdentity, discAnnulus };
