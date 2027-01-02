/**
 * 6.8 寸大屏播放页下半屏三排拇指热区操控区
 *
 * 严格三排精简排布：
 * 1. 曲目名（单行省略）+ 可点击跳转歌手/专辑行 | 右侧仅放 ♥ 喜欢 + ⋯ 更多
 * 2. 48dp 高精度点阵声波进度条 + 正下方居中嵌入可点击的真实音质/路线微标
 * 3. 五键主控行（循环模式 | 上一首 | 播放暂停 | 下一首 | 播放队列）
 */
import { memo } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { IconButton } from '@/components/ui/IconButton';
import { Text } from '@/components/ui/Text';
import { layout, space } from '@/design';
import { useT } from '@/i18n';

import { PLAYER_COMPACT_BOTTOM } from '../lib/layout';

import { PlayControls } from './PlayControls';
import { Progress } from './Progress';

export interface MacroThumbDeckProps {
    trackKey: string;
    hasTrack: boolean;
    title: string;
    artist?: string;
    album?: string;
    isFavorited: boolean;
    qualityRouteBadge: string;
    compact: boolean;
    onPressArtist: () => void;
    onPressAlbum: () => void;
    onPressFavorite: () => void;
    onPressMore: () => void;
    onPressQualityBadge: () => void;
}

/** 播放页下半屏拇指热区三排主控容器 */
export const MacroThumbDeck = memo(function MacroThumbDeckBase({
    trackKey,
    hasTrack,
    title,
    artist,
    album,
    isFavorited,
    qualityRouteBadge,
    compact,
    onPressArtist,
    onPressAlbum,
    onPressFavorite,
    onPressMore,
    onPressQualityBadge,
}: MacroThumbDeckProps) {
    const t = useT();

    return (
        <View style={[styles.thumbDeck, compact && styles.thumbDeckCompact]}>
            <View style={styles.titleRow}>
                <View style={styles.titleCol}>
                    <Text
                        size="xl"
                        weight="bold"
                        color="coverText"
                        lineHeight="tight"
                        numberOfLines={1}
                    >
                        {title}
                    </Text>
                    <View style={styles.artistAlbumRow}>
                        {artist ? (
                            <Pressable
                                onPress={onPressArtist}
                                hitSlop={6}
                                accessibilityRole="button"
                                accessibilityLabel={`查看歌手 ${artist}`}
                                style={styles.metaLink}
                            >
                                <Text
                                    size="sm"
                                    color="coverTextSecondary"
                                    numberOfLines={1}
                                >
                                    {artist}
                                </Text>
                            </Pressable>
                        ) : null}
                        {artist && album ? (
                            <Text
                                size="sm"
                                color="coverTextSecondary"
                                style={styles.metaSlash}
                            >
                                /
                            </Text>
                        ) : null}
                        {album ? (
                            <Pressable
                                onPress={onPressAlbum}
                                hitSlop={6}
                                accessibilityRole="button"
                                accessibilityLabel={`查看专辑 ${album}`}
                                style={styles.metaLink}
                            >
                                <Text
                                    size="sm"
                                    color="coverTextSecondary"
                                    numberOfLines={1}
                                >
                                    {album}
                                </Text>
                            </Pressable>
                        ) : null}
                    </View>
                </View>

                <View style={styles.titleActions}>
                    <IconButton
                        icon={isFavorited ? 'heart-filled' : 'heart'}
                        tone={isFavorited ? 'danger' : 'coverText'}
                        checked={isFavorited}
                        disabled={!hasTrack}
                        accessibilityLabel={t('musicDetail.tools.favorite')}
                        onPress={onPressFavorite}
                    />
                    <IconButton
                        icon="ellipsis-vertical"
                        tone="coverText"
                        disabled={!hasTrack}
                        accessibilityLabel={t('common.more')}
                        onPress={onPressMore}
                    />
                </View>
            </View>

            <Progress
                key={trackKey}
                trackSeed={trackKey}
                compact={compact}
                qualityBadgeLabel={qualityRouteBadge}
                onQualityBadgePress={onPressQualityBadge}
            />

            <PlayControls scale={compact ? 'compact' : 'regular'} />
        </View>
    );
});

const styles = StyleSheet.create({
    thumbDeck: {
        paddingHorizontal: layout.screenGutter,
        paddingBottom: space.xl,
        paddingTop: space.sm,
        gap: 14,
    },
    thumbDeckCompact: {
        paddingBottom: PLAYER_COMPACT_BOTTOM,
        gap: 10,
    },
    titleRow: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        gap: 8,
    },
    titleCol: {
        flex: 1,
        minWidth: 0,
        gap: 4,
    },
    artistAlbumRow: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 5,
    },
    metaLink: {
        flexShrink: 1,
    },
    metaSlash: {
        opacity: 0.45,
    },
    titleActions: {
        flexDirection: 'row',
        alignItems: 'center',
        marginRight: -8,
    },
});
