import { FlashList } from '@shopify/flash-list';
import { BlurView } from 'expo-blur';
import { useEffect, useMemo, useRef } from 'react';
import { Animated, Pressable, StyleSheet, Text, View } from 'react-native';

import { layout } from '@/design';
import { useCouiTheme } from '@/theme/coui17';

import type { DiscStageItem } from './DiscWebStage';

export function DiscHomeDrawer({
    visible,
    space,
    items,
    onClose,
    onSelect,
    onRefresh,
    onSettings,
}: {
    visible: boolean;
    space: 'today' | 'library';
    items: DiscStageItem[];
    onClose: () => void;
    onSelect: (item: DiscStageItem) => void;
    onRefresh: () => void;
    onSettings: () => void;
}) {
    const { colors } = useCouiTheme();
    const progress = useRef(new Animated.Value(0)).current;
    useEffect(() => {
        Animated.spring(progress, {
            toValue: visible ? 1 : 0,
            useNativeDriver: true,
            damping: 22,
            stiffness: 220,
        }).start();
    }, [progress, visible]);
    const data = useMemo(() => items.slice(0, 50), [items]);
    return (
        <Animated.View
            pointerEvents={visible ? 'auto' : 'none'}
            style={[
                styles.layer,
                {
                    transform: [
                        {
                            translateY: progress.interpolate({
                                inputRange: [0, 1],
                                outputRange: [520, 0],
                            }),
                        },
                    ],
                },
            ]}
        >
            <BlurView intensity={38} tint="dark" style={styles.panel}>
                <View style={styles.handle} />
                <View style={styles.header}>
                    <View>
                        <Text style={[styles.kicker, { color: colors.onSurfaceSecondary }]}>
                            {space === 'today' ? '今日精选' : '曲库档案馆'}
                        </Text>
                        <Text style={[styles.title, { color: colors.onSurface }]}>编辑部索引</Text>
                    </View>
                    <View style={styles.actions}>
                        <Pressable onPress={onRefresh} style={styles.actionButton}>
                            <Text style={{ color: colors.onSurface }}>换新</Text>
                        </Pressable>
                        <Pressable onPress={onSettings} style={styles.actionButton}>
                            <Text style={{ color: colors.onSurface }}>设置</Text>
                        </Pressable>
                        <Pressable onPress={onClose} style={styles.actionButton}>
                            <Text style={{ color: colors.onSurface }}>收起</Text>
                        </Pressable>
                    </View>
                </View>
                <View style={styles.capsules}>
                    {(space === 'today'
                        ? ['今日混合', '深夜微醺', '专注纯音', '华语遗珠']
                        : ['我喜欢的', '最近播放', '本地音乐', '榜单广场']
                    ).map(label => (
                        <Pressable key={label} onPress={onRefresh} style={styles.capsule}>
                            <Text style={[styles.capsuleText, { color: colors.onSurface }]}>{label}</Text>
                        </Pressable>
                    ))}
                </View>
                <FlashList
                    data={data}
                    keyExtractor={item => item.id}
                    renderItem={({ item, index }) => (
                        <Pressable onPress={() => onSelect(item)} style={styles.row}>
                            <Text style={[styles.index, { color: colors.onSurfaceSecondary }]}>
                                {String(index + 1).padStart(2, '0')}
                            </Text>
                            <View style={styles.rowText}>
                                <Text numberOfLines={1} style={[styles.rowTitle, { color: colors.onSurface }]}>
                                    {item.title}
                                </Text>
                                <Text numberOfLines={1} style={[styles.rowSub, { color: colors.onSurfaceSecondary }]}>
                                    {item.artist}  /  {item.year ?? '—'}
                                </Text>
                            </View>
                            <Text style={[styles.play, { color: colors.primary }]}>播放</Text>
                        </Pressable>
                    )}
                />
            </BlurView>
        </Animated.View>
    );
}

const styles = StyleSheet.create({
    layer: { ...StyleSheet.absoluteFill, zIndex: 20, justifyContent: 'flex-end' },
    panel: {
        maxHeight: '78%',
        minHeight: 320,
        paddingTop: 10,
        paddingHorizontal: layout.screenGutter,
        paddingBottom: 18,
        borderTopLeftRadius: 26,
        borderTopRightRadius: 26,
        overflow: 'hidden',
        backgroundColor: 'rgba(16, 18, 16, 0.88)',
    },
    handle: { alignSelf: 'center', width: 38, height: 4, borderRadius: 3, backgroundColor: '#9ca39a', marginBottom: 14 },
    header: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 12 },
    kicker: { fontSize: 11, letterSpacing: 1.2 },
    title: { fontSize: 22, fontWeight: '700', marginTop: 3 },
    actions: { flexDirection: 'row', gap: 7 },
    actionButton: { paddingHorizontal: 10, paddingVertical: 7, borderRadius: 14, backgroundColor: 'rgba(255,255,255,0.1)' },
    capsules: { flexDirection: 'row', gap: 7, marginVertical: 14 },
    capsule: { paddingHorizontal: 11, paddingVertical: 8, borderRadius: 15, backgroundColor: 'rgba(255,255,255,0.08)' },
    capsuleText: { fontSize: 11 },
    row: { minHeight: 58, flexDirection: 'row', alignItems: 'center', gap: 12, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: 'rgba(255,255,255,0.12)' },
    index: { width: 24, fontSize: 11, fontVariant: ['tabular-nums'] },
    rowText: { flex: 1 },
    rowTitle: { fontSize: 14, fontWeight: '600' },
    rowSub: { fontSize: 11, marginTop: 3 },
    play: { fontSize: 11 },
});
