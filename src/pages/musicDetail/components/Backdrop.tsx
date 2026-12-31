import { memo } from 'react';
import { StyleSheet, View } from 'react-native';

import { Image } from '@/components/ui/Image';
import { couiDarkColors } from '@/theme/coui17/colors';
const Backdrop = memo(function Backdrop({ artwork }: { artwork?: string }) {
    return (
        <View
            pointerEvents="none"
            style={[
                StyleSheet.absoluteFill,
                { backgroundColor: couiDarkColors.archiveCanvas },
            ]}
        >
            {artwork ? (
                <Image
                    source={artwork}
                    contentFit="cover"
                    blurRadius={64}
                    style={[StyleSheet.absoluteFill, { opacity: 0.09 }]}
                />
            ) : null}
        </View>
    );
});
export { Backdrop };
