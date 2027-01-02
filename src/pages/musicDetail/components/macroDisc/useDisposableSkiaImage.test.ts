/**
 * useDisposableSkiaImage & useLazyEtchedMetallicImage 原生堆零泄漏与 UI 线程 UAF 防护回归测试
 * 断言：
 * 1. HTTP(S) 走带超时 fetch + Data.fromBytes，file:///content:///裸路径走 RNFS base64 + Data.fromBase64
 * 2. 所有 SkData、源解码 SkImage、离屏 SkSurface 与 SkPaint 均在 finally 立即 1:1 dispose()
 * 3. 从 React 树摘除旧 SkImage 时绝不早于 DEFERRED_DISPOSE_DELAY_MS（64ms）同步销毁（防 UI 线程 UAF 闪退）
 * 4. 连续 50 次切歌 + 卸载后，快照 SkImage 创建数与销毁数严格 1:1 相等，零泄漏
 * 5. URI 变更瞬间立即移交 outgoing 且将当前 image 置 null，加载失败绝不残留旧歌封面
 * 6. 金属蚀刻纹理退出 Anchor M 后保留 320ms 覆盖翻盘过半，随后摘除并延迟释放，且 builder 抛错安全兜底不崩
 */
import { createElement } from 'react';
import { act, create, type ReactTestRenderer } from 'react-test-renderer';

import {
    decodeDisposableSkiaImage,
    DEFERRED_DISPOSE_DELAY_MS,
    ETCHED_EXIT_KEEP_ALIVE_MS,
    useDisposableSkiaImage,
    useLazyEtchedMetallicImage,
    type DisposableSkiaImageState,
    type DisposableSkiaRuntime,
    type EtchedLabelMeta,
} from './useDisposableSkiaImage';

import type { SkImage } from '@shopify/react-native-skia';

jest.mock('@dr.pogodin/react-native-fs', () => ({
    readFile: jest.fn(),
}));
jest.mock('@shopify/react-native-skia', () => ({
    FilterMode: { Linear: 1 },
    MipmapMode: { Linear: 2 },
    TextAlign: { Left: 0, Right: 1, Center: 2 },
    Skia: {
        Data: { fromBase64: jest.fn(), fromBytes: jest.fn() },
        Image: { MakeImageFromEncoded: jest.fn() },
        Surface: { MakeOffscreen: jest.fn() },
        Paint: jest.fn(),
        Color: (c: string) => c,
        XYWHRect: (x: number, y: number, w: number, h: number) => ({
            x,
            y,
            width: w,
            height: h,
        }),
    },
}));

interface HarnessTracker {
    dataCreated: number;
    dataDisposed: number;
    sourceCreated: number;
    sourceDisposed: number;
    surfaceCreated: number;
    surfaceDisposed: number;
    paintCreated: number;
    paintDisposed: number;
    snapshotCreated: number;
    snapshotDisposed: number;
    liveSnapshots: Set<number>;
    lastDrawnDstSide: number;
    fetchCalls: string[];
    readFileCalls: string[];
    runtime: DisposableSkiaRuntime;
    pendingResolvers: Array<() => void>;
}

function createSkiaHarness(options?: {
    sourceWidth?: number;
    sourceHeight?: number;
    manualFlush?: boolean;
    failFetch?: boolean;
}): HarnessTracker {
    const srcW = options?.sourceWidth ?? 2400;
    const srcH = options?.sourceHeight ?? 1600;
    const manualFlush = options?.manualFlush ?? false;
    const failFetch = options?.failFetch ?? false;

    let nextId = 1;
    const makeData = () => {
        tracker.dataCreated += 1;
        let disposed = false;
        return {
            dispose: () => {
                if (!disposed) {
                    disposed = true;
                    tracker.dataDisposed += 1;
                }
            },
        };
    };

    const tracker: HarnessTracker = {
        dataCreated: 0,
        dataDisposed: 0,
        sourceCreated: 0,
        sourceDisposed: 0,
        surfaceCreated: 0,
        surfaceDisposed: 0,
        paintCreated: 0,
        paintDisposed: 0,
        snapshotCreated: 0,
        snapshotDisposed: 0,
        liveSnapshots: new Set<number>(),
        lastDrawnDstSide: 0,
        fetchCalls: [],
        readFileCalls: [],
        pendingResolvers: [],
        runtime: {
            Data: {
                fromBase64: jest.fn(() => makeData() as never),
                fromBytes: jest.fn(() => makeData() as never),
            },
            readFileBase64: jest.fn((path: string) => {
                tracker.readFileCalls.push(path);
                return Promise.resolve('AAAA');
            }),
            fetchImpl: jest.fn((input: unknown) => {
                const url = String(input);
                tracker.fetchCalls.push(url);
                const buildRes = () => {
                    if (failFetch) {
                        return {
                            ok: false,
                            arrayBuffer: () =>
                                Promise.resolve(new ArrayBuffer(0)),
                        } as unknown as Response;
                    }
                    return {
                        ok: true,
                        arrayBuffer: () => Promise.resolve(new ArrayBuffer(16)),
                    } as unknown as Response;
                };
                if (manualFlush) {
                    return new Promise<Response>(resolve => {
                        tracker.pendingResolvers.push(() =>
                            resolve(buildRes()),
                        );
                    });
                }
                return Promise.resolve(buildRes());
            }) as unknown as typeof fetch,
            Image: {
                MakeImageFromEncoded: jest.fn(() => {
                    tracker.sourceCreated += 1;
                    let disposed = false;
                    return {
                        width: () => srcW,
                        height: () => srcH,
                        dispose: () => {
                            if (!disposed) {
                                disposed = true;
                                tracker.sourceDisposed += 1;
                            }
                        },
                    };
                }) as unknown as DisposableSkiaRuntime['Image']['MakeImageFromEncoded'],
            },
            Surface: {
                MakeOffscreen: jest.fn((w: number, h: number) => {
                    tracker.surfaceCreated += 1;
                    tracker.lastDrawnDstSide = w;
                    let surfaceDisposed = false;
                    return {
                        getCanvas: () => ({
                            clear: jest.fn(),
                            drawImageRectOptions: jest.fn(),
                        }),
                        flush: jest.fn(),
                        makeImageSnapshot: () => {
                            const id = nextId++;
                            tracker.snapshotCreated += 1;
                            tracker.liveSnapshots.add(id);
                            let snapDisposed = false;
                            return {
                                width: () => w,
                                height: () => h,
                                dispose: () => {
                                    if (!snapDisposed) {
                                        snapDisposed = true;
                                        tracker.snapshotDisposed += 1;
                                        tracker.liveSnapshots.delete(id);
                                    }
                                },
                            };
                        },
                        dispose: () => {
                            if (!surfaceDisposed) {
                                surfaceDisposed = true;
                                tracker.surfaceDisposed += 1;
                            }
                        },
                    };
                }) as unknown as DisposableSkiaRuntime['Surface']['MakeOffscreen'],
            },
            Paint: jest.fn(() => {
                tracker.paintCreated += 1;
                let disposed = false;
                return {
                    dispose: () => {
                        if (!disposed) {
                            disposed = true;
                            tracker.paintDisposed += 1;
                        }
                    },
                };
            }) as unknown as DisposableSkiaRuntime['Paint'],
            Color: ((c: string) =>
                c) as unknown as DisposableSkiaRuntime['Color'],
            XYWHRect: ((x: number, y: number, w: number, h: number) => ({
                x,
                y,
                width: w,
                height: h,
            })) as unknown as DisposableSkiaRuntime['XYWHRect'],
        },
    };
    return tracker;
}

async function flushMicrotasks(): Promise<void> {
    await Promise.resolve();
    await Promise.resolve();
    await Promise.resolve();
}

describe('decodeDisposableSkiaImage 多协议解码与即时资源释放', () => {
    it('远端 HTTP 封面走 fetch + fromBytes，裁剪封顶 <= 1024 并立即释放中间资源', async () => {
        const harness = createSkiaHarness({
            sourceWidth: 3200,
            sourceHeight: 2400,
        });
        const img = await decodeDisposableSkiaImage(
            'https://cdn.example/cover.jpg',
            1024,
            harness.runtime,
        );
        expect(img).not.toBeNull();
        expect(harness.fetchCalls).toEqual(['https://cdn.example/cover.jpg']);
        expect(harness.lastDrawnDstSide).toBe(1024);
        expect(harness.dataCreated).toBe(1);
        expect(harness.dataDisposed).toBe(1);
        expect(harness.sourceCreated).toBe(1);
        expect(harness.sourceDisposed).toBe(1);
        expect(harness.surfaceCreated).toBe(1);
        expect(harness.surfaceDisposed).toBe(1);
        expect(harness.paintCreated).toBe(1);
        expect(harness.paintDisposed).toBe(1);

        img?.dispose();
        expect(harness.snapshotDisposed).toBe(1);
    });

    it('file:// 含中文路径与 content:// 走 RNFS readFile(base64) + fromBase64', async () => {
        const harness = createSkiaHarness();
        const img1 = await decodeDisposableSkiaImage(
            'file:///storage/emulated/0/%E9%9F%B3%E4%B9%90/cover.jpg',
            1024,
            harness.runtime,
        );
        const img2 = await decodeDisposableSkiaImage(
            'content://media/external/audio/albumart/42',
            1024,
            harness.runtime,
        );
        expect(img1).not.toBeNull();
        expect(img2).not.toBeNull();
        expect(harness.readFileCalls).toEqual([
            '/storage/emulated/0/音乐/cover.jpg',
            'content://media/external/audio/albumart/42',
        ]);
        img1?.dispose();
        img2?.dispose();
        expect(harness.dataDisposed).toBe(2);
    });
});

describe('useDisposableSkiaImage 50 次切歌零泄漏与延迟释放验证', () => {
    let latestState: DisposableSkiaImageState | null = null;

    function Probe({
        uri,
        runtime,
    }: {
        uri: string | undefined;
        runtime: DisposableSkiaRuntime;
    }) {
        latestState = useDisposableSkiaImage(uri, 1024, runtime);
        return null;
    }

    beforeEach(() => {
        latestState = null;
        jest.useFakeTimers();
    });

    afterEach(() => {
        jest.useRealTimers();
    });

    it('连续 50 次切歌：摘除前绝不提前 dispose，延迟窗口后全部 1:1 释放零泄漏', async () => {
        const harness = createSkiaHarness();
        let renderer!: ReactTestRenderer;

        await act(async () => {
            renderer = create(
                createElement(Probe, {
                    uri: 'https://nas.local/covers/track-0.jpg',
                    runtime: harness.runtime,
                }),
            );
            await flushMicrotasks();
        });
        expect(latestState?.image).not.toBeNull();
        expect(latestState?.outgoingImage).toBeNull();

        for (let i = 1; i <= 50; i++) {
            await act(async () => {
                renderer.update(
                    createElement(Probe, {
                        uri: `https://nas.local/covers/track-${i}.jpg`,
                        runtime: harness.runtime,
                    }),
                );
                await flushMicrotasks();
            });

            // 先冲刷本次切歌触发的旧 outgoing 延迟销毁，再测本次 releaseOutgoing 绝不提前销毁
            act(() => {
                jest.advanceTimersByTime(DEFERRED_DISPOSE_DELAY_MS);
            });

            if (i % 3 === 0) {
                const disposedBefore = harness.snapshotDisposed;
                act(() => {
                    latestState?.releaseOutgoing();
                });
                // 刚调用 releaseOutgoing 时状态已摘除，但原生对象必须等待延迟窗口
                expect(latestState?.outgoingImage).toBeNull();
                expect(harness.snapshotDisposed).toBe(disposedBefore);

                act(() => {
                    jest.advanceTimersByTime(DEFERRED_DISPOSE_DELAY_MS);
                });
                expect(harness.snapshotDisposed).toBe(disposedBefore + 1);
            }

            // 活跃槽位（React 当前持有）恒 <= 2
            const heldCount =
                (latestState?.image ? 1 : 0) +
                (latestState?.outgoingImage ? 1 : 0);
            expect(heldCount).toBeLessThanOrEqual(2);
        }

        // 卸载后经过安全延迟窗口，所有 51 张快照与中间资源必须严格 1:1 归零
        act(() => {
            renderer.unmount();
        });
        act(() => {
            jest.advanceTimersByTime(DEFERRED_DISPOSE_DELAY_MS + 10);
        });

        expect(harness.liveSnapshots.size).toBe(0);
        expect(harness.snapshotCreated).toBe(51);
        expect(harness.snapshotDisposed).toBe(51);
        expect(harness.dataCreated).toBe(51);
        expect(harness.dataDisposed).toBe(51);
        expect(harness.sourceCreated).toBe(51);
        expect(harness.sourceDisposed).toBe(51);
        expect(harness.surfaceCreated).toBe(51);
        expect(harness.surfaceDisposed).toBe(51);
        expect(harness.paintCreated).toBe(51);
        expect(harness.paintDisposed).toBe(51);
    });

    it('切歌瞬间立即移交 outgoing 并清空 current，失败时不残留旧歌封面', async () => {
        const okHarness = createSkiaHarness();
        const failHarness = createSkiaHarness({ failFetch: true });
        let renderer!: ReactTestRenderer;

        await act(async () => {
            renderer = create(
                createElement(Probe, {
                    uri: 'https://nas.local/covers/ok-1.jpg',
                    runtime: okHarness.runtime,
                }),
            );
            await flushMicrotasks();
        });
        const firstImg = latestState?.image;
        expect(firstImg).not.toBeNull();

        // 切至请求失败的新曲：旧图进入 outgoing，新图立刻为 null（绝不残留旧图）
        await act(async () => {
            renderer.update(
                createElement(Probe, {
                    uri: 'https://nas.local/covers/broken-2.jpg',
                    runtime: failHarness.runtime,
                }),
            );
            await flushMicrotasks();
        });
        expect(latestState?.image).toBeNull();
        expect(latestState?.outgoingImage).toBe(firstImg);

        act(() => {
            renderer.unmount();
            jest.advanceTimersByTime(1000);
        });
        expect(okHarness.liveSnapshots.size).toBe(0);
    });

    it('乱序返回（慢请求晚于新曲完成）的过期 SkImage 立刻销毁不泄漏', async () => {
        const harness = createSkiaHarness({ manualFlush: true });
        let renderer!: ReactTestRenderer;

        act(() => {
            renderer = create(
                createElement(Probe, {
                    uri: 'https://nas.local/covers/slow-1.jpg',
                    runtime: harness.runtime,
                }),
            );
        });
        act(() => {
            renderer.update(
                createElement(Probe, {
                    uri: 'https://nas.local/covers/fast-2.jpg',
                    runtime: harness.runtime,
                }),
            );
        });

        await act(async () => {
            harness.pendingResolvers[1]?.();
            await flushMicrotasks();
        });
        expect(harness.liveSnapshots.size).toBe(1);

        await act(async () => {
            harness.pendingResolvers[0]?.();
            await flushMicrotasks();
        });
        // 迟到的第 1 首被 abort 或丢弃，绝不覆写新图也不泄漏
        expect(harness.liveSnapshots.size).toBe(1);

        act(() => {
            renderer.unmount();
        });
        act(() => {
            jest.advanceTimersByTime(DEFERRED_DISPOSE_DELAY_MS + 10);
        });
        expect(harness.liveSnapshots.size).toBe(0);
        expect(harness.snapshotCreated).toBe(harness.snapshotDisposed);
    });
});

describe('useLazyEtchedMetallicImage 懒生成、退态保留窗口与异常兜底', () => {
    beforeEach(() => {
        jest.useFakeTimers();
    });

    afterEach(() => {
        jest.useRealTimers();
    });

    it('退出 Anchor M 后保留 320ms 覆盖翻盘过半，再摘除并延迟释放，builder 抛错不崩溃', () => {
        let created = 0;
        let disposed = 0;
        const mockBuilder = jest.fn((m: EtchedLabelMeta, _s: number) => {
            if (m.title === 'THROW') {
                throw new Error('font engine unavailable');
            }
            created += 1;
            let done = false;
            return {
                dispose: () => {
                    if (!done) {
                        done = true;
                        disposed += 1;
                    }
                },
            } as unknown as SkImage;
        });

        let currentImg: SkImage | null = null;
        function Probe({
            active,
            meta,
        }: {
            active: boolean;
            meta: EtchedLabelMeta | null;
        }) {
            currentImg = useLazyEtchedMetallicImage(
                active,
                meta,
                768,
                mockBuilder,
            );
            return null;
        }

        const metaA: EtchedLabelMeta = {
            mediaKey: '["nas","1"]',
            title: '夜的第七章',
            artist: '周杰伦',
            formatLabel: 'FLAC',
            catalogLabel: 'NAS 典藏',
        };
        const metaB: EtchedLabelMeta = {
            mediaKey: '["nas","2"]',
            title: '晴天',
            artist: '周杰伦',
            formatLabel: 'FLAC',
            catalogLabel: 'NAS 典藏',
        };
        const metaThrow: EtchedLabelMeta = {
            ...metaB,
            mediaKey: '["nas","3"]',
            title: 'THROW',
        };

        let renderer!: ReactTestRenderer;
        act(() => {
            renderer = create(
                createElement(Probe, { active: false, meta: metaA }),
            );
        });
        expect(created).toBe(0);
        expect(currentImg).toBeNull();

        // 双击进入金属态 -> 懒生成 1 张
        act(() => {
            renderer.update(
                createElement(Probe, { active: true, meta: metaA }),
            );
        });
        expect(created).toBe(1);
        expect(disposed).toBe(0);
        expect(currentImg).not.toBeNull();

        // 金属态切歌 -> 先替换 state，64ms 后销毁旧图
        act(() => {
            renderer.update(
                createElement(Probe, { active: true, meta: metaB }),
            );
        });
        expect(created).toBe(2);
        expect(disposed).toBe(0);
        act(() => {
            jest.advanceTimersByTime(DEFERRED_DISPOSE_DELAY_MS);
        });
        expect(disposed).toBe(1);

        // 退出 Anchor M -> 300ms 内仍保留给翻盘动画使用，320ms 摘除，再过 64ms 释放
        act(() => {
            renderer.update(
                createElement(Probe, { active: false, meta: metaB }),
            );
        });
        act(() => {
            jest.advanceTimersByTime(ETCHED_EXIT_KEEP_ALIVE_MS - 20);
        });
        expect(currentImg).not.toBeNull();
        expect(disposed).toBe(1);

        act(() => {
            jest.advanceTimersByTime(20);
        });
        expect(currentImg).toBeNull();
        expect(disposed).toBe(1);

        act(() => {
            jest.advanceTimersByTime(DEFERRED_DISPOSE_DELAY_MS);
        });
        expect(disposed).toBe(2);

        // builder 抛错安全降级为 null，不向外抛异常
        expect(() => {
            act(() => {
                renderer.update(
                    createElement(Probe, { active: true, meta: metaThrow }),
                );
            });
        }).not.toThrow();
        expect(currentImg).toBeNull();

        act(() => {
            renderer.unmount();
            jest.advanceTimersByTime(DEFERRED_DISPOSE_DELAY_MS);
        });
        expect(created).toBe(disposed);
    });
});
