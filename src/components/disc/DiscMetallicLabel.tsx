import { Image, type ImageProps } from 'expo-image';
import { memo, useId, useMemo } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, {
    useAnimatedStyle,
    type DerivedValue,
    type SharedValue,
} from 'react-native-reanimated';
import Svg, {
    Circle,
    Defs,
    LinearGradient,
    Path,
    Stop,
    Text,
    TextPath,
} from 'react-native-svg';

import { useCouiTheme } from '@/theme/coui17/CouiProvider';
import { discMaterials } from '@/theme/coui17/discMaterials';

import { discAnnulus, discLabelIdentity } from './discLabelGeometry';
import { DiscOpticalLayer, type DiscLight } from './DiscOpticalLayer';

interface DiscMetallicLabelProps {
    diameter: number;
    title: string;
    artist?: string;
    trackKey: string;
    format?: string;
    artwork?: ImageProps['source'];
    printed?: boolean;
    light?: DerivedValue<DiscLight>;
    rotation?: SharedValue<number>;
}

const DiscMetallicLabel = memo(function DiscMetallicLabelView({
    diameter,
    title,
    artist,
    trackKey,
    format,
    artwork,
    printed,
    light,
    rotation,
}: DiscMetallicLabelProps) {
    const { isDark, colors } = useCouiTheme();
    const id = useId().replace(/:/g, '');
    const identity = useMemo(() => discLabelIdentity(trackKey), [trackKey]);
    const material = isDark ? discMaterials.dark : discMaterials.light;
    const finish = discMaterials.finishes[identity.finish];
    const hasPrint = printed && !!artwork;
    const labelTitle = title.length > 26 ? `${title.slice(0, 25)}…` : title;
    const titleWidth = Array.from(labelTitle).reduce(
        (sum, char) => sum + (char.charCodeAt(0) > 255 ? 1 : 0.58),
        0,
    );
    const spin = useAnimatedStyle(() => ({
        transform: [{ rotateZ: `${rotation?.value ?? 0}rad` }],
    }));
    return (
        <View
            pointerEvents="none"
            style={{ width: diameter, height: diameter }}
        >
            <Svg
                width={diameter}
                height={diameter}
                viewBox="0 0 100 100"
                style={StyleSheet.absoluteFill}
            >
                <Defs>
                    <LinearGradient
                        id={`${id}metal`}
                        x1="0"
                        y1="0"
                        x2="1"
                        y2="1"
                    >
                        <Stop offset="0" stopColor={material.highlight} />
                        <Stop offset="0.24" stopColor={finish} />
                        <Stop offset="0.48" stopColor={material.highlight} />
                        <Stop offset="0.57" stopColor={finish} />
                        <Stop offset="1" stopColor={material.shade} />
                    </LinearGradient>
                </Defs>
                <Path
                    d={discAnnulus(49.7, 18)}
                    fill={`url(#${id}metal)`}
                    fillRule="evenodd"
                />
                <Circle
                    cx="50"
                    cy="50"
                    r="49.7"
                    fill="none"
                    stroke={material.shade}
                    strokeWidth="0.32"
                />
            </Svg>
            {hasPrint ? (
                <Animated.View
                    style={[styles.print, { borderRadius: diameter / 2 }, spin]}
                >
                    <Image
                        source={artwork}
                        contentFit="cover"
                        style={StyleSheet.absoluteFill}
                    />
                </Animated.View>
            ) : null}
            <DiscOpticalLayer
                width={diameter}
                height={diameter}
                diameter={diameter}
                light={light}
                rotation={rotation}
                printed={hasPrint}
            />
            <Animated.View style={[StyleSheet.absoluteFill, spin]}>
                <Svg width={diameter} height={diameter} viewBox="0 0 100 100">
                    <Defs>
                        <Path id={`${id}micro`} d="M14 58A37 37 0 0 0 86 58" />
                        <LinearGradient
                            id={`${id}hub`}
                            x1="0"
                            y1="0"
                            x2="1"
                            y2="0.8"
                        >
                            <Stop offset="0" stopColor={material.shade} />
                            <Stop
                                offset="0.23"
                                stopColor={material.highlight}
                            />
                            <Stop offset="0.5" stopColor={material.shade} />
                            <Stop
                                offset="0.72"
                                stopColor={material.highlight}
                            />
                            <Stop offset="1" stopColor={material.shade} />
                        </LinearGradient>
                    </Defs>
                    {!hasPrint ? (
                        <>
                            <Text
                                x="50"
                                y="24"
                                fontSize={Math.min(
                                    8,
                                    72 / Math.max(1, titleWidth),
                                )}
                                fontWeight="800"
                                fill={material.ink}
                                textAnchor="middle"
                            >
                                {labelTitle}
                            </Text>
                            <Text
                                x="50"
                                y="29"
                                fontSize="2.5"
                                letterSpacing="0.35"
                                fill={material.ink}
                                textAnchor="middle"
                            >
                                {artist}
                            </Text>
                            <Text
                                x="13"
                                y="49"
                                fontSize="1.7"
                                fill={material.ink}
                            >
                                {identity.serial}
                            </Text>
                            <Text
                                x="87"
                                y="49"
                                fontSize="2.3"
                                fontWeight="700"
                                textAnchor="end"
                                fill={material.ink}
                            >
                                {format}
                            </Text>
                            <Circle
                                cx="50"
                                cy="79"
                                r="3.7"
                                fill="none"
                                stroke={material.ink}
                                strokeWidth="0.6"
                            />
                            <Path
                                d={identity.bars}
                                stroke={material.ink}
                                strokeWidth="0.3"
                            />
                            <Text
                                fontSize="1.6"
                                letterSpacing="0.28"
                                fill={material.ink}
                            >
                                <TextPath
                                    href={`#${id}micro`}
                                    startOffset="50%"
                                    textAnchor="middle"
                                >
                                    {[title, artist, format, identity.serial]
                                        .filter(Boolean)
                                        .join(' / ')}
                                </TextPath>
                            </Text>
                        </>
                    ) : null}
                    <Path
                        d={discAnnulus(18, 12.8)}
                        fill={`url(#${id}hub)`}
                        fillRule="evenodd"
                    />
                    <Path
                        d={discAnnulus(12.8, 6.4)}
                        fill={colors.jewelPlasticGlint}
                        opacity={0.55}
                        fillRule="evenodd"
                    />
                    {[18, 16.4, 12.8, 10, 6.4].map(r => (
                        <Circle
                            key={r}
                            cx="50"
                            cy="50"
                            r={r}
                            fill="none"
                            stroke={
                                r === 16.4 ? material.highlight : material.shade
                            }
                            strokeWidth={r === 16.4 ? 0.65 : 0.25}
                        />
                    ))}
                    {hasPrint ? (
                        <Circle
                            cx="50"
                            cy="50"
                            r="6.2"
                            fill={colors.archiveCanvas}
                        />
                    ) : null}
                </Svg>
            </Animated.View>
        </View>
    );
});
const styles = StyleSheet.create({
    print: { ...StyleSheet.absoluteFill, overflow: 'hidden' },
});
export { DiscMetallicLabel };
export type { DiscMetallicLabelProps };
