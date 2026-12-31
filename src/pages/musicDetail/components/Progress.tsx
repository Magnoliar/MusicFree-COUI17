import { memo, useEffect, useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { DiscDotWaveform } from '@/components/disc/DiscDotWaveform';
import { Text } from '@/components/ui/Text';
import { player, useCurrentMusic, useProgress } from '@/core/player';
import { space } from '@/design';
import { useT } from '@/i18n';
import { triggerHaptic } from '@/infra/haptics';
import { formatDuration } from '@/utils/time';

const SEEK_SETTLE_MS = 1200;

/** 播放页进度条与等宽时间标签 */
export const Progress = memo(function ProgressBase() {
    const current = useCurrentMusic();
    const t = useT();
    const { position, duration } = useProgress();
    const [optimistic, setOptimistic] = useState<number | null>(null);
    const [preview, setPreview] = useState<number | null>(null);

    const settleTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

    useEffect(() => {
        if (optimistic != null && Math.abs(position - optimistic) < 1) {
            setOptimistic(null);
        }
    }, [position, optimistic]);

    useEffect(
        () => () => {
            if (settleTimer.current) {
                clearTimeout(settleTimer.current);
            }
        },
        [],
    );

    const value = optimistic ?? position;

    return (
        <View>
            <DiscDotWaveform
                onHaptic={triggerHaptic}
                key={current?.id}
                seed={current?.id ?? 0}
                position={value}
                duration={duration}
                showTime={false}
                dark
                onSeekCancel={() => setPreview(null)}
                accessibilityLabel={t('musicDetail.a11y.progress')}
                onSeekChange={setPreview}
                onSeekEnd={v => {
                    setOptimistic(v);
                    setPreview(null);
                    if (settleTimer.current) {
                        clearTimeout(settleTimer.current);
                    }
                    settleTimer.current = setTimeout(() => {
                        settleTimer.current = null;
                        setOptimistic(null);
                    }, SEEK_SETTLE_MS);
                    player.seekTo(v).catch(() => setOptimistic(null));
                }}
            />
            <View style={styles.times} pointerEvents="none">
                <Text size="xs" color="coverTextSecondary" style={styles.time}>
                    {formatDuration(preview ?? value)}
                </Text>
                <Text size="xs" color="coverTextSecondary" style={styles.time}>
                    {formatDuration(duration)}
                </Text>
            </View>
        </View>
    );
});

const styles = StyleSheet.create({
    times: {
        marginTop: -space.xs,
        flexDirection: 'row',
        justifyContent: 'space-between',
    },
    time: {
        fontVariant: ['tabular-nums'],
    },
});
