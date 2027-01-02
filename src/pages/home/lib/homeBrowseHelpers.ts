/**
 * 首页浏览态纯数据转换与曲库实体派生工具
 * 严禁引入播放进度或歌词依赖；严格守卫真实音质与真实 NAS 典藏判定（不变量 I8）
 */
import { showToast } from '@/components/overlay';
import {
    getDiscoverBrowse,
    loadCachedDiscoverTracks,
    saveCachedDiscoverTracks,
    setDiscoverItems,
    setDiscoverStatus,
    type BrowseEntity,
    type BrowseTrackEntity,
    type DiscoverScenarioKey,
    type LibraryKind,
    type LibrarySortBy,
} from '@/core/browseStore';
import { localMusic } from '@/core/localMusic';
import { isTrackArchivedInNas } from '@/core/nasHoarderStore';
import {
    fetchDailyRecommendations,
    refreshDailyRecommendations,
    toPlayableMusicItem,
    type RecommendedTrack,
} from '@/core/nasRecommendClient';
import {
    LOCAL_PLAYLIST_TITLE_MAX_LENGTH,
    playlist,
    type LocalPlaylist,
    type StarredPlaylist,
} from '@/core/playlist';
import { pluginManager } from '@/core/plugin';
import { withTimeout } from '@/infra/timer';
import { mediaKey } from '@/utils/media';
import { showActionSheetPanel } from '@/widgets/overlays/ActionSheetPanel';
import { promptImportMediaFromPlugins } from '@/widgets/overlays/importMedia';
import { showTextPromptPanel } from '@/widgets/overlays/TextPromptPanel';
import { SCENARIO_PRESETS } from '@/widgets/RecommendTrackRow';

import type { AlbumItemBase, MusicItem } from '@/types';
import type { DiscBrowseStageItem } from '@/widgets/DiscBrowseStage';

export const LIBRARY_SORT_CYCLE: readonly LibrarySortBy[] = [
    'recent',
    'year',
    'artist',
];

export const LIBRARY_SORT_LABELS: Record<LibrarySortBy, string> = {
    recent: '最近',
    year: '年份',
    artist: '歌手',
};

/** 依据真实音源元数据推导音质微标，绝不伪造 FLAC */
export function deriveRealQualityLabel(
    track: RecommendedTrack,
    item: MusicItem,
): string {
    if (track.playableSource === 'navidrome') {
        return item.qualities?.super?.url ? '无损' : 'NAS';
    }
    if (item.qualities?.super) {
        return '无损';
    }
    if (item.qualities?.high) {
        return '高品';
    }
    if (item.qualities?.standard) {
        return '标准';
    }
    return item.platform || '';
}

/** 将 NAS 推荐接口条目转换为可持久化、可展示的浏览曲目实体 */
export function toBrowseTrackEntity(
    track: RecommendedTrack,
): BrowseTrackEntity {
    const item = toPlayableMusicItem(track);
    return {
        kind: 'track',
        id: track.id,
        mediaKey: mediaKey(item),
        item,
        inNas:
            track.playableSource === 'navidrome' || isTrackArchivedInNas(item),
        qualityLabel: deriveRealQualityLabel(track, item),
        sourceTag: track.origin,
    };
}

/** 将浏览域统一实体映射为 3D 无状态浏览舞台渲染项 */
export function toStageItem(entity: BrowseEntity): DiscBrowseStageItem {
    if (entity.kind === 'track') {
        return {
            id: entity.id,
            mediaKey: entity.mediaKey,
            kind: 'track',
            title: entity.item.title || '未知曲目',
            artist: entity.item.artist || '未知艺术家',
            album: entity.item.album || undefined,
            artwork: entity.item.artwork || undefined,
            inNas: entity.inNas,
            qualityLabel: entity.qualityLabel,
        };
    }
    if (entity.kind === 'localPlaylist') {
        return {
            id: entity.id,
            kind: 'localPlaylist',
            title: entity.title,
            artist: `${entity.count} 首`,
            artwork: entity.artwork,
            count: entity.count,
        };
    }
    if (entity.kind === 'starredPlaylist') {
        return {
            id: entity.id,
            kind: 'starredPlaylist',
            title: entity.title,
            artist:
                entity.artist ||
                (entity.count !== undefined
                    ? `${entity.count} 首`
                    : '收藏歌单'),
            artwork: entity.artwork,
            count: entity.count,
        };
    }
    return {
        id: entity.id,
        kind: 'album',
        title: entity.title,
        artist: entity.artist || '专辑',
        year: entity.year,
        artwork: entity.artwork,
    };
}

/** 派生「我的曲库」专辑或歌单列表并按当前排序方式整理 */
export function buildLibraryEntities(params: {
    kind: LibraryKind;
    sortBy: LibrarySortBy;
    localPlaylists: readonly LocalPlaylist[];
    starredPlaylists: readonly StarredPlaylist[];
    history: readonly MusicItem[];
}): BrowseEntity[] {
    const { kind, sortBy, localPlaylists, starredPlaylists, history } = params;
    if (kind === 'playlist') {
        const list = [
            ...localPlaylists.map(p => ({
                entity: {
                    kind: 'localPlaylist' as const,
                    id: p.id,
                    title:
                        p.kind === 'favorite'
                            ? '我喜欢的音乐'
                            : p.title.trim() || '未命名歌单',
                    artwork: p.artwork,
                    count: p.musicCount,
                },
                createdAt: p.createdAt ?? 0,
                artistKey: p.title || '',
            })),
            ...starredPlaylists.map(p => ({
                entity: {
                    kind: 'starredPlaylist' as const,
                    id: mediaKey(p),
                    title: (p.title ?? '').trim() || '未命名歌单',
                    artist: p.artist,
                    artwork: p.artwork,
                    count: p.worksNum,
                    raw: p,
                },
                createdAt: p.createdAt ?? 0,
                artistKey: p.artist || p.title || '',
            })),
        ];
        if (sortBy === 'year') {
            list.sort((a, b) => b.createdAt - a.createdAt);
        } else if (sortBy === 'artist') {
            list.sort((a, b) =>
                a.artistKey.localeCompare(b.artistKey, 'zh-Hans-CN'),
            );
        }
        return list.map(entry => entry.entity);
    }

    // 专辑视图：汇总最近播放与红心收藏中的真实专辑并去重
    const seen = new Set<string>();
    const albums: Array<{
        entity: Extract<BrowseEntity, { kind: 'album' }>;
        yearNum: number;
    }> = [];
    const sources: MusicItem[] = [...history, ...playlist.getFavoriteMusic()];
    for (const track of sources) {
        const albumTitle = (track.album ?? '').trim();
        if (!albumTitle) {
            continue;
        }
        const dedupKey = `${track.platform}::${albumTitle.toLowerCase()}`;
        if (seen.has(dedupKey)) {
            continue;
        }
        seen.add(dedupKey);
        const rawRecord = track as Record<string, unknown>;
        const rawYear =
            typeof rawRecord.year === 'string' ||
            typeof rawRecord.year === 'number'
                ? String(rawRecord.year)
                : undefined;
        const rawAlbumId =
            typeof rawRecord.albumId === 'string' ||
            typeof rawRecord.albumId === 'number'
                ? String(rawRecord.albumId)
                : '';
        albums.push({
            entity: {
                kind: 'album',
                id: dedupKey,
                title: albumTitle,
                artist: track.artist || undefined,
                year: rawYear,
                artwork: track.artwork || undefined,
                raw: {
                    platform: track.platform,
                    id: rawAlbumId,
                    title: albumTitle,
                    artist: track.artist,
                    artwork: track.artwork,
                } satisfies AlbumItemBase,
            },
            yearNum: rawYear ? Number.parseInt(rawYear, 10) || 0 : 0,
        });
        if (albums.length >= 60) {
            break;
        }
    }
    if (sortBy === 'year') {
        albums.sort((a, b) => b.yearNum - a.yearNum);
    } else if (sortBy === 'artist') {
        albums.sort((a, b) =>
            (a.entity.artist || a.entity.title).localeCompare(
                b.entity.artist || b.entity.title,
                'zh-Hans-CN',
            ),
        );
    }
    return albums.map(entry => entry.entity);
}

const DETAIL_SEARCH_TIMEOUT_MS = 3500;

/** 为本地专辑匹配 localMusic 派生出的真实复合 key（兼容 ALBUMARTIST 与单曲歌手不一致场景） */
export function resolveLocalAlbumCollectionKey(
    albumTitle: string,
    artist?: string,
): string {
    const targetAlbum = albumTitle.trim().toLowerCase();
    const targetArtist = (artist ?? '').trim().toLowerCase();
    const collections = localMusic.getCollections('albums');
    let fallbackKey: string | null = null;
    for (const col of collections) {
        if (col.kind !== 'album') {
            continue;
        }
        if (col.album.trim().toLowerCase() !== targetAlbum) {
            continue;
        }
        if (
            targetArtist &&
            col.albumArtist.trim().toLowerCase() === targetArtist
        ) {
            return col.key;
        }
        fallbackKey ??= col.key;
    }
    return fallbackKey ?? JSON.stringify([albumTitle, artist ?? '']);
}

/** 判定插件是否已启用并声明支持指定搜索类型 */
function supportsSearchType(
    p: ReturnType<typeof pluginManager.getByPlatform>,
    type: 'album',
): p is NonNullable<ReturnType<typeof pluginManager.getByPlatform>> {
    if (!p || !pluginManager.isEnabled(p.platform)) {
        return false;
    }
    if (
        p.supportedSearchTypes !== undefined &&
        !p.supportedSearchTypes.includes(type)
    ) {
        return false;
    }
    return (
        p.supportedMethods.has('search') &&
        p.supportedMethods.has('getAlbumInfo')
    );
}

/** 解析曲库专辑实体对应的插件 AlbumItemBase，带超时与严格匹配保护 */
export async function resolveLibraryAlbumItem(
    entity: Extract<BrowseEntity, { kind: 'album' }>,
): Promise<AlbumItemBase | null> {
    const raw = entity.raw as AlbumItemBase | undefined;
    const rawId =
        typeof raw?.id === 'string' || typeof raw?.id === 'number'
            ? String(raw.id).trim()
            : '';
    if (raw && rawId.length > 0) {
        const direct = pluginManager.getByPlatform(raw.platform);
        if (
            direct &&
            pluginManager.isEnabled(direct.platform) &&
            direct.supportedMethods.has('getAlbumInfo')
        ) {
            return { ...raw, id: rawId };
        }
    }
    const origin = raw?.platform
        ? pluginManager.getByPlatform(raw.platform)
        : undefined;
    const candidates = [
        supportsSearchType(origin, 'album') ? origin : undefined,
        ...pluginManager.getSearchablePlugins('album'),
    ].filter(
        (p, idx, arr): p is NonNullable<typeof p> =>
            p !== undefined &&
            arr.indexOf(p) === idx &&
            supportsSearchType(p, 'album'),
    );
    const targetTitle = entity.title.trim().toLowerCase();
    const targetArtist = (entity.artist ?? '').trim().toLowerCase();
    for (const p of candidates.slice(0, 3)) {
        try {
            const res = await withTimeout(
                p.methods.search(entity.title, 1, 'album'),
                DETAIL_SEARCH_TIMEOUT_MS,
            );
            const list = res?.data ?? [];
            const hit =
                list.find(
                    al =>
                        al.title.trim().toLowerCase() === targetTitle &&
                        (!targetArtist ||
                            (al.artist ?? '')
                                .trim()
                                .toLowerCase()
                                .includes(targetArtist)),
                ) ??
                list.find(al => al.title.trim().toLowerCase() === targetTitle);
            if (hit) {
                return hit;
            }
        } catch {
            // 单个插件搜索超时或失败时顺延尝试下一个源
        }
    }
    return null;
}

/** 拉取指定场景推荐并处理缓存水合与错误兜底，返回是否仍为最新请求 */
export async function fetchDiscoverScenarioWithCache(params: {
    scenarioKey: DiscoverScenarioKey;
    forceRefresh: boolean;
    seq: number;
    getCurrentSeq: () => number;
}): Promise<void> {
    const { scenarioKey, forceRefresh, seq, getCurrentSeq } = params;
    const preset =
        SCENARIO_PRESETS.find(p => p.key === scenarioKey) ??
        SCENARIO_PRESETS[0];

    if (!forceRefresh) {
        const cached = loadCachedDiscoverTracks(scenarioKey);
        if (cached.length > 0) {
            setDiscoverItems(cached);
            setDiscoverStatus('refreshing', null);
        } else {
            setDiscoverItems([]);
            setDiscoverStatus('loading', null);
        }
    } else {
        const hasItems = getDiscoverBrowse().items.length > 0;
        setDiscoverStatus(hasItems ? 'refreshing' : 'loading', null);
    }

    try {
        const res =
            scenarioKey === 'daily' && !forceRefresh
                ? await fetchDailyRecommendations(false)
                : await refreshDailyRecommendations({
                      scenarioPrompt: preset.prompt,
                      syncPlanB: scenarioKey === 'daily',
                  });
        if (seq !== getCurrentSeq()) {
            return;
        }
        const entities = (res.tracks ?? [])
            .slice(0, 50)
            .map(toBrowseTrackEntity);
        setDiscoverItems(entities);
        saveCachedDiscoverTracks(entities, scenarioKey);
        setDiscoverStatus('ready', null);
        if (forceRefresh && entities.length > 0) {
            showToast(`已更新 ${entities.length} 首推荐`, { type: 'success' });
        }
    } catch (err) {
        if (seq !== getCurrentSeq()) {
            return;
        }
        const msg = err instanceof Error ? err.message : '推荐服务暂未连通';
        if (getDiscoverBrowse().items.length > 0) {
            setDiscoverStatus('ready', null);
            if (forceRefresh) {
                showToast(msg, { type: 'error' });
            }
        } else {
            setDiscoverStatus('error', msg);
        }
    }
}

/** 打开曲库「新建与导入」弹层 */
export function openCreateOrImportPlaylistSheet(
    onOpenRecommendPlaylists: () => void,
): void {
    showActionSheetPanel({
        title: '新建与导入',
        items: [
            {
                icon: 'folder-plus',
                label: '新建本地歌单',
                onPress: () => {
                    showTextPromptPanel<string>({
                        title: '新建歌单',
                        placeholder: '输入歌单名称',
                        maxLength: LOCAL_PLAYLIST_TITLE_MAX_LENGTH,
                        onSubmit: async rawName => {
                            const clean = rawName.trim();
                            if (!clean) {
                                return { ok: false };
                            }
                            try {
                                const id = await playlist.createLocalPlaylist({
                                    title: clean,
                                });
                                showToast('歌单已创建', { type: 'success' });
                                return { ok: true, result: id };
                            } catch {
                                showToast('创建失败', { type: 'error' });
                                return { ok: false };
                            }
                        },
                    });
                },
            },
            {
                icon: 'import',
                label: '导入歌单链接',
                onPress: () => promptImportMediaFromPlugins('playlist'),
            },
            {
                icon: 'link',
                label: '导入单曲链接',
                onPress: () => promptImportMediaFromPlugins('music'),
            },
            {
                icon: 'flame',
                label: '推荐歌单广场',
                onPress: onOpenRecommendPlaylists,
            },
        ],
    });
}
