/**
 * 首页纯浏览画廊顶栏、36dp 上下文轻条与焦点预览底栏组件
 * 严禁订阅 useProgress / useCurrentLyricLine（不变量 I6）；NAS 状态仅在焦点预览叶子组件中按曲目隔离订阅
 */
import { memo } from 'react';
import {
    ActivityIndicator,
    Platform,
    Pressable,
    ScrollView,
    StyleSheet,
    Text,
    View,
} from 'react-native';

import { Icon } from '@/components/ui/Icon';
import { useTrackNasStatus } from '@/core/nasHoarderStore';
import { layout } from '@/design';
import { triggerHaptic } from '@/infra/haptics';
import { useCouiTheme } from '@/theme/coui17';
import { colord } from '@/utils/color';
import { SCENARIO_PRESETS } from '@/widgets/RecommendTrackRow';

import { LIBRARY_SORT_LABELS } from '../lib/homeBrowseHelpers';

import type {
    BrowseEntity,
    BrowseSpace,
    BrowseTrackEntity,
    DiscoverScenarioKey,
    LibraryKind,
    LibrarySortBy,
} from '@/core/browseStore';

/** 极简 4 槽顶栏：今日推荐 | 我的曲库 + 搜索 / 设置 */
export const HomeTopBar = memo(function HomeTopBarBase({
    topInset,
    activeSpace,
    refreshing,
    isDark,
    onChangeSpace,
    onOpenSearch,
    onOpenSettings,
}: {
    topInset: number;
    activeSpace: BrowseSpace;
    refreshing: boolean;
    isDark: boolean;
    onChangeSpace: (space: BrowseSpace) => void;
    onOpenSearch: () => void;
    onOpenSettings: () => void;
}) {
    const { colors } = useCouiTheme();
    return (
        <View style={[styles.topBar, { paddingTop: topInset + 8 }]}>
            <View style={styles.spaceTabs}>
                <Pressable
                    onPress={() => {
                        triggerHaptic('click');
                        onChangeSpace('discover');
                    }}
                    hitSlop={8}
                >
                    <Text
                        style={[
                            styles.spaceTabText,
                            activeSpace === 'discover'
                                ? styles.tabActiveWeight
                                : styles.tabIdleWeight,
                            {
                                color:
                                    activeSpace === 'discover'
                                        ? colors.onSurface
                                        : colors.onSurfaceSecondary,
                            },
                        ]}
                    >
                        今日推荐
                    </Text>
                </Pressable>
                <View
                    style={[
                        styles.tabDivider,
                        isDark ? styles.tabDividerDark : styles.tabDividerLight,
                    ]}
                />
                <Pressable
                    onPress={() => {
                        triggerHaptic('click');
                        onChangeSpace('library');
                    }}
                    hitSlop={8}
                >
                    <Text
                        style={[
                            styles.spaceTabText,
                            activeSpace === 'library'
                                ? styles.tabActiveWeight
                                : styles.tabIdleWeight,
                            {
                                color:
                                    activeSpace === 'library'
                                        ? colors.onSurface
                                        : colors.onSurfaceSecondary,
                            },
                        ]}
                    >
                        我的曲库
                    </Text>
                </Pressable>
            </View>

            <View style={styles.topRight}>
                {refreshing ? (
                    <ActivityIndicator
                        size="small"
                        color={colors.primary}
                        style={styles.refreshSpinner}
                    />
                ) : null}
                <Pressable
                    onPress={onOpenSearch}
                    hitSlop={8}
                    accessibilityRole="button"
                    accessibilityLabel="搜索"
                    style={styles.topIconBtn}
                >
                    <Icon name="search" size="md" color="text" />
                </Pressable>
                <Pressable
                    onPress={onOpenSettings}
                    hitSlop={8}
                    accessibilityRole="button"
                    accessibilityLabel="设置"
                    style={styles.topIconBtn}
                >
                    <Icon name="settings" size="md" color="text" />
                </Pressable>
            </View>
        </View>
    );
});

/** 今日推荐 36dp 上下文轻条：场景胶囊 + 定制口味 + 右对齐全部 50 首 */
export const DiscoverContextBar = memo(function DiscoverContextBarBase({
    activeScenario,
    trackCount,
    isDark,
    onSelectScenario,
    onOpenCustomize,
    onOpenAllList,
}: {
    activeScenario: DiscoverScenarioKey;
    trackCount: number;
    isDark: boolean;
    onSelectScenario: (key: DiscoverScenarioKey) => void;
    onOpenCustomize: () => void;
    onOpenAllList: () => void;
}) {
    const { colors } = useCouiTheme();
    const pillBg = isDark ? 'rgba(255,255,255,0.08)' : 'rgba(0,0,0,0.05)';
    const accentTextColor = isDark
        ? colord(colors.primary).brightness() < 0.45
            ? '#E4E8F0'
            : colors.onTertiaryContainer
        : colors.primary;
    return (
        <View style={styles.subBar}>
            <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={styles.subBarScroll}
                style={styles.subBarFlex}
            >
                {SCENARIO_PRESETS.map(preset => {
                    const selected = activeScenario === preset.key;
                    return (
                        <Pressable
                            key={preset.key}
                            onPress={() => {
                                triggerHaptic('click');
                                onSelectScenario(
                                    preset.key as DiscoverScenarioKey,
                                );
                            }}
                            style={[
                                styles.pill,
                                {
                                    backgroundColor: selected
                                        ? colors.primary
                                        : pillBg,
                                },
                            ]}
                        >
                            <Text
                                style={[
                                    styles.pillText,
                                    {
                                        color: selected
                                            ? colors.onPrimary
                                            : colors.onSurface,
                                    },
                                ]}
                            >
                                {preset.title}
                            </Text>
                        </Pressable>
                    );
                })}
                <Pressable
                    onPress={() => {
                        triggerHaptic('click');
                        onOpenCustomize();
                    }}
                    style={[styles.pill, { backgroundColor: pillBg }]}
                >
                    <Text
                        style={[styles.pillText, { color: colors.onSurface }]}
                    >
                        定制口味
                    </Text>
                </Pressable>
            </ScrollView>
            <Pressable
                onPress={() => {
                    triggerHaptic('click');
                    onOpenAllList();
                }}
                style={[styles.all50Btn, { backgroundColor: pillBg }]}
            >
                <Text style={[styles.pillText, { color: accentTextColor }]}>
                    {trackCount > 0 && trackCount < 50
                        ? `全部 ${trackCount} 首`
                        : '全部 50 首'}
                </Text>
            </Pressable>
        </View>
    );
});

/** 我的曲库 36dp 上下文轻条：快捷直达 + 专辑/歌单切换 + 排序胶囊 */
export const LibraryContextBar = memo(function LibraryContextBarBase({
    kind,
    sortBy,
    isDark,
    onOpenFavorites,
    onOpenHistory,
    onOpenLocalMusic,
    onOpenTopList,
    onOpenCreate,
    onChangeKind,
    onCycleSort,
}: {
    kind: LibraryKind;
    sortBy: LibrarySortBy;
    isDark: boolean;
    onOpenFavorites: () => void;
    onOpenHistory: () => void;
    onOpenLocalMusic: () => void;
    onOpenTopList: () => void;
    onOpenCreate: () => void;
    onChangeKind: (kind: LibraryKind) => void;
    onCycleSort: () => void;
}) {
    const { colors } = useCouiTheme();
    const pillBg = isDark ? 'rgba(255,255,255,0.08)' : 'rgba(0,0,0,0.05)';
    return (
        <View style={styles.subBar}>
            <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={styles.subBarScroll}
            >
                <Pressable
                    onPress={onOpenFavorites}
                    style={[styles.pill, { backgroundColor: pillBg }]}
                >
                    <Icon name="heart-filled" size={12} color="danger" />
                    <Text
                        style={[styles.pillText, { color: colors.onSurface }]}
                    >
                        我喜欢的
                    </Text>
                </Pressable>
                <Pressable
                    onPress={onOpenHistory}
                    style={[styles.pill, { backgroundColor: pillBg }]}
                >
                    <Text
                        style={[styles.pillText, { color: colors.onSurface }]}
                    >
                        最近播放
                    </Text>
                </Pressable>
                <Pressable
                    onPress={onOpenLocalMusic}
                    style={[styles.pill, { backgroundColor: pillBg }]}
                >
                    <Text
                        style={[styles.pillText, { color: colors.onSurface }]}
                    >
                        {Platform.OS === 'android' ? '本地音乐' : '下载管理'}
                    </Text>
                </Pressable>
                <Pressable
                    onPress={onOpenTopList}
                    style={[styles.pill, { backgroundColor: pillBg }]}
                >
                    <Text
                        style={[styles.pillText, { color: colors.onSurface }]}
                    >
                        榜单广场
                    </Text>
                </Pressable>
                <Pressable
                    onPress={onOpenCreate}
                    style={[styles.pill, { backgroundColor: pillBg }]}
                >
                    <Icon name="plus" size={12} color="text" />
                    <Text
                        style={[styles.pillText, { color: colors.onSurface }]}
                    >
                        新建
                    </Text>
                </Pressable>
                <View style={[styles.kindSwitch, { backgroundColor: pillBg }]}>
                    {(['album', 'playlist'] as const).map(k => {
                        const selected = kind === k;
                        return (
                            <Pressable
                                key={k}
                                onPress={() => {
                                    triggerHaptic('click');
                                    onChangeKind(k);
                                }}
                                style={[
                                    styles.kindChip,
                                    selected
                                        ? { backgroundColor: colors.primary }
                                        : null,
                                ]}
                            >
                                <Text
                                    style={[
                                        styles.kindChipText,
                                        {
                                            color: selected
                                                ? colors.onPrimary
                                                : colors.onSurface,
                                        },
                                    ]}
                                >
                                    {k === 'album' ? '专辑' : '歌单'}
                                </Text>
                            </Pressable>
                        );
                    })}
                </View>
                <Pressable
                    onPress={onCycleSort}
                    style={[styles.pill, { backgroundColor: pillBg }]}
                >
                    <Icon
                        name="arrow-up-down"
                        size={12}
                        color="textSecondary"
                    />
                    <Text
                        style={[styles.pillText, { color: colors.onSurface }]}
                    >
                        {LIBRARY_SORT_LABELS[sortBy]}
                    </Text>
                </Pressable>
            </ScrollView>
        </View>
    );
});

/** 叶子组件：独立订阅焦点曲目 NAS 状态，避免后台入库触发整页重渲染 */
export const FocusedPreviewFooter = memo(function FocusedPreviewFooterBase({
    entity,
    isDark,
    onEnqueueUpNext,
    onMoreTrack,
    onOpenEntity,
}: {
    entity: BrowseEntity | undefined;
    isDark: boolean;
    onEnqueueUpNext: (entity: BrowseTrackEntity) => void;
    onMoreTrack: (entity: BrowseTrackEntity) => void;
    onOpenEntity: (entity: BrowseEntity) => void;
}) {
    const { colors } = useCouiTheme();
    const nasStatus = useTrackNasStatus(
        entity?.kind === 'track' ? entity.item : null,
    );
    if (!entity) {
        return null;
    }

    const title =
        entity.kind === 'track'
            ? entity.item.title || '未知曲目'
            : entity.title;
    const sub =
        entity.kind === 'track'
            ? entity.item.artist || '未知艺术家'
            : entity.kind === 'localPlaylist'
            ? `${entity.count} 首`
            : entity.kind === 'starredPlaylist'
            ? entity.artist ||
              (entity.count !== undefined ? `${entity.count} 首` : '收藏歌单')
            : entity.artist || '专辑';

    const archived =
        entity.kind === 'track' && (entity.inNas || nasStatus === 'in_nas');
    const syncing =
        entity.kind === 'track' && !archived && nasStatus === 'syncing';
    const qualityTag =
        entity.kind === 'track'
            ? archived
                ? 'NAS 典藏'
                : syncing
                ? '入库中'
                : entity.qualityLabel
            : '';

    const chipBg = isDark ? 'rgba(255,255,255,0.10)' : 'rgba(0,0,0,0.06)';
    const badgeBg = archived
        ? isDark
            ? 'rgba(52,199,116,0.18)'
            : 'rgba(30,168,90,0.12)'
        : chipBg;

    return (
        <View style={styles.footerBar}>
            <Pressable
                onPress={() => onOpenEntity(entity)}
                style={styles.footerMeta}
            >
                <View style={styles.footerTitleRow}>
                    <Text
                        numberOfLines={1}
                        style={[
                            styles.footerTitle,
                            { color: colors.onSurface },
                        ]}
                    >
                        {title}
                    </Text>
                    {qualityTag ? (
                        <View
                            style={[
                                styles.footerBadge,
                                { backgroundColor: badgeBg },
                            ]}
                        >
                            <Text
                                style={[
                                    styles.footerBadgeText,
                                    {
                                        color: archived
                                            ? colors.success
                                            : colors.onSurfaceSecondary,
                                    },
                                ]}
                            >
                                {qualityTag}
                            </Text>
                        </View>
                    ) : null}
                </View>
                <Text
                    numberOfLines={1}
                    style={[
                        styles.footerSub,
                        { color: colors.onSurfaceSecondary },
                    ]}
                >
                    {sub}
                </Text>
            </Pressable>

            {entity.kind === 'track' ? (
                <View style={styles.footerActions}>
                    <Pressable
                        onPress={() => onEnqueueUpNext(entity)}
                        accessibilityRole="button"
                        accessibilityLabel="加入下一首待播"
                        style={[styles.upNextBtn, { backgroundColor: chipBg }]}
                    >
                        <Text
                            style={[
                                styles.upNextBtnText,
                                { color: colors.onSurface },
                            ]}
                        >
                            + 队列
                        </Text>
                    </Pressable>
                    <Pressable
                        onPress={() => onMoreTrack(entity)}
                        hitSlop={8}
                        accessibilityRole="button"
                        accessibilityLabel="更多操作"
                        style={[styles.moreCircle, { backgroundColor: chipBg }]}
                    >
                        <Icon name="ellipsis-vertical" size="sm" color="text" />
                    </Pressable>
                </View>
            ) : null}
        </View>
    );
});

const styles = StyleSheet.create({
    topBar: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        paddingHorizontal: layout.screenGutter,
        paddingBottom: 8,
    },
    spaceTabs: { flexDirection: 'row', alignItems: 'center', gap: 12 },
    spaceTabText: { fontSize: 20, letterSpacing: -0.3 },
    tabActiveWeight: { fontWeight: '700' },
    tabIdleWeight: { fontWeight: '500' },
    tabDivider: { width: 1, height: 15 },
    tabDividerDark: { backgroundColor: 'rgba(255,255,255,0.18)' },
    tabDividerLight: { backgroundColor: 'rgba(0,0,0,0.16)' },
    topRight: { flexDirection: 'row', alignItems: 'center', gap: 4 },
    refreshSpinner: { marginRight: 4 },
    topIconBtn: {
        width: 38,
        height: 38,
        borderRadius: 19,
        alignItems: 'center',
        justifyContent: 'center',
    },
    subBar: {
        height: 36,
        flexDirection: 'row',
        alignItems: 'center',
        paddingRight: layout.screenGutter,
        marginBottom: 4,
    },
    subBarFlex: { flex: 1 },
    subBarScroll: {
        paddingLeft: layout.screenGutter,
        paddingRight: 8,
        alignItems: 'center',
        gap: 7,
    },
    pill: {
        height: 30,
        paddingHorizontal: 11,
        borderRadius: 15,
        flexDirection: 'row',
        alignItems: 'center',
        gap: 4,
    },
    pillText: { fontSize: 12.5, fontWeight: '600' },
    all50Btn: {
        height: 30,
        paddingHorizontal: 11,
        borderRadius: 15,
        alignItems: 'center',
        justifyContent: 'center',
        marginLeft: 6,
    },
    kindSwitch: {
        height: 30,
        borderRadius: 15,
        padding: 2,
        flexDirection: 'row',
        alignItems: 'center',
    },
    kindChip: {
        height: 26,
        paddingHorizontal: 9,
        borderRadius: 13,
        alignItems: 'center',
        justifyContent: 'center',
    },
    kindChipText: { fontSize: 12, fontWeight: '600' },
    footerBar: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        paddingHorizontal: layout.screenGutter,
        paddingVertical: 10,
        gap: 12,
    },
    footerMeta: { flex: 1, minWidth: 0, gap: 2 },
    footerTitleRow: { flexDirection: 'row', alignItems: 'center', gap: 7 },
    footerTitle: { fontSize: 16, fontWeight: '700', flexShrink: 1 },
    footerBadge: { paddingHorizontal: 6, paddingVertical: 2, borderRadius: 5 },
    footerBadgeText: { fontSize: 10.5, fontWeight: '700' },
    footerSub: { fontSize: 12.5 },
    footerActions: { flexDirection: 'row', alignItems: 'center', gap: 8 },
    upNextBtn: {
        height: 34,
        paddingHorizontal: 13,
        borderRadius: 17,
        alignItems: 'center',
        justifyContent: 'center',
    },
    upNextBtnText: { fontSize: 13, fontWeight: '600' },
    moreCircle: {
        width: 34,
        height: 34,
        borderRadius: 17,
        alignItems: 'center',
        justifyContent: 'center',
    },
});
