import { forwardRef, useCallback, useEffect, useImperativeHandle, useMemo, useRef } from 'react';
import { StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import WebView, { type WebViewMessageEvent } from 'react-native-webview';

import { triggerHaptic } from '@/infra/haptics';
import { useCouiTheme } from '@/theme/coui17';

import { getCachedArtwork, prefetchArtwork } from './discArtworkBridge';

export interface DiscStageItem {
    id: string;
    title: string;
    artist: string;
    year?: number;
    format?: string;
    archiveState?: 'archived' | 'streaming';
    artwork?: string;
    duration?: number;
    album?: string;
}

export interface DiscStagePlayback {
    playing: boolean;
    position: number;
    duration: number;
    favorite: boolean;
    archived: boolean;
    quality?: string;
    track?: DiscStageItem;
    lyrics?: Array<{ time: number; text: string }>;
    activeLyricIndex?: number;
}

export interface DiscStageBridgeRef {
    setPlayback(playback: DiscStagePlayback): void;
    setTheme(theme: 'dark' | 'light'): void;
    setItems(items: DiscStageItem[]): void;
    setSpace(space: 'today' | 'library'): void;
    setBackdropDepth(depth: number): void;
    triggerPressAndCase(): void;
}

export interface DiscWebStageProps {
    items: DiscStageItem[];
    playback: DiscStagePlayback;
    onMessage: (message: { type: string; payload?: Record<string, unknown> }) => void;
}

function script(method: string, ...payload: unknown[]): string {
    const args = payload.map(value => JSON.stringify(value)).join(',');
    return `window.DiscStageBridge?.${method}(${args});true;`;
}

const DiscWebStage = forwardRef<DiscStageBridgeRef, DiscWebStageProps>(
    function DiscWebStageView({ items, playback, onMessage }, ref) {
        const webView = useRef<WebView>(null);
        const loadedRef = useRef(false);
        const lastPlaybackAt = useRef(0);
        const lastLyricSig = useRef('');
        const playbackTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
        const insets = useSafeAreaInsets();
        const { isDark } = useCouiTheme();

        const itemsRef = useRef(items);
        itemsRef.current = items;
        const playbackRef = useRef(playback);
        playbackRef.current = playback;
        const isDarkRef = useRef(isDark);
        isDarkRef.current = isDark;
        const insetsRef = useRef(insets);
        insetsRef.current = insets;

        const inject = useCallback((method: string, ...payload: unknown[]) => {
            if (!loadedRef.current) return;
            webView.current?.injectJavaScript(script(method, ...payload));
        }, []);

        const sendPlaybackPayload = useCallback(
            (value: DiscStagePlayback, forceLyrics = false) => {
                const trackId = value.track?.id ?? '';
                const lyricLen = value.lyrics?.length ?? 0;
                const sig = `${trackId}:${lyricLen}`;
                const includeLyrics = forceLyrics || sig !== lastLyricSig.current;
                if (includeLyrics) lastLyricSig.current = sig;
                // 进度 tick 只传极轻量字段，避免每 250ms 重复序列化整首歌词数组堵塞 WebView 桥
                const lite: DiscStagePlayback = includeLyrics
                    ? value
                    : {
                          playing: value.playing,
                          position: value.position,
                          duration: value.duration,
                          favorite: value.favorite,
                          archived: value.archived,
                          quality: value.quality,
                          track: value.track,
                          activeLyricIndex: value.activeLyricIndex,
                      };
                inject('setPlayback', lite);
            },
            [inject],
        );

        const injectPlayback = useCallback(
            (value: DiscStagePlayback) => {
                const now = Date.now();
                const wait = 300 - (now - lastPlaybackAt.current);
                if (wait <= 0) {
                    lastPlaybackAt.current = now;
                    sendPlaybackPayload(value);
                    return;
                }
                if (playbackTimer.current) clearTimeout(playbackTimer.current);
                playbackTimer.current = setTimeout(() => {
                    lastPlaybackAt.current = Date.now();
                    sendPlaybackPayload(playbackRef.current);
                }, wait);
            },
            [sendPlaybackPayload],
        );

        const pushArtworks = useCallback(
            (list: DiscStageItem[]) => {
                list.slice(0, 16).forEach(item => {
                    if (!item.artwork) return;
                    const cached = getCachedArtwork(item.id);
                    if (cached) {
                        inject('updateArtwork', item.id, cached);
                        return;
                    }
                    prefetchArtwork(item).then(dataUri => {
                        if (dataUri) inject('updateArtwork', item.id, dataUri);
                    });
                });
            },
            [inject],
        );

        useImperativeHandle(
            ref,
            () => ({
                setPlayback: value => injectPlayback(value),
                setTheme: value => inject('setTheme', value),
                setItems: value => {
                    inject('setItems', value);
                    pushArtworks(value);
                },
                setSpace: value => inject('setSpace', value),
                setBackdropDepth: value => inject('setBackdropDepth', value),
                triggerPressAndCase: () => inject('triggerPressAndCase'),
            }),
            [inject, injectPlayback, pushArtworks],
        );

        useEffect(
            () => () => {
                if (playbackTimer.current) clearTimeout(playbackTimer.current);
            },
            [],
        );

        // 严格拆分 4 个独立副作用：只有唱片列表 ID 真正变化时才重建 3D 唱片，绝不随播放进度重造！
        const itemsSignature = useMemo(
            () => items.map(i => `${i.id}|${i.archiveState ?? ''}`).join(','),
            [items],
        );

        useEffect(() => {
            if (!items.length || !loadedRef.current) return;
            inject('setItems', items);
            pushArtworks(items);
            // eslint-disable-next-line react-hooks/exhaustive-deps
        }, [itemsSignature, inject, pushArtworks]);

        useEffect(() => {
            if (!loadedRef.current) return;
            injectPlayback(playback);
        }, [playback, injectPlayback]);

        useEffect(() => {
            if (!loadedRef.current) return;
            inject('setTheme', isDark ? 'dark' : 'light');
        }, [isDark, inject]);

        useEffect(() => {
            if (!loadedRef.current) return;
            inject('setSafeArea', { top: insets.top, bottom: insets.bottom });
        }, [insets.bottom, insets.top, inject]);

        const onMessageEvent = useCallback(
            (event: WebViewMessageEvent) => {
                try {
                    const message = JSON.parse(event.nativeEvent.data) as {
                        type: string;
                        payload?: Record<string, unknown>;
                    };
                    if (message.type === 'haptic') {
                        const style = String(
                            message.payload?.style ??
                                message.payload?.kind ??
                                'tick',
                        );
                        triggerHaptic(style);
                    }
                    onMessage(message);
                } catch {
                    // WebView 载入期间的非协议消息直接丢弃。
                }
            },
            [onMessage],
        );

        const handleLoadEnd = useCallback(() => {
            loadedRef.current = true;
            lastLyricSig.current = '';
            inject('setTheme', isDarkRef.current ? 'dark' : 'light');
            inject('setSafeArea', {
                top: insetsRef.current.top,
                bottom: insetsRef.current.bottom,
            });
            if (itemsRef.current.length) {
                inject('setItems', itemsRef.current);
                pushArtworks(itemsRef.current);
            }
            sendPlaybackPayload(playbackRef.current, true);
        }, [inject, pushArtworks, sendPlaybackPayload]);

        return (
            <View style={styles.root}>
                <WebView
                    ref={webView}
                    source={{
                        uri: 'file:///android_asset/disc-stage/index.html',
                    }}
                    originWhitelist={['*']}
                    javaScriptEnabled
                    domStorageEnabled
                    allowFileAccess
                    allowFileAccessFromFileURLs
                    allowUniversalAccessFromFileURLs
                    androidLayerType="hardware"
                    overScrollMode="never"
                    bounces={false}
                    showsHorizontalScrollIndicator={false}
                    showsVerticalScrollIndicator={false}
                    mixedContentMode="always"
                    onMessage={onMessageEvent}
                    onLoadEnd={handleLoadEnd}
                    style={styles.webView}
                />
            </View>
        );
    },
);

const styles = StyleSheet.create({
    root: { flex: 1, backgroundColor: '#000' },
    webView: { flex: 1, backgroundColor: 'transparent' },
});

export { DiscWebStage };
