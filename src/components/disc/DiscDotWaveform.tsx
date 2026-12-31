import { useMemo, useRef, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { GestureDetector } from 'react-native-gesture-handler';
import Animated, { useAnimatedStyle } from 'react-native-reanimated';
import Svg, { Path } from 'react-native-svg';

import { useSlider } from '@/components/hooks/useSlider';
import { couiDarkColors } from '@/theme/coui17/colors';
import { useCouiTheme } from '@/theme/coui17/CouiProvider';
import { couiDimens } from '@/theme/coui17/dimens';
import { formatDurationLabel } from '@/utils/time';

import { discWaveform } from './discGeometry';

interface DiscDotWaveformProps {
    seed: string | number;
    /** 播放位置、时长和回调值均使用秒。 */
    position: number;
    duration: number;
    dark?: boolean;
    showTime?: boolean;
    accessibilityLabel?: string;
    onHaptic?: (style: 'tick' | 'click') => void;
    onSeekStart?: () => void;
    onSeekChange?: (seconds: number) => void;
    onSeekEnd?: (seconds: number) => void;
    onSeekCancel?: () => void;
}

const {
    discDotPitch: pitch,
    discDotRadius: radius,
    discWaveformHeight: height,
} = couiDimens;

function dotPath(seed: string | number, width: number) {
    const count = Math.floor(width / pitch);
    const rows = Math.floor((height / 2 - radius) / pitch);
    const start = (width - (count - 1) * pitch) / 2;
    return discWaveform(seed, count, rows)
        .map(
            (size, i) =>
                `M${start + i * pitch} ${height / 2 - size * pitch}v${
                    2 * size * pitch + 0.1
                }`,
        )
        .join('');
}

function DiscDotWaveform({
    seed,
    position,
    duration,
    dark,
    showTime = true,
    accessibilityLabel,
    onHaptic,
    onSeekStart,
    onSeekChange,
    onSeekEnd,
    onSeekCancel,
}: DiscDotWaveformProps) {
    const { colors: theme, typography } = useCouiTheme();
    const colors = dark ? couiDarkColors : theme;
    const [width, setWidth] = useState(0);
    const [preview, setPreview] = useState<number | null>(null);
    const lastColumn = useRef(-1);
    const lastChange = useRef<number | null>(null);
    const path = useMemo(() => dotPath(seed, width), [seed, width]);
    const slider = useSlider({
        value: position,
        max: duration,
        accessibilityLabel,
        accessibilityValueText: formatDurationLabel(preview ?? position),
        disabled: !onSeekEnd && !onSeekChange,
        onChangeStart: () => {
            lastColumn.current = -1;
            lastChange.current = null;
            onSeekStart?.();
        },
        onChange: seconds => {
            const column = Math.floor(
                ((seconds / Math.max(1, duration)) * width) / pitch,
            );
            if (column !== lastColumn.current) {
                onHaptic?.('tick');
                lastColumn.current = column;
            }
            lastChange.current = seconds;
            if (showTime) setPreview(Math.floor(seconds));
            onSeekChange?.(seconds);
        },
        onChangeEnd: seconds => {
            onHaptic?.('click');
            setPreview(null);
            if (lastChange.current !== seconds) onSeekChange?.(seconds);
            lastChange.current = null;
            onSeekEnd?.(seconds);
        },
        onChangeCancel: () => {
            setPreview(null);
            onSeekCancel?.();
        },
    });
    const { posFrac } = slider;
    // 两层反向平移裁切，保持圆点大小和路径不变。
    const clip = useAnimatedStyle(() => ({
        transform: [{ translateX: (posFrac.value - 1) * width }],
    }));
    const align = useAnimatedStyle(() => ({
        transform: [{ translateX: (1 - posFrac.value) * width }],
    }));
    const dots = (color: string) => (
        <Svg width={width} height={height}>
            <Path
                d={path}
                fill="none"
                stroke={color}
                strokeWidth={radius * 2}
                strokeLinecap="round"
                strokeDasharray={[0.05, pitch - 0.05]}
            />
        </Svg>
    );
    const time = [
        typography.editorialMeta,
        { color: colors.onSurfaceSecondary },
    ];
    return (
        <View>
            <GestureDetector gesture={slider.gesture}>
                <View
                    style={styles.track}
                    {...slider.accessibility}
                    onLayout={event => {
                        slider.onLayout(event);
                        setWidth(event.nativeEvent.layout.width);
                    }}
                >
                    {width > 0 ? (
                        <>
                            {dots(colors.labelTertiary)}
                            <Animated.View style={[styles.clip, clip]}>
                                <Animated.View style={align}>
                                    {dots(colors.onSurface)}
                                </Animated.View>
                            </Animated.View>
                        </>
                    ) : null}
                </View>
            </GestureDetector>
            {showTime ? (
                <View style={styles.times}>
                    <Text allowFontScaling={false} style={time}>
                        {formatDurationLabel(preview ?? slider.value)}
                    </Text>
                    <Text allowFontScaling={false} style={time}>
                        {formatDurationLabel(duration)}
                    </Text>
                </View>
            ) : null}
        </View>
    );
}

const styles = StyleSheet.create({
    track: { height, overflow: 'hidden' },
    clip: { ...StyleSheet.absoluteFill, overflow: 'hidden' },
    times: { flexDirection: 'row', justifyContent: 'space-between' },
});
export { DiscDotWaveform };
export type { DiscDotWaveformProps };
