/**
 * 纯浏览域状态存储（与播控域、进度域、歌词域完全正交）
 * 严格守卫核心不变量 I1 / I2 / I6：绝不订阅 progressAtom、currentMusicAtom 或 lyricAtom，
 * 播放进度、切歌或歌词跳动永远不会修改浏览空间、场景、曲目列表或聚焦游标。
 */
import { atom, useAtomValue } from 'jotai';

import { getObject, getOrCreateMMKV, setObject } from '@/infra/storage';
import { atomStore } from '@/utils/atomStore';
import { coerceMusicItem, mediaKey } from '@/utils/media';

import type { MusicItem } from '@/types';
import type { MMKV } from 'react-native-mmkv';

/** 首页浏览空间 */
export type BrowseSpace = 'discover' | 'library';

/** 3D 浏览舞台陈列样式 */
export type BrowseLayoutMode = 'wave' | 'shelf';

/** 今日推荐四大场景键 */
export type DiscoverScenarioKey = 'daily' | 'night' | 'focus' | 'gems';

/** 我的曲库实体分类 */
export type LibraryKind = 'album' | 'playlist';

/** 我的曲库排序方式 */
export type LibrarySortBy = 'recent' | 'year' | 'artist';

/** 今日推荐加载状态 */
export type DiscoverLoadStatus =
    | 'idle'
    | 'loading'
    | 'refreshing'
    | 'ready'
    | 'error';

/** 曲目型浏览实体（用于今日推荐与单曲展示） */
export interface BrowseTrackEntity {
    kind: 'track';
    id: string;
    mediaKey: string;
    item: MusicItem;
    inNas: boolean;
    qualityLabel: string;
    sourceTag?: string;
}

/** 浏览舞台统一实体联合类型 */
export type BrowseEntity =
    | BrowseTrackEntity
    | {
          kind: 'localPlaylist';
          id: string;
          title: string;
          artwork?: string;
          count: number;
      }
    | {
          kind: 'starredPlaylist';
          id: string;
          title: string;
          artist?: string;
          artwork?: string;
          count?: number;
          raw: any;
      }
    | {
          kind: 'album';
          id: string;
          title: string;
          artist?: string;
          year?: string;
          artwork?: string;
          raw: any;
      };

/** 不感兴趣 3 秒可撤销槽位 */
export interface UndoDislikeSlot {
    entity: BrowseEntity;
    index: number;
    expiresAt: number;
}

/** 今日推荐空间状态快照 */
export interface DiscoverBrowseState {
    scenarioKey: DiscoverScenarioKey;
    items: readonly BrowseEntity[];
    focusedIndex: number;
    status: DiscoverLoadStatus;
    errorMessage: string | null;
    undoDislike: UndoDislikeSlot | null;
}

/** 我的曲库空间状态快照 */
export interface LibraryBrowseState {
    kind: LibraryKind;
    sortBy: LibrarySortBy;
    items: readonly BrowseEntity[];
    focusedIndex: number;
}

/** 持久化缓存 MMKV 实例标识 */
const BROWSE_CACHE_STORE_ID = 'App.browseCache';
/** 推荐缓存键前缀，按场景分桶存储 */
const DISCOVER_CACHE_KEY_PREFIX = 'discover.tracks.';
/** 最多缓存 50 首今日推荐曲目，避免冷启空白或展示假 Demo */
const MAX_CACHED_DISCOVER_TRACKS = 50;
/** 不感兴趣撤销窗口时长（毫秒） */
const UNDO_DISLIKE_TTL_MS = 3000;

const INITIAL_DISCOVER_STATE: DiscoverBrowseState = {
    scenarioKey: 'daily',
    items: [],
    focusedIndex: 0,
    status: 'idle',
    errorMessage: null,
    undoDislike: null,
};

const INITIAL_LIBRARY_STATE: LibraryBrowseState = {
    kind: 'album',
    sortBy: 'recent',
    items: [],
    focusedIndex: 0,
};

/** 三个完全独立的顶层 atom，避免曲库与推荐互相触发无意义重渲染 */
const browseSpaceAtom = atom<BrowseSpace>('discover');
const discoverBrowseAtom = atom<DiscoverBrowseState>(INITIAL_DISCOVER_STATE);
const libraryBrowseAtom = atom<LibraryBrowseState>(INITIAL_LIBRARY_STATE);

/** 惰性获取浏览缓存 MMKV 实例，避免测试或模块加载阶段产生副作用 */
let cachedMmkv: MMKV | null = null;
function getBrowseCacheStore(): MMKV {
    cachedMmkv ??= getOrCreateMMKV(BROWSE_CACHE_STORE_ID);
    return cachedMmkv;
}

/** 将焦点下标安全钳位到合法范围 [0, max(0, length - 1)] */
function clampIndex(index: number, length: number): number {
    if (length <= 0 || !Number.isFinite(index)) {
        return 0;
    }
    const intIndex = Math.trunc(index);
    if (intIndex < 0) {
        return 0;
    }
    return intIndex >= length ? length - 1 : intIndex;
}

/** 校验并还原本地缓存的推荐曲目条目，过滤损坏数据 */
function coerceCachedTrackEntity(raw: unknown): BrowseTrackEntity | null {
    if (typeof raw !== 'object' || raw === null) {
        return null;
    }
    const record = raw as Record<string, unknown>;
    if (record.kind !== 'track') {
        return null;
    }
    const item = coerceMusicItem(record.item);
    if (!item) {
        return null;
    }
    const id =
        typeof record.id === 'string' && record.id.length > 0
            ? record.id
            : item.id;
    const key =
        typeof record.mediaKey === 'string' && record.mediaKey.length > 0
            ? record.mediaKey
            : mediaKey(item);
    const qualityLabel =
        typeof record.qualityLabel === 'string' ? record.qualityLabel : '';
    const sourceTag =
        typeof record.sourceTag === 'string' && record.sourceTag.length > 0
            ? record.sourceTag
            : undefined;
    return {
        kind: 'track',
        id,
        mediaKey: key,
        item,
        inNas: Boolean(record.inNas),
        qualityLabel,
        ...(sourceTag !== undefined ? { sourceTag } : {}),
    };
}

// —— 浏览空间切换 ——

export function useBrowseSpace(): BrowseSpace {
    return useAtomValue(browseSpaceAtom);
}

export function getBrowseSpace(): BrowseSpace {
    return atomStore.get(browseSpaceAtom);
}

export function setBrowseSpace(space: BrowseSpace): void {
    if (atomStore.get(browseSpaceAtom) === space) {
        return;
    }
    atomStore.set(browseSpaceAtom, space);
}

// —— 今日推荐浏览态 ——

export function useDiscoverBrowse(): DiscoverBrowseState {
    return useAtomValue(discoverBrowseAtom);
}

export function getDiscoverBrowse(): DiscoverBrowseState {
    return atomStore.get(discoverBrowseAtom);
}

export function setDiscoverScenario(key: DiscoverScenarioKey): void {
    const prev = atomStore.get(discoverBrowseAtom);
    if (prev.scenarioKey === key) {
        return;
    }
    atomStore.set(discoverBrowseAtom, {
        ...prev,
        scenarioKey: key,
        focusedIndex: 0,
        undoDislike: null,
    });
}

export function setDiscoverItems(items: readonly BrowseEntity[]): void {
    const prev = atomStore.get(discoverBrowseAtom);
    const nextItems = [...items];
    const undoDislike =
        prev.undoDislike && prev.undoDislike.expiresAt > Date.now()
            ? prev.undoDislike
            : null;
    atomStore.set(discoverBrowseAtom, {
        ...prev,
        items: nextItems,
        focusedIndex: clampIndex(prev.focusedIndex, nextItems.length),
        undoDislike,
    });
}

export function setDiscoverFocusedIndex(index: number): void {
    const prev = atomStore.get(discoverBrowseAtom);
    const nextIndex = clampIndex(index, prev.items.length);
    if (nextIndex === prev.focusedIndex) {
        return;
    }
    atomStore.set(discoverBrowseAtom, {
        ...prev,
        focusedIndex: nextIndex,
    });
}

export function setDiscoverStatus(
    status: DiscoverLoadStatus,
    errorMessage?: string | null,
): void {
    const prev = atomStore.get(discoverBrowseAtom);
    const nextError =
        errorMessage !== undefined
            ? errorMessage
            : status === 'error'
            ? prev.errorMessage
            : null;
    if (prev.status === status && prev.errorMessage === nextError) {
        return;
    }
    atomStore.set(discoverBrowseAtom, {
        ...prev,
        status,
        errorMessage: nextError,
    });
}

/**
 * 将指定推荐实体从列表中移除，并写入 3 秒撤销槽位
 * 焦点游标按移除位置平滑修正，确保用户继续停留在相邻唱片上
 */
export function removeDiscoverItemWithUndo(id: string): UndoDislikeSlot | null {
    const prev = atomStore.get(discoverBrowseAtom);
    const index = prev.items.findIndex(item => item.id === id);
    if (index < 0) {
        return null;
    }
    const entity = prev.items[index]!;
    const nextItems = [
        ...prev.items.slice(0, index),
        ...prev.items.slice(index + 1),
    ];
    let nextFocusedIndex: number;
    if (nextItems.length === 0) {
        nextFocusedIndex = 0;
    } else if (index < prev.focusedIndex) {
        nextFocusedIndex = Math.max(0, prev.focusedIndex - 1);
    } else {
        nextFocusedIndex = Math.min(prev.focusedIndex, nextItems.length - 1);
    }
    const slot: UndoDislikeSlot = {
        entity,
        index,
        expiresAt: Date.now() + UNDO_DISLIKE_TTL_MS,
    };
    atomStore.set(discoverBrowseAtom, {
        ...prev,
        items: nextItems,
        focusedIndex: nextFocusedIndex,
        undoDislike: slot,
    });
    return slot;
}

/** 撤销最近一次不感兴趣移除操作；若超过有效期或无待撤销项则清空并返回 null */
export function undoLastDislike(): BrowseEntity | null {
    const prev = atomStore.get(discoverBrowseAtom);
    const slot = prev.undoDislike;
    if (!slot) {
        return null;
    }
    if (Date.now() > slot.expiresAt) {
        atomStore.set(discoverBrowseAtom, {
            ...prev,
            undoDislike: null,
        });
        return null;
    }
    const existingIndex = prev.items.findIndex(
        item => item.id === slot.entity.id,
    );
    if (existingIndex >= 0) {
        atomStore.set(discoverBrowseAtom, {
            ...prev,
            focusedIndex: existingIndex,
            undoDislike: null,
        });
        return prev.items[existingIndex]!;
    }
    const insertAt = Math.max(0, Math.min(slot.index, prev.items.length));
    const nextItems = [
        ...prev.items.slice(0, insertAt),
        slot.entity,
        ...prev.items.slice(insertAt),
    ];
    atomStore.set(discoverBrowseAtom, {
        ...prev,
        items: nextItems,
        focusedIndex: insertAt,
        undoDislike: null,
    });
    return slot.entity;
}

/** 主动清理不感兴趣撤销槽 */
export function clearUndoDislike(): void {
    const prev = atomStore.get(discoverBrowseAtom);
    if (prev.undoDislike === null) {
        return;
    }
    atomStore.set(discoverBrowseAtom, {
        ...prev,
        undoDislike: null,
    });
}

// —— 我的曲库浏览态 ——

export function useLibraryBrowse(): LibraryBrowseState {
    return useAtomValue(libraryBrowseAtom);
}

export function getLibraryBrowse(): LibraryBrowseState {
    return atomStore.get(libraryBrowseAtom);
}

export function setLibraryKind(kind: LibraryKind): void {
    const prev = atomStore.get(libraryBrowseAtom);
    if (prev.kind === kind) {
        return;
    }
    atomStore.set(libraryBrowseAtom, {
        ...prev,
        kind,
        focusedIndex: 0,
    });
}

export function setLibrarySortBy(sortBy: LibrarySortBy): void {
    const prev = atomStore.get(libraryBrowseAtom);
    if (prev.sortBy === sortBy) {
        return;
    }
    atomStore.set(libraryBrowseAtom, {
        ...prev,
        sortBy,
        focusedIndex: 0,
    });
}

export function setLibraryItems(items: readonly BrowseEntity[]): void {
    const prev = atomStore.get(libraryBrowseAtom);
    const nextItems = [...items];
    atomStore.set(libraryBrowseAtom, {
        ...prev,
        items: nextItems,
        focusedIndex: clampIndex(prev.focusedIndex, nextItems.length),
    });
}

export function setLibraryFocusedIndex(index: number): void {
    const prev = atomStore.get(libraryBrowseAtom);
    const nextIndex = clampIndex(index, prev.items.length);
    if (nextIndex === prev.focusedIndex) {
        return;
    }
    atomStore.set(libraryBrowseAtom, {
        ...prev,
        focusedIndex: nextIndex,
    });
}

// —— 本地推荐持久化缓存（杜绝冷启空白与假 Demo）——

/** 从本地 MMKV 读取上次缓存的推荐曲目，损坏或缺失时安全返回空数组 */
export function loadCachedDiscoverTracks(
    scenarioKey: DiscoverScenarioKey = 'daily',
): BrowseTrackEntity[] {
    try {
        const raw = getObject<unknown>(
            getBrowseCacheStore(),
            `${DISCOVER_CACHE_KEY_PREFIX}${scenarioKey}`,
        );
        if (!Array.isArray(raw)) {
            return [];
        }
        const tracks: BrowseTrackEntity[] = [];
        for (const entry of raw) {
            const parsed = coerceCachedTrackEntity(entry);
            if (parsed) {
                tracks.push(parsed);
                if (tracks.length >= MAX_CACHED_DISCOVER_TRACKS) {
                    break;
                }
            }
        }
        return tracks;
    } catch {
        return [];
    }
}

/** 将真实推荐曲目列表落盘到本地 MMKV，供下次冷启或弱网秒开水合 */
export function saveCachedDiscoverTracks(
    tracks: readonly BrowseEntity[],
    scenarioKey: DiscoverScenarioKey = 'daily',
): void {
    try {
        const onlyTracks: BrowseTrackEntity[] = [];
        for (const entity of tracks) {
            if (entity.kind === 'track') {
                onlyTracks.push(entity);
                if (onlyTracks.length >= MAX_CACHED_DISCOVER_TRACKS) {
                    break;
                }
            }
        }
        setObject(
            getBrowseCacheStore(),
            `${DISCOVER_CACHE_KEY_PREFIX}${scenarioKey}`,
            onlyTracks,
        );
    } catch {
        // 缓存写入失败静默降级，不阻断页面展示
    }
}

/** 重置全部浏览状态（仅用于单测隔离） */
export function resetBrowseStore(): void {
    atomStore.set(browseSpaceAtom, 'discover');
    atomStore.set(discoverBrowseAtom, INITIAL_DISCOVER_STATE);
    atomStore.set(libraryBrowseAtom, INITIAL_LIBRARY_STATE);
}
