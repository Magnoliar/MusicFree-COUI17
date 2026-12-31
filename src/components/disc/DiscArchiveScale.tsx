import { memo } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Animated, {
    useAnimatedStyle,
    type SharedValue,
} from 'react-native-reanimated';

import { useCouiTheme } from '@/theme/coui17/CouiProvider';
import { couiDimens } from '@/theme/coui17/dimens';

interface ScaleProps {
    position: SharedValue<number>;
    morph: SharedValue<number>;
    width: number;
    height: number;
    active: number;
    items: readonly { year?: string | number }[];
}

interface TickProps extends Omit<ScaleProps, 'active' | 'items'> {
    label: string;
    index: number;
}

const {
    discScalePitch: pitch,
    discScaleHeight: depth,
    dividerHairline: hair,
} = couiDimens;
const divisions = [0, 1, 2, 3, 4];

const Tick = memo(function TickView({
    position,
    morph,
    width,
    height,
    index,
    label,
}: TickProps) {
    const { colors, typography } = useCouiTheme();
    const pose = useAnimatedStyle(() => {
        const offset = index - position.value;
        const s = morph.value;
        const d = offset * pitch;
        const bow = (d * d) / (7 * width);
        const horizontal = width / 2 + d;
        const vertical = height / 2 + d;
        return {
            opacity: Math.max(
                0,
                1 -
                    Math.min(0.55, Math.abs(offset) * 0.55) -
                    Math.pow(Math.abs(d) / (0.5 * width), 4) * 0.5,
            ),
            transform: [
                {
                    translateX:
                        (1 - s) * horizontal +
                        s * (width - depth / 2 - bow) -
                        pitch / 2,
                },
                {
                    translateY:
                        (1 - s) * (height - depth / 2 - bow) +
                        s * vertical -
                        depth / 2,
                },
                { rotate: `${(-2 * d) / (7 * width)}rad` },
            ],
        };
    });
    const marks = useAnimatedStyle(() => ({
        transform: [{ rotate: `${-morph.value * 90}deg` }],
    }));
    const text = useAnimatedStyle(() => ({
        transform: [
            { translateX: -morph.value * depth * 0.23 },
            { translateY: (morph.value - 1) * depth * 0.18 },
        ],
    }));
    return (
        <Animated.View style={[styles.tick, pose]}>
            <Animated.View style={[styles.marks, marks]}>
                <View
                    style={[
                        styles.line,
                        { backgroundColor: colors.archiveHairlineStrong },
                    ]}
                />
                {divisions.map(i => (
                    <View
                        key={i}
                        style={[
                            styles.mark,
                            {
                                left: pitch * (0.5 + i / divisions.length),
                                height: depth * (i === 0 ? 0.31 : 0.13),
                                backgroundColor: colors.onSurface,
                            },
                        ]}
                    />
                ))}
            </Animated.View>
            <Animated.View style={text}>
                <Text
                    style={[
                        typography.editorialIndex,
                        { color: colors.onSurface },
                    ]}
                    allowFontScaling={false}
                >
                    {label}
                </Text>
            </Animated.View>
        </Animated.View>
    );
});

function DiscArchiveScale({
    position,
    morph,
    width,
    height,
    active,
    items,
}: ScaleProps) {
    const { colors } = useCouiTheme();
    const range = Math.ceil(Math.max(width, height) / (2 * pitch)) + 1;
    const start = Math.max(0, active - range);
    const marker = useAnimatedStyle(() => ({
        transform: [
            {
                translateX:
                    width / 2 + (width / 2 - depth * 1.02) * morph.value,
            },
            { translateY: height - depth - (height / 2 - depth) * morph.value },
        ],
    }));
    return (
        <View pointerEvents="none" style={StyleSheet.absoluteFill}>
            {items.slice(start, active + range + 1).map((item, i) => (
                <Tick
                    key={start + i}
                    index={start + i}
                    label={String(item.year ?? start + i + 1).padStart(2, '0')}
                    {...{ position, morph, width, height }}
                />
            ))}
            <Animated.View
                style={[
                    styles.marker,
                    { backgroundColor: colors.onSurface },
                    marker,
                ]}
            />
        </View>
    );
}

const styles = StyleSheet.create({
    tick: {
        position: 'absolute',
        width: pitch,
        height: depth,
        alignItems: 'center',
        justifyContent: 'center',
    },
    marks: { ...StyleSheet.absoluteFill },
    mark: { position: 'absolute', bottom: 0, width: hair * 2 },
    line: {
        position: 'absolute',
        bottom: 0,
        left: pitch / 2,
        width: pitch,
        height: hair,
    },
    marker: {
        position: 'absolute',
        width: hair * 7,
        height: hair * 7,
        borderRadius: hair * 4,
        margin: -hair * 3.5,
    },
});

export { DiscArchiveScale };
