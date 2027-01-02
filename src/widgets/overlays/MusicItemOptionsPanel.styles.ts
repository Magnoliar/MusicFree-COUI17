import { StyleSheet } from 'react-native';

import { iconSize, layout, space } from '@/design';

export const styles = StyleSheet.create({
    root: { flexGrow: 1, flexShrink: 1 },
    header: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: space.md,
        paddingHorizontal: space.lg,
        paddingBottom: space.md,
    },
    headerText: { flex: 1 },
    headerSub: { marginTop: space.xs },
    quickbar: { flexDirection: 'row', paddingHorizontal: space.md },
    body: { flexGrow: 1, flexShrink: 1 },
    jumpRow: {
        minHeight: layout.hitTarget,
        flexDirection: 'row',
        alignItems: 'center',
        gap: space.md,
        paddingHorizontal: space.lg,
        paddingVertical: space.md,
    },
    iconSlot: { width: iconSize.lg, alignItems: 'center' },
    jumpLabel: { flex: 1 },
});
