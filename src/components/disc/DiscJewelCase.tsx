import { Image, type ImageProps } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { memo, useEffect } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Animated, {
    cancelAnimation,
    Easing,
    useAnimatedStyle,
    useSharedValue,
    withRepeat,
    withTiming,
    type DerivedValue,
    type SharedValue,
} from 'react-native-reanimated';
import Svg, { Path } from 'react-native-svg';

import ring from '@/assets/disc/disc_unarchived_ring.png';
import hub from '@/assets/disc/jewel_hub.png';
import overlay from '@/assets/disc/jewel_lid_overlay.png';
import trayDark from '@/assets/disc/jewel_tray_dark.png';
import trayLight from '@/assets/disc/jewel_tray_light.png';
import { useCouiTheme } from '@/theme/coui17/CouiProvider';
import { couiDimens } from '@/theme/coui17/dimens';

import { discLayout } from './discGeometry';
import { DiscOpticalLayer, type DiscLight } from './DiscOpticalLayer';

interface DiscJewelCaseProps {
    width?: number;
    title: string;
    subtitle?: string;
    artwork?: ImageProps['source'];
    playing?: boolean;
    archiveState?: 'archived' | 'streaming';
    variant?: 'compact' | 'showcase' | 'detail';
}

interface TrayProps extends DiscJewelCaseProps {
    light?: DerivedValue<DiscLight>;
    lid?: boolean;
    rotation?: SharedValue<number>;
}

// 素材以 768 x 676 导出，去掉托盘四周透明留白，中心扣按原图的盘心定位。
const trayBounds = {
    left: '-3.78%',
    top: '-3.82%',
    width: '107.56%',
    height: '107.64%',
} as const;
const fibres = Array.from(
    { length: 92 },
    (_, i) => `M${(i * 73) % 100} ${(i * 17.51) % 10}l${0.3 + (i % 3)} 0.12`,
).join('');

// 纸套沿长边排版，转到书脊后字号随实物等比缩放。
const DiscSpine = memo(function DiscSpineView({
    title,
    subtitle,
    width = couiDimens.discCaseWidth,
    variant,
}: DiscJewelCaseProps) {
    const { colors } = useCouiTheme();
    const { height, spine } = discLayout(width);
    const length = height * 0.965;
    const thickness = spine * 0.89;
    const type = { fontSize: thickness * 0.46, color: colors.archiveSpineInk };
    return (
        <View
            style={[
                styles.center,
                { width: spine, height, backgroundColor: colors.jewelTray },
            ]}
        >
            <LinearGradient
                colors={[
                    colors.jewelPlasticEdge,
                    colors.archiveSpinePaper,
                    colors.archiveSpinePaper,
                    colors.jewelPlasticEdge,
                ]}
                locations={[0, 0.1, 0.91, 1]}
                style={[
                    styles.paper,
                    {
                        width: length,
                        height: thickness,
                        paddingHorizontal: length * 0.04,
                    },
                ]}
            >
                {variant !== 'compact' ? (
                    <Svg
                        style={StyleSheet.absoluteFill}
                        width={length}
                        height={thickness}
                        viewBox="0 0 100 10"
                        preserveAspectRatio="none"
                    >
                        <Path
                            d={fibres}
                            stroke={colors.archiveSpineInk}
                            strokeWidth={0.16}
                            opacity={0.16}
                        />
                    </Svg>
                ) : null}
                <Text
                    numberOfLines={1}
                    allowFontScaling={false}
                    style={[type, styles.title]}
                >
                    {title}
                </Text>
                <View
                    style={{
                        width: length * 0.045,
                        height: couiDimens.dividerHairline,
                        backgroundColor: colors.error,
                    }}
                />
                <Text
                    numberOfLines={1}
                    allowFontScaling={false}
                    style={[type, styles.subtitle]}
                >
                    {subtitle}
                </Text>
            </LinearGradient>
        </View>
    );
});

function DiscPrint({
    artwork,
    rotation,
}: Pick<TrayProps, 'artwork' | 'rotation'>) {
    const spin = useAnimatedStyle(() => ({
        transform: [{ rotate: `${rotation?.value ?? 0}rad` }],
    }));
    return (
        <Animated.View style={[StyleSheet.absoluteFill, spin]}>
            <Image
                source={artwork}
                contentFit="cover"
                style={StyleSheet.absoluteFill}
            />
        </Animated.View>
    );
}

const DiscTray = memo(function DiscTrayView({
    width = couiDimens.discCaseWidth,
    title,
    subtitle,
    artwork,
    variant = 'compact',
    light,
    rotation,
    lid = true,
    archiveState = 'archived',
}: TrayProps) {
    const { colors, isDark } = useCouiTheme();
    const layout = discLayout(width);
    const { height, radius, left, top, diameter } = layout;
    const compact = variant === 'compact';
    const archived = archiveState === 'archived';
    const press = useSharedValue(archived ? 1 : 0);
    useEffect(() => {
        press.value = withTiming(archived ? 1 : 0, {
            duration: compact ? 0 : 540,
        });
    }, [archived, compact, press]);
    const shell = useAnimatedStyle(() => ({
        opacity: Math.min(1, press.value * 2),
        transform: [{ translateY: height * 0.1 * (1 - press.value) }],
    }));
    const settle = useAnimatedStyle(() => ({
        transform: [{ scale: 1 + 0.08 * Math.sin(Math.PI * press.value) }],
    }));
    const close = useAnimatedStyle(() => ({
        opacity: press.value,
        transform: [
            { perspective: width * 4 },
            { rotateY: `${-150 * (1 - press.value)}deg` },
        ],
    }));
    return (
        <View style={{ width, height }}>
            <Animated.View
                style={[
                    StyleSheet.absoluteFill,
                    styles.tray,
                    {
                        borderRadius: radius,
                        backgroundColor: colors.jewelTray,
                        borderColor: colors.jewelPlasticEdge,
                    },
                    shell,
                ]}
            >
                <Image
                    source={isDark ? trayDark : trayLight}
                    contentFit="fill"
                    style={[styles.trayImage, trayBounds]}
                />
                <DiscSpine {...{ title, subtitle, width, variant }} />
            </Animated.View>
            <Animated.View style={[StyleSheet.absoluteFill, settle]}>
                <View
                    style={[
                        styles.record,
                        {
                            left,
                            top,
                            width: diameter,
                            height: diameter,
                            borderRadius: diameter / 2,
                            borderColor: colors.jewelPlasticEdge,
                            backgroundColor: colors.archiveSpinePaper,
                            opacity: archived ? 1 : 0.85,
                        },
                    ]}
                >
                    {artwork ? (
                        rotation ? (
                            <DiscPrint artwork={artwork} rotation={rotation} />
                        ) : (
                            <Image
                                source={artwork}
                                contentFit="cover"
                                style={StyleSheet.absoluteFill}
                            />
                        )
                    ) : null}
                    <View
                        style={[
                            styles.inner,
                            {
                                borderRadius: diameter / 2,
                                borderColor: colors.glassBorder,
                            },
                        ]}
                    />
                </View>
                <DiscOpticalLayer
                    {...layout}
                    light={light}
                    rotation={rotation}
                    compact={compact}
                    printed={!!artwork}
                    plastic={lid && archived}
                />
                <View
                    style={{
                        position: 'absolute',
                        left: left + diameter * 0.35,
                        top: top + diameter * 0.35,
                        width: diameter * 0.3,
                        height: diameter * 0.3,
                        borderRadius: diameter * 0.15,
                        backgroundColor: archived
                            ? colors.archiveCanvas
                            : colors.jewelTray,
                    }}
                />
                <Image
                    source={archived ? hub : ring}
                    contentFit="fill"
                    style={[styles.trayImage, trayBounds]}
                />
            </Animated.View>
            {lid && !compact && (
                <Animated.View
                    style={[
                        StyleSheet.absoluteFill,
                        { transformOrigin: 'left center' },
                        close,
                    ]}
                >
                    <Image
                        source={overlay}
                        contentFit="fill"
                        style={[styles.trayImage, trayBounds]}
                    />
                </Animated.View>
            )}
        </View>
    );
});

function SpinningTray(props: TrayProps) {
    const rotation = useSharedValue(0);
    const { playing } = props;
    useEffect(() => {
        const turn = 2 * Math.PI;
        const period = 9000;
        cancelAnimation(rotation);
        if (playing) {
            rotation.value = withRepeat(
                withTiming(rotation.value + turn, {
                    duration: period,
                    easing: Easing.linear,
                }),
                -1,
            );
        } else if (rotation.value !== 0) {
            // 二次减速的初速度与匀速段相同。
            const duration = 520;
            rotation.value = withTiming(
                rotation.value + (turn * duration) / (2 * period),
                { duration, easing: Easing.out(Easing.quad) },
            );
        }
        return () => cancelAnimation(rotation);
    }, [playing, rotation]);
    return <DiscTray {...props} rotation={rotation} />;
}

const DiscJewelCase = memo(function DiscJewelCaseView(
    props: DiscJewelCaseProps,
) {
    return props.playing === undefined ? (
        <DiscTray {...props} />
    ) : (
        <SpinningTray {...props} />
    );
});

const styles = StyleSheet.create({
    center: { alignItems: 'center', justifyContent: 'center' },
    paper: {
        transform: [{ rotate: '90deg' }],
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
    },
    title: { width: '44%', fontWeight: '700', includeFontPadding: false },
    subtitle: { width: '44%', textAlign: 'right', includeFontPadding: false },
    tray: { overflow: 'hidden', borderWidth: couiDimens.dividerHairline },
    inner: {
        ...StyleSheet.absoluteFill,
        borderWidth: couiDimens.dividerHairline,
        margin: couiDimens.dividerHairline * 2,
    },
    trayImage: { position: 'absolute' },

    record: {
        position: 'absolute',
        overflow: 'hidden',
        borderWidth: couiDimens.dividerHairline,
    },
});
export { DiscJewelCase, DiscTray, DiscSpine, SpinningTray };
export type { DiscJewelCaseProps };
