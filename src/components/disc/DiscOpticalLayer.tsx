import { LinearGradient } from 'expo-linear-gradient';
import { StyleSheet, View } from 'react-native';
import {
    useDerivedValue,
    type DerivedValue,
    type SharedValue,
} from 'react-native-reanimated';

import { useCouiTheme } from '@/theme/coui17/CouiProvider';

import { getDiscOptics } from './discOpticalShader';

interface DiscLight {
    x: number;
    y: number;
    intensity: number;
    yaw?: number;
    pitch?: number;
}

interface DiscOpticalLayerProps {
    width: number;
    height: number;
    light?: DerivedValue<DiscLight>;
    rotation?: SharedValue<number>;
    printed?: boolean;
    compact?: boolean;
    plastic?: boolean;
    diameter?: number;
    left?: number;
    top?: number;
}

// 托盘上的两种材质共用一个原生绘制面，开盒时塑料层随铰链单独移动。
function DiscOpticalLayer(props: DiscOpticalLayerProps) {
    const optics = props.compact ? null : getDiscOptics();
    const { colors } = useCouiTheme();
    const { diameter, printed, left, top, plastic } = props;
    const opacity = printed ? 0.1 : 0.66;
    if (optics) return <ShaderLayer {...props} optics={optics} />;
    return (
        <View pointerEvents="none" style={StyleSheet.absoluteFill}>
            {diameter ? (
                <LinearGradient
                    colors={colors.jewelSpectrum}
                    start={{ x: 0.18, y: 0 }}
                    end={{ x: 0.82, y: 1 }}
                    style={[
                        styles.disc,
                        {
                            left,
                            top,
                            width: diameter,
                            height: diameter,
                            borderRadius: diameter / 2,
                            opacity,
                        },
                    ]}
                />
            ) : null}
            {plastic ? (
                <LinearGradient
                    colors={[
                        'transparent',
                        colors.causticLight,
                        'transparent',
                        colors.glassBorder,
                    ]}
                    locations={[0.16, 0.36, 0.42, 1]}
                    start={{ x: 0, y: 0 }}
                    end={{ x: 1, y: 0.55 }}
                    style={StyleSheet.absoluteFill}
                />
            ) : null}
        </View>
    );
}

function ShaderLayer({
    optics,
    width,
    height,
    diameter = 0,
    left = 0,
    top = 0,
    plastic,
    light,
    rotation,
    printed,
}: DiscOpticalLayerProps & {
    optics: NonNullable<ReturnType<typeof getDiscOptics>>;
}) {
    const { Canvas, Group, Rect, Shader } = optics.skia;
    const { isDark } = useCouiTheme();
    const discUniforms = useDerivedValue(() => ({
        resolution: [diameter, diameter],
        tilt: [light?.value.x ?? 0, light?.value.y ?? 0],
        rotation: rotation?.value ?? 0,
        intensity: (light?.value.intensity ?? 1) * (printed ? 0.39 : 1),
    }));
    const plasticUniforms = useDerivedValue(() => ({
        resolution: [width, height],
        tilt: [light?.value.x ?? 0, light?.value.y ?? 0],
        dark: isDark ? 1 : 0,
        intensity: light?.value.intensity ?? 1,
    }));
    return (
        <Canvas pointerEvents="none" style={StyleSheet.absoluteFill}>
            {diameter > 0 ? (
                <Group transform={[{ translateX: left }, { translateY: top }]}>
                    <Rect x={0} y={0} width={diameter} height={diameter}>
                        <Shader source={optics.disc} uniforms={discUniforms} />
                    </Rect>
                </Group>
            ) : null}
            {plastic ? (
                <Rect x={0} y={0} width={width} height={height}>
                    <Shader
                        source={optics.plastic}
                        uniforms={plasticUniforms}
                    />
                </Rect>
            ) : null}
        </Canvas>
    );
}

const styles = StyleSheet.create({ disc: { position: 'absolute' } });
export { DiscOpticalLayer };
export type { DiscLight };
