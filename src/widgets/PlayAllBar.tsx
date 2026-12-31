/**
 * 集合详情与曲库双胶囊操作条（COUI 17 升级版）
 * 主色「播放全部」胶囊 + 玻璃「随机播放」胶囊 + 排序 / 批量管理
 */
import { Pressable, StyleSheet, View } from 'react-native';

import { Icon } from '@/components/ui/Icon';
import { IconButton } from '@/components/ui/IconButton';
import { Text } from '@/components/ui/Text';
import { player, RepeatMode } from '@/core/player';
import { opacity, space, useColors } from '@/design';
import { useT } from '@/i18n';

import type { MusicItem } from '@/types';

interface PlayAllBarProps {
    musicList: readonly MusicItem[];
    onSort?(): void;
    onMultiSelect?(): void;
    sortDisabled?: boolean;
}

/** 全部播放 + 随机播放双胶囊操作条 */
export function PlayAllBar({
    musicList,
    onSort,
    onMultiSelect,
    sortDisabled,
}: PlayAllBarProps) {
    const t = useT();
    const colors = useColors();
    const count = musicList.length;

    const handleShuffle = async () => {
        if (count === 0) {
            return;
        }
        await player.setRepeatMode(RepeatMode.Shuffle).catch(() => {});
        await player.playAll(musicList).catch(() => {});
    };

    return (
        <View
            style={[
                styles.bar,
                {
                    borderBottomWidth: StyleSheet.hairlineWidth,
                    borderColor: colors.border,
                },
            ]}
        >
            <Pressable
                onPress={() => player.playAll(musicList).catch(() => {})}
                accessibilityRole="button"
                accessibilityLabel={`${t('playAllBar.playAll')} ${t(
                    'media.songCount',
                    { count },
                )}`}
                style={({ pressed }) => [
                    styles.primaryPill,
                    { backgroundColor: colors.text },
                    pressed ? styles.pressed : null,
                ]}
            >
                <Icon name="play" size="xs" color="surface" />
                <Text size="sm" weight="bold" color="surface" numberOfLines={1}>
                    {`${t('playAllBar.playAll')} ${count}`}
                </Text>
            </Pressable>

            <Pressable
                onPress={handleShuffle}
                accessibilityRole="button"
                accessibilityLabel="随机播放"
                style={({ pressed }) => [
                    styles.secondaryPill,
                    {
                        backgroundColor: colors.surface,
                        borderColor: colors.border,
                    },
                    pressed ? styles.pressed : null,
                ]}
            >
                <Icon name="shuffle" size="xs" color="text" />
                <Text size="sm" weight="medium" numberOfLines={1}>
                    随机播放
                </Text>
            </Pressable>

            <View style={styles.tools}>
                {onSort ? (
                    <IconButton
                        icon="arrow-up-down"
                        accessibilityLabel={t('playAllBar.a11y.sort')}
                        onPress={onSort}
                        disabled={sortDisabled}
                    />
                ) : null}
                {onMultiSelect ? (
                    <IconButton
                        icon="list-checks"
                        accessibilityLabel={t('playAllBar.a11y.batchManage')}
                        onPress={onMultiSelect}
                    />
                ) : null}
            </View>
        </View>
    );
}

const styles = StyleSheet.create({
    bar: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: space.sm,
        paddingHorizontal: 16,
        paddingVertical: 8,
    },
    primaryPill: {
        flex: 1,
        height: 40,
        borderRadius: 20,
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 6,
        paddingHorizontal: 14,
    },
    secondaryPill: {
        flex: 1,
        height: 40,
        borderRadius: 20,
        borderWidth: 0.5,
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 6,
        paddingHorizontal: 14,
    },
    tools: {
        flexDirection: 'row',
        alignItems: 'center',
    },
    pressed: {
        opacity: opacity.pressed,
    },
});
