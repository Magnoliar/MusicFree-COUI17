import { StyleSheet } from 'react-native';

import { iconButtonEdgeInset } from '@/components/ui/IconButton';
import { layout, radius, space } from '@/design';

export const styles = StyleSheet.create({
    content: { flex: 1 },
    headerZone: {
        height: 52,
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        paddingHorizontal: iconButtonEdgeInset(layout.screenGutter),
        gap: space.sm,
    },
    sourcePill: {
        flexShrink: 1,
        maxWidth: '64%',
        flexDirection: 'row',
        alignItems: 'center',
        gap: 6,
        paddingHorizontal: 12,
        paddingVertical: 6,
        borderRadius: radius.full,
        backgroundColor: 'rgba(255, 255, 255, 0.08)',
    },
    sourcePillText: { flexShrink: 1 },
    stageCenter: { flex: 1, justifyContent: 'center', alignItems: 'center' },
});
