/**
 * 首页舞台空态/错误态视图与不感兴趣 3 秒撤销条
 * 严格遵循不变量 I8：弱网与无缓存时清晰展示原因并提供一键重试与本地音乐入口
 */
import { memo } from 'react';
import {
    ActivityIndicator,
    Pressable,
    StyleSheet,
    Text,
    View,
} from 'react-native';

import { Icon } from '@/components/ui/Icon';
import { layout } from '@/design';
import { triggerHaptic } from '@/infra/haptics';
import { useCouiTheme } from '@/theme/coui17';
import { colord } from '@/utils/color';

import type { LibraryKind } from '@/core/browseStore';

/** 首页中央舞台的加载态、离线错误态或曲库空态 */
export const HomeStageFallback = memo(function HomeStageFallbackBase({
    variant,
    errorMessage,
    libraryKind,
    isDark,
    onRetry,
    onOpenLocalMusic,
    onSwitchToPlaylists,
    onOpenCreate,
}: {
    variant: 'discoverLoading' | 'discoverError' | 'libraryEmpty';
    errorMessage?: string | null;
    libraryKind: LibraryKind;
    isDark: boolean;
    onRetry: () => void;
    onOpenLocalMusic: () => void;
    onSwitchToPlaylists: () => void;
    onOpenCreate: () => void;
}) {
    const { colors } = useCouiTheme();
    const pillBg = isDark ? 'rgba(255,255,255,0.08)' : 'rgba(0,0,0,0.05)';

    if (variant === 'discoverLoading') {
        return (
            <View style={styles.stateCenter}>
                <ActivityIndicator size="large" color={colors.primary} />
                <Text
                    style={[
                        styles.stateTitle,
                        { color: colors.onSurfaceSecondary },
                    ]}
                >
                    正在加载今日推荐
                </Text>
            </View>
        );
    }

    if (variant === 'discoverError') {
        return (
            <View style={styles.stateCenter}>
                <Icon name="triangle-alert" size="lg" color="textSecondary" />
                <Text style={[styles.stateTitle, { color: colors.onSurface }]}>
                    {errorMessage || '推荐服务暂未连通'}
                </Text>
                <View style={styles.stateActions}>
                    <Pressable
                        onPress={onRetry}
                        style={[
                            styles.stateBtn,
                            { backgroundColor: colors.primary },
                        ]}
                    >
                        <Text
                            style={[
                                styles.stateBtnText,
                                { color: colors.onPrimary },
                            ]}
                        >
                            重试
                        </Text>
                    </Pressable>
                    <Pressable
                        onPress={onOpenLocalMusic}
                        style={[styles.stateBtn, { backgroundColor: pillBg }]}
                    >
                        <Text
                            style={[
                                styles.stateBtnText,
                                { color: colors.onSurface },
                            ]}
                        >
                            去本地音乐
                        </Text>
                    </Pressable>
                </View>
            </View>
        );
    }

    return (
        <View style={styles.stateCenter}>
            <Icon name="disc-3" size="lg" color="textSecondary" />
            <Text style={[styles.stateTitle, { color: colors.onSurface }]}>
                {libraryKind === 'album' ? '暂无常听专辑' : '暂无歌单'}
            </Text>
            <View style={styles.stateActions}>
                <Pressable
                    onPress={
                        libraryKind === 'album'
                            ? onSwitchToPlaylists
                            : onOpenCreate
                    }
                    style={[
                        styles.stateBtn,
                        { backgroundColor: colors.primary },
                    ]}
                >
                    <Text
                        style={[
                            styles.stateBtnText,
                            { color: colors.onPrimary },
                        ]}
                    >
                        {libraryKind === 'album' ? '查看我的歌单' : '新建歌单'}
                    </Text>
                </Pressable>
                <Pressable
                    onPress={onOpenLocalMusic}
                    style={[styles.stateBtn, { backgroundColor: pillBg }]}
                >
                    <Text
                        style={[
                            styles.stateBtnText,
                            { color: colors.onSurface },
                        ]}
                    >
                        去本地音乐
                    </Text>
                </Pressable>
            </View>
        </View>
    );
});

/** 上甩不感兴趣后展示的 3 秒绝对定位悬浮撤销条（绝不挤压舞台高度） */
export const HomeUndoSnackbar = memo(function HomeUndoSnackbarBase({
    isDark,
    bottomOffset,
    onUndo,
}: {
    isDark: boolean;
    bottomOffset: number;
    onUndo: () => void;
}) {
    const { colors } = useCouiTheme();
    // 撤销条恒为深色底面，避免用户选用石墨等暗强调色导致对比度不足
    const undoActionColor =
        colord(colors.primary).brightness() < 0.45
            ? '#7CC4FF'
            : colors.onTertiaryContainer;
    return (
        <View
            pointerEvents="box-none"
            style={[styles.undoOverlay, { bottom: bottomOffset }]}
        >
            <View
                style={[
                    styles.undoBar,
                    isDark ? styles.undoBarDark : styles.undoBarLight,
                ]}
            >
                <Text style={styles.undoText}>已减少类似推荐</Text>
                <Pressable
                    onPress={() => {
                        triggerHaptic('click');
                        onUndo();
                    }}
                    hitSlop={8}
                >
                    <Text
                        style={[styles.undoAction, { color: undoActionColor }]}
                    >
                        撤销
                    </Text>
                </Pressable>
            </View>
        </View>
    );
});

const styles = StyleSheet.create({
    stateCenter: {
        flex: 1,
        alignItems: 'center',
        justifyContent: 'center',
        paddingHorizontal: 28,
        gap: 14,
    },
    stateTitle: { fontSize: 15, fontWeight: '600', textAlign: 'center' },
    stateActions: { flexDirection: 'row', gap: 10, marginTop: 4 },
    stateBtn: {
        height: 38,
        paddingHorizontal: 18,
        borderRadius: 19,
        alignItems: 'center',
        justifyContent: 'center',
    },
    stateBtnText: { fontSize: 13.5, fontWeight: '600' },
    undoOverlay: {
        position: 'absolute',
        left: layout.screenGutter,
        right: layout.screenGutter,
        zIndex: 30,
    },
    undoBar: {
        height: 40,
        borderRadius: 20,
        paddingHorizontal: 16,
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
    },
    undoBarDark: { backgroundColor: '#20242B' },
    undoBarLight: { backgroundColor: '#1E2025' },
    undoText: { color: '#FFFFFF', fontSize: 13, fontWeight: '500' },
    undoAction: { fontSize: 13.5, fontWeight: '700' },
});
