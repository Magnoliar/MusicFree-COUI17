import { NasHoarder } from '@/core/nasHoarder';
import {
    INGEST_URL_TIMEOUT_MS,
    requestIngestByUrl,
} from '@/core/nasIntakeClient';

import type { IConfig } from '@/core/config';
import type { IPluginManager, Plugin } from '@/core/plugin';
import type { NetworkClass } from '@/infra/network';
import type { MusicItem, QualityKey } from '@/types';
import type { MMKV } from 'react-native-mmkv';

jest.mock('react-native-mmkv', () => ({
    useMMKVObject: () => [undefined],
}));
jest.mock('@/infra/network', () => ({
    onNetworkClassChange: jest.fn(() => () => {}),
}));
jest.mock('@/infra/storage', () => ({
    getOrCreateMMKV: () => mockCreateFakeMMKV(),
    getObject: <T>(mmkv: MMKV, key: string): T | undefined => {
        const raw = mmkv.getString(key);
        return raw ? (JSON.parse(raw) as T) : undefined;
    },
    setObject: (mmkv: MMKV, key: string, value: unknown): boolean => {
        if (value === undefined) {
            mmkv.remove(key);
            return true;
        }
        mmkv.set(key, JSON.stringify(value));
        return true;
    },
}));
jest.mock('@/infra/timer', () => ({
    withTimeout: <T>(promise: Promise<T>) => promise,
}));

function mockCreateFakeMMKV(): MMKV {
    const store = new Map<string, string>();
    return {
        getString: (k: string) => store.get(k),
        set: (k: string, v: string) => {
            store.set(k, v);
        },
        remove: (k: string) => {
            store.delete(k);
        },
        addOnValueChangedListener: () => ({ remove: () => {} }),
    } as unknown as MMKV;
}

function makeJsonResponse(body: unknown, status = 200): Response {
    return {
        ok: status >= 200 && status < 300,
        status,
        json: async () => body,
    } as unknown as Response;
}

function makeTrack(patch: Partial<MusicItem> = {}): MusicItem {
    return {
        platform: 'qq',
        id: 'qq-100',
        title: '声音的隐喻',
        artist: '徐佳莹',
        album: '声音的隐喻',
        artwork: 'https://img/cover.jpg',
        duration: 200,
        ...patch,
    };
}

function createHoarderHarness(opts?: {
    configOver?: Record<string, unknown>;
    fetchImpl?: typeof fetch;
    pluginQualities?: Partial<Record<QualityKey, string>> | null;
}) {
    const configValues: Record<string, unknown> = {
        'nas.navidromePlatform': 'Navidrome',
        'nas.lanUrl': 'http://192.168.50.36:3105',
        'nas.wanUrl': 'https://music6.pigggg.fun:18443',
        'nas.wanFallbackUrl': 'https://music.pigggg.fun',
        'nas.token': 'secret-token-xyz',
        'nas.hoardOnDownload': true,
        'nas.hoardOnFavorite': true,
        'nas.hoardOnPlaylistAdd': true,
        'nas.hoardOnPlay80': true,
        'nas.preferLosslessForNas': true,
        'basic.defaultPlayQuality': 'low',
        ...(opts?.configOver ?? {}),
    };
    const config = {
        get: (key: string) => configValues[key],
    } as unknown as IConfig;

    const getMediaSourceMock = jest.fn(
        async (_item: MusicItem, q: QualityKey) => {
            if (opts?.pluginQualities === null) {
                return null;
            }
            const map = opts?.pluginQualities ?? {
                super: 'https://cdn.example/lossless.flac',
                high: 'https://cdn.example/320.mp3',
                standard: 'https://cdn.example/128.mp3',
                low: 'https://cdn.example/64.mp3',
            };
            const url = map[q];
            return url
                ? {
                      url,
                      quality: q,
                      headers: { Referer: 'https://cdn.example' },
                  }
                : null;
        },
    );

    const onlinePlugin = {
        platform: 'qq',
        supportedMethods: new Set(['getMediaSource', 'getLyric']),
        methods: {
            getMediaSource: getMediaSourceMock,
            getLyric: jest.fn(async () => ({ rawLrc: '[00:01.00]测试歌词' })),
        },
    } as unknown as Plugin;

    const pluginManager = {
        pickSourcePlugin: (item: MusicItem) =>
            item.platform === 'qq' ? onlinePlugin : undefined,
        getByMediaItem: (item: MusicItem) =>
            item.platform === 'qq' ? onlinePlugin : undefined,
    } as unknown as IPluginManager;

    const netListeners = new Set<(n: NetworkClass) => void>();
    const storage = mockCreateFakeMMKV();
    const fetchMock = (opts?.fetchImpl ??
        jest.fn(async (url: string) => {
            if (url.endsWith('/api/intake/health')) {
                return makeJsonResponse({
                    status: 'ok',
                    version: '1.0.0',
                    libraryWritable: true,
                    totalIngested: 5,
                });
            }
            if (url.endsWith('/api/intake/check')) {
                return makeJsonResponse({
                    ok: true,
                    results: [{ status: 'missing' }],
                });
            }
            if (url.endsWith('/api/intake/ingest-url')) {
                return makeJsonResponse({
                    ok: true,
                    status: 'ingested',
                    record: {
                        relativePath:
                            '徐佳莹/声音的隐喻 (2026)/01 - 声音的隐喻.flac',
                    },
                });
            }
            return makeJsonResponse({ ok: true });
        })) as jest.Mock;

    const hoarder = new NasHoarder({
        config,
        pluginManager,
        storage,
        fetchImpl: fetchMock as unknown as typeof fetch,
        onNetworkClassChangeImpl: cb => {
            netListeners.add(cb);
            return () => netListeners.delete(cb);
        },
    });

    const emitNetwork = (next: NetworkClass) => {
        netListeners.forEach(cb => cb(next));
    };

    return {
        hoarder,
        configValues,
        fetchMock,
        getMediaSourceMock,
        storage,
        emitNetwork,
    };
}

describe('NasHoarder 囤囤鼠纯轻指令静默入库引擎', () => {
    it('硬防回传死循环：Navidrome 与本地来源在所有入口均被首行直接拦截', async () => {
        const { hoarder, fetchMock } = createHoarderHarness();
        const navTrack = makeTrack({ platform: 'Navidrome', id: 'nav-1' });
        const localTrack = makeTrack({ platform: '本地', id: 'loc-1' });

        hoarder.handleDownloadEnqueued([navTrack, localTrack]);
        hoarder.handleFavoriteAdded(navTrack);
        hoarder.handlePlaylistAdded('custom-1', [navTrack]);
        hoarder.handlePlaybackProgress(navTrack, {
            position: 0,
            duration: 200,
        });
        hoarder.handlePlaybackProgress(navTrack, {
            position: 10,
            duration: 200,
        });
        await hoarder.triggerManual(navTrack);

        expect(hoarder.getQueueState().tasks).toHaveLength(0);
        expect(fetchMock).not.toHaveBeenCalled();
        hoarder.dispose();
    });

    it('四大独立开关关闭时不入队，开启时按对应 triggerReason 正常入队', () => {
        const { hoarder, configValues } = createHoarderHarness({
            configOver: {
                'nas.hoardOnDownload': false,
                'nas.hoardOnFavorite': false,
                'nas.hoardOnPlaylistAdd': false,
                'nas.hoardOnPlay80': false,
            },
        });
        const t1 = makeTrack({ id: 't1' });
        hoarder.handleDownloadEnqueued([t1]);
        hoarder.handleFavoriteAdded(t1);
        hoarder.handlePlaylistAdded('sheet-1', [t1]);
        hoarder.handlePlaybackProgress(t1, { position: 0, duration: 100 });
        hoarder.handlePlaybackProgress(t1, { position: 10, duration: 100 });
        expect(hoarder.getQueueState().tasks).toHaveLength(0);

        configValues['nas.hoardOnFavorite'] = true;
        hoarder.handleFavoriteAdded(t1);
        expect(hoarder.getQueueState().tasks[0]?.triggerReason).toBe(
            'favorite',
        );
        hoarder.dispose();
    });

    it('80% 完播触发器：短曲不触发、拖拽快进不误触发、真实听满 80% 触发且单曲防抖不重复', () => {
        const { hoarder } = createHoarderHarness();
        const shortTrack = makeTrack({ id: 'short', duration: 25 });
        for (let p = 0; p <= 25; p += 5) {
            expect(
                hoarder.handlePlaybackProgress(shortTrack, {
                    position: p,
                    duration: 25,
                }),
            ).toBe(false);
        }

        const song = makeTrack({ id: 'song-80', duration: 100 });
        expect(
            hoarder.handlePlaybackProgress(song, {
                position: 0,
                duration: 100,
            }),
        ).toBe(false);
        expect(
            hoarder.handlePlaybackProgress(song, {
                position: 90,
                duration: 100,
            }),
        ).toBe(false);

        const song2 = makeTrack({ id: 'song-real', duration: 100 });
        let triggerCount = 0;
        for (let p = 0; p <= 95; p += 10) {
            if (
                hoarder.handlePlaybackProgress(song2, {
                    position: p,
                    duration: 100,
                })
            ) {
                triggerCount++;
            }
        }
        expect(triggerCount).toBe(1);
        expect(hoarder.getQueueState().tasks[0]?.triggerReason).toBe('play_80');
        hoarder.dispose();
    });

    it('顺手拿到 super 无损直链时附带发出 2 KB 轻指令，已有无损时跳过入库', async () => {
        const { hoarder, fetchMock, getMediaSourceMock } =
            createHoarderHarness();
        const song = makeTrack({ id: 'qq-flac' });
        await hoarder.triggerManual(song);

        expect(getMediaSourceMock).toHaveBeenCalledWith(song, 'super');
        const ingestCall = fetchMock.mock.calls.find(([url]) =>
            String(url).endsWith('/api/intake/ingest-url'),
        );
        expect(ingestCall).toBeDefined();
        const payload = JSON.parse(ingestCall![1].body as string);
        expect(payload.quality).toBe('super');
        expect(payload.mediaUrl).toBe('https://cdn.example/lossless.flac');
        expect(payload.rawLrc).toBe('[00:01.00]测试歌词');
        expect(hoarder.getQueueState().tasks[0]?.status).toBe('done');

        const ownedFetch = jest.fn(async (url: string) => {
            if (url.endsWith('/api/intake/health')) {
                return makeJsonResponse({ status: 'ok' });
            }
            if (url.endsWith('/api/intake/check')) {
                return makeJsonResponse({
                    ok: true,
                    results: [{ status: 'owned_lossless', path: 'lib/a.flac' }],
                });
            }
            throw new Error(`不应调用 ${url}`);
        });
        const h2 = createHoarderHarness({
            fetchImpl: ownedFetch as unknown as typeof fetch,
        });
        await h2.hoarder.triggerManual(makeTrack({ id: 'qq-owned' }));
        expect(h2.hoarder.getQueueState().tasks[0]?.status).toBe(
            'skipped_lossless',
        );
        hoarder.dispose();
        h2.hoarder.dispose();
    });

    it('未拿到直链时直接发送不带 mediaUrl 的 1 KB 纯参数指令，交由 NAS 自主抓无损', async () => {
        const { hoarder, fetchMock } = createHoarderHarness({
            pluginQualities: null,
        });
        const song = makeTrack({ id: 'qq-no-url' });
        await hoarder.triggerManual(song);

        const ingestCall = fetchMock.mock.calls.find(([url]) =>
            String(url).endsWith('/api/intake/ingest-url'),
        );
        expect(ingestCall).toBeDefined();
        const payload = JSON.parse(ingestCall![1].body as string);
        expect(payload.mediaUrl).toBeUndefined();
        expect(payload.title).toBe('声音的隐喻');
        expect(payload.artist).toBe('徐佳莹');
        expect(payload.quality).toBe('super');
        expect(hoarder.getQueueState().tasks[0]?.status).toBe('done');
        hoarder.dispose();
    });

    it('内外网双地址自动探测：内网离线切换公网，冷启动一键导入优先全网可达 HTTPS', async () => {
        const customFetch = jest.fn(async (url: string) => {
            if (url.startsWith('http://192.168.50.36:3105')) {
                throw new Error('LAN timeout');
            }
            if (url === 'https://music6.pigggg.fun:18443/api/intake/health') {
                return makeJsonResponse({
                    status: 'ok',
                    version: '1.0.0',
                    libraryWritable: true,
                    totalIngested: 12,
                });
            }
            if (
                url.startsWith(
                    'https://music6.pigggg.fun:18443/api/intake/history',
                )
            ) {
                return makeJsonResponse({
                    ok: true,
                    stats: { totalIngested: 12 },
                    items: [
                        {
                            id: '1',
                            title: '声音的隐喻',
                            artist: '徐佳莹',
                            timestamp: 1700000000,
                        },
                    ],
                });
            }
            return makeJsonResponse({ ok: true });
        });

        const { hoarder } = createHoarderHarness({
            fetchImpl: customFetch as unknown as typeof fetch,
        });
        expect(hoarder.getEnhancedNavidromePluginUrl()).toBe(
            'https://music.pigggg.fun/api/intake/plugin/navidrome-enhanced.js',
        );

        const conn = await hoarder.testConnection();
        expect(conn.ok).toBe(true);
        expect(conn.endpoint).toBe('wan');
        expect(conn.url).toBe('https://music6.pigggg.fun:18443');
        expect(hoarder.getEnhancedNavidromePluginUrl()).toBe(
            'https://music6.pigggg.fun:18443/api/intake/plugin/navidrome-enhanced.js',
        );

        const history = await hoarder.fetchHistory();
        expect(history.totalIngested).toBe(12);
        expect(history.items[0]?.title).toBe('声音的隐喻');
        hoarder.dispose();
    });

    it('2 KB 轻指令接口超时预算独立为 120 秒，大 FLAC 耗时 60 秒不会被误杀', async () => {
        expect(INGEST_URL_TIMEOUT_MS).toBe(120_000);
        jest.useFakeTimers();
        try {
            let aborted = false;
            const slowFetch = jest.fn(
                (_url: string, init?: RequestInit) =>
                    new Promise<Response>((resolve, reject) => {
                        init?.signal?.addEventListener('abort', () => {
                            aborted = true;
                            reject(new Error('aborted'));
                        });
                        setTimeout(() => {
                            resolve(
                                makeJsonResponse({
                                    ok: true,
                                    status: 'ingested',
                                    record: { relativePath: 'lib/big.flac' },
                                }),
                            );
                        }, 60_000);
                    }),
            );
            const promise = requestIngestByUrl(
                slowFetch as unknown as typeof fetch,
                'http://192.168.50.36:3105',
                'tok',
                {
                    item: makeTrack({ id: 'big-flac' }),
                    quality: 'super',
                    triggerReason: 'manual',
                },
            );
            await jest.advanceTimersByTimeAsync(60_000);
            const res = await promise;
            expect(aborted).toBe(false);
            expect(res.status).toBe('ingested');
        } finally {
            jest.useRealTimers();
        }
    });
});
