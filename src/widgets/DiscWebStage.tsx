import { forwardRef, useCallback, useEffect, useImperativeHandle, useRef } from 'react';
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
        const lastPlaybackAt = useRef(0);
        const playbackTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
        const insets = useSafeAreaInsets();
        const { isDark } = useCouiTheme();

        const inject = useCallback((method: string, ...payload: unknown[]) => {
            webView.current?.injectJavaScript(script(method, ...payload));
        }, []);

        const injectPlayback = useCallback((value: DiscStagePlayback) => {
            const now = Date.now();
            const wait = 250 - (now - lastPlaybackAt.current);
            if (wait <= 0) {
                lastPlaybackAt.current = now;
                inject('setPlayback', value);
                return;
            }
            if (playbackTimer.current) clearTimeout(playbackTimer.current);
            playbackTimer.current = setTimeout(() => {
                lastPlaybackAt.current = Date.now();
                inject('setPlayback', value);
            }, wait);
        }, [inject]);

        useImperativeHandle(ref, () => ({
            setPlayback: value => injectPlayback(value),
            setTheme: value => inject('setTheme', value),
            setItems: value => inject('setItems', value),
            setSpace: value => inject('setSpace', value),
            setBackdropDepth: value => inject('setBackdropDepth', value),
            triggerPressAndCase: () => inject('triggerPressAndCase'),
        }), [inject, injectPlayback]);

        useEffect(() => () => {
            if (playbackTimer.current) clearTimeout(playbackTimer.current);
        }, []);

        useEffect(() => {
            if (!items.length) return;
            inject('setItems', items);
            injectPlayback(playback);
            inject('setTheme', isDark ? 'dark' : 'light');
            inject('setSafeArea', { top: insets.top, bottom: insets.bottom });
            items.slice(0, 16).forEach(item => {
                if (!item.artwork || getCachedArtwork(item.id)) return;
                prefetchArtwork(item).then(dataUri => {
                    if (dataUri) inject('updateArtwork', item.id, dataUri);
                });
            });
        }, [insets.bottom, insets.top, inject, injectPlayback, isDark, items, playback]);

        const onMessageEvent = useCallback((event: WebViewMessageEvent) => {
            try {
                const message = JSON.parse(event.nativeEvent.data) as {
                    type: string;
                    payload?: Record<string, unknown>;
                };
                if (message.type === 'haptic') {
                    const style = String(message.payload?.style ?? message.payload?.kind ?? 'tick');
                    triggerHaptic(style);
                }
                onMessage(message);
            } catch {
                // WebView 载入期间的非协议消息直接丢弃。
            }
        }, [onMessage]);

        return (
            <View style={styles.root}>
                <WebView
                    ref={webView}
                    source={{ uri: 'file:///android_asset/disc-stage/index.html' }}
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
                    onLoadEnd={() => {
                        if (items.length) inject('setItems', items);
                        injectPlayback(playback);
                        inject('setTheme', isDark ? 'dark' : 'light');
                        inject('setSafeArea', { top: insets.top, bottom: insets.bottom });
                    }}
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
