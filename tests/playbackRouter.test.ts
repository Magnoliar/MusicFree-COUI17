import {
    getPlaybackRouteInfo,
    PlaybackRouter,
    type PlaybackPriorityStrategy,
    type PlaybackRouteHelpers,
} from '@/core/playbackRouter';

import type { IConfig } from '@/core/config';
import type { IPluginManager, Plugin } from '@/core/plugin';
import type { MusicItem, QualityKey } from '@/types';

jest.mock('react-native-mmkv', () => ({
    useMMKVObject: () => [undefined],
}));
jest.mock('@/infra/storage', () => ({
    getOrCreateMMKV: () => ({
        addOnValueChangedListener: () => ({ remove: () => {} }),
    }),
    getObject: () => undefined,
    setObject: () => true,
}));
jest.mock('@/infra/timer', () => ({
    withTimeout: <T>(promise: Promise<T>) => promise,
}));

interface FakeCandidate {
    resolved: {
        url: string;
        quality: QualityKey;
    };
}

function makeTrack(patch: Partial<MusicItem>): MusicItem {
    return {
        platform: 'qq',
        id: 'track-1',
        title: '声音的隐喻',
        artist: '徐佳莹',
        album: '声音的隐喻',
        artwork: '',
        duration: 245,
        ...patch,
    };
}

function makePlugin(opts: {
    platform: string;
    searchResults?: MusicItem[];
    url?: string | null;
    quality?: QualityKey;
}): Plugin {
    return {
        platform: opts.platform,
        hash: opts.platform,
        state: 'ready',
        supportedMethods: new Set(['search', 'getMediaSource']),
        load: jest.fn(async () => undefined),
        methods: {
            search: jest.fn(async () => ({
                isEnd: true,
                data: opts.searchResults ?? [],
            })),
            getMediaSource: jest.fn(async () =>
                opts.url
                    ? { url: opts.url, quality: opts.quality ?? 'high' }
                    : null,
            ),
        },
    } as unknown as Plugin;
}

function createHarness(opts: {
    strategy: PlaybackPriorityStrategy;
    plugins: Plugin[];
    urlByPlugin?: Record<string, string | null>;
}) {
    const config = {
        get: (key: string) => {
            if (key === 'nas.playbackStrategy') {
                return opts.strategy;
            }
            if (key === 'nas.navidromePlatform') {
                return 'Navidrome';
            }
            return undefined;
        },
    } as unknown as IConfig;

    const pluginManager = {
        getAll: () => opts.plugins,
        getOrder: () => opts.plugins.map(p => p.platform),
        isEnabled: () => true,
        pickSourcePlugin: (item: MusicItem) =>
            opts.plugins.find(p => p.platform === item.platform),
        getByPlatform: (platform: string) =>
            opts.plugins.find(p => p.platform === platform),
    } as unknown as IPluginManager;

    const helpers: PlaybackRouteHelpers<FakeCandidate> = {
        tryPluginSource: jest.fn(async (plugin, _item, quality) => {
            const url = opts.urlByPlugin?.[plugin.platform];
            if (!url) {
                return null;
            }
            return { resolved: { url, quality } };
        }),
        tryEmbedded: jest.fn(() => null),
    };

    const router = new PlaybackRouter({ config, pluginManager });
    return { router, helpers };
}

describe('PlaybackRouter 播放优先级调度与防误播回落', () => {
    it('online-first 点播 Navidrome 繁体歌单：线上命中高置信度简体原版时走线上高速直链', async () => {
        const navTrack = makeTrack({
            platform: 'Navidrome',
            id: 'nav-1',
            title: '起床氣',
            artist: '袁婭維',
            duration: 215,
        });
        const onlinePlugin = makePlugin({
            platform: 'qq',
            searchResults: [
                makeTrack({
                    platform: 'qq',
                    id: 'qq-1',
                    title: '起床气',
                    artist: '袁娅维',
                    duration: 216,
                }),
            ],
        });
        const navPlugin = makePlugin({ platform: 'Navidrome' });
        const { router, helpers } = createHarness({
            strategy: 'online-first',
            plugins: [onlinePlugin, navPlugin],
            urlByPlugin: {
                qq: 'https://cdn.qq/fast.flac',
                Navidrome: 'http://192.168.50.36:4533/rest/stream?id=nav-1',
            },
        });

        const outcome = await router.resolve(
            navTrack,
            'high',
            Date.now() + 10_000,
            helpers,
        );
        expect(outcome?.candidate.resolved.url).toBe(
            'https://cdn.qq/fast.flac',
        );
        expect(outcome?.switchedPlatform).toBe(true);
        expect(outcome?.routeInfo.route).toBe('online');
        expect(outcome?.routeInfo.sourcePlatform).toBe('qq');
        expect(outcome?.routeInfo.inNasLibrary).toBe(true);
    });

    it('online-first 点播 Navidrome 歌单：线上仅有 DJ 与翻唱杂版时严格拒播并无缝回落自有原盘', async () => {
        const navTrack = makeTrack({
            platform: 'Navidrome',
            id: 'nav-2',
            title: '起床气',
            artist: '袁娅维',
            duration: 215,
        });
        const onlinePlugin = makePlugin({
            platform: 'qq',
            searchResults: [
                makeTrack({
                    platform: 'qq',
                    id: 'qq-dj',
                    title: '起床气 (DJ版)',
                    artist: '袁娅维',
                    duration: 215,
                }),
                makeTrack({
                    platform: 'qq',
                    id: 'qq-cover',
                    title: '起床气 (翻唱)',
                    artist: '路人甲',
                    duration: 215,
                }),
            ],
        });
        const navPlugin = makePlugin({ platform: 'Navidrome' });
        const { router, helpers } = createHarness({
            strategy: 'online-first',
            plugins: [onlinePlugin, navPlugin],
            urlByPlugin: {
                qq: 'https://cdn.qq/dj.mp3',
                Navidrome: 'http://192.168.50.36:4533/rest/stream?id=nav-2',
            },
        });

        const outcome = await router.resolve(
            navTrack,
            'super',
            Date.now() + 10_000,
            helpers,
        );
        expect(outcome?.candidate.resolved.url).toBe(
            'http://192.168.50.36:4533/rest/stream?id=nav-2',
        );
        expect(outcome?.routeInfo.route).toBe('nas_direct');
        expect(outcome?.routeInfo.sourcePlatform).toBe('Navidrome');
        expect(outcome?.routeInfo.fallbackReason).toBe(
            'online_no_high_confidence_match',
        );
    });

    it('online-first 线上源失效时自动无缝回落自家 Navidrome 匹配原盘接管播放', async () => {
        const onlineTrack = makeTrack({
            platform: 'qq',
            id: 'qq-lost',
            title: '声音的隐喻',
            artist: '徐佳莹',
            duration: 245,
        });
        const onlinePlugin = makePlugin({ platform: 'qq' });
        const navPlugin = makePlugin({
            platform: 'Navidrome',
            searchResults: [
                makeTrack({
                    platform: 'Navidrome',
                    id: 'nav-match',
                    title: '聲音的隱喻',
                    artist: '徐佳瑩',
                    duration: 244,
                }),
            ],
        });
        const { router, helpers } = createHarness({
            strategy: 'online-first',
            plugins: [onlinePlugin, navPlugin],
            urlByPlugin: {
                qq: null,
                Navidrome: 'http://192.168.50.36:4533/rest/stream?id=nav-match',
            },
        });

        const outcome = await router.resolve(
            onlineTrack,
            'super',
            Date.now() + 10_000,
            helpers,
        );
        expect(outcome?.routeInfo.route).toBe('nas_fallback');
        expect(outcome?.routeInfo.sourcePlatform).toBe('Navidrome');
        expect(outcome?.routeInfo.inNasLibrary).toBe(true);
        expect(outcome?.routeInfo.fallbackReason).toBe('online_source_failed');
    });

    it('nas-first 点播线上歌曲时优先命中自有 Navidrome 原盘', async () => {
        const onlineTrack = makeTrack({ platform: 'netease', id: 'wy-1' });
        const onlinePlugin = makePlugin({ platform: 'netease' });
        const navPlugin = makePlugin({
            platform: 'Navidrome',
            searchResults: [makeTrack({ platform: 'Navidrome', id: 'nav-1' })],
        });
        const { router, helpers } = createHarness({
            strategy: 'nas-first',
            plugins: [onlinePlugin, navPlugin],
            urlByPlugin: {
                netease: 'https://wy/song.mp3',
                Navidrome: 'http://192.168.50.36:4533/rest/stream?id=nav-1',
            },
        });

        const outcome = await router.resolve(
            onlineTrack,
            'super',
            Date.now() + 10_000,
            helpers,
        );
        expect(outcome?.routeInfo.route).toBe('nas_direct');
        expect(outcome?.routeInfo.sourcePlatform).toBe('Navidrome');
        expect(outcome?.candidate.resolved.url).toContain('192.168.50.36');
    });

    it('source-only 严格按原来源播放且 syncCurrentTrack 与 markTrackInNas 同步更新状态', async () => {
        const onlineTrack = makeTrack({ platform: 'qq', id: 'qq-only' });
        const onlinePlugin = makePlugin({ platform: 'qq' });
        const navPlugin = makePlugin({
            platform: 'Navidrome',
            searchResults: [makeTrack({ platform: 'Navidrome', id: 'nav-1' })],
        });
        const { router, helpers } = createHarness({
            strategy: 'source-only',
            plugins: [onlinePlugin, navPlugin],
            urlByPlugin: {
                qq: 'https://qq/origin.mp3',
                Navidrome: 'http://nas/1',
            },
        });

        router.syncCurrentTrack(onlineTrack);
        const outcome = await router.resolve(
            onlineTrack,
            'standard',
            Date.now() + 10_000,
            helpers,
        );
        expect(outcome?.routeInfo.route).toBe('online');
        expect(navPlugin.methods.search).not.toHaveBeenCalled();
        expect(getPlaybackRouteInfo()?.inNasLibrary).toBe(false);

        router.markTrackInNas(onlineTrack, {
            title: onlineTrack.title,
            artist: onlineTrack.artist,
        });
        expect(getPlaybackRouteInfo()?.inNasLibrary).toBe(true);
    });
});
