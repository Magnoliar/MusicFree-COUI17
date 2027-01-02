/**
 * 单曲「更多」面板中歌手与专辑跳转解析工具
 * 区分本地曲目直达 LocalCollectionDetail 与在线曲目带 3.5s 超时的精确匹配搜索
 */
import { localMusic } from '@/core/localMusic';
import { pluginManager, type Plugin } from '@/core/plugin';
import { withTimeout } from '@/infra/timer';

import type { AlbumItemBase, ArtistItem, MusicItem } from '@/types';

const DETAIL_SEARCH_TIMEOUT_MS = 3500;
const norm = (s: string | undefined) => (s ?? '').trim().toLowerCase();

function supportsDetailSearch(
    p: Plugin | undefined,
    type: 'artist' | 'album',
    method: 'getArtistWorks' | 'getAlbumInfo',
): p is Plugin {
    if (!p || !pluginManager.isEnabled(p.platform)) {
        return false;
    }
    if (
        p.supportedSearchTypes !== undefined &&
        !p.supportedSearchTypes.includes(type)
    ) {
        return false;
    }
    return p.supportedMethods.has('search') && p.supportedMethods.has(method);
}

/** 收集用于解析歌手或专辑详情的候选插件（已启用来源插件优先，启用可搜插件兜底） */
function pickDetailPlugins(
    origin: Plugin | undefined,
    type: 'artist' | 'album',
    method: 'getArtistWorks' | 'getAlbumInfo',
): Plugin[] {
    const out: Plugin[] = [];
    const seen = new Set<string>();
    for (const p of [origin, ...pluginManager.getSearchablePlugins(type)]) {
        if (supportsDetailSearch(p, type, method) && !seen.has(p.platform)) {
            seen.add(p.platform);
            out.push(p);
            if (out.length >= 3) {
                break;
            }
        }
    }
    return out;
}

/** 解析本地曲目对应的真实集合键（兼容 ALBUMARTIST 与单曲歌手不一致） */
export function resolveLocalCollectionKey(
    kind: 'artist' | 'album',
    name: string,
    artistHint: string | undefined,
): string {
    const target = norm(name);
    if (kind === 'artist') {
        const hit = localMusic
            .getCollections('artists')
            .find(c => c.kind === 'artist' && norm(c.artist) === target);
        return hit?.kind === 'artist' ? hit.artist : name;
    }
    const artistTarget = norm(artistHint);
    let fallback: string | null = null;
    for (const col of localMusic.getCollections('albums')) {
        if (col.kind !== 'album' || norm(col.album) !== target) {
            continue;
        }
        if (artistTarget && norm(col.albumArtist) === artistTarget) {
            return col.key;
        }
        fallback ??= col.key;
    }
    return fallback ?? JSON.stringify([name, artistHint ?? '']);
}

/** 优先使用来源插件精确非空 artistId/albumId，否则带 3.5s 超时精确匹配搜索 */
export async function resolveMusicDetailTarget(
    kind: 'artist' | 'album',
    item: MusicItem,
    name: string,
    artistHint: string | undefined,
    origin: Plugin | undefined,
): Promise<ArtistItem | AlbumItemBase | undefined> {
    const method = kind === 'artist' ? 'getArtistWorks' : 'getAlbumInfo';
    const rawId = (item as Record<string, unknown>)[
        kind === 'artist' ? 'artistId' : 'albumId'
    ];
    const cleanId =
        typeof rawId === 'string' || typeof rawId === 'number'
            ? String(rawId).trim()
            : '';
    if (
        cleanId.length > 0 &&
        origin &&
        pluginManager.isEnabled(origin.platform) &&
        origin.supportedMethods.has(method)
    ) {
        return kind === 'artist'
            ? {
                  platform: origin.platform,
                  id: cleanId,
                  name,
                  avatar: item.artwork,
              }
            : {
                  platform: origin.platform,
                  id: cleanId,
                  title: name,
                  artist: artistHint,
                  artwork: item.artwork,
              };
    }
    const target = norm(name);
    const artistNorm = norm(artistHint);
    for (const p of pickDetailPlugins(origin, kind, method)) {
        try {
            if (kind === 'artist') {
                const res = await withTimeout(
                    p.methods.search(name, 1, 'artist'),
                    DETAIL_SEARCH_TIMEOUT_MS,
                );
                const hit = (res?.data ?? []).find(
                    a => norm(a.name) === target,
                );
                if (hit) {
                    return hit;
                }
            } else {
                const res = await withTimeout(
                    p.methods.search(name, 1, 'album'),
                    DETAIL_SEARCH_TIMEOUT_MS,
                );
                const list = res?.data ?? [];
                const hit =
                    list.find(
                        al =>
                            norm(al.title) === target &&
                            (!artistNorm ||
                                norm(al.artist).includes(artistNorm)),
                    ) ?? list.find(al => norm(al.title) === target);
                if (hit) {
                    return hit;
                }
            }
        } catch {
            // 单个插件超时或失败时顺延尝试下一个源
        }
    }
    return undefined;
}
