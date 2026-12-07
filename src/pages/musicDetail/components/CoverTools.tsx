/**
 * 沉浸播放页底部工具行（COUI 17 升级版）
 * 保留全部原版收藏、下载、评论、音质、均衡器与更多功能，并接入一键入库 NAS 动作
 */
import { useNavigation } from '@react-navigation/native';
import { memo, useCallback } from 'react';
import { StyleSheet, View } from 'react-native';

import { showToast } from '@/components/overlay';
import { triggerManualHoard, useTrackNasStatus } from '@/core/nasHoarder';
import { layout, space } from '@/design';
import { useT } from '@/i18n';
import { stash } from '@/infra/stash';
import { showEqualizerPanel } from '@/widgets/overlays/EqualizerPanel';
import { showMusicItemOptionsPanel } from '@/widgets/overlays/MusicItemOptionsPanel';
import {
    formatPlaybackRate,
    showPlaybackRatePicker,
} from '@/widgets/overlays/playbackRatePicker';
import { showQualityPicker } from '@/widgets/overlays/qualityPicker';

import { useNowPlayingSongTools } from '../hooks/useNowPlayingSongTools';

import { ToolButton } from './ToolButton';

export const CoverTools = memo(function CoverToolsBase() {
    const t = useT();
    const navigation = useNavigation();
    const {
        currentMusic,
        isFavorited,
        toggleFavorite,
        quality,
        rate,
        eqAvailable,
        isLocal,
        downloaded,
        canDownload,
        requestDownload,
        supportsComment,
    } = useNowPlayingSongTools();

    const nasStatus = useTrackNasStatus(
        currentMusic
            ? { platform: currentMusic.platform, id: currentMusic.id }
            : null,
    );
    const isNavidromeTrack = Boolean(
        currentMusic?.platform.toLowerCase().includes('navidrome'),
    );
    const inNas = isNavidromeTrack || nasStatus === 'in_nas';

    const startDownload = useCallback(() => {
        if (currentMusic) {
            requestDownload(currentMusic);
        }
    }, [currentMusic, requestDownload]);

    const handleHoard = useCallback(() => {
        if (!currentMusic) {
            return;
        }
        if (inNas) {
            showToast('已在 NAS 曲库中', { type: 'info' });
            return;
        }
        triggerManualHoard(currentMusic)
            .then(() => {
                showToast('已推送至 NAS 囤囤鼠', { type: 'success' });
            })
            .catch(() => {
                showToast('入库任务提交失败', { type: 'error' });
            });
    }, [currentMusic, inNas]);

    const viewComments = useCallback(() => {
        if (!currentMusic) {
            return;
        }
        navigation.navigate('MusicComments', { ticket: stash(currentMusic) });
    }, [currentMusic, navigation]);

    const openMore = useCallback(() => {
        if (!currentMusic) {
            return;
        }
        showMusicItemOptionsPanel({
            item: currentMusic,
            source: { kind: 'generic' },
            showPlaybackRate: eqAvailable,
        });
    }, [currentMusic, eqAvailable]);

    const openQualityPicker = useCallback(
        () => showQualityPicker(quality),
        [quality],
    );

    const qualityLabel = t(`media.quality.${quality}`);
    const rateLabel = formatPlaybackRate(rate);

    return (
        <View style={styles.row}>
            <ToolButton
                icon={isFavorited ? 'heart-filled' : 'heart'}
                label={t('musicDetail.tools.favorite')}
                accent={isFavorited}
                selected={isFavorited}
                accessibilityLabel={t('musicDetail.tools.favorite')}
                onPress={toggleFavorite}
            />
            <ToolButton
                icon={inNas ? 'circle-check' : 'database'}
                label={
                    inNas
                        ? '已入库'
                        : nasStatus === 'syncing'
                        ? '入库中'
                        : '存 NAS'
                }
                accent={inNas}
                disabled={!currentMusic}
                accessibilityLabel={inNas ? '已在 NAS 曲库' : '立刻入库 NAS'}
                onPress={handleHoard}
            />
            <ToolButton
                icon={downloaded ? 'circle-check' : 'cloud-download'}
                label={
                    downloaded
                        ? t('musicDetail.tools.downloaded')
                        : t('common.download')
                }
                disabled={!canDownload}
                accessibilityLabel={
                    downloaded
                        ? t('musicDetail.tools.downloaded')
                        : t('common.download')
                }
                onPress={startDownload}
            />
            <ToolButton
                icon="audio-lines"
                label={qualityLabel}
                accent={quality !== 'standard'}
                disabled={isLocal}
                accessibilityLabel={t('musicDetail.a11y.quality', {
                    value: qualityLabel,
                })}
                onPress={openQualityPicker}
            />
            {supportsComment ? (
                <ToolButton
                    icon="message-circle"
                    label={t('musicDetail.tools.comment')}
                    accessibilityLabel={t('musicDetail.tools.comment')}
                    onPress={viewComments}
                />
            ) : eqAvailable ? (
                <ToolButton
                    icon="sliders-vertical"
                    label={t('equalizerPanel.title')}
                    accessibilityLabel={t('equalizerPanel.title')}
                    onPress={() => showEqualizerPanel()}
                />
            ) : (
                <ToolButton
                    icon="gauge"
                    label={rateLabel}
                    accent={rate !== 1}
                    accessibilityLabel={t('musicDetail.a11y.playbackRate', {
                        value: rateLabel,
                    })}
                    onPress={() => showPlaybackRatePicker(rate)}
                />
            )}
            <ToolButton
                icon="ellipsis-vertical"
                label={t('common.more')}
                accessibilityLabel={t('common.more')}
                onPress={openMore}
            />
        </View>
    );
});

const styles = StyleSheet.create({
    row: {
        flexDirection: 'row',
        marginHorizontal: -layout.screenGutter,
        paddingVertical: space.sm,
    },
});
