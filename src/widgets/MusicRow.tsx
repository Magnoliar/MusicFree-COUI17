/**
 * 单曲列表行（COUI 17 视觉移植版）
 * 统一服务搜索页、歌单页与专辑页，集成 useTrackNasStatus 轻盈展示「已入库 / 同步中」微标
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
import { space } from '@/design';
import { useT } from '@/i18n';
import { CouiBadge } from '@/theme/coui17';
import { isLocalPlatform } from '@/utils/media';
import { firstNonBlank } from '@/utils/text';

import type { MusicItem } from '@/types';

interface MusicRowProps {
    item: MusicItem;
    /** 从 1 开始的行号，有固定顺序的上下文传入（历史 / 歌单）；搜索不传即无前导槽 */
    position?: number;
    /** 点按行为；缺省播放该曲，搜索页注入 clickMusicInSearch 感知的处理器 */
    onPress?: (item: MusicItem) => void;
    /** 尾部更多菜单处理器 */
    onMore?: (item: MusicItem) => void;
}

/** ColorOS 17 风格单曲列表行 */
export function MusicRow({ item, position, onPress, onMore }: MusicRowProps) {
    const t = useT();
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
    const showDownloadedMark = !isLocalPlatform(item.platform) && hasLocalFile;
    const showInNasBadge = isNavidrome || nasStatus === 'in_nas';

    const title = firstNonBlank(item.title) ?? t('media.unknownTitle');
    const artist = firstNonBlank(item.artist) ?? t('media.unknownArtist');
    const album = firstNonBlank(item.album);
    const subtitle = [artist, album].filter(Boolean).join(' / ');

    const a11yLabel = [
        title,
        subtitle,
        item.platform,
        showInNasBadge ? '已入库 NAS' : '',
        showDownloadedMark ? t('musicRow.a11y.downloaded') : '',
    ]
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
                <Box row align="center" gap="xs" style={styles.subRow}>
                    <CouiBadge
                        label={isNavidrome ? 'NAS' : item.platform}
                        tone={isNavidrome ? 'primary' : 'neutral'}
                    />
                    {showInNasBadge ? (
                        <CouiBadge label="已入库" tone="success" />
                    ) : nasStatus === 'syncing' ? (
                        <CouiBadge label="同步中" tone="primary" />
                    ) : nasStatus === 'failed' ? (
                        <CouiBadge label="待重试" tone="warning" />
                    ) : null}
                    {subtitle ? (
                        <Text
                            size="xs"
                            color="textSecondary"
                            numberOfLines={1}
                            style={styles.subtitleText}
                        >
                            {subtitle}
                        </Text>
                    ) : null}
                    {showDownloadedMark ? (
                        <Icon name="circle-check" size="xs" color="success" />
                    ) : null}
                </Box>
            }
            trailing={
                onMore != null ? (
                    <IconButton
                        icon="ellipsis-vertical"
                        edgeAlign="end"
                        accessibilityLabel={t('musicRow.a11y.more', {
                            title,
                        })}
                        onPress={() => onMore(item)}
                    />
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
        marginTop: 2,
    },
    subtitleText: {
        flexShrink: 1,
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
