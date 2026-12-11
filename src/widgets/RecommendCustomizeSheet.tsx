/**
 * 推荐系统定制参数弹窗（COUI 17 风格）
 * 支持调整每日目标曲数、三路引擎比例、常驻口味偏好提示词及方案 B 联动开关
 */
import { useEffect, useState } from 'react';
import {
    ActivityIndicator,
    Modal,
    Pressable,
    ScrollView,
    StyleSheet,
    Text,
    TextInput,
    View,
} from 'react-native';

import { showToast } from '@/components/overlay';
import {
    fetchRecommendConfig,
    updateRecommendConfig,
    type RecommendConfigDto,
} from '@/core/nasRecommendClient';
import {
    CouiCard,
    CouiListRow,
    CouiSwitch,
    useCouiTheme,
} from '@/theme/coui17';

const COUNT_OPTIONS = [20, 30, 50, 80] as const;

interface RecommendCustomizeSheetProps {
    visible: boolean;
    onClose: () => void;
    onSavedAndRefresh: () => void;
}

/** COUI 17 推荐算法参数与口味定制弹窗 */
export function RecommendCustomizeSheet({
    visible,
    onClose,
    onSavedAndRefresh,
}: RecommendCustomizeSheetProps) {
    const { colors, isDark } = useCouiTheme();
    const [loading, setLoading] = useState(false);
    const [saving, setSaving] = useState(false);
    const [dailyCount, setDailyCount] = useState(50);
    const [localRatio, setLocalRatio] = useState(35);
    const [embeatRatio, setEmbeatRatio] = useState(40);
    const [llmRatio, setLlmRatio] = useState(25);
    const [tastePrompt, setTastePrompt] = useState('');
    const [blockedArtistsText, setBlockedArtistsText] = useState('');
    const [syncPlaylist, setSyncPlaylist] = useState(true);
    const [takeoverRandom, setTakeoverRandom] = useState(false);
    const [metaInfo, setMetaInfo] = useState<Pick<
        RecommendConfigDto,
        'llm' | 'embeat'
    > | null>(null);

    useEffect(() => {
        if (!visible) {
            return;
        }
        setLoading(true);
        fetchRecommendConfig()
            .then(cfg => {
                setDailyCount(cfg.dailyCount ?? 50);
                setLocalRatio(cfg.ratios?.localGems ?? 35);
                setEmbeatRatio(cfg.ratios?.embeat ?? 40);
                setLlmRatio(cfg.ratios?.llm ?? 25);
                setTastePrompt(cfg.tastePrompt ?? '');
                setBlockedArtistsText((cfg.blockedArtists ?? []).join(', '));
                setSyncPlaylist(cfg.planB?.syncPlaylistEnabled ?? true);
                setTakeoverRandom(cfg.planB?.takeoverRandomSongs ?? false);
                setMetaInfo({ llm: cfg.llm, embeat: cfg.embeat });
            })
            .catch(err => {
                showToast(
                    err instanceof Error ? err.message : '读取推荐配置失败',
                    { type: 'error' },
                );
            })
            .finally(() => setLoading(false));
    }, [visible]);

    const handleSave = async () => {
        if (saving) {
            return;
        }
        setSaving(true);
        try {
            const blocked = blockedArtistsText
                .split(/[,，\n]/)
                .map(s => s.trim())
                .filter(Boolean);
            await updateRecommendConfig({
                dailyCount,
                ratios: {
                    localGems: Math.max(0, localRatio),
                    embeat: Math.max(0, embeatRatio),
                    llm: Math.max(0, llmRatio),
                },
                tastePrompt: tastePrompt.trim(),
                blockedArtists: blocked,
                planB: {
                    syncPlaylistEnabled: syncPlaylist,
                    playlistName: '每日定制推荐',
                    takeoverRandomSongs: takeoverRandom,
                },
            });
            showToast('推荐偏好已保存并刷新歌单', { type: 'success' });
            onClose();
            onSavedAndRefresh();
        } catch (err) {
            showToast(err instanceof Error ? err.message : '保存配置失败', {
                type: 'error',
            });
        } finally {
            setSaving(false);
        }
    };

    const inputBg = isDark ? 'rgba(255,255,255,0.08)' : 'rgba(0,0,0,0.04)';

    return (
        <Modal
            visible={visible}
            transparent
            animationType="slide"
            onRequestClose={onClose}
        >
            <View
                style={[styles.mask, { backgroundColor: colors.windowDimming }]}
            >
                <Pressable style={styles.backdropPress} onPress={onClose} />
                <View
                    style={[
                        styles.sheet,
                        {
                            backgroundColor: isDark ? '#18181b' : '#f2f3f5',
                        },
                    ]}
                >
                    <View style={styles.handleBarWrap}>
                        <View
                            style={[
                                styles.handleBar,
                                { backgroundColor: colors.dividerLine },
                            ]}
                        />
                    </View>
                    <View style={styles.headerRow}>
                        <Text
                            style={[styles.title, { color: colors.onSurface }]}
                        >
                            定制推荐引擎
                        </Text>
                        <Pressable onPress={onClose} hitSlop={8}>
                            <Text
                                style={{ color: colors.primary, fontSize: 15 }}
                            >
                                关闭
                            </Text>
                        </Pressable>
                    </View>

                    {loading ? (
                        <View style={styles.loadingBox}>
                            <ActivityIndicator color={colors.primary} />
                        </View>
                    ) : (
                        <ScrollView
                            showsVerticalScrollIndicator={false}
                            contentContainerStyle={styles.scrollContent}
                        >
                            <CouiCard padding={14}>
                                <Text
                                    style={[
                                        styles.cardLabel,
                                        { color: colors.onSurfaceSecondary },
                                    ]}
                                >
                                    每日生成曲数
                                </Text>
                                <View style={styles.countRow}>
                                    {COUNT_OPTIONS.map(num => {
                                        const active = dailyCount === num;
                                        return (
                                            <Pressable
                                                key={num}
                                                onPress={() =>
                                                    setDailyCount(num)
                                                }
                                                style={[
                                                    styles.countChip,
                                                    {
                                                        backgroundColor: active
                                                            ? colors.primary
                                                            : inputBg,
                                                    },
                                                ]}
                                            >
                                                <Text
                                                    style={{
                                                        color: active
                                                            ? colors.onPrimary
                                                            : colors.onSurface,
                                                        fontWeight: '600',
                                                        fontSize: 13,
                                                    }}
                                                >
                                                    {num} 首
                                                </Text>
                                            </Pressable>
                                        );
                                    })}
                                </View>

                                <Text
                                    style={[
                                        styles.cardLabel,
                                        {
                                            color: colors.onSurfaceSecondary,
                                            marginTop: 14,
                                        },
                                    ]}
                                >
                                    三路配比权重
                                </Text>
                                <View style={styles.ratioGrid}>
                                    <View style={styles.ratioCell}>
                                        <Text
                                            style={[
                                                styles.ratioName,
                                                {
                                                    color: colors.onSurfaceVariantSummary,
                                                },
                                            ]}
                                        >
                                            NAS 遗珠%
                                        </Text>
                                        <TextInput
                                            keyboardType="number-pad"
                                            value={String(localRatio)}
                                            onChangeText={v =>
                                                setLocalRatio(
                                                    Number.parseInt(
                                                        v || '0',
                                                        10,
                                                    ) || 0,
                                                )
                                            }
                                            style={[
                                                styles.numInput,
                                                {
                                                    backgroundColor: inputBg,
                                                    color: colors.onSurface,
                                                },
                                            ]}
                                        />
                                    </View>
                                    <View style={styles.ratioCell}>
                                        <Text
                                            style={[
                                                styles.ratioName,
                                                {
                                                    color: colors.onSurfaceVariantSummary,
                                                },
                                            ]}
                                        >
                                            Embeat%
                                        </Text>
                                        <TextInput
                                            keyboardType="number-pad"
                                            value={String(embeatRatio)}
                                            onChangeText={v =>
                                                setEmbeatRatio(
                                                    Number.parseInt(
                                                        v || '0',
                                                        10,
                                                    ) || 0,
                                                )
                                            }
                                            style={[
                                                styles.numInput,
                                                {
                                                    backgroundColor: inputBg,
                                                    color: colors.onSurface,
                                                },
                                            ]}
                                        />
                                    </View>
                                    <View style={styles.ratioCell}>
                                        <Text
                                            style={[
                                                styles.ratioName,
                                                {
                                                    color: colors.onSurfaceVariantSummary,
                                                },
                                            ]}
                                        >
                                            AI 策展%
                                        </Text>
                                        <TextInput
                                            keyboardType="number-pad"
                                            value={String(llmRatio)}
                                            onChangeText={v =>
                                                setLlmRatio(
                                                    Number.parseInt(
                                                        v || '0',
                                                        10,
                                                    ) || 0,
                                                )
                                            }
                                            style={[
                                                styles.numInput,
                                                {
                                                    backgroundColor: inputBg,
                                                    color: colors.onSurface,
                                                },
                                            ]}
                                        />
                                    </View>
                                </View>
                            </CouiCard>

                            <CouiCard padding={14}>
                                <Text
                                    style={[
                                        styles.cardLabel,
                                        { color: colors.onSurfaceSecondary },
                                    ]}
                                >
                                    常驻口味指令与屏蔽歌手
                                </Text>
                                <TextInput
                                    multiline
                                    value={tastePrompt}
                                    onChangeText={setTastePrompt}
                                    placeholder="如：偏爱华语女声抒情、城市流行与日系器乐，少推口水歌"
                                    placeholderTextColor={
                                        colors.onSurfaceVariantSummary
                                    }
                                    style={[
                                        styles.textArea,
                                        {
                                            backgroundColor: inputBg,
                                            color: colors.onSurface,
                                        },
                                    ]}
                                />
                                <TextInput
                                    value={blockedArtistsText}
                                    onChangeText={setBlockedArtistsText}
                                    placeholder="屏蔽歌手（逗号分隔）"
                                    placeholderTextColor={
                                        colors.onSurfaceVariantSummary
                                    }
                                    style={[
                                        styles.lineInput,
                                        {
                                            backgroundColor: inputBg,
                                            color: colors.onSurface,
                                            marginTop: 10,
                                        },
                                    ]}
                                />
                            </CouiCard>

                            <CouiCard>
                                <CouiListRow
                                    title="同步到方案 B 固定歌单"
                                    subtitle="自动更新 Navidrome「每日定制推荐」"
                                    trailing={
                                        <CouiSwitch
                                            checked={syncPlaylist}
                                            onCheckedChange={setSyncPlaylist}
                                            accessibilityLabel="同步到方案 B 固定歌单"
                                        />
                                    }
                                    onPress={() => setSyncPlaylist(v => !v)}
                                />
                                <CouiListRow
                                    title="接管方案 B 原生随机 50 首"
                                    subtitle="在网关层用本定制歌单响应随机推荐请求"
                                    showDivider={false}
                                    trailing={
                                        <CouiSwitch
                                            checked={takeoverRandom}
                                            onCheckedChange={setTakeoverRandom}
                                            accessibilityLabel="接管方案 B 原生随机 50 首"
                                        />
                                    }
                                    onPress={() => setTakeoverRandom(v => !v)}
                                />
                            </CouiCard>

                            {metaInfo ? (
                                <Text
                                    style={[
                                        styles.engineFoot,
                                        {
                                            color: colors.onSurfaceVariantSummary,
                                        },
                                    ]}
                                >
                                    AI 密钥：
                                    {metaInfo.llm?.hasApiKey
                                        ? `已就绪 (${metaInfo.llm.model})`
                                        : '请到 NAS :3100 控制台填写'}{' '}
                                    | Embeat：
                                    {metaInfo.embeat?.mode === 'disabled'
                                        ? '降级相似图谱'
                                        : metaInfo.embeat?.mode}
                                </Text>
                            ) : null}

                            <Pressable
                                onPress={handleSave}
                                disabled={saving}
                                style={[
                                    styles.saveBtn,
                                    { backgroundColor: colors.primary },
                                ]}
                            >
                                {saving ? (
                                    <ActivityIndicator
                                        color={colors.onPrimary}
                                    />
                                ) : (
                                    <Text
                                        style={[
                                            styles.saveBtnText,
                                            { color: colors.onPrimary },
                                        ]}
                                    >
                                        保存设置并重抽每日推荐
                                    </Text>
                                )}
                            </Pressable>
                        </ScrollView>
                    )}
                </View>
            </View>
        </Modal>
    );
}

const styles = StyleSheet.create({
    mask: {
        flex: 1,
        justifyContent: 'flex-end',
    },
    backdropPress: {
        flex: 1,
    },
    sheet: {
        borderTopLeftRadius: 28,
        borderTopRightRadius: 28,
        maxHeight: '82%',
        paddingBottom: 24,
    },
    handleBarWrap: {
        alignItems: 'center',
        paddingTop: 10,
        paddingBottom: 6,
    },
    handleBar: {
        width: 36,
        height: 4,
        borderRadius: 2,
    },
    headerRow: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        paddingHorizontal: 20,
        paddingVertical: 10,
    },
    title: {
        fontSize: 18,
        fontWeight: '700',
    },
    loadingBox: {
        paddingVertical: 48,
        alignItems: 'center',
    },
    scrollContent: {
        paddingHorizontal: 16,
        gap: 12,
        paddingBottom: 16,
    },
    cardLabel: {
        fontSize: 12,
        fontWeight: '600',
        marginBottom: 8,
    },
    countRow: {
        flexDirection: 'row',
        gap: 8,
    },
    countChip: {
        flex: 1,
        height: 36,
        borderRadius: 18,
        alignItems: 'center',
        justifyContent: 'center',
    },
    ratioGrid: {
        flexDirection: 'row',
        gap: 10,
    },
    ratioCell: {
        flex: 1,
    },
    ratioName: {
        fontSize: 11,
        marginBottom: 4,
    },
    numInput: {
        height: 40,
        borderRadius: 12,
        paddingHorizontal: 12,
        fontSize: 15,
        fontWeight: '600',
    },
    textArea: {
        minHeight: 72,
        borderRadius: 14,
        paddingHorizontal: 12,
        paddingVertical: 10,
        fontSize: 14,
        textAlignVertical: 'top',
    },
    lineInput: {
        height: 42,
        borderRadius: 14,
        paddingHorizontal: 12,
        fontSize: 14,
    },
    engineFoot: {
        fontSize: 12,
        textAlign: 'center',
        paddingHorizontal: 12,
    },
    saveBtn: {
        height: 48,
        borderRadius: 24,
        alignItems: 'center',
        justifyContent: 'center',
        marginTop: 4,
    },
    saveBtnText: {
        fontSize: 15,
        fontWeight: '600',
    },
});
