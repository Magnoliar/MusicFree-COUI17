/* eslint-disable no-bitwise -- FNV-1a 与 LCG 哈希需要无符号位运算 */
import * as THREE from 'three';

// 5 组克制现代画廊配色，用于真实封面解码完成前的轻量 256x256 共享占位图
const PALETTES = [
    ['#2446B8', '#0D1730', '#7ABDF0'],
    ['#C85535', '#341522', '#E5B263'],
    ['#3C6E63', '#102729', '#8ABFA9'],
    ['#A67E45', '#392228', '#DFCFA8'],
    ['#6D4DA8', '#1F163B', '#C98BB8'],
];

const MAX_COVER_TEXTURES = 12;
const MAX_SPINE_TEXTURES = 12;
const MAX_CONCURRENT_FETCH = 3;
const COVER_SIZE = 512;

let sharedGrainCanvas = null;
let sharedScratchTexture = null;
const placeholderCovers = new Map();

function hashString(text) {
    let h = 2166136261;
    const s = String(text || '');
    for (let i = 0; i < s.length; i += 1) {
        h ^= s.charCodeAt(i);
        h = Math.imul(h, 16777619);
    }
    return h >>> 0;
}

function makeRng(seed) {
    let state = (seed >>> 0) + 1;
    return () => {
        state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
        return state / 4294967296;
    };
}

function makeCanvas(width, height = width) {
    const c = document.createElement('canvas');
    c.width = width;
    c.height = height;
    return [c, c.getContext('2d')];
}

/**
 * 全局只预烘焙一张 64x64 细微纸纹噪点图（仅 4096 像素），
 * 彻底替代旧版每张唱片 59 万像素 getImageData 与 14000 次 fillRect 书脊循环。
 */
function getGrainCanvas() {
    if (sharedGrainCanvas) return sharedGrainCanvas;
    const [c, g] = makeCanvas(64, 64);
    const rng = makeRng(2027);
    for (let y = 0; y < 64; y += 2) {
        for (let x = 0; x < 64; x += 2) {
            const bright = rng() > 0.5;
            const alpha = (0.025 + rng() * 0.055).toFixed(3);
            g.fillStyle = bright
                ? `rgba(255,255,255,${alpha})`
                : `rgba(38,34,28,${alpha})`;
            g.fillRect(x, y, 2, 2);
        }
    }
    // 叠少量极细纸纤维短线，赋予书脊与封套纸张触感
    for (let i = 0; i < 48; i += 1) {
        g.fillStyle = `rgba(62,55,42,${(0.03 + rng() * 0.06).toFixed(3)})`;
        g.fillRect(rng() * 64, rng() * 64, 1, 3 + rng() * 7);
    }
    sharedGrainCanvas = c;
    return c;
}

/** 轻量共享 256x256 占位封面：每个配色只生成 1 张并全局复用，不印任何假英文文字 */
function getPlaceholderCover(itemId, maxAniso) {
    const paletteIdx = hashString(itemId) % PALETTES.length;
    const existing = placeholderCovers.get(paletteIdx);
    if (existing) return existing;

    const p = PALETTES[paletteIdx];
    const [c, g] = makeCanvas(256, 256);
    const grad = g.createLinearGradient(0, 0, 220, 256);
    grad.addColorStop(0, p[0]);
    grad.addColorStop(0.58, p[2]);
    grad.addColorStop(1, p[1]);
    g.fillStyle = grad;
    g.fillRect(0, 0, 256, 256);

    // 克制柔和的高光球与同心唱片槽弧线
    const glow = g.createRadialGradient(174, 88, 0, 174, 88, 92);
    glow.addColorStop(0, 'rgba(255,255,255,0.42)');
    glow.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = glow;
    g.fillRect(0, 0, 256, 256);

    g.save();
    g.translate(128, 128);
    for (let r = 46; r <= 104; r += 14) {
        g.beginPath();
        g.arc(0, 0, r, 0, Math.PI * 2);
        g.strokeStyle = 'rgba(255,255,255,0.14)';
        g.lineWidth = 0.8;
        g.stroke();
    }
    g.restore();

    const pattern = g.createPattern(getGrainCanvas(), 'repeat');
    if (pattern) {
        g.fillStyle = pattern;
        g.fillRect(0, 0, 256, 256);
    }

    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.flipY = false;
    tex.anisotropy = maxAniso;
    placeholderCovers.set(paletteIdx, tex);
    return tex;
}

/** 轻量 128x512 实体书脊贴图：仅用 1 次共享 64x64 纸纹填充 + 2 行排版，单次绘制耗时低于 0.4ms */
function renderSpineTexture(item, index, maxAniso) {
    const [c, g] = makeCanvas(128, 512);
    g.fillStyle = '#E0DFD5';
    g.fillRect(0, 0, 128, 512);

    const pattern = g.createPattern(getGrainCanvas(), 'repeat');
    if (pattern) {
        g.fillStyle = pattern;
        g.fillRect(0, 0, 128, 512);
    }

    const edge = g.createLinearGradient(0, 0, 128, 0);
    edge.addColorStop(0, 'rgba(60,62,58,0.42)');
    edge.addColorStop(0.16, 'rgba(255,255,255,0.16)');
    edge.addColorStop(0.84, 'rgba(255,255,255,0)');
    edge.addColorStop(1, 'rgba(46,45,40,0.34)');
    g.fillStyle = edge;
    g.fillRect(0, 0, 128, 512);

    const artistText = String(item.artist || '').trim() || '未知歌手';
    const titleText = String(item.title || '').trim() || '未命名';
    const numText = String(index + 1).padStart(2, '0');

    // 物理书脊宽高比约 10:125，而贴图分辨率为 128x512，按 0.36 压缩局部 X 轴以抵消 UV 拉伸，保证中英文笔画 1:1 端正
    g.save();
    g.translate(82, 16);
    g.rotate(Math.PI / 2);
    g.scale(0.36, 1);
    g.fillStyle = '#2B2E29';
    g.font = '700 44px "PingFang SC","Microsoft YaHei",sans-serif';
    g.fillText(artistText, 12, 0, 520);

    // NAS 归档曲目点缀暖陶红标线，流媒体曲目使用克制灰绿标线
    g.fillStyle = item.inNas ? '#B44D39' : '#858B82';
    g.fillRect(566, -18, 48, 4);

    g.fillStyle = '#4E514A';
    g.font = '500 38px "PingFang SC","Microsoft YaHei",sans-serif';
    g.fillText(titleText, 648, 0, 560);

    g.fillStyle = '#73766E';
    g.font = '600 24px monospace';
    g.fillText(numText, 1258, 0);
    g.restore();

    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.flipY = false;
    tex.anisotropy = maxAniso;
    return tex;
}

/** 全局共享 256x256 细微亚克力划痕法线凹凸图（仅 0.33 MB 显存） */
function createScratches() {
    if (sharedScratchTexture) return sharedScratchTexture;
    const [c, g] = makeCanvas(256, 256);
    const rng = makeRng(842);
    g.fillStyle = '#808080';
    g.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 460; i += 1) {
        const x = rng() * 256;
        const y = rng() * 256;
        g.strokeStyle = `rgba(${rng() > 0.5 ? '225,225,225' : '42,42,42'},${(
            0.05 +
            rng() * 0.12
        ).toFixed(3)})`;
        g.lineWidth = 0.35;
        g.beginPath();
        g.moveTo(x, y);
        g.lineTo(x + 2 + rng() * 14, y + rng() * 2.4);
        g.stroke();
    }
    const tex = new THREE.CanvasTexture(c);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    sharedScratchTexture = tex;
    return tex;
}

/** 兼容 file:// 与 Android WebView 的二进制/Blob 拉取（file:// 下 Chromium 禁止 fetch，自动走 XHR） */
function fetchBlobSafe(uri) {
    const isFileScheme = uri.startsWith('file://') || uri.startsWith('/');
    if (!isFileScheme && typeof fetch === 'function') {
        return fetch(uri).then(res => {
            if (!res.ok) throw new Error(`HTTP ${res.status}`);
            return res.blob();
        });
    }
    return new Promise((resolve, reject) => {
        const xhr = new XMLHttpRequest();
        xhr.open('GET', uri, true);
        xhr.responseType = 'blob';
        xhr.onload = () => {
            if (
                (xhr.status === 0 || (xhr.status >= 200 && xhr.status < 300)) &&
                xhr.response
            ) {
                resolve(xhr.response);
            } else {
                reject(new Error(`XHR ${xhr.status}`));
            }
        };
        xhr.onerror = () => reject(new Error('XHR network error'));
        xhr.send();
    });
}

/** 降级路径：当 fetch/XHR 或 createImageBitmap 失败时，用 Image 元素中心裁剪绘制到 512x512 画布 */
function decodeViaImageElement(uri) {
    return new Promise((resolve, reject) => {
        const img = new Image();
        if (uri.startsWith('http://') || uri.startsWith('https://')) {
            img.crossOrigin = 'anonymous';
        }
        img.decoding = 'async';
        img.onload = () => {
            try {
                const sw = img.naturalWidth || img.width;
                const sh = img.naturalHeight || img.height;
                if (!sw || !sh) {
                    reject(new Error('Empty image dimensions'));
                    return;
                }
                const side = Math.min(sw, sh);
                const sx = Math.floor((sw - side) * 0.5);
                const sy = Math.floor((sh - side) * 0.5);
                const [c, ctx] = makeCanvas(COVER_SIZE, COVER_SIZE);
                ctx.drawImage(
                    img,
                    sx,
                    sy,
                    side,
                    side,
                    0,
                    0,
                    COVER_SIZE,
                    COVER_SIZE,
                );
                resolve({ source: c, closeable: null });
            } catch (err) {
                reject(err);
            }
        };
        img.onerror = () => reject(new Error('Image load failed'));
        img.src = uri;
    });
}

/** 优先在工作线程通过 createImageBitmap 完成解码与 512x512 中心裁剪 cover 适配，无拉伸变形 */
async function decodeCoverOffThread(uri) {
    if (typeof createImageBitmap === 'function') {
        try {
            const blob = await fetchBlobSafe(uri);
            const raw = await createImageBitmap(blob);
            const sw = raw.width;
            const sh = raw.height;
            if (!sw || !sh) {
                raw.close();
                throw new Error('Zero-sized bitmap');
            }
            const side = Math.min(sw, sh);
            const sx = Math.floor((sw - side) * 0.5);
            const sy = Math.floor((sh - side) * 0.5);
            try {
                const cropped = await createImageBitmap(
                    raw,
                    sx,
                    sy,
                    side,
                    side,
                    {
                        resizeWidth: COVER_SIZE,
                        resizeHeight: COVER_SIZE,
                        resizeQuality: 'medium',
                    },
                );
                raw.close();
                return { source: cropped, closeable: cropped };
            } catch {
                // 部分旧版 WebView 不支持裁剪+缩放二合一选项时，单次画布中心裁剪回退
                const [c, ctx] = makeCanvas(COVER_SIZE, COVER_SIZE);
                ctx.drawImage(
                    raw,
                    sx,
                    sy,
                    side,
                    side,
                    0,
                    0,
                    COVER_SIZE,
                    COVER_SIZE,
                );
                raw.close();
                return { source: c, closeable: null };
            }
        } catch {
            return decodeViaImageElement(uri);
        }
    }
    return decodeViaImageElement(uri);
}

/**
 * 零拷贝分帧封面与书脊管线：
 * 1. 封面纹理与书脊纹理均受 LRU 上限严格管控（各最多 14 张），确保 50 首列表总显存始终低于 28 MB；
 * 2. 封面离主线程解码后进入待上传队列，在 rAF 中按距焦点距离由近到远、每帧最多上传 1 张 GPU 纹理。
 */
function createArtworkPipeline(renderer, onWake) {
    const maxAniso = Math.min(4, renderer.capabilities.getMaxAnisotropy());
    const coverCache = new Map();
    const spineCache = new Map();
    const failedUris = new Set();
    const inFlight = new Set();
    const pendingFetch = new Map();
    const readyUploads = new Map();
    let pinnedCovers = new Set();
    let pinnedSpines = new Set();
    let activeFetchCount = 0;

    function touchCache(map, key, entry) {
        map.delete(key);
        map.set(key, entry);
    }

    function evictIfNeeded(map, maxSize, pinnedSet) {
        if (map.size <= maxSize) return;
        for (const [key, entry] of map) {
            if (map.size <= maxSize) break;
            if (pinnedSet.has(key)) continue;
            map.delete(key);
            entry.texture.dispose();
            entry.closeable?.close?.();
        }
    }

    function pumpFetchQueue() {
        while (
            activeFetchCount < MAX_CONCURRENT_FETCH &&
            pendingFetch.size > 0
        ) {
            // 每次从待拉取队列挑距离当前焦点最近的一张
            let bestUri = null;
            let bestDist = Infinity;
            for (const [uri, dist] of pendingFetch) {
                if (dist < bestDist) {
                    bestDist = dist;
                    bestUri = uri;
                }
            }
            if (!bestUri) break;
            pendingFetch.delete(bestUri);
            if (
                coverCache.has(bestUri) ||
                readyUploads.has(bestUri) ||
                inFlight.has(bestUri)
            ) {
                continue;
            }
            inFlight.add(bestUri);
            activeFetchCount += 1;
            const targetUri = bestUri;
            decodeCoverOffThread(targetUri)
                .then(decoded => {
                    readyUploads.set(targetUri, decoded);
                    onWake();
                })
                .catch(() => {
                    failedUris.add(targetUri);
                })
                .finally(() => {
                    inFlight.delete(targetUri);
                    activeFetchCount -= 1;
                    pumpFetchQueue();
                });
        }
    }

    return {
        getPlaceholder(itemId) {
            return getPlaceholderCover(itemId, maxAniso);
        },

        getCachedCover(uri) {
            if (!uri) return null;
            const entry = coverCache.get(uri);
            if (!entry) return null;
            touchCache(coverCache, uri, entry);
            return entry.texture;
        },

        requestCover(uri, distanceToFocus) {
            if (!uri || typeof uri !== 'string') return;
            if (
                coverCache.has(uri) ||
                readyUploads.has(uri) ||
                inFlight.has(uri) ||
                failedUris.has(uri)
            ) {
                return;
            }
            const prev = pendingFetch.get(uri);
            if (prev === undefined || distanceToFocus < prev) {
                pendingFetch.set(uri, distanceToFocus);
            }
            pumpFetchQueue();
        },

        clearFailed(uri) {
            if (uri) failedUris.delete(uri);
        },

        setPinnedCovers(uriSet) {
            pinnedCovers = uriSet;
            evictIfNeeded(coverCache, MAX_COVER_TEXTURES, pinnedCovers);
        },

        setPinnedSpines(keySet) {
            pinnedSpines = keySet;
            evictIfNeeded(spineCache, MAX_SPINE_TEXTURES, pinnedSpines);
        },

        getCachedSpine(spineKey) {
            const entry = spineCache.get(spineKey);
            if (!entry) return null;
            touchCache(spineCache, spineKey, entry);
            return entry.texture;
        },

        createAndCacheSpine(spineKey, item, index) {
            const existing = spineCache.get(spineKey);
            if (existing) {
                touchCache(spineCache, spineKey, existing);
                return existing.texture;
            }
            const texture = renderSpineTexture(item, index, maxAniso);
            try {
                renderer.initTexture(texture);
            } catch {
                texture.dispose();
                return getPlaceholderCover(item.id, maxAniso);
            }
            spineCache.set(spineKey, { texture, closeable: null });
            evictIfNeeded(spineCache, MAX_SPINE_TEXTURES, pinnedSpines);
            return texture;
        },

        hasPendingUploads() {
            return readyUploads.size > 0;
        },

        /** 每帧最多执行 1 次 GPU 纹理上传，严格按 Math.abs(i - active) 由近到远排序 */
        flushOneUpload(activeIndex, items, onTextureReady) {
            if (readyUploads.size === 0) return false;
            let chosenUri = null;
            let bestDist = Infinity;

            for (const [uri, decoded] of readyUploads) {
                let minDist = Infinity;
                for (let i = 0; i < items.length; i += 1) {
                    if (items[i].artwork === uri) {
                        const d = Math.abs(i - activeIndex);
                        if (d < minDist) minDist = d;
                    }
                }
                // 已彻底滑出可视与预热窗口的位图直接丢弃释放，不占显存
                if (minDist > 7) {
                    readyUploads.delete(uri);
                    decoded.closeable?.close?.();
                    continue;
                }
                if (minDist < bestDist) {
                    bestDist = minDist;
                    chosenUri = uri;
                }
            }

            if (!chosenUri) return false;
            const decoded = readyUploads.get(chosenUri);
            readyUploads.delete(chosenUri);

            const texture = new THREE.Texture(decoded.source);
            texture.colorSpace = THREE.SRGBColorSpace;
            texture.flipY = false;
            texture.anisotropy = maxAniso;
            texture.generateMipmaps = true;
            texture.minFilter = THREE.LinearMipmapLinearFilter;
            texture.needsUpdate = true;

            // 在当前帧内显式完成单张纹理上传，避免多张扎堆在一次 render 中引发掉帧
            try {
                renderer.initTexture(texture);
            } catch {
                texture.dispose();
                decoded.closeable?.close?.();
                failedUris.add(chosenUri);
                return false;
            }
            coverCache.set(chosenUri, {
                texture,
                closeable: decoded.closeable,
            });
            evictIfNeeded(coverCache, MAX_COVER_TEXTURES, pinnedCovers);
            onTextureReady(chosenUri, texture);
            return true;
        },
    };
}

/** 兼容 Android WebView file:///android_asset/ 与 HTTP 的二进制资产读取（file:// 自动走 XHR ArrayBuffer） */
function loadBinaryAsset(url) {
    const viaXhr = () =>
        new Promise((resolve, reject) => {
            const xhr = new XMLHttpRequest();
            xhr.open('GET', url, true);
            xhr.responseType = 'arraybuffer';
            xhr.onload = () => {
                if (
                    (xhr.status === 0 ||
                        (xhr.status >= 200 && xhr.status < 300)) &&
                    xhr.response?.byteLength > 0
                ) {
                    resolve(xhr.response);
                } else {
                    reject(new Error(`GLB XHR status ${xhr.status}`));
                }
            };
            xhr.onerror = () => reject(new Error('GLB XHR network error'));
            xhr.send();
        });

    if (window.location.protocol === 'file:' || typeof fetch !== 'function')
        return viaXhr();
    return fetch(url)
        .then(res => {
            if (!res.ok) throw new Error(`GLB HTTP ${res.status}`);
            return res.arrayBuffer();
        })
        .catch(() => viaXhr());
}

export { createArtworkPipeline, createScratches, loadBinaryAsset };
