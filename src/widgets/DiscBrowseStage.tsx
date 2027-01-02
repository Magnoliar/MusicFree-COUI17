import { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AppState, Pressable, StyleSheet, Text, View } from 'react-native';
import WebView, { type WebViewMessageEvent } from 'react-native-webview';

import { triggerHaptic } from '@/infra/haptics';
import { localPathToUri } from '@/utils/media';

const webViewContentAccessProps = {
    allowContentAccess: true,
} as Record<string, boolean>;

export interface DiscBrowseStageItem {
    id: string;
    mediaKey?: string;
    kind: 'track' | 'localPlaylist' | 'starredPlaylist' | 'album';
    title: string;
    artist: string;
    album?: string;
    year?: string;
    artwork?: string;
    inNas?: boolean;
    qualityLabel?: string;
    count?: number;
}

export interface DiscBrowseStageProps {
    items: readonly DiscBrowseStageItem[];
    layoutMode: 'wave' | 'shelf';
    focusedIndex: number;
    playingMediaKey: string | null;
    isDark: boolean;
    paused: boolean;
    onFocusChange: (index: number, item: DiscBrowseStageItem) => void;
    onOpenItem: (item: DiscBrowseStageItem, index: number) => void;
    onDislikeItem?: (item: DiscBrowseStageItem, index: number) => void;
    onRefresh?: () => void;
}

interface WireStageItem {
    id: string;
    mediaKey?: string;
    kind: DiscBrowseStageItem['kind'];
    title: string;
    artist: string;
    year?: string;
    artwork?: string;
    inNas: boolean;
}

const DARK_BG = '#08090B';
const LIGHT_BG = '#F6F5F1';
const STAGE_URI = 'file:///android_asset/disc-stage/index.html';
const MAX_RECOVERY_WINDOW_MS = 15_000;
const MAX_RECOVERIES_IN_WINDOW = 4;

/** 将本地绝对路径按路径段安全编码为 file:// URI（防 #/?/% 破坏路径），其余带协议轻量地址直传，严禁在 Hermes 侧做 Base64 编码 */
function normalizeArtworkUri(raw?: string): string | undefined {
    if (!raw) return undefined;
    const trimmed = raw.trim();
    if (!trimmed) return undefined;
    if (trimmed.startsWith('//')) return `https:${trimmed}`;
    if (trimmed.startsWith('/')) return localPathToUri(trimmed);
    return trimmed;
}

function toWireItems(items: readonly DiscBrowseStageItem[]): WireStageItem[] {
    return items.map(item => ({
        id: item.id,
        mediaKey: item.mediaKey,
        kind: item.kind,
        title: item.title,
        artist: item.artist,
        year: item.year,
        artwork: normalizeArtworkUri(item.artwork),
        inNas: Boolean(item.inNas),
    }));
}

function buildCallScript(method: string, ...args: unknown[]): string {
    const serialized = args.map(value => JSON.stringify(value)).join(',');
    return `window.DiscStageBridge&&window.DiscStageBridge.${method}(${serialized});true;`;
}

function DiscBrowseStageView({
    items,
    layoutMode,
    focusedIndex,
    playingMediaKey,
    isDark,
    paused,
    onFocusChange,
    onOpenItem,
    onDislikeItem,
    onRefresh,
}: DiscBrowseStageProps) {
    const webViewRef = useRef<WebView>(null);
    const stageReadyRef = useRef(false);
    const initialSyncedRef = useRef(false);
    const lastStageFocusRef = useRef(focusedIndex);
    const prevIdSigRef = useRef('');
    const prevMetaMapRef = useRef<Map<string, string>>(new Map());
    const prevArtMapRef = useRef<Map<string, string | undefined>>(new Map());
    const crashTimestampsRef = useRef<number[]>([]);

    const [webViewKey, setWebViewKey] = useState(0);
    const [stageError, setStageError] = useState<string | null>(null);
    const [appActive, setAppActive] = useState(
        () => AppState.currentState === 'active',
    );

    const effectivePaused = paused || !appActive;
    const bgColor = isDark ? DARK_BG : LIGHT_BG;

    // 同步应用前后台状态，切入后台立即令 3D 浏览舞台停帧零功耗
    useEffect(() => {
        const sub = AppState.addEventListener('change', nextState => {
            setAppActive(nextState === 'active');
        });
        return () => sub.remove();
    }, []);

    const wireItems = useMemo(() => toWireItems(items), [items]);
    const idSignature = useMemo(
        () => wireItems.map(i => i.id).join('\u001f'),
        [wireItems],
    );
    const metaSignature = useMemo(
        () =>
            wireItems
                .map(
                    i =>
                        `${i.id}\u001e${i.title}\u001e${i.artist}\u001e${
                            i.inNas ? '1' : '0'
                        }\u001e${i.artwork ?? ''}`,
                )
                .join('\u001f'),
        [wireItems],
    );

    // 将最新属性与回调写入 ref，保证桥接事件处理器引用稳定且无闭包过期
    const itemsRef = useRef(items);
    itemsRef.current = items;
    const wireItemsRef = useRef(wireItems);
    wireItemsRef.current = wireItems;
    const layoutModeRef = useRef(layoutMode);
    layoutModeRef.current = layoutMode;
    const focusedIndexRef = useRef(focusedIndex);
    focusedIndexRef.current = focusedIndex;
    const playingKeyRef = useRef(playingMediaKey);
    playingKeyRef.current = playingMediaKey;
    const isDarkRef = useRef(isDark);
    isDarkRef.current = isDark;
    const pausedRef = useRef(effectivePaused);
    pausedRef.current = effectivePaused;

    const onFocusChangeRef = useRef(onFocusChange);
    onFocusChangeRef.current = onFocusChange;
    const onOpenItemRef = useRef(onOpenItem);
    onOpenItemRef.current = onOpenItem;
    const onDislikeItemRef = useRef(onDislikeItem);
    onDislikeItemRef.current = onDislikeItem;
    const onRefreshRef = useRef(onRefresh);
    onRefreshRef.current = onRefresh;

    const inject = useCallback((method: string, ...args: unknown[]) => {
        if (!stageReadyRef.current) return;
        webViewRef.current?.injectJavaScript(buildCallScript(method, ...args));
    }, []);

    // WebView 就绪后通过单次批量脚本完成全量初始同步，减少跨线程桥接往返
    const flushInitialState = useCallback(() => {
        if (initialSyncedRef.current) return;
        initialSyncedRef.current = true;
        stageReadyRef.current = true;
        const currentWire = wireItemsRef.current;
        prevIdSigRef.current = currentWire.map(i => i.id).join('\u001f');
        const artMap = new Map<string, string | undefined>();
        const metaMap = new Map<string, string>();
        currentWire.forEach(item => {
            artMap.set(item.id, item.artwork);
            metaMap.set(
                item.id,
                `${item.title}\u001e${item.artist}\u001e${
                    item.inNas ? '1' : '0'
                }`,
            );
        });
        prevArtMapRef.current = artMap;
        prevMetaMapRef.current = metaMap;
        lastStageFocusRef.current = focusedIndexRef.current;

        const batchScript = [
            'var b=window.DiscStageBridge;if(b){',
            `b.setTheme(${JSON.stringify(isDarkRef.current)});`,
            `b.setLayout(${JSON.stringify(layoutModeRef.current)});`,
            `b.setPlayingKey(${JSON.stringify(playingKeyRef.current)});`,
            `b.setItems(${JSON.stringify(currentWire)},${JSON.stringify(
                focusedIndexRef.current,
            )});`,
            `b.setPaused(${JSON.stringify(pausedRef.current)});`,
            '}true;',
        ].join('');
        webViewRef.current?.injectJavaScript(batchScript);
    }, []);

    // 列表或封面增量同步：仅封面 URI 变化且其余元数据不变时走单条 updateArtwork，其余走幂等 setItems
    useEffect(() => {
        if (!stageReadyRef.current) return;
        const sameIds = prevIdSigRef.current === idSignature;
        if (sameIds) {
            let metaChanged = false;
            const changedArts: Array<[string, string]> = [];
            for (let i = 0; i < wireItems.length; i += 1) {
                const cur = wireItems[i];
                if (!cur) continue;
                const curMeta = `${cur.title}\u001e${cur.artist}\u001e${
                    cur.inNas ? '1' : '0'
                }`;
                if (prevMetaMapRef.current.get(cur.id) !== curMeta) {
                    metaChanged = true;
                    break;
                }
                const prevArt = prevArtMapRef.current.get(cur.id);
                if (prevArt !== cur.artwork && cur.artwork) {
                    changedArts.push([cur.id, cur.artwork]);
                } else if (prevArt !== cur.artwork) {
                    metaChanged = true;
                    break;
                }
            }
            if (
                !metaChanged &&
                changedArts.length > 0 &&
                changedArts.length <= 6
            ) {
                changedArts.forEach(([id, uri]) => {
                    prevArtMapRef.current.set(id, uri);
                    inject('updateArtwork', id, uri);
                });
                return;
            }
        }

        prevIdSigRef.current = idSignature;
        const nextArtMap = new Map<string, string | undefined>();
        const nextMetaMap = new Map<string, string>();
        wireItems.forEach(item => {
            nextArtMap.set(item.id, item.artwork);
            nextMetaMap.set(
                item.id,
                `${item.title}\u001e${item.artist}\u001e${
                    item.inNas ? '1' : '0'
                }`,
            );
        });
        prevArtMapRef.current = nextArtMap;
        prevMetaMapRef.current = nextMetaMap;
        // 列表切换时原子下发目标焦点索引，避免先按旧焦点误拉封面再慢滑
        lastStageFocusRef.current = focusedIndexRef.current;
        inject('setItems', wireItems, focusedIndexRef.current);
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [metaSignature, idSignature, inject]);

    useEffect(() => {
        inject('setLayout', layoutMode);
    }, [layoutMode, inject]);

    // 仅在外部主动切换焦点（如点顶部胶囊或列表抽屉）时单向同步，防止与舞台滑动回弹互搏
    useEffect(() => {
        if (!stageReadyRef.current) return;
        if (focusedIndex === lastStageFocusRef.current) return;
        lastStageFocusRef.current = focusedIndex;
        inject('setFocusedIndex', focusedIndex);
    }, [focusedIndex, inject]);

    useEffect(() => {
        inject('setPlayingKey', playingMediaKey);
    }, [playingMediaKey, inject]);

    useEffect(() => {
        inject('setTheme', isDark);
    }, [isDark, inject]);

    useEffect(() => {
        inject('setPaused', effectivePaused);
    }, [effectivePaused, inject]);

    /** 严格按 payload.item.id 反查当前空间列表，彻底杜绝切换空间或刷新期间的跨空间串台 */
    const resolvePayloadTarget = useCallback(
        (payload?: Record<string, unknown>) => {
            const payloadItem = payload?.item as
                | { id?: unknown }
                | null
                | undefined;
            const payloadId =
                typeof payloadItem?.id === 'string' ? payloadItem.id : null;
            if (!payloadId) return null;
            const list = itemsRef.current;
            const rawIndex = Number(payload?.index);
            if (
                Number.isInteger(rawIndex) &&
                rawIndex >= 0 &&
                rawIndex < list.length &&
                list[rawIndex]?.id === payloadId
            ) {
                return { index: rawIndex, item: list[rawIndex] };
            }
            const matchedIndex = list.findIndex(
                entry => entry.id === payloadId,
            );
            if (matchedIndex < 0) return null;
            const matchedItem = list[matchedIndex];
            return matchedItem
                ? { index: matchedIndex, item: matchedItem }
                : null;
        },
        [],
    );

    const handleRetryStage = useCallback(() => {
        stageReadyRef.current = false;
        initialSyncedRef.current = false;
        crashTimestampsRef.current = [];
        setStageError(null);
        setWebViewKey(prev => prev + 1);
    }, []);

    const handleMessage = useCallback(
        (event: WebViewMessageEvent) => {
            try {
                const msg = JSON.parse(event.nativeEvent.data) as {
                    type?: string;
                    payload?: Record<string, unknown>;
                };
                if (!msg || typeof msg.type !== 'string') return;

                if (msg.type === 'ready') {
                    setStageError(null);
                    flushInitialState();
                    return;
                }

                if (msg.type === 'error') {
                    const reason =
                        typeof msg.payload?.message === 'string' &&
                        msg.payload.message.trim().length > 0
                            ? msg.payload.message.trim()
                            : '三维唱片舞台初始化失败';
                    stageReadyRef.current = false;
                    setStageError(reason);
                    return;
                }

                if (msg.type === 'haptic') {
                    const style = String(
                        msg.payload?.style ?? msg.payload?.kind ?? 'tick',
                    );
                    triggerHaptic(style);
                    return;
                }

                if (msg.type === 'focusChange') {
                    const resolved = resolvePayloadTarget(msg.payload);
                    if (resolved) {
                        lastStageFocusRef.current = resolved.index;
                        onFocusChangeRef.current(resolved.index, resolved.item);
                    }
                    return;
                }

                if (msg.type === 'openItem') {
                    const resolved = resolvePayloadTarget(msg.payload);
                    if (resolved) {
                        onOpenItemRef.current(resolved.item, resolved.index);
                    }
                    return;
                }

                if (msg.type === 'dislikeItem') {
                    const resolved = resolvePayloadTarget(msg.payload);
                    if (resolved) {
                        onDislikeItemRef.current?.(
                            resolved.item,
                            resolved.index,
                        );
                    }
                    return;
                }

                if (msg.type === 'refresh') {
                    onRefreshRef.current?.();
                }
            } catch {
                // 忽略 WebView 生命周期内的非协议消息
            }
        },
        [flushInitialState, resolvePayloadTarget],
    );

    const handleLoadEnd = useCallback(() => {
        if (!stageReadyRef.current && !stageError) {
            flushInitialState();
        }
    }, [flushInitialState, stageError]);

    // 渲染进程被系统回收或崩溃时自动重建 WebView，超过频次阈值时展示清晰原生重试态
    const handleRenderProcessGone = useCallback(() => {
        stageReadyRef.current = false;
        initialSyncedRef.current = false;
        const now = Date.now();
        crashTimestampsRef.current = crashTimestampsRef.current.filter(
            ts => now - ts < MAX_RECOVERY_WINDOW_MS,
        );
        if (crashTimestampsRef.current.length >= MAX_RECOVERIES_IN_WINDOW) {
            setStageError('图形渲染进程意外中止，请点击重试恢复舞台');
            return;
        }
        crashTimestampsRef.current.push(now);
        setStageError(null);
        setWebViewKey(prev => prev + 1);
    }, []);

    const handleWebViewError = useCallback(() => {
        stageReadyRef.current = false;
        setStageError('三维唱片舞台资源加载失败');
    }, []);

    const fallbackTextColor = isDark ? '#F4F3EF' : '#181A18';
    const fallbackMutedColor = isDark ? '#9BA09A' : '#6A6E68';
    const fallbackBtnBg = isDark ? '#1E2120' : '#E7E6E0';

    return (
        <View style={[styles.root, { backgroundColor: bgColor }]}>
            {stageError ? (
                <View style={styles.fallbackWrap}>
                    <Text
                        style={[
                            styles.fallbackTitle,
                            { color: fallbackTextColor },
                        ]}
                    >
                        三维舞台暂时不可用
                    </Text>
                    <Text
                        numberOfLines={2}
                        style={[
                            styles.fallbackDetail,
                            { color: fallbackMutedColor },
                        ]}
                    >
                        {stageError}
                    </Text>
                    <Pressable
                        onPress={handleRetryStage}
                        style={({ pressed }) => [
                            styles.retryBtn,
                            {
                                backgroundColor: fallbackBtnBg,
                                opacity: pressed ? 0.72 : 1,
                            },
                        ]}
                    >
                        <Text
                            style={[
                                styles.retryBtnText,
                                { color: fallbackTextColor },
                            ]}
                        >
                            重试加载
                        </Text>
                    </Pressable>
                </View>
            ) : (
                <WebView
                    key={webViewKey}
                    ref={webViewRef}
                    source={{ uri: STAGE_URI }}
                    originWhitelist={['*']}
                    javaScriptEnabled
                    domStorageEnabled
                    allowFileAccess
                    allowFileAccessFromFileURLs
                    allowUniversalAccessFromFileURLs
                    {...webViewContentAccessProps}
                    mixedContentMode="always"
                    overScrollMode="never"
                    bounces={false}
                    showsHorizontalScrollIndicator={false}
                    showsVerticalScrollIndicator={false}
                    onMessage={handleMessage}
                    onLoadEnd={handleLoadEnd}
                    onError={handleWebViewError}
                    onRenderProcessGone={handleRenderProcessGone}
                    style={[styles.webView, { backgroundColor: bgColor }]}
                />
            )}
        </View>
    );
}

const styles = StyleSheet.create({
    root: {
        flex: 1,
    },
    webView: {
        flex: 1,
    },
    fallbackWrap: {
        flex: 1,
        alignItems: 'center',
        justifyContent: 'center',
        paddingHorizontal: 32,
        gap: 10,
    },
    fallbackTitle: {
        fontSize: 16,
        fontWeight: '600',
    },
    fallbackDetail: {
        fontSize: 12,
        textAlign: 'center',
        lineHeight: 18,
    },
    retryBtn: {
        marginTop: 6,
        paddingHorizontal: 20,
        paddingVertical: 10,
        borderRadius: 20,
    },
    retryBtnText: {
        fontSize: 13,
        fontWeight: '600',
    },
});

const DiscBrowseStage = memo(DiscBrowseStageView);

export { DiscBrowseStage };
