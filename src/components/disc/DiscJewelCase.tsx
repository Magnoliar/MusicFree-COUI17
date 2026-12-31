import { Image, type ImageProps } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { memo, useEffect, useRef } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Animated, {
    useAnimatedStyle,
    useSharedValue,
    useFrameCallback,
    withSpring,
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
import { discMaterials } from '@/theme/coui17/discMaterials';

import { DiscCaseBody } from './DiscCaseBody';
import { DiscCaseCover } from './DiscCaseCover';
import { discLayout } from './discGeometry';
import { discLabelIdentity } from './discLabelGeometry';
import { faceMatrix } from './discMesh';
import { DiscOpticalLayer, type DiscLight } from './DiscOpticalLayer';

interface DiscJewelCaseProps {
    width?: number;
    title: string;
    subtitle?: string;
    artwork?: ImageProps['source'];
    playing?: boolean;
    archiveState?: 'archived' | 'streaming';
    variant?: 'compact' | 'showcase' | 'detail';
    exchange?: SharedValue<number>;
    onHaptic?: (style: 'tick' | 'click' | 'snap' | 'heavy') => void;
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
    const { colors, isDark } = useCouiTheme();
    const { height, spine } = discLayout(width);
    const length = height * 0.965;
    const thickness = spine * 0.89;
    const ink = isDark ? discMaterials.spine.ivory : discMaterials.spine.ink;
    const fill = isDark ? discMaterials.spine.black : discMaterials.spine.ivory;
    const type = { fontSize: thickness * 0.43, color: ink };
    return (
        <View
            style={[
                styles.center,
                { width: spine, height, backgroundColor: fill },
            ]}
        >
            <LinearGradient
                colors={[
                    colors.jewelPlasticEdge,
                    fill,
                    fill,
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
                            stroke={ink}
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
                        backgroundColor: ink,
                    }}
                />
                <Text
                    numberOfLines={1}
                    allowFontScaling={false}
                    style={[type, styles.subtitle]}
                >
                    {subtitle}
                </Text>
                <Text
                    allowFontScaling={false}
                    numberOfLines={1}
                    style={[type, { fontSize: thickness * 0.3 }]}
                >
                    {discLabelIdentity(
                        `${title}/${subtitle ?? ''}`,
                    ).serial.slice(0, 4)}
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
    onHaptic,
    playing,
    exchange,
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
    const suspension = useSharedValue(playing ? 1 : 0);
    useEffect(() => {
        suspension.value = withSpring(playing ? 1 : 0, {
            damping: 24,
            stiffness: 100,
        });
    }, [playing, suspension]);
    const bodyPose = useAnimatedStyle(() => ({
        transform: [
            { translateY: width * 0.006 * (1 - suspension.value) },
            { scale: 0.997 + suspension.value * 0.003 },
        ],
    }));
    const shadow = useAnimatedStyle(() => ({
        opacity: isDark ? 0.52 : 0.24,
        transform: [
            { translateX: -(light?.value.x ?? 0) * width * 0.065 },
            { translateY: -suspension.value * height * 0.015 },
            { scaleX: 0.96 - Math.abs(light?.value.x ?? 0) * 0.16 },
            { skewX: `${(light?.value.x ?? 0) * -8}deg` },
        ],
    }));
    const plane = useAnimatedStyle(() => {
        const yaw = light?.value.yaw ?? (light?.value.x ?? 0) * 22;
        const pitch = light?.value.pitch ?? -(light?.value.y ?? 0) * 18;
        return {
            opacity:
                Math.cos((yaw * Math.PI) / 180) *
                    Math.cos((pitch * Math.PI) / 180) >
                0
                    ? 1
                    : 0,
            transform: [{ matrix: faceMatrix(width, yaw, pitch) }],
        };
    });
    const parallax = (factor: number) => {
        'worklet';
        return {
            transform: [
                {
                    translateX:
                        (light?.value.x ?? 0) * width * (8 / 142) * factor,
                },
                {
                    translateY:
                        (light?.value.y ?? 0) * height * (8 / 125) * factor,
                },
            ],
        };
    };
    const shell = useAnimatedStyle(() => parallax(-0.45));
    const discDepth = useAnimatedStyle(() => ({
        opacity: 1 - Math.min(0.9, Math.abs(exchange?.value ?? 0) / width),
        transform: [
            {
                translateX:
                    (exchange?.value ?? 0) +
                    (light?.value.x ?? 0) * width * (8 / 142) * 0.08,
            },
            { translateY: (light?.value.y ?? 0) * height * (8 / 125) * 0.08 },
            { scale: 1 + 0.08 * Math.sin(Math.PI * press.value) },
        ],
    }));
    const lidDepth = useAnimatedStyle(() => parallax(0.72));
    const paper = useAnimatedStyle(() => ({
        opacity: press.value,
        transform: [{ translateY: -height * (1 - press.value) }],
    }));
    const previousArchive = useRef(archived);
    useEffect(() => {
        if (archived && !previousArchive.current && !compact)
            onHaptic?.('snap');
        previousArchive.current = archived;
    }, [archived, compact, onHaptic]);
    const close = useAnimatedStyle(() => ({
        opacity: 1,
        transform: [
            { perspective: width * 4 },
            { rotateY: `${-12 * Math.sin(Math.PI * press.value)}deg` },
        ],
    }));
    return (
        <Animated.View style={[{ width, height }, !compact && bodyPose]}>
            {!compact ? (
                <Animated.View
                    pointerEvents="none"
                    style={[
                        styles.absolute,
                        {
                            left: width * 0.04,
                            top: height * 0.94,
                            width: width * 0.92,
                            height: height * 0.16,
                            borderRadius: height,
                            filter: [{ blur: width * 0.035 }],
                            backgroundColor: discMaterials.shadow,
                        },
                        shadow,
                    ]}
                />
            ) : null}
            {!compact ? (
                <DiscCaseBody
                    {...{ width, height, light }}
                    binding={
                        <Animated.View
                            style={[
                                styles.absolute,
                                {
                                    width: layout.spine,
                                    height,
                                    left:
                                        (width *
                                            couiDimens.discCaseDepthFraction -
                                            layout.spine) /
                                        2,
                                    transform: [
                                        {
                                            scaleX:
                                                (width *
                                                    couiDimens.discCaseDepthFraction) /
                                                layout.spine,
                                        },
                                    ],
                                },
                            ]}
                        >
                            <DiscSpine
                                {...{ title, subtitle, width, variant }}
                            />
                        </Animated.View>
                    }
                />
            ) : null}
            <Animated.View style={[StyleSheet.absoluteFill, !compact && plane]}>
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
                    <Animated.View style={paper}>
                        <DiscSpine {...{ title, subtitle, width, variant }} />
                    </Animated.View>
                </Animated.View>
                <Animated.View style={[StyleSheet.absoluteFill, discDepth]}>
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
                            },
                            !archived && styles.streaming,
                        ]}
                    >
                        {artwork ? (
                            rotation ? (
                                <DiscPrint
                                    artwork={artwork}
                                    rotation={rotation}
                                />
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
                        plastic={lid}
                    />
                    <View
                        style={[
                            styles.absolute,
                            {
                                left: left + diameter * 0.35,
                                top: top + diameter * 0.35,
                                width: diameter * 0.3,
                                height: diameter * 0.3,
                                borderRadius: diameter * 0.15,
                                backgroundColor: archived
                                    ? colors.archiveCanvas
                                    : colors.jewelTray,
                            },
                        ]}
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
                            styles.hinge,
                            close,
                            lidDepth,
                        ]}
                    >
                        <DiscCaseCover width={width} artwork={artwork} />
                        <Image
                            source={overlay}
                            contentFit="fill"
                            style={[styles.trayImage, trayBounds]}
                        />
                    </Animated.View>
                )}
            </Animated.View>
        </Animated.View>
    );
});

function SpinningTray(props: TrayProps) {
    const rotation = useSharedValue(0);
    const velocity = useSharedValue(0);
    const exchange = props.exchange;
    const motor = useSharedValue(props.playing ? 1 : 0);
    useEffect(() => {
        motor.value = withSpring(props.playing ? 1 : 0, {
            damping: 26,
            stiffness: 70,
        });
    }, [props.playing, motor]);
    useFrameCallback(frame => {
        'worklet';
        const dt = Math.min(frame.timeSincePreviousFrame ?? 0, 32) / 1000;
        const target =
            ((Math.abs(exchange?.value ?? 0) > 1
                ? 0
                : Math.max(0, motor.value)) *
                2 *
                Math.PI) /
            9;
        velocity.value += (target - velocity.value) * (1 - Math.exp(-dt * 4.2));
        rotation.value = (rotation.value + velocity.value * dt) % (2 * Math.PI);
    });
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
    streaming: { opacity: 0.85 },
    absolute: { position: 'absolute' },
    hinge: { transformOrigin: 'left center' },
    center: { alignItems: 'center', justifyContent: 'center' },
    paper: {
        transform: [{ rotate: '90deg' }],
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
    },
    title: { width: '42%', fontWeight: '700', includeFontPadding: false },
    subtitle: { width: '30%', textAlign: 'right', includeFontPadding: false },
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
