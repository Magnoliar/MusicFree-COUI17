/**
 * 首页 COUI 17 搜索胶囊入口（40dp 高度，20dp 圆角）
 */
import { Pressable, StyleSheet, Text } from 'react-native';
import Animated, {
    useAnimatedStyle,
    useSharedValue,
    withSpring,
} from 'react-native-reanimated';

import { Icon } from '@/components/ui/Icon';
import { useT } from '@/i18n';
import {
    COUI_PRESS_SPRING,
    COUI_RELEASE_SPRING,
    useCouiTheme,
} from '@/theme/coui17';

/** ColorOS 17 只读搜索胶囊，点按进入聚合搜索页 */
export function SearchEntry({ onPress }: { onPress: () => void }) {
    const t = useT();
    const { colors, dimens, isDark } = useCouiTheme();
    const scale = useSharedValue(1);

    const animStyle = useAnimatedStyle(() => ({
        transform: [{ scale: scale.value }],
    }));

    return (
        <Pressable
            onPress={onPress}
            onPressIn={() => {
                scale.value = withSpring(0.98, COUI_PRESS_SPRING);
            }}
            onPressOut={() => {
                scale.value = withSpring(1, COUI_RELEASE_SPRING);
            }}
            accessibilityRole="button"
            accessibilityLabel={t('home.searchPrompt')}
            style={styles.wrap}
        >
            <Animated.View
                style={[
                    styles.pill,
                    {
                        height: dimens.searchPillHeight,
                        borderRadius: dimens.searchPillRadius,
                        backgroundColor: colors.surfaceContainer,
                        borderWidth: isDark ? dimens.dividerHairline : 0,
                        borderColor: isDark
                            ? colors.cardHairline
                            : 'transparent',
                    },
                    animStyle,
                ]}
            >
                <Icon name="search" size="sm" color="textSecondary" />
                <Text
                    numberOfLines={1}
                    style={[
                        styles.placeholder,
                        { color: colors.onSurfaceVariantSummary },
                    ]}
                >
                    {t('home.searchPrompt')}
                </Text>
            </Animated.View>
        </Pressable>
    );
}

const styles = StyleSheet.create({
    wrap: {
        paddingHorizontal: 16,
    },
    pill: {
        flexDirection: 'row',
        alignItems: 'center',
        paddingHorizontal: 14,
        gap: 9,
    },
    placeholder: {
        flex: 1,
        fontSize: 14,
        lineHeight: 18,
    },
});
