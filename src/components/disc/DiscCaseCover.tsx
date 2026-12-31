import { Image, type ImageProps } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { StyleSheet, View } from 'react-native';

import { useCouiTheme } from '@/theme/coui17/CouiProvider';
import { couiDimens } from '@/theme/coui17/dimens';

import { discLayout } from './discGeometry';

function DiscCaseCover({
    width,
    artwork,
}: {
    width: number;
    artwork?: ImageProps['source'];
}) {
    const { colors } = useCouiTheme();
    const { spine, height } = discLayout(width);
    const inset = width * 0.012;
    return (
        <View pointerEvents="none" style={StyleSheet.absoluteFill}>
            <View
                style={[
                    styles.cover,
                    {
                        left: spine + inset,
                        top: inset,
                        right: inset,
                        bottom: inset,
                        backgroundColor: colors.archiveSpinePaper,
                    },
                ]}
            >
                <Image
                    source={artwork}
                    contentFit="cover"
                    style={StyleSheet.absoluteFill}
                />
            </View>
            <LinearGradient
                colors={[
                    colors.jewelPlasticEdge,
                    colors.glassBorder,
                    colors.jewelPlasticGlint,
                    colors.jewelPlasticEdge,
                ]}
                locations={[0, 0.18, 0.84, 1]}
                start={{ x: 0, y: 0 }}
                end={{ x: 1, y: 0 }}
                style={[
                    styles.cover,
                    {
                        left: inset,
                        top: inset,
                        width: spine - inset,
                        height: height - 2 * inset,
                    },
                ]}
            >
                {Array.from({ length: 12 }, (_, i) => (
                    <View
                        key={i}
                        style={[
                            styles.rib,
                            {
                                left: spine * (0.13 + i * 0.063),
                                backgroundColor:
                                    i % 2
                                        ? colors.jewelPlasticEdge
                                        : colors.jewelPlasticGlint,
                            },
                        ]}
                    />
                ))}
            </LinearGradient>
        </View>
    );
}
const styles = StyleSheet.create({
    cover: { position: 'absolute', overflow: 'hidden' },
    rib: {
        position: 'absolute',
        top: '1%',
        bottom: '1%',
        width: couiDimens.dividerHairline,
    },
});
export { DiscCaseCover };
