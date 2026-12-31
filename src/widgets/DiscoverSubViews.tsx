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

import { layout, space } from '@/design';
import { useCouiTheme } from '@/theme/coui17';

import { SCENARIO_PRESETS } from './RecommendTrackRow';

/** 场景选择 */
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
                        <Pressable
                            key={preset.key}
                            disabled={refreshing}
                            onPress={() => onRunScenario(preset.prompt)}
                            style={[
                                styles.pill,
                                {
                                    backgroundColor: selected
                                        ? colors.onSurface
                                        : colors.surfaceContainer,
                                },
                            ]}
                        >
                            <Text
                                allowFontScaling={false}
                                style={{
                                    color: selected
                                        ? colors.archiveCanvas
                                        : colors.onSurface,
                                }}
                            >
                                {preset.title}
                            </Text>
                        </Pressable>
                    );
                })}
                <Pressable
                    onPress={() => setPromptModalVisible(true)}
                    style={[
                        styles.pill,
                        { backgroundColor: colors.surfaceContainer },
                    ]}
                >
                    <Text
                        allowFontScaling={false}
                        style={{ color: colors.onSurface }}
                    >
                        自由定制
                    </Text>
                </Pressable>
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
    pill: {
        paddingHorizontal: space.md,
        paddingVertical: space.sm,
        borderRadius: space.xl,
    },
    wrap: {
        marginTop: 2,
    },
    strip: {
        paddingHorizontal: layout.screenGutter,
        gap: 10,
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
