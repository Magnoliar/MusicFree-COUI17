/**
 * 沉浸播放页 COUI 17 丝滑扩展进度条
 * 拖动时轨道平滑增厚，松手阻尼回弹，独立订阅 useProgress 避免整页重渲染
 */
import { memo, useEffect, useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { Text } from '@/components/ui/Text';
import { player, useProgress } from '@/core/player';
import { space, useColors } from '@/design';
import { useT } from '@/i18n';
import { CouiSlider } from '@/theme/coui17/components/CouiSlider';
import { colord } from '@/utils/color';
import { formatDuration } from '@/utils/time';

const SEEK_SETTLE_MS = 1200;

/** 播放页进度条与等宽时间标签 */
export const Progress = memo(function ProgressBase() {
    const colors = useColors();
    const t = useT();
    const { position, duration, buffered } = useProgress();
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
            <CouiSlider
                value={value}
                max={duration}
                buffered={buffered}
                trackColor={colors.coverBorder}
                activeColor={colors.coverAccent}
                bufferedColor={colord(colors.coverText)
                    .alpha(0.28)
                    .toRgbString()}
                thumbColor={colors.coverText}
                accessibilityLabel={t('musicDetail.a11y.progress')}
                onSlidingChange={setPreview}
                onSlidingComplete={v => {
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
