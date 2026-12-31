import { TurboModuleRegistry } from 'react-native';

import type { Spec } from '@/native/specs/NativeSystem';

type HapticStyle = 'tick' | 'click' | 'snap' | 'heavy';
let lastTick = -Infinity;

function triggerHaptic(style: HapticStyle) {
    if (process.env.NODE_ENV === 'test') return;
    const now = performance.now();
    if (style === 'tick' && now - lastTick < 18) return;
    if (style === 'tick') lastTick = now;
    TurboModuleRegistry.get<Spec>('NativeSystem')?.triggerHaptic?.(style);
}

export { triggerHaptic };
export type { HapticStyle };
