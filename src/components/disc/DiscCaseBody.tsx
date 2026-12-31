import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { memo, type ReactNode } from 'react';
import { StyleSheet } from 'react-native';
import Animated, {
    useAnimatedStyle,
    type DerivedValue,
} from 'react-native-reanimated';

import sidewall from '@/assets/disc/jewel_sidewall.png';
import tray from '@/assets/disc/jewel_tray_light.png';
import { useCouiTheme } from '@/theme/coui17/CouiProvider';
import { couiDimens } from '@/theme/coui17/dimens';
import { discMaterials } from '@/theme/coui17/discMaterials';

import { caseFaces, faceMatrix, rotateVertex, type CaseFace } from './discMesh';

import type { DiscLight } from './DiscOpticalLayer';

function SolidFace({
    face,
    width,
    height,
    light,
    binding,
}: {
    face: CaseFace;
    width: number;
    height: number;
    light?: DerivedValue<DiscLight>;
    binding?: ReactNode;
}) {
    const { colors } = useCouiTheme();
    const pose = useAnimatedStyle(() => {
        const yaw = light?.value.yaw ?? (light?.value.x ?? 0) * 22;
        const pitch = light?.value.pitch ?? -(light?.value.y ?? 0) * 18;
        const n = rotateVertex(face.normal, yaw, pitch);
        return {
            opacity: n[2] > 0.001 ? 1 : 0,
            transform: [
                {
                    matrix: faceMatrix(
                        width,
                        yaw,
                        pitch,
                        face.center,
                        face.u,
                        face.v,
                    ),
                },
            ],
        };
    });
    return (
        <Animated.View
            pointerEvents="none"
            style={[
                styles.face,
                {
                    width: face.width,
                    height: face.height,
                    left: (width - face.width) / 2,
                    top: (height - face.height) / 2,
                    borderColor: colors.jewelPlasticEdge,
                    backgroundColor: discMaterials.spine.black,
                },
                pose,
            ]}
        >
            <Image
                source={face.name === 'back' ? tray : sidewall}
                contentFit="fill"
                style={[StyleSheet.absoluteFill, styles.texture]}
            />
            <LinearGradient
                colors={[
                    colors.jewelPlasticEdge,
                    'transparent',
                    colors.causticLight,
                    colors.jewelPlasticEdge,
                ]}
                style={StyleSheet.absoluteFill}
            />
            {face.name === 'left' || face.name === 'right' ? binding : null}
            <LinearGradient
                colors={[
                    colors.jewelPlasticGlint,
                    'transparent',
                    colors.jewelPlasticEdge,
                    colors.jewelPlasticGlint,
                ]}
                locations={[0, 0.09, 0.9, 1]}
                start={{ x: 0, y: 0 }}
                end={{ x: 1, y: 0 }}
                style={StyleSheet.absoluteFill}
            />
        </Animated.View>
    );
}

const DiscCaseBody = memo(function DiscCaseBodyView({
    width,
    height,
    light,
    binding,
}: {
    width: number;
    height: number;
    light?: DerivedValue<DiscLight>;
    binding?: ReactNode;
}) {
    return caseFaces(width, height).map(face => (
        <SolidFace
            key={face.name}
            {...{ face, width, height, light, binding }}
        />
    ));
});

const styles = StyleSheet.create({
    texture: { opacity: 0.35 },
    face: { position: 'absolute', borderWidth: couiDimens.dividerHairline },
});
export { DiscCaseBody };
