/**
 * 播放页音质与混合音源路线快捷切换底部面板
 * 承接进度条正下方居中音质/路线微标点击动作
 */
import { memo } from 'react';
import { StyleSheet, View } from 'react-native';

import { Text } from '@/components/ui/Text';
import { CouiCard, CouiSegmented, CouiSheet } from '@/theme/coui17';

import type { PlaybackPriorityStrategy } from '@/core/playbackRouter';
import type { QualityKey } from '@/types';

export interface RouteQualitySheetProps {
    visible: boolean;
    subtitle: string;
    isLocal: boolean;
    quality: QualityKey;
    strategy: PlaybackPriorityStrategy;
    onSelectQuality: (next: QualityKey) => void;
    onSelectStrategy: (next: PlaybackPriorityStrategy) => void;
    onClose: () => void;
}

/** 音质档位与混合音源路线策略面板 */
export const RouteQualitySheet = memo(function RouteQualitySheetBase({
    visible,
    subtitle,
    isLocal,
    quality,
    strategy,
    onSelectQuality,
    onSelectStrategy,
    onClose,
}: RouteQualitySheetProps) {
    return (
        <CouiSheet
            visible={visible}
            title="音质与音源路线"
            subtitle={subtitle}
            onClose={onClose}
        >
            <View style={styles.body}>
                {!isLocal ? (
                    <CouiCard padding={14}>
                        <Text
                            size="xs"
                            weight="medium"
                            color="textSecondary"
                            style={styles.sectionLabel}
                        >
                            偏好播放音质
                        </Text>
                        <CouiSegmented<QualityKey>
                            value={quality}
                            onChange={onSelectQuality}
                            options={[
                                { value: 'super', label: 'FLAC' },
                                { value: 'high', label: '320K' },
                                { value: 'standard', label: '标准' },
                                { value: 'low', label: '流畅' },
                            ]}
                        />
                    </CouiCard>
                ) : null}

                <CouiCard padding={14}>
                    <Text
                        size="xs"
                        weight="medium"
                        color="textSecondary"
                        style={styles.sectionLabel}
                    >
                        混合音源路线策略
                    </Text>
                    <CouiSegmented<PlaybackPriorityStrategy>
                        value={strategy}
                        onChange={onSelectStrategy}
                        options={[
                            { value: 'online-first', label: '线上优先' },
                            { value: 'nas-first', label: 'NAS 优先' },
                            { value: 'source-only', label: '仅原来源' },
                        ]}
                    />
                </CouiCard>
            </View>
        </CouiSheet>
    );
});

const styles = StyleSheet.create({
    body: {
        gap: 12,
    },
    sectionLabel: {
        marginBottom: 10,
    },
});
