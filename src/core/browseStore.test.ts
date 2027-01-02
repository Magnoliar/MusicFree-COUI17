/**
 * 纯浏览域状态存储与 NAS 曲目状态隔离订阅单测
 * 覆盖核心不变量 I1 / I2 / I6：播放进度、切歌、歌词变更绝不触发浏览状态改写或重渲染
 */
import { createElement, Fragment } from 'react';
import { act, create, type ReactTestRenderer } from 'react-test-renderer';

import {
    currentMusicAtom,
    playbackStateAtom,
    progressAtom,
    queueAtom,
} from '@/core/player/store';
import { atomStore } from '@/utils/atomStore';
import { mediaKey } from '@/utils/media';

import {
    clearUndoDislike,
    getBrowseSpace,
    getDiscoverBrowse,
    getLibraryBrowse,
    loadCachedDiscoverTracks,
    removeDiscoverItemWithUndo,
    resetBrowseStore,
    saveCachedDiscoverTracks,
    setBrowseSpace,
    setDiscoverFocusedIndex,
    setDiscoverItems,
    setDiscoverScenario,
    setDiscoverStatus,
    setLibraryFocusedIndex,
    setLibraryItems,
    setLibraryKind,
    setLibrarySortBy,
    undoLastDislike,
    useBrowseSpace,
    useDiscoverBrowse,
    useLibraryBrowse,
    type BrowseEntity,
    type BrowseTrackEntity,
} from './browseStore';
import {
    isTrackArchivedInNas,
    publishHoarderState,
    useTrackNasStatus,
    type TrackNasStatus,
} from './nasHoarderStore';

import type { MusicItem } from '@/types';

const mockStorageMap = new Map<string, unknown>();

jest.mock('react-native-mmkv', () => ({
    useMMKVObject: () => [undefined],
}));

jest.mock('@/infra/timer', () => ({
    withTimeout: (promise: Promise<unknown>) => promise,
}));

jest.mock('@/infra/storage', () => ({
    getOrCreateMMKV: () => ({
        addOnValueChangedListener: () => ({ remove: () => undefined }),
    }),
    getObject: (_mmkv: unknown, key: string) => mockStorageMap.get(key),
    setObject: (_mmkv: unknown, key: string, value: unknown) => {
        if (value === undefined) {
            mockStorageMap.delete(key);
        } else {
            mockStorageMap.set(key, value);
        }
        return true;
    },
}));

jest.mock('@/native/audioEngine', () => ({
    PlaybackState: {
        Idle: 'idle',
        Playing: 'playing',
        Paused: 'paused',
        Buffering: 'buffering',
    },
}));

function makeSong(id: string, platform = 'demo'): MusicItem {
    return {
        platform,
        id,
        title: `曲目 ${id}`,
        artist: `歌手 ${id}`,
        album: `专辑 ${id}`,
    } as MusicItem;
}

function makeTrackEntity(
    id: string,
    overrides: Partial<BrowseTrackEntity> = {},
): BrowseTrackEntity {
    const item = makeSong(id, overrides.item?.platform ?? 'demo');
    return {
        kind: 'track',
        id,
        mediaKey: mediaKey(item),
        item,
        inNas: false,
        qualityLabel: 'SQ',
        ...overrides,
    };
}

beforeEach(() => {
    jest.useRealTimers();
    mockStorageMap.clear();
    resetBrowseStore();
    publishHoarderState({
        tasks: [],
        knownKeys: new Set(),
        isProcessing: false,
        activeEndpoint: 'offline',
        activeEndpointUrl: null,
    });
});

describe('browseStore 正交隔离（不变量 I1 / I2 / I6）', () => {
    it('每 250ms 触发播放进度、切歌与队列变更时，BrowseState 零变更且组件零重渲染', () => {
        const tracks = [
            makeTrackEntity('t1'),
            makeTrackEntity('t2'),
            makeTrackEntity('t3'),
        ];
        setDiscoverItems(tracks);
        setDiscoverFocusedIndex(2);
        setLibraryItems([
            {
                kind: 'localPlaylist',
                id: 'pl-1',
                title: '夜间歌单',
                count: 12,
            },
        ]);

        let spaceRenders = 0;
        let discoverRenders = 0;
        let libraryRenders = 0;

        function SpaceProbe() {
            useBrowseSpace();
            spaceRenders += 1;
            return null;
        }
        function DiscoverProbe() {
            useDiscoverBrowse();
            discoverRenders += 1;
            return null;
        }
        function LibraryProbe() {
            useLibraryBrowse();
            libraryRenders += 1;
            return null;
        }

        let renderer: ReactTestRenderer | undefined;
        act(() => {
            renderer = create(
                createElement(
                    Fragment,
                    null,
                    createElement(SpaceProbe),
                    createElement(DiscoverProbe),
                    createElement(LibraryProbe),
                ),
            );
        });

        const baseSpace = spaceRenders;
        const baseDiscover = discoverRenders;
        const baseLibrary = libraryRenders;

        // 模拟连续 20 次播放进度推进、切歌、状态切换与队列更新
        act(() => {
            for (let tick = 1; tick <= 20; tick += 1) {
                atomStore.set(progressAtom, {
                    position: tick * 0.25,
                    duration: 240,
                    buffered: tick * 0.5,
                });
                atomStore.set(
                    currentMusicAtom,
                    makeSong(`playing-${tick % 3}`),
                );
                atomStore.set(
                    playbackStateAtom,
                    (tick % 2 === 0 ? 'playing' : 'paused') as never,
                );
                atomStore.set(queueAtom, [makeSong(`playing-${tick}`)]);
            }
        });

        expect(spaceRenders - baseSpace).toBe(0);
        expect(discoverRenders - baseDiscover).toBe(0);
        expect(libraryRenders - baseLibrary).toBe(0);
        expect(getDiscoverBrowse().focusedIndex).toBe(2);
        expect(getDiscoverBrowse().items).toHaveLength(3);
        expect(getDiscoverBrowse().items[2]?.id).toBe('t3');

        act(() => renderer?.unmount());
    });
});

describe('browseStore 状态流转与 3 秒不感兴趣撤销', () => {
    it('空间、场景、状态与曲库排序切换准确且自动钳位游标', () => {
        setBrowseSpace('library');
        expect(getBrowseSpace()).toBe('library');

        setDiscoverItems([makeTrackEntity('a'), makeTrackEntity('b')]);
        setDiscoverFocusedIndex(99);
        expect(getDiscoverBrowse().focusedIndex).toBe(1);
        setDiscoverFocusedIndex(-5);
        expect(getDiscoverBrowse().focusedIndex).toBe(0);

        setDiscoverStatus('error', 'NAS 连接超时');
        expect(getDiscoverBrowse().status).toBe('error');
        expect(getDiscoverBrowse().errorMessage).toBe('NAS 连接超时');
        setDiscoverStatus('ready');
        expect(getDiscoverBrowse().errorMessage).toBeNull();

        setDiscoverFocusedIndex(1);
        setDiscoverScenario('night');
        expect(getDiscoverBrowse().scenarioKey).toBe('night');
        expect(getDiscoverBrowse().focusedIndex).toBe(0);

        setLibraryKind('playlist');
        setLibrarySortBy('artist');
        setLibraryItems([
            { kind: 'localPlaylist', id: 'p1', title: '一', count: 1 },
            { kind: 'localPlaylist', id: 'p2', title: '二', count: 2 },
        ]);
        setLibraryFocusedIndex(1);
        expect(getLibraryBrowse().kind).toBe('playlist');
        expect(getLibraryBrowse().sortBy).toBe('artist');
        expect(getLibraryBrowse().focusedIndex).toBe(1);
    });

    it('移除指定推荐曲后支持 3 秒内原位撤销，超时自动失效', () => {
        jest.useFakeTimers();
        jest.setSystemTime(new Date('2027-01-02T10:00:00Z'));

        const items = [
            makeTrackEntity('t1'),
            makeTrackEntity('t2'),
            makeTrackEntity('t3'),
        ];
        setDiscoverItems(items);
        setDiscoverFocusedIndex(1);

        const slot = removeDiscoverItemWithUndo('t2');
        expect(slot).not.toBeNull();
        expect(slot?.index).toBe(1);
        expect(getDiscoverBrowse().items.map(i => i.id)).toEqual(['t1', 't3']);
        expect(getDiscoverBrowse().focusedIndex).toBe(1);

        // 2 秒内撤销：恢复原位并聚焦回来
        jest.advanceTimersByTime(2000);
        const restored = undoLastDislike();
        expect(restored?.id).toBe('t2');
        expect(getDiscoverBrowse().items.map(i => i.id)).toEqual([
            't1',
            't2',
            't3',
        ]);
        expect(getDiscoverBrowse().focusedIndex).toBe(1);
        expect(getDiscoverBrowse().undoDislike).toBeNull();

        // 再次移除并超过 3 秒：撤销失效
        removeDiscoverItemWithUndo('t3');
        expect(getDiscoverBrowse().focusedIndex).toBe(1);
        jest.advanceTimersByTime(3500);
        expect(undoLastDislike()).toBeNull();
        expect(getDiscoverBrowse().undoDislike).toBeNull();

        // clearUndoDislike 立即清理
        removeDiscoverItemWithUndo('t1');
        expect(getDiscoverBrowse().undoDislike).not.toBeNull();
        clearUndoDislike();
        expect(getDiscoverBrowse().undoDislike).toBeNull();
    });
});

describe('browseStore 本地推荐持久化缓存', () => {
    it('按场景存取真实推荐曲目，自动过滤非曲目与损坏数据并截断至 50 首', () => {
        const mixed: BrowseEntity[] = [
            ...Array.from({ length: 55 }, (_, i) =>
                makeTrackEntity(`track-${i}`),
            ),
            { kind: 'localPlaylist', id: 'pl', title: '不应入缓存', count: 3 },
        ];
        saveCachedDiscoverTracks(mixed, 'daily');

        const loaded = loadCachedDiscoverTracks('daily');
        expect(loaded).toHaveLength(50);
        expect(loaded[0]?.id).toBe('track-0');
        expect(loaded[49]?.id).toBe('track-49');

        // 写入脏数据也不崩溃
        mockStorageMap.set('discover.tracks.night', [
            null,
            { kind: 'track', id: 'bad', item: { title: '缺 platform 和 id' } },
            makeTrackEntity('valid-night'),
        ]);
        const nightLoaded = loadCachedDiscoverTracks('night');
        expect(nightLoaded).toHaveLength(1);
        expect(nightLoaded[0]?.id).toBe('valid-night');
    });
});

describe('nasHoarderStore 按曲目隔离订阅与真实归档判定', () => {
    it('后台更新曲目 A 的 NAS 状态时，订阅曲目 B 的组件零重渲染', () => {
        const songA = makeSong('song-a');
        const songB = makeSong('song-b');
        const keyA = mediaKey(songA);
        const keyB = mediaKey(songB);

        const renders = { a: 0, b: 0, bByRef: 0 };
        const latest: Record<string, TrackNasStatus> = {};

        function ProbeString({
            label,
            targetKey,
        }: {
            label: 'a' | 'b';
            targetKey: string;
        }) {
            latest[label] = useTrackNasStatus(targetKey);
            renders[label] += 1;
            return null;
        }

        function ProbeRef() {
            // 故意传全新字面量对象，验证不会破坏 useMemo 选择器稳定性
            latest.bByRef = useTrackNasStatus({
                platform: songB.platform,
                id: songB.id,
            });
            renders.bByRef += 1;
            return null;
        }

        let renderer: ReactTestRenderer | undefined;
        act(() => {
            renderer = create(
                createElement(
                    Fragment,
                    null,
                    createElement(ProbeString, { label: 'a', targetKey: keyA }),
                    createElement(ProbeString, { label: 'b', targetKey: keyB }),
                    createElement(ProbeRef),
                ),
            );
        });

        const base = { ...renders };

        act(() => {
            publishHoarderState({
                tasks: [],
                knownKeys: new Set([keyA]),
                isProcessing: false,
                activeEndpoint: 'lan',
                activeEndpointUrl: 'http://192.168.50.36:3105',
            });
        });

        expect(latest.a).toBe('in_nas');
        expect(latest.b).toBe('none');
        expect(latest.bByRef).toBe('none');
        expect(renders.a - base.a).toBe(1);
        expect(renders.b - base.b).toBe(0);
        expect(renders.bByRef - base.bByRef).toBe(0);

        expect(isTrackArchivedInNas(songA)).toBe(true);
        expect(isTrackArchivedInNas(keyA)).toBe(true);
        expect(isTrackArchivedInNas(songB)).toBe(false);
        expect(isTrackArchivedInNas(makeSong('nav-1', 'Navidrome'))).toBe(true);

        act(() => renderer?.unmount());
    });
});
