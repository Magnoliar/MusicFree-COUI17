/**
 * 列表滚动折叠判断 Hook
 * 下滑超过 28dp 收起迷你播条为左下封面球，上滑超过 14dp 或回到顶部时重新展开
 */
import { useCallback, useRef } from 'react';

import type { NativeScrollEvent, NativeSyntheticEvent } from 'react-native';

export function useScrollCollapse(
    onCollapsedChange?: (collapsed: boolean) => void,
) {
    const lastY = useRef(0);
    const collapsedRef = useRef(false);

    return useCallback(
        (e: NativeSyntheticEvent<NativeScrollEvent>) => {
            if (!onCollapsedChange) {
                return;
            }
            const y = e.nativeEvent.contentOffset.y;
            const delta = y - lastY.current;
            lastY.current = y;

            if (y <= 20) {
                if (collapsedRef.current) {
                    collapsedRef.current = false;
                    onCollapsedChange(false);
                }
                return;
            }

            if (delta > 8 && y > 28 && !collapsedRef.current) {
                collapsedRef.current = true;
                onCollapsedChange(true);
            } else if (delta < -14 && collapsedRef.current) {
                collapsedRef.current = false;
                onCollapsedChange(false);
            }
        },
        [onCollapsedChange],
    );
}
