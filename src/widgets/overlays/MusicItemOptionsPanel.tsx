import { useEffect, useRef, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import Animated from 'react-native-reanimated';

import { usePressFade } from '@/components/hooks/usePressFade';
import { definePanel, showToast } from '@/components/overlay';
import { Icon } from '@/components/ui/Icon';
import { LabeledIconButton } from '@/components/ui/LabeledIconButton';
import { MediaCover } from '@/components/ui/MediaCover';
import { PanelRow } from '@/components/ui/PanelRow';
import { Text } from '@/components/ui/Text';
import { download, isDownloadSupported } from '@/core/download';
import { history } from '@/core/history';
import { localMusic } from '@/core/localMusic';
import { mediaMeta } from '@/core/mediaMeta';
import { player, usePlaybackRate } from '@/core/player';
import { playlist, useIsFavorite } from '@/core/playlist';
import { usePlugin } from '@/core/plugin';
import { iconSize, layout, space, useColors } from '@/design';
import { useT } from '@/i18n';
import { copyText } from '@/infra/clipboard';
import { triggerHaptic } from '@/infra/haptics';
import { navigationRef } from '@/infra/navigation';
import { stash } from '@/infra/stash';
import { isLocalPlatform } from '@/utils/media';
import { firstNonBlank } from '@/utils/text';
import { useRequestDownload } from '@/widgets/hooks/useRequestDownload';
import { useSleepTimerSummary } from '@/widgets/hooks/useSleepTimerSummary';
import { showConfirmDialog } from '@/widgets/overlays/ConfirmDialog';

import { showAddToPlaylistPanel } from './AddToPlaylistPanel';
import { showLyricSearchPanel } from './LyricSearchPanel';
import {
    formatPlaybackRate,
    showPlaybackRatePicker,
} from './playbackRatePicker';
import { RecommendFeedbackRows } from './RecommendFeedbackRows';
import {
    resolveLocalCollectionKey,
    resolveMusicDetailTarget,
} from './resolveMusicDetailTarget';
import { showSharePosterPanel } from './SharePosterPanel';
import { showSleepTimerPanel } from './SleepTimerPanel';

import type { OverlayProps } from '@/components/overlay';
import type { IconName } from '@/components/ui/icons.generated';
import type { AlbumItemBase, ArtistItem, MusicItem } from '@/types';

/** 单曲「更多」面板的调用来源 */
export type MusicItemOptionsSource =
    | { kind: 'history' }
    | { kind: 'localPlaylist'; playlistId: string }
    | { kind: 'localLibrary' }
    | { kind: 'downloaded' }
    | { kind: 'generic' };

export interface MusicItemOptionsInput {
    item: MusicItem;
    source: MusicItemOptionsSource;
    /** 显示倍速行：仅正在播放页打开时开启 */
    showPlaybackRate?: boolean;
}

/** 支持轻点跳详情、长按复制的信息行 */
function JumpableInfoRow({
    icon,
    label,
    busy,
    onPress,
    onLongPress,
}: {
    icon: IconName;
    label: string;
    busy?: boolean;
    onPress: () => void;
    onLongPress: () => void;
}) {
    const colors = useColors();
    const { overlayStyle, onPressIn, onPressOut } = usePressFade();
    return (
        <Pressable
            onPress={busy ? undefined : onPress}
            onLongPress={onLongPress}
            onPressIn={onPressIn}
            onPressOut={onPressOut}
            accessibilityRole="button"
            accessibilityLabel={label}
            accessibilityHint="轻点查看详情，长按复制"
            style={styles.jumpRow}
        >
            <Animated.View
                pointerEvents="none"
                style={[
                    StyleSheet.absoluteFill,
                    { backgroundColor: colors.ripple },
                    overlayStyle,
                ]}
            />
            <View style={styles.iconSlot}>
                <Icon name={icon} size="md" color="text" />
            </View>
            <Text
                size="md"
                color="text"
                numberOfLines={1}
                style={styles.jumpLabel}
            >
                {label}
            </Text>
            <Icon
                name={busy ? 'loader-circle' : 'chevron-right'}
                size="sm"
                color="textSecondary"
            />
        </Pressable>
    );
}

/** 定时关闭行：独立订阅倒计时避免整面板每秒重渲染 */
function SleepTimerRow({ close }: { close: () => void }) {
    const t = useT();
    const summary = useSleepTimerSummary();
    return (
        <PanelRow
            icon="clock"
            label={t('sleepTimerPanel.title')}
            value={summary}
            onPress={() => {
                close();
                showSleepTimerPanel();
            }}
        />
    );
}

function MusicItemOptionsPanelView({
    payload,
    close,
}: OverlayProps<MusicItemOptionsInput, void>) {
    const { item, source, showPlaybackRate } = payload;
    const t = useT();
    const isFavorited = useIsFavorite(item);
    const rate = usePlaybackRate();
    const isLocal = isLocalPlatform(item.platform);
    const localFile = mediaMeta.getLocalFiles({
        platform: item.platform,
        id: item.id,
    })[0];
    const hasLocalFile = localFile !== undefined;
    const plugin = usePlugin(item.platform);
    const requestDownload = useRequestDownload();
    const supportsComment =
        plugin?.supportedMethods.has('getMusicComments') ?? false;
    const copyHint = t('musicItemOptionsPanel.a11y.copyHint');
    const title = firstNonBlank(item.title) ?? t('media.unknownTitle');
    const artist = firstNonBlank(item.artist);
    const album = firstNonBlank(item.album);
    const subtitle = [artist, album].filter(Boolean).join(' / ');
    const [jumpingTarget, setJumpingTarget] = useState<
        'artist' | 'album' | null
    >(null);
    const jumpingRef = useRef(false);
    const mountedRef = useRef(true);
    useEffect(
        () => () => {
            mountedRef.current = false;
        },
        [],
    );

    const isDownloaded = !isLocal && hasLocalFile;
    const downloadRow = isDownloaded
        ? {
              label: t('musicItemOptionsPanel.download.downloaded'),
              value: localFile.quality
                  ? t(`media.quality.${localFile.quality}`)
                  : undefined,
          }
        : { label: t('common.download'), value: undefined };

    const failed = () =>
        showToast(t('feedback.operationFailed'), { type: 'error' });

    const toggleFavorite = () => {
        playlist.toggleFavorite(item).catch(failed);
    };
    const addToPlaylist = () => {
        close();
        showAddToPlaylistPanel({ items: [item], markAdded: true });
    };
    // 下一首播放：插入当前曲之后的优先待播区（Up Next）
    const enqueueUpNext = () => {
        triggerHaptic('click');
        player
            .enqueueUpNext(item)
            .then(() => showToast('已加入下一首待播', { type: 'success' }))
            .catch(failed);
        close();
    };
    // 加入队尾：追加到整个播放队列末尾
    const enqueueAtEnd = () => {
        triggerHaptic('click');
        player
            .enqueueAtEnd(item)
            .then(() => showToast('已加入播放队尾', { type: 'success' }))
            .catch(failed);
        close();
    };
    const viewComments = () => {
        close();
        navigationRef.navigate('MusicComments', { ticket: stash(item) });
    };
    const searchLyric = () => {
        close();
        showLyricSearchPanel({ item });
    };
    const editLyric = () => {
        close();
        navigationRef.navigate('EditLyric', { ticket: stash(item) });
    };
    const startDownload = () => {
        requestDownload(item as MusicItem);
        close();
    };
    const share = () => {
        showSharePosterPanel(
            { title, artist, artwork: item.artwork },
            { behavior: 'exclusive' },
        );
    };
    const copy = async (text: string) => {
        try {
            await copyText(text);
            showToast(t('feedback.copied'), { type: 'success' });
        } catch {
            failed();
        }
    };

    // 歌手/专辑行轻点跳详情（本地曲直达本地集合，在线曲带超时与卸载守卫），长按保留复制
    const jumpToDetail = async (target: 'artist' | 'album') => {
        const keyword = target === 'artist' ? artist : album;
        if (!keyword || jumpingRef.current) {
            return;
        }
        if (isLocal) {
            if (!navigationRef.isReady()) {
                return;
            }
            close();
            navigationRef.navigate('LocalCollectionDetail', {
                view: target === 'artist' ? 'artists' : 'albums',
                collectionKey: resolveLocalCollectionKey(
                    target,
                    keyword,
                    artist,
                ),
                title: keyword,
            });
            return;
        }
        jumpingRef.current = true;
        setJumpingTarget(target);
        try {
            const entity = await resolveMusicDetailTarget(
                target,
                item,
                keyword,
                artist,
                plugin,
            );
            if (!mountedRef.current) {
                return;
            }
            if (!entity) {
                showToast(
                    target === 'artist'
                        ? '暂未找到该歌手详情'
                        : '暂未找到该专辑详情',
                    { type: 'info' },
                );
                return;
            }
            if (!navigationRef.isReady()) {
                return;
            }
            close();
            if (target === 'artist') {
                navigationRef.navigate('ArtistDetail', {
                    ticket: stash(entity as ArtistItem),
                });
            } else {
                navigationRef.navigate('PluginAlbumDetail', {
                    ticket: stash(entity as AlbumItemBase),
                });
            }
        } finally {
            jumpingRef.current = false;
            if (mountedRef.current) {
                setJumpingTarget(null);
            }
        }
    };

    const removeFromHistory = () => {
        history.remove(item);
        close();
    };
    const removeFromPlaylist = () => {
        if (source.kind === 'localPlaylist') {
            playlist
                .removeMusicFromLocalPlaylist(source.playlistId, item)
                .catch(failed);
        }
        close();
    };
    const removeFromLibrary = () => {
        localMusic.removeFromLibrary([
            { platform: item.platform, id: item.id },
        ]);
        showToast(t('musicItemOptionsPanel.removedFromLibrary'), {
            type: 'success',
        });
        close();
    };
    const forgetDownload = () => {
        download.forgetDownload({ platform: item.platform, id: item.id });
        showToast(t('musicItemOptionsPanel.forgotDownload'), {
            type: 'success',
        });
        close();
    };
    const deleteFile = async () => {
        close();
        const ok = await showConfirmDialog({
            title: t('musicItemOptionsPanel.deleteFileConfirm.title'),
            message: t('musicItemOptionsPanel.deleteFileConfirm.message', {
                title,
            }),
            confirmText: t('musicItemOptionsPanel.actions.deleteFile'),
            danger: true,
        });
        if (!ok) {
            return;
        }
        const ref = { platform: item.platform, id: item.id };
        try {
            const perm = await localMusic.requestFileWriteAccess();
            if (perm !== 'granted') {
                if (perm === 'blocked') {
                    const go = await showConfirmDialog({
                        title: t('musicItemOptionsPanel.writePermission.title'),
                        message: t(
                            'musicItemOptionsPanel.writePermission.message',
                        ),
                        confirmText: t(
                            'musicItemOptionsPanel.writePermission.openSettings',
                        ),
                    });
                    if (go) {
                        await localMusic
                            .openPermissionSettings()
                            .catch(() => {});
                    }
                } else {
                    showToast(
                        t('musicItemOptionsPanel.writePermission.denied'),
                        { type: 'info' },
                    );
                }
                return;
            }
            const downloadedPath =
                source.kind === 'downloaded'
                    ? download.getDownloaded(ref)?.file.path
                    : undefined;
            const report = downloadedPath
                ? await localMusic.deleteFilesAt([downloadedPath])
                : await localMusic.deleteFiles([ref]);
            if (report.deleted > 0) {
                showToast(t('musicItemOptionsPanel.fileDeleted'), {
                    type: 'success',
                });
                if (isLocal) {
                    await player.removeFromQueue(ref).catch(() => {});
                }
            } else {
                const code = report.failures[0]?.code ?? 'unknown';
                showToast(t(`musicItemOptionsPanel.deleteFailed.${code}`), {
                    type: 'error',
                });
            }
        } catch {
            showToast(t('musicItemOptionsPanel.deleteFailed.unknown'), {
                type: 'error',
            });
        }
    };

    return (
        <View style={styles.root}>
            <View style={styles.header}>
                <MediaCover
                    source={item.artwork}
                    fallbackIcon="disc-3"
                    size={layout.mediaThumbnail}
                />
                <View style={styles.headerText}>
                    <Text
                        size="lg"
                        weight="bold"
                        lineHeight="tight"
                        numberOfLines={2}
                    >
                        {title}
                    </Text>
                    {subtitle ? (
                        <Text
                            size="sm"
                            color="textSecondary"
                            numberOfLines={1}
                            style={styles.headerSub}
                        >
                            {subtitle}
                        </Text>
                    ) : null}
                </View>
            </View>

            <View style={styles.quickbar}>
                <LabeledIconButton
                    icon={isFavorited ? 'heart-filled' : 'heart'}
                    tone={isFavorited ? 'primary' : 'text'}
                    labelTone="text"
                    label={
                        isFavorited
                            ? t('musicItemOptionsPanel.actions.favorited')
                            : t('musicItemOptionsPanel.actions.favorite')
                    }
                    accessibilityLabel={
                        isFavorited
                            ? t('musicItemOptionsPanel.a11y.unfavorite')
                            : t('musicItemOptionsPanel.actions.favorite')
                    }
                    selected={isFavorited}
                    onPress={toggleFavorite}
                />
                <LabeledIconButton
                    icon="folder-plus"
                    label={t('musicItemOptionsPanel.actions.addToPlaylist')}
                    onPress={addToPlaylist}
                />
                <LabeledIconButton
                    icon="corner-down-right"
                    label="下一首播放"
                    onPress={enqueueUpNext}
                />
                <LabeledIconButton
                    icon="share-2"
                    label={t('common.share')}
                    onPress={share}
                />
            </View>

            <ScrollView style={styles.body}>
                <PanelRow
                    icon="puzzle"
                    label={t('musicItemOptionsPanel.info.source', {
                        value: item.platform,
                    })}
                    accessibilityHint={copyHint}
                    onPress={() => copy(item.platform)}
                />
                <PanelRow
                    icon="id-card"
                    label={t('musicItemOptionsPanel.info.id', {
                        value: item.id,
                    })}
                    accessibilityHint={copyHint}
                    onPress={() => copy(item.id)}
                />
                {artist ? (
                    <JumpableInfoRow
                        icon="user-round"
                        label={t('musicItemOptionsPanel.info.artist', {
                            value: artist,
                        })}
                        busy={jumpingTarget === 'artist'}
                        onPress={() => {
                            jumpToDetail('artist').catch(() => {});
                        }}
                        onLongPress={() => {
                            copy(artist).catch(() => {});
                        }}
                    />
                ) : null}
                {album ? (
                    <JumpableInfoRow
                        icon="disc-3"
                        label={t('musicItemOptionsPanel.info.album', {
                            value: album,
                        })}
                        busy={jumpingTarget === 'album'}
                        onPress={() => {
                            jumpToDetail('album').catch(() => {});
                        }}
                        onLongPress={() => {
                            copy(album).catch(() => {});
                        }}
                    />
                ) : null}
                {isLocal || !isDownloadSupported ? null : (
                    <PanelRow
                        icon="cloud-download"
                        label={downloadRow.label}
                        value={downloadRow.value}
                        disabled={isDownloaded}
                        onPress={isDownloaded ? undefined : startDownload}
                    />
                )}
                {showPlaybackRate ? (
                    <PanelRow
                        icon="gauge"
                        label={t('media.playbackRate')}
                        value={formatPlaybackRate(rate)}
                        onPress={() => {
                            close();
                            showPlaybackRatePicker(rate);
                        }}
                    />
                ) : null}
                <SleepTimerRow close={close} />
                <PanelRow
                    icon="message-circle"
                    label={t('musicItemOptionsPanel.actions.viewComment')}
                    disabled={!supportsComment}
                    onPress={supportsComment ? viewComments : undefined}
                    value={
                        supportsComment
                            ? undefined
                            : t('musicItemOptionsPanel.commentUnsupported')
                    }
                />
                <PanelRow
                    icon="search"
                    label={t('musicItemOptionsPanel.actions.searchLyric')}
                    onPress={searchLyric}
                />
                <PanelRow
                    icon="pencil"
                    label={t('musicItemOptionsPanel.actions.editLyric')}
                    onPress={editLyric}
                />
                <RecommendFeedbackRows item={item} close={close} />
                <PanelRow
                    icon="corner-down-right"
                    label="下一首播放"
                    onPress={enqueueUpNext}
                />
                <PanelRow
                    icon="list-end"
                    label="加入队尾"
                    onPress={enqueueAtEnd}
                />
                {source.kind === 'history' ? (
                    <PanelRow
                        icon="trash-2"
                        label={t(
                            'musicItemOptionsPanel.actions.removeFromHistory',
                        )}
                        onPress={removeFromHistory}
                        danger
                        separatorBefore
                    />
                ) : null}
                {source.kind === 'localPlaylist' ? (
                    <PanelRow
                        icon="trash-2"
                        label={t(
                            'musicItemOptionsPanel.actions.removeFromPlaylist',
                        )}
                        onPress={removeFromPlaylist}
                        danger
                        separatorBefore
                    />
                ) : null}
                {source.kind === 'localLibrary' ? (
                    <PanelRow
                        icon="circle-x"
                        label={t(
                            'musicItemOptionsPanel.actions.removeFromLibrary',
                        )}
                        onPress={removeFromLibrary}
                        danger
                        separatorBefore
                    />
                ) : null}
                {source.kind === 'downloaded' ? (
                    <PanelRow
                        icon="circle-x"
                        label={t(
                            'musicItemOptionsPanel.actions.forgetDownload',
                        )}
                        onPress={forgetDownload}
                        danger
                        separatorBefore
                    />
                ) : null}
                {hasLocalFile ? (
                    <PanelRow
                        icon="trash-2"
                        label={t('musicItemOptionsPanel.actions.deleteFile')}
                        onPress={deleteFile}
                        danger
                        separatorBefore={source.kind === 'generic'}
                    />
                ) : null}
            </ScrollView>
        </View>
    );
}

/** 单曲「更多」面板：歌曲头 + 快捷条 + 动作列表；歌手与专辑支持轻点跳转、长按复制 */
export const showMusicItemOptionsPanel = definePanel(MusicItemOptionsPanelView);

const styles = StyleSheet.create({
    root: { flexGrow: 1, flexShrink: 1 },
    header: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: space.md,
        paddingHorizontal: space.lg,
        paddingBottom: space.md,
    },
    headerText: { flex: 1 },
    headerSub: { marginTop: space.xs },
    quickbar: { flexDirection: 'row', paddingHorizontal: space.md },
    body: { flexGrow: 1, flexShrink: 1 },
    jumpRow: {
        minHeight: layout.hitTarget,
        flexDirection: 'row',
        alignItems: 'center',
        gap: space.md,
        paddingHorizontal: space.lg,
        paddingVertical: space.md,
    },
    iconSlot: { width: iconSize.lg, alignItems: 'center' },
    jumpLabel: { flex: 1 },
});
