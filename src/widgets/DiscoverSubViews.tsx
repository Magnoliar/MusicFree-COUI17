/**
 * 发现页紧凑横向「场景漫游」卡带与极简自定义场景弹窗
 * 全卡无副标题，零解释性小字
 */
import { useState } from 'react';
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

import { Icon } from '@/components/ui/Icon';
import { layout } from '@/design';
import { CouiCard, useCouiTheme } from '@/theme/coui17';

import { SCENARIO_PRESETS } from './RecommendTrackRow';

/** 横向紧凑场景漫游胶囊卡带 */
export function MoodStripRow({
    activePrompt,
    refreshing,
    onRunScenario,
}: {
    activePrompt?: string | null;
    refreshing: boolean;
    onRunScenario: (prompt: string) => void;
}) {
    const { colors, isDark } = useCouiTheme();
    const [promptModalVisible, setPromptModalVisible] = useState(false);
    const [customInput, setCustomInput] = useState('');

    const inputBg = isDark ? 'rgba(255,255,255,0.08)' : 'rgba(0,0,0,0.045)';

    const handleSubmitCustom = () => {
        const clean = customInput.trim();
        if (!clean) {
            return;
        }
        setPromptModalVisible(false);
        onRunScenario(clean);
    };

    return (
        <View style={styles.wrap}>
            <Text style={[styles.blockTitle, { color: colors.onSurface }]}>
                场景漫游
            </Text>
            <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={styles.strip}
            >
                {SCENARIO_PRESETS.map(preset => {
                    const selected =
                        preset.prompt === ''
                            ? !activePrompt
                            : activePrompt === preset.prompt;
                    return (
                        <CouiCard
                            key={preset.key}
                            variant="tile"
                            padding={12}
                            onPress={() => onRunScenario(preset.prompt)}
                            style={styles.moodCard}
                        >
                            <View
                                style={[
                                    styles.iconWell,
                                    {
                                        backgroundColor: selected
                                            ? colors.primary
                                            : colors.tertiaryContainer,
                                    },
                                ]}
                            >
                                <Icon
                                    name={preset.icon}
                                    size="sm"
                                    color={selected ? 'onPrimary' : 'primary'}
                                />
                            </View>
                            <Text
                                numberOfLines={1}
                                style={[
                                    styles.moodTitle,
                                    {
                                        color: selected
                                            ? colors.primary
                                            : colors.onSurface,
                                    },
                                ]}
                            >
                                {preset.title}
                            </Text>
                        </CouiCard>
                    );
                })}

                <CouiCard
                    variant="tile"
                    padding={12}
                    onPress={() => setPromptModalVisible(true)}
                    style={styles.moodCard}
                >
                    <View
                        style={[
                            styles.iconWell,
                            { backgroundColor: colors.secondaryContainer },
                        ]}
                    >
                        <Icon name="pencil" size="sm" color="text" />
                    </View>
                    <Text
                        numberOfLines={1}
                        style={[styles.moodTitle, { color: colors.onSurface }]}
                    >
                        自由定制
                    </Text>
                </CouiCard>
            </ScrollView>

            <Modal
                visible={promptModalVisible}
                transparent
                animationType="fade"
                onRequestClose={() => setPromptModalVisible(false)}
            >
                <View
                    style={[
                        styles.mask,
                        { backgroundColor: colors.windowDimming },
                    ]}
                >
                    <Pressable
                        style={StyleSheet.absoluteFill}
                        onPress={() => setPromptModalVisible(false)}
                    />
                    <View
                        style={[
                            styles.dialog,
                            { backgroundColor: colors.surfaceContainerHighest },
                        ]}
                    >
                        <Text
                            style={[
                                styles.dialogTitle,
                                { color: colors.onSurface },
                            ]}
                        >
                            场景电台
                        </Text>
                        <TextInput
                            autoFocus
                            value={customInput}
                            onChangeText={setCustomInput}
                            placeholder="如：下雨天晚上听的日系爵士"
                            placeholderTextColor={
                                colors.onSurfaceVariantSummary
                            }
                            onSubmitEditing={handleSubmitCustom}
                            style={[
                                styles.promptInput,
                                {
                                    backgroundColor: inputBg,
                                    color: colors.onSurface,
                                },
                            ]}
                        />
                        <View style={styles.dialogActions}>
                            <Pressable
                                onPress={() => setPromptModalVisible(false)}
                                style={[
                                    styles.dialogBtn,
                                    {
                                        backgroundColor:
                                            colors.secondaryContainer,
                                    },
                                ]}
                            >
                                <Text style={{ color: colors.onSurface }}>
                                    取消
                                </Text>
                            </Pressable>
                            <Pressable
                                onPress={handleSubmitCustom}
                                disabled={refreshing || !customInput.trim()}
                                style={[
                                    styles.dialogBtn,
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
                                        style={{
                                            color: colors.onPrimary,
                                            fontWeight: '600',
                                        }}
                                    >
                                        生成
                                    </Text>
                                )}
                            </Pressable>
                        </View>
                    </View>
                </View>
            </Modal>
        </View>
    );
}

const styles = StyleSheet.create({
    wrap: {
        marginTop: 2,
    },
    blockTitle: {
        fontSize: 17,
        fontWeight: '700',
        marginBottom: 10,
        paddingHorizontal: layout.screenGutter + 2,
    },
    strip: {
        paddingHorizontal: layout.screenGutter,
        gap: 10,
    },
    moodCard: {
        width: 112,
        height: 76,
        justifyContent: 'space-between',
    },
    iconWell: {
        width: 28,
        height: 28,
        borderRadius: 9,
        alignItems: 'center',
        justifyContent: 'center',
    },
    moodTitle: {
        fontSize: 13.5,
        fontWeight: '600',
    },
    mask: {
        flex: 1,
        justifyContent: 'center',
        paddingHorizontal: 24,
    },
    dialog: {
        borderRadius: 24,
        padding: 20,
        gap: 14,
    },
    dialogTitle: {
        fontSize: 17,
        fontWeight: '700',
    },
    promptInput: {
        height: 44,
        borderRadius: 14,
        paddingHorizontal: 14,
        fontSize: 14,
    },
    dialogActions: {
        flexDirection: 'row',
        justifyContent: 'flex-end',
        gap: 10,
    },
    dialogBtn: {
        height: 40,
        paddingHorizontal: 18,
        borderRadius: 20,
        alignItems: 'center',
        justifyContent: 'center',
    },
});
