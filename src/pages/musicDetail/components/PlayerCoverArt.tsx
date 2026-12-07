/**
 * 沉浸播放页超椭圆大封面（COUI 17 阻尼呼吸缩放版）
 * 播放态全尺寸呈现，暂停态轻盈回缩至 0.93 倍并柔和收拢投影
 */
import { useEffect } from 'react';
import { StyleSheet } from 'react-native';
import Animated, {
    useAnimatedStyle,
    useSharedValue,
    withSpring,
} from 'react-native-reanimated';

import { MediaCover } from '@/components/ui/MediaCover';
import { PlaybackState, usePlaybackState } from '@/core/player';
import { useColors } from '@/design';
import { COUI_COVER_SPRING, useCouiTheme } from '@/theme/coui17';

/** ColorOS 17 超椭圆播放页大封面 */
export function PlayerCoverArt({
    artwork,
    size,
}: {
    artwork?: string;
    size: number;
}) {
    const colors = useColors();
    const { dimens } = useCouiTheme();
    const playbackState = usePlaybackState();
    const isPlaying = playbackState === PlaybackState.Playing;

    const scale = useSharedValue(isPlaying ? 1 : 0.93);

    useEffect(() => {
        scale.value = withSpring(isPlaying ? 1 : 0.93, COUI_COVER_SPRING);
    }, [isPlaying, scale]);

    const animatedStyle = useAnimatedStyle(() => ({
        transform: [{ scale: scale.value }],
    }));

    if (!(size > 0)) {
        return null;
    }

    const coverRadius = dimens.coverHeroCornerRadius;

    return (
        <Animated.View
            style={[
                styles.art,
                {
                    width: size,
                    height: size,
                    borderRadius: coverRadius,
                    backgroundColor: colors.surfaceVariant,
                    shadowColor: colors.shadow,
                },
                animatedStyle,
            ]}
        >
            <MediaCover
                source={artwork}
                fallbackIcon="disc-3"
                size={size}
                radius={coverRadius}
                transition={0}
            />
        </Animated.View>
    );
}

const styles = StyleSheet.create({
    art: {
        elevation: 14,
        shadowOffset: { width: 0, height: 16 },
        shadowOpacity: 0.42,
        shadowRadius: 28,
    },
});
