/**
 * 确定性内存管理的 Skia 封面与金属激光蚀刻纹理加载器
 *
 * 严禁调用 @shopify/react-native-skia 2.14 内置 useImage()：该 Hook 永不释放 SkData 与旧 SkImage，
 * 且 Android 下 Skia.Data.fromURI 无法处理 content://、裸路径与中文路径并在失败时永挂。
 * 本模块实现：
 * 1. file:// / content:// / 裸路径走 @dr.pogodin/react-native-fs readFile(..., 'base64') + Skia.Data.fromBase64；
 *    http(s):// 走带 8s AbortController 超时的 fetch + arrayBuffer + Skia.Data.fromBytes
 * 2. 解码后离屏中心裁剪缩放至 <= maxDim x maxDim，并在 finally 立即释放 SkData / 源图 / 离屏 Surface / Paint
 * 3. 先通过 setState 从 React/Skia 树摘除旧 SkImage，再延迟 >=2 帧（64ms）执行 dispose()，
 *    彻底杜绝 120Hz Reanimated UI 线程读取已释放对象导致 Attempted to access a disposed object 闪退
 * 4. URI 变更瞬间立即将旧 current 移交 outgoing 并将当前 image 置 null，使旧碟 t=0ms 即开始离场且加载失败绝不残留旧封面
 * 5. 金属蚀刻纹理仅在 Anchor M 懒生成，退出金属态后保留至翻面过半（320ms）再摘除并延迟释放
 */
import { readFile } from '@dr.pogodin/react-native-fs';
import {
    FilterMode,
    MipmapMode,
    Skia,
    type SkData,
    type SkImage,
    type SkPaint,
    type SkSurface,
} from '@shopify/react-native-skia';
import { useCallback, useEffect, useRef, useState } from 'react';

import { uriToLocalPath } from '@/utils/media';

import {
    buildEtchedMetallicSkiaImage,
    DEFAULT_ETCHED_SIZE,
    type EtchedLabelMeta,
} from './buildEtchedMetallicImage';

export { buildEtchedMetallicSkiaImage, type EtchedLabelMeta };

/** 默认封面最大边长（px）：足够 350dp 3x 视网膜光盘清晰呈现，同时把单张 RGBA 纹理压在 4 MB 内 */
const DEFAULT_MAX_COVER_DIM = 1024;
/** 封面透明像素底色，防止 PNG 封面的透明角在光盘上压成死黑 */
const COVER_BACKDROP_COLOR = '#161A22';
/** 远端封面加载超时（ms），避免弱网或防盗链 CDN 永挂 */
const REMOTE_COVER_TIMEOUT_MS = 8000;
/** 换碟离场图兜底释放超时（ms）：即使动画回调未触发，也绝不长期滞留第 2 张 SkImage */
const OUTGOING_SAFETY_DISPOSE_MS = 900;
/** 摘除 React 状态后再延迟释放 SkImage 的安全窗口（ms，约 >= 4 帧 60Hz / 7 帧 120Hz） */
export const DEFERRED_DISPOSE_DELAY_MS = 64;
/** 退出金属态时延迟摘除 uEtched 的时长（ms），覆盖 480ms 翻盘动画过半（240ms）仍需采样 uEtched 的阶段 */
export const ETCHED_EXIT_KEEP_ALIVE_MS = 320;

/** 供测试注入的最小 Skia 与 I/O 解码端口 */
export interface DisposableSkiaRuntime {
    Data: Pick<typeof Skia.Data, 'fromBase64' | 'fromBytes'>;
    Image: Pick<typeof Skia.Image, 'MakeImageFromEncoded'>;
    Surface: Pick<typeof Skia.Surface, 'Make'>;
    Paint: typeof Skia.Paint;
    Color: typeof Skia.Color;
    XYWHRect: typeof Skia.XYWHRect;
    readFileBase64?: (path: string) => Promise<string>;
    fetchImpl?: typeof fetch;
}

/** 按 URI 协议安全读取字节流并构造 SkData（彻底绕开会永挂的 Skia.Data.fromURI） */
async function loadSkiaDataFromUri(
    uri: string,
    runtime: DisposableSkiaRuntime,
    signal?: AbortSignal,
): Promise<SkData | null> {
    let trimmed = uri.trim();
    if (!trimmed) {
        return null;
    }

    if (/^\/\//.test(trimmed)) {
        trimmed = `https:${trimmed}`;
    }

    // data:image/...;base64,... 直接解码
    if (/^data:/i.test(trimmed)) {
        const commaIdx = trimmed.indexOf(',');
        if (commaIdx < 0) {
            return null;
        }
        const encoded = trimmed.slice(commaIdx + 1).trim();
        if (!encoded) {
            return null;
        }
        try {
            const b64 = encoded
                .replace(/-/g, '+')
                .replace(/_/g, '/')
                .replace(/\s+/g, '');
            if (!/^[A-Za-z0-9+/]*={0,2}$/.test(b64)) {
                return null;
            }
            const padded = b64.padEnd(Math.ceil(b64.length / 4) * 4, '=');
            return runtime.Data.fromBase64(padded);
        } catch {
            return null;
        }
    }

    // 远端 HTTP(S) 封面：带 8s AbortController 超时与数组字节解码
    if (/^https?:\/\//i.test(trimmed)) {
        const fetchFn = runtime.fetchImpl ?? fetch;
        const controller = new AbortController();
        const onExternalAbort = () => controller.abort();
        if (signal) {
            if (signal.aborted) {
                return null;
            }
            signal.addEventListener('abort', onExternalAbort);
        }
        const timeoutId = setTimeout(
            () => controller.abort(),
            REMOTE_COVER_TIMEOUT_MS,
        );
        try {
            const response = await fetchFn(trimmed, {
                signal: controller.signal,
            });
            if (!response.ok) {
                return null;
            }
            const buffer = await response.arrayBuffer();
            if (!buffer || buffer.byteLength === 0) {
                return null;
            }
            return runtime.Data.fromBytes(new Uint8Array(buffer));
        } catch {
            return null;
        } finally {
            clearTimeout(timeoutId);
            signal?.removeEventListener('abort', onExternalAbort);
        }
    }

    // file:// / content:// / 裸本地路径：通过 RNFS readFile('base64') 兼容中文、空格与 Android MediaStore
    const readBase64 =
        runtime.readFileBase64 ?? ((path: string) => readFile(path, 'base64'));
    try {
        let normalizedPath = trimmed;
        if (trimmed.startsWith('file://')) {
            try {
                normalizedPath = uriToLocalPath(trimmed);
            } catch {
                // 含未编码 % 字符的 file:// 路径回退为剥 scheme 后的原始路径，避免抛出 URIError
                normalizedPath = trimmed.slice('file://'.length);
            }
        }
        const b64 = await readBase64(normalizedPath);
        if (!b64) {
            return null;
        }
        return runtime.Data.fromBase64(b64);
    } catch {
        return null;
    }
}

/**
 * 离屏解码并将封面中心裁剪缩放为 <= maxDim x maxDim 的独立光栅 SkImage
 * 无论成功或异常，SkData、源解码图、离屏 Surface 与 Paint 都在 finally 中严格释放
 */
export async function decodeDisposableSkiaImage(
    uri: string,
    maxDim = DEFAULT_MAX_COVER_DIM,
    runtime: DisposableSkiaRuntime = Skia,
    signal?: AbortSignal,
): Promise<SkImage | null> {
    const data = await loadSkiaDataFromUri(uri, runtime, signal);
    if (!data) {
        return null;
    }

    let source: SkImage | null = null;
    let surface: SkSurface | null = null;
    let paint: SkPaint | null = null;

    try {
        if (signal?.aborted) {
            return null;
        }
        source = runtime.Image.MakeImageFromEncoded(data);
        if (!source) {
            return null;
        }

        const srcW = source.width();
        const srcH = source.height();
        if (srcW <= 0 || srcH <= 0) {
            return null;
        }

        // 中心正方形裁剪并封顶到 maxDim，避免超大图直接驻留 GPU 显存
        const cropSide = Math.min(srcW, srcH);
        const srcX = (srcW - cropSide) / 2;
        const srcY = (srcH - cropSide) / 2;
        const targetSide = Math.max(1, Math.min(maxDim, Math.round(cropSide)));

        surface = runtime.Surface.Make(targetSide, targetSide);
        if (!surface) {
            return null;
        }

        paint = runtime.Paint();
        const canvas = surface.getCanvas();
        canvas.clear(runtime.Color(COVER_BACKDROP_COLOR));
        canvas.drawImageRectOptions(
            source,
            runtime.XYWHRect(srcX, srcY, cropSide, cropSide),
            runtime.XYWHRect(0, 0, targetSide, targetSide),
            FilterMode.Linear,
            MipmapMode.Linear,
            paint,
        );
        surface.flush();
        return surface.makeImageSnapshot();
    } finally {
        paint?.dispose();
        surface?.dispose();
        source?.dispose();
        data.dispose();
    }
}

export interface DisposableSkiaImageState {
    /** 当前应渲染的封面 SkImage（加载中或无封面时为 null） */
    image: SkImage | null;
    /** 切歌换碟动画期间短暂保留的上一曲封面（严格 <=1 张，用完先摘除后延迟 dispose） */
    outgoingImage: SkImage | null;
    /** 当前 URI 是否正在异步解码 */
    isLoading: boolean;
    /** 换碟动画完成后调用，立即从渲染树摘除离场图并延迟释放 */
    releaseOutgoing: () => void;
}

function safeDisposeImage(img: SkImage | null | undefined): void {
    if (!img) {
        return;
    }
    try {
        img.dispose();
    } catch {
        // 避免重复释放或已销毁实例抛出二次异常
    }
}

/**
 * 延迟释放已从 React 状态摘除的 SkImage，确保 Skia Reanimated UI 线程已刷新到新树后再销毁原生对象
 * 定时器故意不随组件 unmount 取消，保证卸载后也 1:1 确定性执行 dispose()
 */
function scheduleDeferredDispose(img: SkImage | null | undefined): void {
    if (!img) {
        return;
    }
    setTimeout(() => {
        safeDisposeImage(img);
    }, DEFERRED_DISPOSE_DELAY_MS);
}

/**
 * 确定性生命周期封面 Hook：
 * - 切歌瞬间立即将旧 current 移入 outgoing 并将 image 置 null，使旧碟 t=0ms 立即开始离场
 * - 任何 SkImage 仅在从 React state 摘除至少 64ms 后才调用 dispose()，彻底杜绝 UI 线程 UAF 闪退
 * - 任意时刻 React 活跃持有 <= 2 张，所有过期/替换/卸载对象最终严格 1:1 释放
 */
export function useDisposableSkiaImage(
    uri: string | undefined,
    maxDim = DEFAULT_MAX_COVER_DIM,
    runtime: DisposableSkiaRuntime = Skia,
): DisposableSkiaImageState {
    const [image, setImage] = useState<SkImage | null>(null);
    const [outgoingImage, setOutgoingImage] = useState<SkImage | null>(null);
    const [isLoading, setIsLoading] = useState<boolean>(false);

    const currentRef = useRef<SkImage | null>(null);
    const outgoingRef = useRef<SkImage | null>(null);
    const generationRef = useRef<number>(0);
    const mountedRef = useRef<boolean>(true);
    const safetyTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

    const clearSafetyTimer = useCallback(() => {
        if (safetyTimerRef.current) {
            clearTimeout(safetyTimerRef.current);
            safetyTimerRef.current = null;
        }
    }, []);

    const releaseOutgoing = useCallback(() => {
        clearSafetyTimer();
        const victim = outgoingRef.current;
        if (!victim) {
            return;
        }
        outgoingRef.current = null;
        if (mountedRef.current) {
            setOutgoingImage(null);
        }
        // 先完成 React state 摘除，再延迟 64ms 释放，避免 120Hz UI 线程同时读取已销毁对象
        scheduleDeferredDispose(victim);
    }, [clearSafetyTimer]);

    useEffect(() => {
        mountedRef.current = true;
        return () => {
            mountedRef.current = false;
            generationRef.current += 1;
            clearSafetyTimer();
            const cur = currentRef.current;
            const out = outgoingRef.current;
            currentRef.current = null;
            outgoingRef.current = null;
            scheduleDeferredDispose(cur);
            scheduleDeferredDispose(out);
        };
    }, [clearSafetyTimer]);

    useEffect(() => {
        const myGen = ++generationRef.current;
        const normalizedUri = uri?.trim() ?? '';
        const abortController = new AbortController();

        clearSafetyTimer();

        // 无论新曲有无封面，URI 变化 t=0ms 立即将旧 current 移交 outgoing、image 置 null，
        // 既让旧盘立刻开始上浮滑出，又保证弱网或加载失败时绝不残留上一首歌封面
        const prevOutgoing = outgoingRef.current;
        const prevCurrent = currentRef.current;
        currentRef.current = null;

        if (prevCurrent) {
            outgoingRef.current = prevCurrent;
            setOutgoingImage(prevCurrent);
            setImage(null);
            if (prevOutgoing) {
                scheduleDeferredDispose(prevOutgoing);
            }
            safetyTimerRef.current = setTimeout(
                releaseOutgoing,
                OUTGOING_SAFETY_DISPOSE_MS,
            );
        } else if (prevOutgoing) {
            outgoingRef.current = null;
            setOutgoingImage(null);
            setImage(null);
            scheduleDeferredDispose(prevOutgoing);
        } else {
            setImage(null);
        }

        if (!normalizedUri) {
            setIsLoading(false);
            return () => {
                abortController.abort();
            };
        }

        setIsLoading(true);

        decodeDisposableSkiaImage(
            normalizedUri,
            maxDim,
            runtime,
            abortController.signal,
        )
            .then(decoded => {
                // 竞态防护：从未挂进 React/Skia 树的过期解码图可立即释放，零 UAF 且零泄漏
                if (!mountedRef.current || myGen !== generationRef.current) {
                    safeDisposeImage(decoded);
                    return;
                }
                currentRef.current = decoded;
                setImage(decoded);
                setIsLoading(false);
            })
            .catch(() => {
                if (!mountedRef.current || myGen !== generationRef.current) {
                    return;
                }
                currentRef.current = null;
                setImage(null);
                setIsLoading(false);
            });

        return () => {
            abortController.abort();
        };
    }, [uri, maxDim, runtime, clearSafetyTimer, releaseOutgoing]);

    return {
        image,
        outgoingImage,
        isLoading,
        releaseOutgoing,
    };
}

/**
 * 懒生成并安全延迟释放金属激光蚀刻纹理 Hook
 * - active 为 false 时零分配；退出金属态时保留 320ms 覆盖翻盘过半，再从 state 摘除并延迟 64ms 释放
 * - 用 try/catch 保护 builder，防止极端机型字体引擎异常导致崩溃
 */
export function useLazyEtchedMetallicImage(
    active: boolean,
    meta: EtchedLabelMeta | null,
    size = DEFAULT_ETCHED_SIZE,
    builder: (
        m: EtchedLabelMeta,
        s: number,
    ) => SkImage | null = buildEtchedMetallicSkiaImage,
): SkImage | null {
    const [etchedImage, setEtchedImage] = useState<SkImage | null>(null);
    const imageRef = useRef<SkImage | null>(null);
    const mountedRef = useRef<boolean>(true);
    const exitTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

    const metaKey = meta
        ? `${meta.mediaKey}|${meta.title}|${meta.artist}|${meta.formatLabel}|${
              meta.yearLabel ?? ''
          }|${meta.catalogLabel}`
        : '';

    const clearExitTimer = useCallback(() => {
        if (exitTimerRef.current) {
            clearTimeout(exitTimerRef.current);
            exitTimerRef.current = null;
        }
    }, []);

    useEffect(() => {
        mountedRef.current = true;
        return () => {
            mountedRef.current = false;
            clearExitTimer();
            const leftover = imageRef.current;
            imageRef.current = null;
            scheduleDeferredDispose(leftover);
        };
    }, [clearExitTimer]);

    useEffect(() => {
        clearExitTimer();

        if (!active || !meta) {
            if (!imageRef.current) {
                setEtchedImage(null);
                return;
            }
            // 退出 Anchor M 时保持 uEtched 存活 320ms（越过 480ms 翻盘动画过半点），再摘除并延迟释放
            exitTimerRef.current = setTimeout(() => {
                exitTimerRef.current = null;
                const victim = imageRef.current;
                imageRef.current = null;
                if (mountedRef.current) {
                    setEtchedImage(null);
                }
                scheduleDeferredDispose(victim);
            }, ETCHED_EXIT_KEEP_ALIVE_MS);
            return;
        }

        let next: SkImage | null = null;
        try {
            next = builder(meta, size);
        } catch {
            next = null;
        }

        const prev = imageRef.current;
        imageRef.current = next;
        setEtchedImage(next);
        if (prev && prev !== next) {
            scheduleDeferredDispose(prev);
        }
        // metaKey 已完整覆盖 meta 全部展示字段，避免调用方每帧传新字面量导致重复烘焙
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [active, metaKey, size, builder, clearExitTimer]);

    return etchedImage;
}
