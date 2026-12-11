/**
 * 自定义主题色选择器：8 组精选色板点选即生效 + 六位十六进制自定义输入
 */
import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, TextInput, View } from 'react-native';

import { showToast } from '@/components/overlay';
import { Icon } from '@/components/ui/Icon';
import { Text } from '@/components/ui/Text';
import { config, useConfig } from '@/core/config';
import { setCustomAccent, space, useColors } from '@/design';

const ACCENT_PRESETS = [
    { name: 'ColorOS 蓝', hex: '#0080FF' },
    { name: '音流青', hex: '#0EA5E9' },
    { name: '翡翠绿', hex: '#1EA85A' },
    { name: '琥珀橙', hex: '#F2600A' },
    { name: '绯红', hex: '#E11D48' },
    { name: '暮光紫', hex: '#7C3AED' },
    { name: '樱粉', hex: '#EC4899' },
    { name: '石墨', hex: '#3F3F46' },
] as const;

const HEX_RE = /^#[0-9A-F]{6}$/i;

function normalizeHex(raw: string): string | null {
    const clean = raw.trim();
    const withHash = clean.startsWith('#') ? clean : `#${clean}`;
    return HEX_RE.test(withHash) ? withHash.toUpperCase() : null;
}

/** 外观设置：主题色预设与自定义色值 */
export function AccentColorSection() {
    const colors = useColors();
    const savedAccent = useConfig('appearance.accentColor');
    const activeHex = (savedAccent ?? colors.primary).toUpperCase();
    const [hexInput, setHexInput] = useState(activeHex);

    useEffect(() => {
        setHexInput(activeHex);
    }, [activeHex]);

    const applyAccent = (hex: string | undefined) => {
        config.set('appearance.accentColor', hex);
        setCustomAccent(hex);
    };

    const handleApplyInput = () => {
        const valid = normalizeHex(hexInput);
        if (!valid) {
            showToast('请输入 6 位十六进制色值', { type: 'warning' });
            return;
        }
        applyAccent(valid);
    };

    const previewHex = normalizeHex(hexInput) ?? activeHex;

    return (
        <View style={styles.wrap}>
            <View style={styles.swatchRow}>
                {ACCENT_PRESETS.map(item => {
                    const selected =
                        item.hex.toUpperCase() === activeHex &&
                        (savedAccent !== undefined || item.hex === '#0080FF');
                    return (
                        <Pressable
                            key={item.hex}
                            onPress={() => applyAccent(item.hex)}
                            accessibilityRole="button"
                            accessibilityLabel={item.name}
                            accessibilityState={{ selected }}
                            style={[
                                styles.swatch,
                                { backgroundColor: item.hex },
                            ]}
                        >
                            {selected ? (
                                <Icon name="check" size="sm" color="#FFFFFF" />
                            ) : null}
                        </Pressable>
                    );
                })}
            </View>

            <View style={styles.inputRow}>
                <View
                    style={[styles.previewDot, { backgroundColor: previewHex }]}
                />
                <TextInput
                    value={hexInput}
                    onChangeText={setHexInput}
                    maxLength={7}
                    autoCapitalize="characters"
                    autoCorrect={false}
                    placeholder="#0080FF"
                    placeholderTextColor={colors.textDisabled}
                    style={[
                        styles.hexInput,
                        {
                            backgroundColor: colors.surfaceVariant,
                            color: colors.text,
                        },
                    ]}
                />
                <Pressable
                    onPress={handleApplyInput}
                    style={[styles.btn, { backgroundColor: colors.primary }]}
                >
                    <Text size="sm" weight="medium" color="onPrimary">
                        应用
                    </Text>
                </Pressable>
                {savedAccent ? (
                    <Pressable
                        onPress={() => applyAccent(undefined)}
                        style={[
                            styles.btn,
                            { backgroundColor: colors.surfaceVariant },
                        ]}
                    >
                        <Text size="sm" weight="medium" color="text">
                            重置
                        </Text>
                    </Pressable>
                ) : null}
            </View>
        </View>
    );
}

const styles = StyleSheet.create({
    wrap: {
        padding: space.md,
        gap: 14,
    },
    swatchRow: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        gap: 12,
    },
    swatch: {
        width: 34,
        height: 34,
        borderRadius: 17,
        alignItems: 'center',
        justifyContent: 'center',
    },
    inputRow: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 8,
    },
    previewDot: {
        width: 24,
        height: 24,
        borderRadius: 12,
    },
    hexInput: {
        flex: 1,
        height: 38,
        borderRadius: 12,
        paddingHorizontal: 12,
        fontSize: 14,
        fontWeight: '600',
    },
    btn: {
        height: 38,
        paddingHorizontal: 14,
        borderRadius: 19,
        alignItems: 'center',
        justifyContent: 'center',
    },
});
