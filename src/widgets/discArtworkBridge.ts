/* eslint-disable no-bitwise -- base64 编码需要位拼接 */
import { readFile } from '@dr.pogodin/react-native-fs';

type ArtworkInput = { id: string; artwork?: string };

const MAX_CACHE = 24;
const cache = new Map<string, string>();
const pending = new Set<string>();
const queue: Array<{
    item: ArtworkInput;
    resolve: (value: string | null) => void;
}> = [];
let active = 0;

function remember(id: string, value: string): string {
    cache.delete(id);
    cache.set(id, value);
    while (cache.size > MAX_CACHE) cache.delete(cache.keys().next().value!);
    return value;
}

function bytesToBase64(bytes: Uint8Array): string {
    const alphabet =
        'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
    let output = '';
    for (let index = 0; index < bytes.length; index += 3) {
        const a = bytes[index] ?? 0;
        const b = bytes[index + 1] ?? 0;
        const c = bytes[index + 2] ?? 0;
        const n = (a << 16) | (b << 8) | c;
        output += alphabet[(n >>> 18) & 63];
        output += alphabet[(n >>> 12) & 63];
        output += index + 1 < bytes.length ? alphabet[(n >>> 6) & 63] : '=';
        output += index + 2 < bytes.length ? alphabet[n & 63] : '=';
    }
    return output;
}

async function loadArtwork(url: string): Promise<string | null> {
    if (url.startsWith('data:image/')) return url;
    if (url.startsWith('file://')) {
        const base64 = await readFile(url.replace('file://', ''), 'base64');
        return `data:image/jpeg;base64,${base64}`;
    }
    const response = await fetch(url);
    if (!response.ok) return null;
    const contentType = response.headers.get('content-type') || 'image/jpeg';
    const bytes = new Uint8Array(await response.arrayBuffer());
    return `data:${contentType};base64,${bytesToBase64(bytes)}`;
}

function pump(): void {
    while (active < 3 && queue.length > 0) {
        const next = queue.shift()!;
        active += 1;
        loadArtwork(next.item.artwork || '')
            .then(value => {
                if (value) remember(next.item.id, value);
                next.resolve(value);
            })
            .catch(() => next.resolve(null))
            .finally(() => {
                active -= 1;
                pending.delete(next.item.id);
                pump();
            });
    }
}

export function getCachedArtwork(id: string): string | null {
    const value = cache.get(id);
    if (!value) return null;
    cache.delete(id);
    cache.set(id, value);
    return value;
}

export function prefetchArtwork(item: ArtworkInput): Promise<string | null> {
    if (!item.artwork) return Promise.resolve(null);
    const cached = getCachedArtwork(item.id);
    if (cached) return Promise.resolve(cached);
    if (pending.has(item.id)) return Promise.resolve(null);
    pending.add(item.id);
    return new Promise(resolve => {
        queue.push({ item, resolve });
        pump();
    });
}

export function clearArtworkCache(): void {
    cache.clear();
}
