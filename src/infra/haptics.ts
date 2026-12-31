import NativeSystem from '@/native/specs/NativeSystem';

const lastTickAt = { value: 0 };

/** 统一触觉入口：测试环境、无原生模块和高频 tick 都安全降级。 */
export function triggerHaptic(style: string): void {
    if (style === 'tick') {
        const now = Date.now();
        if (now - lastTickAt.value < 18) return;
        lastTickAt.value = now;
    }
    try {
        NativeSystem.triggerHaptic(style);
    } catch {
        // Jest / 非 Android 运行时没有原生实现时静默降级。
    }
}
