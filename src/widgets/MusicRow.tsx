/**
 * 单曲列表行（纯净双行 COUI 17 版）
 * 用极轻的绿色库图标与主题色新歌点区分曲库已有与纯新歌，彻底去掉堆叠标签块
 */
import { StyleSheet, View } from 'react-native';

import { Box } from '@/components/ui/Box';
import { Icon } from '@/components/ui/Icon';
import { IconButton } from '@/components/ui/IconButton';
import { ListItem } from '@/components/ui/ListItem';
import { Text } from '@/components/ui/Text';
import { useHasLocalFile } from '@/core/mediaMeta';
import { useTrackNasStatus } from '@/core/nasHoarder';
import { player, useIsCurrentMusic } from '@/core/player';
import { space, useColors } from '@/design';
import { useT } from '@/i18n';
import { isLocalPlatform } from '@/utils/media';
import { firstNonBlank } from '@/utils/text';

import type { MusicItem } from '@/types';

interface MusicRowProps {
    item: MusicItem;
    position?: number;
    onPress?: (item: MusicItem) => void;
    onMore?: (item: MusicItem) => void;
}

/** ColorOS 17 纯净双行曲目行 */
export function MusicRow({ item, position, onPress, onMore }: MusicRowProps) {
    const t = useT();
    const colors = useColors();
    const isCurrent = useIsCurrentMusic(item);
    const hasLocalFile = useHasLocalFile({
        platform: item.platform,
        id: item.id,
    });
    const nasStatus = useTrackNasStatus({
        platform: item.platform,
        id: item.id,
    });

    const isNavidrome = item.platform.toLowerCase().includes('navidrome');
    const isLocal = isLocalPlatform(item.platform);
    const inLibrary =
        isNavidrome || isLocal || hasLocalFile || nasStatus === 'in_nas';

    const title = firstNonBlank(item.title) ?? t('media.unknownTitle');
    const artist = firstNonBlank(item.artist) ?? t('media.unknownArtist');
    const album = firstNonBlank(item.album);
    const subtitle = [artist, album].filter(Boolean).join(' | ');

    const a11yLabel = [title, subtitle, inLibrary ? '曲库已有' : '新发现']
        .filter(Boolean)
        .join('，');

    return (
        <ListItem
            selected={isCurrent}
            leading={
                position != null ? (
                    <View style={styles.positionSlot}>
                        <Text size="md" style={styles.positionGhost}>
                            0
                        </Text>
                        <Text
                            size="md"
                            color={isCurrent ? 'primary' : 'textSecondary'}
                            weight={isCurrent ? 'bold' : 'regular'}
                            numberOfLines={1}
                            style={styles.positionValue}
                        >
                            {position < 10 ? `0${position}` : String(position)}
                        </Text>
                    </View>
                ) : undefined
            }
            title={
                <Box row align="center" gap="xs">
                    <Text
                        size="md"
                        weight="medium"
                        color={isCurrent ? 'primary' : 'text'}
                        numberOfLines={1}
                        style={styles.title}
                    >
                        {title}
                    </Text>
                </Box>
            }
            subtitle={
                subtitle ? (
                    <View style={styles.subRow}>
                        {inLibrary ? (
                            <Icon name="database" size={11} color="success" />
                        ) : (
                            <View
                                style={[
                                    styles.newDot,
                                    { backgroundColor: colors.primary },
                                ]}
                            />
                        )}
                        <Text
                            size="xs"
                            color="textSecondary"
                            numberOfLines={1}
                            style={styles.subtitleText}
                        >
                            {subtitle}
                        </Text>
                    </View>
                ) : undefined
            }
            trailing={
                nasStatus === 'syncing' ||
                nasStatus === 'failed' ||
                onMore != null ? (
                    <View style={styles.trailingRow}>
                        {nasStatus === 'syncing' ? (
                            <Icon
                                name="refresh-cw"
                                size={13}
                                color="textSecondary"
                            />
                        ) : nasStatus === 'failed' ? (
                            <Icon
                                name="triangle-alert"
                                size={13}
                                color="warning"
                            />
                        ) : null}
                        {onMore != null ? (
                            <IconButton
                                icon="ellipsis-vertical"
                                edgeAlign="end"
                                accessibilityLabel={t('musicRow.a11y.more', {
                                    title,
                                })}
                                onPress={() => onMore(item)}
                            />
                        ) : null}
                    </View>
                ) : undefined
            }
            accessibilityLabel={a11yLabel}
            onPress={() => {
                if (onPress) {
                    onPress(item);
                } else {
                    player.play(item).catch(() => {});
                }
            }}
        />
    );
}

const styles = StyleSheet.create({
    subRow: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 6,
        marginTop: 2,
    },
    newDot: {
        width: 5.5,
        height: 5.5,
        borderRadius: 2.75,
        flexShrink: 0,
    },
    subtitleText: {
        flexShrink: 1,
    },
    trailingRow: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 4,
    },
    positionSlot: {
        width: space.xl,
    },
    positionGhost: {
        opacity: 0,
    },
    positionValue: {
        position: 'absolute',
        top: 0,
        bottom: 0,
        left: -space.lg,
        right: -space.lg,
        textAlign: 'center',
        fontVariant: ['tabular-nums'],
    },
    title: {
        flex: 1,
        minWidth: 0,
    },
});
