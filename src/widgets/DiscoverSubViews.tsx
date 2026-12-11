/**
 * 发现页子视图：场景电台（一句话定制 + 4 组预设）与歌单榜单广场入口
 */
import { useNavigation } from '@react-navigation/native';
import { type ReactNode } from 'react';
import {
    ActivityIndicator,
    Pressable,
    ScrollView,
    StyleSheet,
    Text,
    TextInput,
    View,
} from 'react-native';

import { Icon } from '@/components/ui/Icon';
import { usePlugins } from '@/core/plugin';
import { layout } from '@/design';
import { CouiCard, useCouiTheme } from '@/theme/coui17';

import { SCENARIO_PRESETS } from './RecommendTrackRow';

/** 发现页：场景电台标签内容 */
export function DiscoverMoodView({
    header,
    topContentPad,
    bottomPad,
    customPrompt,
    onChangePrompt,
    refreshing,
    onRunScenario,
}: {
    header: ReactNode;
    topContentPad: number;
    bottomPad: number;
    customPrompt: string;
    onChangePrompt: (v: string) => void;
    refreshing: boolean;
    onRunScenario: (prompt: string) => void;
}) {
    const { colors, isDark } = useCouiTheme();
    const promptInputBg = isDark
        ? 'rgba(255,255,255,0.08)'
        : 'rgba(0,0,0,0.045)';

    return (
        <ScrollView
            showsVerticalScrollIndicator={false}
            contentContainerStyle={[
                styles.scrollContainer,
                { paddingTop: topContentPad, paddingBottom: bottomPad },
            ]}
        >
            {header}
            <CouiCard padding={16}>
                <Text
                    style={[styles.sectionTitle, { color: colors.onSurface }]}
                >
                    一句话定制专属电台
                </Text>
                <Text
                    style={[
                        styles.sectionSub,
                        { color: colors.onSurfaceVariantSummary },
                    ]}
                >
                    结合你的 NAS 红心画像与大模型品味策展，实时验真可播曲目
                </Text>
                <View style={styles.promptBar}>
                    <TextInput
                        value={customPrompt}
                        onChangeText={onChangePrompt}
                        placeholder="如：下雨天晚上开车听的柔和粤语或日系爵士"
                        placeholderTextColor={colors.onSurfaceVariantSummary}
                        style={[
                            styles.promptInput,
                            {
                                backgroundColor: promptInputBg,
                                color: colors.onSurface,
                            },
                        ]}
                    />
                    <Pressable
                        onPress={() => onRunScenario(customPrompt.trim())}
                        disabled={refreshing}
                        style={[
                            styles.goBtn,
                            { backgroundColor: colors.primary },
                        ]}
                    >
                        {refreshing ? (
                            <ActivityIndicator
                                size="small"
                                color={colors.onPrimary}
                            />
                        ) : (
                            <Text
                                style={[
                                    styles.goText,
                                    { color: colors.onPrimary },
                                ]}
                            >
                                生成
                            </Text>
                        )}
                    </Pressable>
                </View>
            </CouiCard>

            <View style={styles.presetGrid}>
                {SCENARIO_PRESETS.map(preset => (
                    <CouiCard
                        key={preset.key}
                        variant="tile"
                        padding={15}
                        onPress={() => onRunScenario(preset.prompt)}
                        style={styles.presetCard}
                    >
                        <View
                            style={[
                                styles.presetIconWell,
                                { backgroundColor: colors.tertiaryContainer },
                            ]}
                        >
                            <Icon
                                name={preset.icon}
                                size="sm"
                                color="primary"
                            />
                        </View>
                        <Text
                            style={[
                                styles.presetTitle,
                                { color: colors.onSurface },
                            ]}
                        >
                            {preset.title}
                        </Text>
                        <Text
                            numberOfLines={2}
                            style={[
                                styles.presetSub,
                                { color: colors.onSurfaceVariantSummary },
                            ]}
                        >
                            {preset.subtitle}
                        </Text>
                    </CouiCard>
                ))}
            </View>
        </ScrollView>
    );
}

/** 发现页：插件歌单与排行榜入口 */
export function DiscoverExploreView({
    header,
    topContentPad,
    bottomPad,
}: {
    header: ReactNode;
    topContentPad: number;
    bottomPad: number;
}) {
    const navigation = useNavigation();
    const { colors } = useCouiTheme();
    const plugins = usePlugins();

    const recommendPluginsCount = plugins.filter(p =>
        p.supportedMethods.has('getRecommendPlaylistsByTag'),
    ).length;
    const topListPluginsCount = plugins.filter(p =>
        p.supportedMethods.has('getTopLists'),
    ).length;

    return (
        <ScrollView
            showsVerticalScrollIndicator={false}
            contentContainerStyle={[
                styles.scrollContainer,
                { paddingTop: topContentPad, paddingBottom: bottomPad },
            ]}
        >
            {header}
            <CouiCard>
                <Pressable
                    onPress={() => navigation.navigate('RecommendPlaylists')}
                    style={styles.exploreRow}
                >
                    <View
                        style={[
                            styles.presetIconWell,
                            { backgroundColor: colors.tertiaryContainer },
                        ]}
                    >
                        <Icon name="flame" size="md" color="primary" />
                    </View>
                    <View style={styles.exploreMeta}>
                        <Text
                            style={[
                                styles.presetTitle,
                                { color: colors.onSurface },
                            ]}
                        >
                            插件推荐歌单广场
                        </Text>
                        <Text
                            style={[
                                styles.presetSub,
                                { color: colors.onSurfaceVariantSummary },
                            ]}
                        >
                            已启用 {recommendPluginsCount} 个推荐音源分类浏览
                        </Text>
                    </View>
                    <Icon
                        name="chevron-right"
                        size="sm"
                        color="textSecondary"
                    />
                </Pressable>
                <View
                    style={[
                        styles.exploreDivider,
                        { backgroundColor: colors.dividerLine },
                    ]}
                />
                <Pressable
                    onPress={() => navigation.navigate('TopList')}
                    style={styles.exploreRow}
                >
                    <View
                        style={[
                            styles.presetIconWell,
                            { backgroundColor: colors.successContainer },
                        ]}
                    >
                        <Icon name="trophy" size="md" color="success" />
                    </View>
                    <View style={styles.exploreMeta}>
                        <Text
                            style={[
                                styles.presetTitle,
                                { color: colors.onSurface },
                            ]}
                        >
                            曲库歌单与热歌榜单
                        </Text>
                        <Text
                            style={[
                                styles.presetSub,
                                { color: colors.onSurfaceVariantSummary },
                            ]}
                        >
                            已连接 {topListPluginsCount} 个榜单与 Navidrome 147
                            个歌单
                        </Text>
                    </View>
                    <Icon
                        name="chevron-right"
                        size="sm"
                        color="textSecondary"
                    />
                </Pressable>
            </CouiCard>
        </ScrollView>
    );
}

const styles = StyleSheet.create({
    scrollContainer: {
        paddingHorizontal: layout.screenGutter,
        gap: 14,
    },
    sectionTitle: { fontSize: 16, fontWeight: '700' },
    sectionSub: { fontSize: 12, marginTop: 4 },
    promptBar: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 8,
        marginTop: 12,
    },
    promptInput: {
        flex: 1,
        height: 42,
        borderRadius: 21,
        paddingHorizontal: 14,
        fontSize: 13,
    },
    goBtn: {
        height: 42,
        paddingHorizontal: 18,
        borderRadius: 21,
        alignItems: 'center',
        justifyContent: 'center',
    },
    goText: { fontWeight: '600', fontSize: 13 },
    presetGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
    presetCard: {
        width: '48%',
        flexGrow: 1,
        minHeight: 112,
        gap: 8,
    },
    presetIconWell: {
        width: 34,
        height: 34,
        borderRadius: 12,
        alignItems: 'center',
        justifyContent: 'center',
    },
    presetTitle: { fontSize: 15, fontWeight: '600' },
    presetSub: { fontSize: 12, lineHeight: 16 },
    exploreRow: {
        flexDirection: 'row',
        alignItems: 'center',
        paddingHorizontal: 16,
        paddingVertical: 14,
        gap: 12,
    },
    exploreMeta: { flex: 1, gap: 2 },
    exploreDivider: {
        height: 0.5,
        marginLeft: 62,
        marginRight: 16,
    },
});
