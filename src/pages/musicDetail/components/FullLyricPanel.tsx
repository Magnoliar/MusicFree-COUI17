/**
 * 纯净全屏歌词视图面板（同路由无缝切入，零模糊、顶部快捷工具条 + 原生 LyricView + 译文音译开关）
 */
import { memo } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { Icon } from '@/components/ui/Icon';
import { Text } from '@/components/ui/Text';
import { config } from '@/core/config';
import { layout, radius } from '@/design';
import { os } from '@/infra/device';
import { showLyricFontSizePanel } from '@/widgets/overlays/LyricFontSizePanel';
import { showLyricOffsetPanel } from '@/widgets/overlays/LyricOffsetPanel';

import { LyricToggles } from './LyricToggles';
import { LyricView } from './LyricView';

export interface FullLyricPanelProps {
    trackKey: string;
    visible: boolean;
    lyricTimed: boolean;
    floatingLyricEnabled: boolean;
    keepAwakeEnabled: boolean;
    onSearchLyric: () => void;
    onEditLyric: () => void;
    onToggleFloatingLyric: () => void;
}

/** 播放页全屏纯净歌词区及顶部快捷歌词工具 */
export const FullLyricPanel = memo(function FullLyricPanelBase({
    trackKey,
    visible,
    lyricTimed,
    floatingLyricEnabled,
    keepAwakeEnabled,
    onSearchLyric,
    onEditLyric,
    onToggleFloatingLyric,
}: FullLyricPanelProps) {
    return (
        <View style={styles.wrap}>
            <View style={styles.toolbar}>
                <Pressable
                    onPress={() => showLyricOffsetPanel()}
                    disabled={!lyricTimed}
                    style={[styles.chip, !lyricTimed && styles.chipDisabled]}
                >
                    <Icon name="clock" size={14} color="coverTextSecondary" />
                    <Text size="xs" color="coverTextSecondary">
                        偏移
                    </Text>
                </Pressable>
                <Pressable
                    onPress={() => showLyricFontSizePanel()}
                    style={styles.chip}
                >
                    <Icon
                        name="a-large-small"
                        size={14}
                        color="coverTextSecondary"
                    />
                    <Text size="xs" color="coverTextSecondary">
                        字号
                    </Text>
                </Pressable>
                <Pressable onPress={onSearchLyric} style={styles.chip}>
                    <Icon name="search" size={14} color="coverTextSecondary" />
                    <Text size="xs" color="coverTextSecondary">
                        搜词
                    </Text>
                </Pressable>
                <Pressable onPress={onEditLyric} style={styles.chip}>
                    <Icon name="pencil" size={14} color="coverTextSecondary" />
                    <Text size="xs" color="coverTextSecondary">
                        编辑
                    </Text>
                </Pressable>
                {os === 'android' ? (
                    <Pressable
                        onPress={onToggleFloatingLyric}
                        style={styles.chip}
                    >
                        <Icon
                            name="captions"
                            size={14}
                            color={
                                floatingLyricEnabled
                                    ? 'coverAccent'
                                    : 'coverTextSecondary'
                            }
                        />
                        <Text
                            size="xs"
                            color={
                                floatingLyricEnabled
                                    ? 'coverAccent'
                                    : 'coverTextSecondary'
                            }
                        >
                            桌面词
                        </Text>
                    </Pressable>
                ) : null}
                <Pressable
                    onPress={() => {
                        config.set('basic.musicDetailAwake', !keepAwakeEnabled);
                    }}
                    style={styles.chip}
                >
                    <Icon
                        name="sun"
                        size={14}
                        color={
                            keepAwakeEnabled
                                ? 'coverAccent'
                                : 'coverTextSecondary'
                        }
                    />
                    <Text
                        size="xs"
                        color={
                            keepAwakeEnabled
                                ? 'coverAccent'
                                : 'coverTextSecondary'
                        }
                    >
                        常亮
                    </Text>
                </Pressable>
            </View>

            <View style={styles.canvas}>
                <LyricView
                    key={trackKey}
                    visible={visible}
                    variant="fullscreen"
                />
                <LyricToggles />
            </View>
        </View>
    );
});

const styles = StyleSheet.create({
    wrap: {
        flex: 1,
        paddingHorizontal: layout.screenGutter,
    },
    toolbar: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 6,
        paddingVertical: 6,
    },
    chip: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 4,
        paddingHorizontal: 10,
        paddingVertical: 5,
        borderRadius: radius.full,
        backgroundColor: 'rgba(255, 255, 255, 0.08)',
    },
    chipDisabled: {
        opacity: 0.36,
    },
    canvas: {
        flex: 1,
        position: 'relative',
    },
});
