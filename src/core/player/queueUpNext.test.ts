/**
 * 商业级优先待播队列（Priority Up Next）、拖拽重排与搜索插播不毁队列单测
 */
import { createElement } from 'react';
import { act, create, type ReactTestRenderer } from 'react-test-renderer';

import { atomStore } from '@/utils/atomStore';

import { PlayQueue } from './queue';
import { upNextCountAtom } from './store';

jest.mock('@/core/recommendFeedbackTracker', () => ({
    recommendFeedbackTracker: {
        onPauseOrStop: jest.fn(),
        onManualSkipNext: jest.fn(),
        onManualSkipPrevious: jest.fn(),
    },
}));

jest.mock('@/native/audioEngine', () => ({
    audioEngine: {
        setCustomNotificationButtons: jest.fn(),
        onCustomNotificationButton: jest.fn(() => () => undefined),
        getCacheSize: jest.fn(async () => 0),
        clearCache: jest.fn(async () => undefined),
        setMixWithOthers: jest.fn(),
    },
    isPlaybackActive: () => false,
    PlaybackState: { Idle: 'idle', Playing: 'playing', Paused: 'paused' },
}));

jest.mock('@/infra/timer', () => ({
    delay: () => new Promise<void>(() => {}),
}));

jest.mock('./sourceCache', () => ({
    SourceCache: class {},
    sourceCacheKey: () => '',
}));

jest.mock('./sourceResolver', () => ({
    SourceResolver: class {},
}));

let mockCapturedHooks:
    | {
          onCurrentChange: (item: MusicItem | null) => void;
      }
    | undefined;

const mockSlotPlay = jest.fn(async (item: MusicItem) => {
    mockCapturedHooks?.onCurrentChange(item);
});
const mockSlotRefreshNext = jest.fn(async () => undefined);
const mockSlotReset = jest.fn(async () => {
    mockCapturedHooks?.onCurrentChange(null);
});

jest.mock('./slots', () => ({
    SlotController: class {
        constructor(deps: {
            hooks: { onCurrentChange: (item: MusicItem | null) => void };
        }) {
            mockCapturedHooks = deps.hooks;
        }
        setup = jest.fn(async () => undefined);
        play = (item: MusicItem) => mockSlotPlay(item);
        refreshNext = () => mockSlotRefreshNext();
        reset = () => mockSlotReset();
        setRate = jest.fn(async () => undefined);
        load = jest.fn(async (item: MusicItem) => {
            mockCapturedHooks?.onCurrentChange(item);
        });
        seekTo = jest.fn(async () => undefined);
        resume = jest.fn(async () => undefined);
        pause = jest.fn(async () => undefined);
        skipToNext = jest.fn(async () => undefined);
        skipToPrevious = jest.fn(async () => undefined);
        reloadCurrentWithPreferredQuality = jest.fn(async () => undefined);
        updateCurrentMeta = jest.fn(async () => undefined);
    },
}));

jest.mock('./session', () => ({
    PlayerSession: class {
        read = () => ({
            queue: [],
            queueOriginalOrder: undefined,
            currentMusic: null,
            position: 0,
            duration: 0,
            repeatMode: 'QUEUE',
            playbackRate: 1,
        });
        saveQueue = jest.fn();
        saveCurrentMusic = jest.fn();
        savePosition = jest.fn((s: number) => s);
        saveDuration = jest.fn((s: number) => s);
        saveRepeatMode = jest.fn();
        savePlaybackRate = jest.fn();
    },
}));

import { Player, useUpNextCount } from '.';

import type { IConfig } from '@/core/config';
import type { IMediaMeta } from '@/core/mediaMeta';
import type { IPluginManager } from '@/core/plugin';
import type { MusicItem } from '@/types';

function song(id: string): MusicItem {
    return {
        platform: 'demo',
        id,
        title: `Song ${id}`,
        artist: 'Artist',
    } as MusicItem;
}

function makePlayer(): Player {
    const config = {
        get: () => undefined,
        getStored: () => undefined,
        set: jest.fn(),
        isValid: () => false,
        subscribe: () => () => undefined,
    } as unknown as IConfig;
    const pluginManager = {
        getByMediaItem: () => undefined,
    } as unknown as IPluginManager;
    return new Player({
        config,
        pluginManager,
        mediaMeta: {} as unknown as IMediaMeta,
    });
}

function ids(items: readonly MusicItem[]): string[] {
    return items.map(item => item.id);
}

beforeEach(() => {
    jest.clearAllMocks();
    mockCapturedHooks = undefined;
    atomStore.set(upNextCountAtom, 0);
});

describe('PlayQueue.move 边界与索引一致性', () => {
    it('前移、后移保持索引表与顺序精确一致，非法下标安全忽略', () => {
        const q = new PlayQueue();
        q.replace([song('a'), song('b'), song('c'), song('d')]);

        expect(q.move(-1, 2)).toBe(false);
        expect(q.move(0, 4)).toBe(false);
        expect(q.move(1, 1)).toBe(false);

        expect(q.move(3, 1)).toBe(true);
        expect(ids(q.items)).toEqual(['a', 'd', 'b', 'c']);
        expect(q.indexOf(song('d'))).toBe(1);
        expect(q.indexOf(song('c'))).toBe(3);
        expect(q.originalOrder).toEqual([0, 1, 2, 3]);

        expect(q.move(0, 2)).toBe(true);
        expect(ids(q.items)).toEqual(['d', 'b', 'a', 'c']);
        expect(q.indexOf(song('a'))).toBe(2);
        expect(q.originalOrder).toEqual([0, 1, 2, 3]);
    });

    it('随机模式下 syncOriginalOrder=false 保留原始名次供退出随机恢复', () => {
        const q = new PlayQueue();
        q.replace([song('a'), song('b'), song('c')]);

        expect(q.move(2, 0, { syncOriginalOrder: false })).toBe(true);
        expect(ids(q.items)).toEqual(['c', 'a', 'b']);

        q.restoreOrder();
        expect(ids(q.items)).toEqual(['a', 'b', 'c']);
    });

    it('非随机模式下在 insertAfter 后再 move，应完全归一原始名次防重启回退', () => {
        const q = new PlayQueue();
        q.replace([song('a'), song('b'), song('c'), song('d')]);
        // insertAfter 给新插入曲目分配更高 insertionOrder
        q.insertAfter(song('a'), [song('x')]);
        // 当前顺序：[a, x, b, c, d]
        expect(q.move(4, 2)).toBe(true);
        // 移动后：[a, x, d, b, c]
        expect(ids(q.items)).toEqual(['a', 'x', 'd', 'b', 'c']);
        expect(q.originalOrder).toEqual([0, 1, 2, 3, 4]);
        q.restoreOrder();
        expect(ids(q.items)).toEqual(['a', 'x', 'd', 'b', 'c']);
    });
});

describe('Player Priority Up Next 队列语义', () => {
    it('enqueueUpNext 按 FIFO 插入 currentIndex + upNextCount 后且不打断当前播放', async () => {
        const p = makePlayer();
        await p.replaceQueueAndPlay(song('b'), [
            song('a'),
            song('b'),
            song('c'),
            song('d'),
        ]);
        mockSlotPlay.mockClear();
        mockSlotRefreshNext.mockClear();

        await p.enqueueUpNext(song('x'));
        expect(ids(p.getQueue())).toEqual(['a', 'b', 'x', 'c', 'd']);
        expect(p.getUpNextCount()).toBe(1);
        expect(mockSlotPlay).not.toHaveBeenCalled();
        expect(mockSlotRefreshNext).toHaveBeenCalledTimes(1);

        await p.enqueueUpNext(song('y'));
        expect(ids(p.getQueue())).toEqual(['a', 'b', 'x', 'y', 'c', 'd']);
        expect(p.getUpNextCount()).toBe(2);
        expect(mockSlotPlay).not.toHaveBeenCalled();

        // enqueueAtEnd 追加到队尾，不影响优先待播区计数
        await p.enqueueAtEnd(song('z'));
        expect(ids(p.getQueue())).toEqual(['a', 'b', 'x', 'y', 'c', 'd', 'z']);
        expect(p.getUpNextCount()).toBe(2);

        // 播放自然前移进入优先待播区：自动递减
        mockCapturedHooks?.onCurrentChange(song('x'));
        expect(p.getUpNextCount()).toBe(1);
        mockCapturedHooks?.onCurrentChange(song('y'));
        expect(p.getUpNextCount()).toBe(0);
        mockCapturedHooks?.onCurrentChange(song('c'));
        expect(p.getUpNextCount()).toBe(0);
    });

    it('空队列时 enqueueUpNext 加载首首曲目为暂停当前曲', async () => {
        const p = makePlayer();
        await p.enqueueUpNext(song('x'));

        expect(ids(p.getQueue())).toEqual(['x']);
        expect(p.getCurrentMusic()?.id).toBe('x');
        expect(p.getUpNextCount()).toBe(0);
        expect(mockSlotPlay).not.toHaveBeenCalled();
    });

    it('enqueueUpNext 处理已在队列中的曲目（当前曲 / 前置曲 / 优先区内 / 后置曲）', async () => {
        const p = makePlayer();
        await p.replaceQueueAndPlay(song('b'), [
            song('a'),
            song('b'),
            song('c'),
            song('d'),
        ]);
        await p.enqueueUpNext(song('x'));
        // 队列：[a, b(cur), x(upNext), c, d], upNextCount=1

        // 1. 目标是当前曲：安全忽略
        await p.enqueueUpNext(song('b'));
        expect(ids(p.getQueue())).toEqual(['a', 'b', 'x', 'c', 'd']);
        expect(p.getUpNextCount()).toBe(1);

        // 2. 目标位于 currentIndex 之前：移到优先区尾部，计数 +1
        await p.enqueueUpNext(song('a'));
        expect(ids(p.getQueue())).toEqual(['b', 'x', 'a', 'c', 'd']);
        expect(p.getUpNextCount()).toBe(2);

        // 3. 目标已在优先区内：移至优先区尾部，不重复递增计数
        await p.enqueueUpNext(song('x'));
        expect(ids(p.getQueue())).toEqual(['b', 'a', 'x', 'c', 'd']);
        expect(p.getUpNextCount()).toBe(2);

        // 4. 目标位于优先区之后：提入优先区尾部，计数 +1
        await p.enqueueUpNext(song('d'));
        expect(ids(p.getQueue())).toEqual(['b', 'a', 'x', 'd', 'c']);
        expect(p.getUpNextCount()).toBe(3);
    });

    it('insertAndPlayPreserveQueue 插播新曲不毁原队列且保留已有优先待播区', async () => {
        const p = makePlayer();
        await p.replaceQueueAndPlay(song('b'), [
            song('a'),
            song('b'),
            song('c'),
        ]);
        await p.enqueueUpNext(song('x'));
        await p.enqueueUpNext(song('y'));
        // 队列：[a, b(cur), x, y, c], upNextCount=2

        await p.insertAndPlayPreserveQueue(song('search-hit'));
        expect(ids(p.getQueue())).toEqual([
            'a',
            'b',
            'search-hit',
            'x',
            'y',
            'c',
        ]);
        expect(p.getCurrentMusic()?.id).toBe('search-hit');
        expect(p.getUpNextCount()).toBe(2);

        // 已在队列中的曲目：直接跳播，不重复插入也不抹掉队列
        await p.insertAndPlayPreserveQueue(song('y'));
        expect(ids(p.getQueue())).toEqual([
            'a',
            'b',
            'search-hit',
            'x',
            'y',
            'c',
        ]);
        expect(p.getCurrentMusic()?.id).toBe('y');
        expect(p.getUpNextCount()).toBe(0);
    });

    it('moveInQueue 维护当前曲指针、优先待播区边界并刷新 next 槽', async () => {
        const p = makePlayer();
        await p.replaceQueueAndPlay(song('b'), [
            song('a'),
            song('b'),
            song('c'),
        ]);
        await p.enqueueUpNext(song('x'));
        await p.enqueueUpNext(song('y'));
        // 队列：[a(0), b(1, cur), x(2), y(3), c(4)], upNextCount=2
        mockSlotRefreshNext.mockClear();

        // 在优先区内交换 x 与 y：计数维持 2
        await p.moveInQueue(2, 3);
        expect(ids(p.getQueue())).toEqual(['a', 'b', 'y', 'x', 'c']);
        expect(p.getCurrentIndex()).toBe(1);
        expect(p.getUpNextCount()).toBe(2);
        expect(mockSlotRefreshNext).toHaveBeenCalledTimes(1);

        // 将 c(4) 拖入优先区位置 2：计数增为 3
        await p.moveInQueue(4, 2);
        expect(ids(p.getQueue())).toEqual(['a', 'b', 'c', 'y', 'x']);
        expect(p.getUpNextCount()).toBe(3);

        // 将 x(4) 拖到队列开头 0（移出优先区）：当前曲下标右移且计数减为 2
        await p.moveInQueue(4, 0);
        expect(ids(p.getQueue())).toEqual(['x', 'a', 'b', 'c', 'y']);
        expect(p.getCurrentIndex()).toBe(2);
        expect(p.getUpNextCount()).toBe(2);
    });

    it('clearQueue、replaceQueueAndPlay、removeFromQueue 与 useUpNextCount 均准确同步', async () => {
        const p = makePlayer();
        let observedHookValue = -1;

        function Probe() {
            observedHookValue = useUpNextCount();
            return null;
        }

        let renderer: ReactTestRenderer | undefined;
        act(() => {
            renderer = create(createElement(Probe));
        });

        await act(async () => {
            await p.replaceQueueAndPlay(song('a'), [song('a'), song('b')]);
            await p.enqueueUpNext(song('x'));
            await p.enqueueUpNext(song('y'));
        });
        expect(observedHookValue).toBe(2);

        // 删除优先区内一首：计数减 1
        await act(async () => {
            await p.removeFromQueue(song('x'));
        });
        expect(p.getUpNextCount()).toBe(1);
        expect(observedHookValue).toBe(1);

        // 单曲循环同曲重放不消耗优先区
        act(() => {
            mockCapturedHooks?.onCurrentChange(song('a'));
        });
        expect(p.getUpNextCount()).toBe(1);

        // 清空队列：优先区归零
        await act(async () => {
            await p.clearQueue();
        });
        expect(p.getUpNextCount()).toBe(0);
        expect(observedHookValue).toBe(0);

        // 显式替换队列：优先区归零
        await act(async () => {
            await p.replaceQueueAndPlay(song('a'), [song('a'), song('b')]);
            await p.enqueueUpNext(song('x'));
        });
        expect(observedHookValue).toBe(1);
        await act(async () => {
            await p.replaceQueueAndPlay(song('m'), [song('m'), song('n')]);
        });
        expect(p.getUpNextCount()).toBe(0);
        expect(observedHookValue).toBe(0);

        act(() => renderer?.unmount());
    });

    it('enqueueNext 过滤当前曲并准确累加优先待播计数，不把当前曲误移队尾', async () => {
        const p = makePlayer();
        await p.replaceQueueAndPlay(song('b'), [
            song('a'),
            song('b'),
            song('c'),
        ]);
        await p.enqueueUpNext(song('x'));
        // 队列：[a, b(cur), x(upNext), c], upNextCount=1

        // 批量包含 current(b)、已在优先区的 x、新曲 y 与重复 y
        await p.enqueueNext([song('b'), song('y'), song('x'), song('y')]);
        expect(ids(p.getQueue())).toEqual(['a', 'b', 'y', 'x', 'c']);
        expect(p.getCurrentIndex()).toBe(1);
        expect(p.getUpNextCount()).toBe(2);
    });

    it('insertAndPlayPreserveQueue 期间若先到达旧槽 onCurrentChange，不误清待消费的 override', async () => {
        const p = makePlayer();
        await p.replaceQueueAndPlay(song('b'), [
            song('a'),
            song('b'),
            song('c'),
        ]);
        await p.enqueueUpNext(song('x'));
        await p.enqueueUpNext(song('y'));
        // 队列：[a, b(cur), x, y, c], upNextCount=2

        mockSlotPlay.mockImplementationOnce(async (item: MusicItem) => {
            // 模拟切歌前先到达一次滞后的其他曲目 onCurrentChange，再到达本次目标曲
            mockCapturedHooks?.onCurrentChange(song('c'));
            mockCapturedHooks?.onCurrentChange(item);
        });

        await p.insertAndPlayPreserveQueue(song('search-hit'));
        expect(p.getCurrentMusic()?.id).toBe('search-hit');
        expect(p.getUpNextCount()).toBe(2);
    });

    it('当前曲不在队列（curIdx === -1）时 enqueueUpNext 钳位为 0 不越界', async () => {
        const p = makePlayer();
        await p.replaceQueueAndPlay(song('a'), [song('a'), song('b')]);
        // 模拟引擎上报一首不在队列内的外部曲目
        mockCapturedHooks?.onCurrentChange(song('foreign'));
        expect(p.getCurrentIndex()).toBe(-1);

        await p.enqueueUpNext(song('x'));
        expect(p.getUpNextCount()).toBe(0);
    });
});
