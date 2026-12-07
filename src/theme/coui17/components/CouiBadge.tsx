/**
 * COUI 17 轻盈克制胶囊微标
 * 用于无损 FLAC、已入库、同步中、NAS 原盘等低噪状态呈现
 */
import {
    StyleSheet,
    Text,
    View,
    type StyleProp,
    type ViewStyle,
} from 'react-native';

import { useCouiTheme } from '../CouiProvider';

export type CouiBadgeTone =
    | 'primary'
    | 'success'
    | 'warning'
    | 'danger'
    | 'neutral';

export interface CouiBadgeProps {
    label: string;
    tone?: CouiBadgeTone;
    /** 可选状态圆点 */
    dot?: boolean;
    style?: StyleProp<ViewStyle>;
}

/** 极简克制微标组件 */
export function CouiBadge({
    label,
    tone = 'primary',
    dot = false,
    style,
}: CouiBadgeProps) {
    const { colors } = useCouiTheme();

    let bg = colors.tertiaryContainer;
    let fg = colors.onTertiaryContainer;

    if (tone === 'success') {
        bg = colors.successContainer;
        fg = colors.success;
    } else if (tone === 'warning') {
        bg = colors.warningContainer;
        fg = colors.warning;
    } else if (tone === 'danger') {
        bg = colors.errorContainer;
        fg = colors.onErrorContainer;
    } else if (tone === 'neutral') {
        bg = colors.secondaryContainer;
        fg = colors.onSurfaceSecondary;
    }

    return (
        <View style={[styles.badge, { backgroundColor: bg }, style]}>
            {dot ? (
                <View style={[styles.dot, { backgroundColor: fg }]} />
            ) : null}
            <Text style={[styles.text, { color: fg }]} numberOfLines={1}>
                {label}
            </Text>
        </View>
    );
}

const styles = StyleSheet.create({
    badge: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        height: 19,
        paddingHorizontal: 6,
        borderRadius: 6,
        gap: 4,
    },
    dot: {
        width: 5,
        height: 5,
        borderRadius: 2.5,
    },
    text: {
        fontSize: 10,
        fontWeight: '600',
        lineHeight: 13,
        letterSpacing: 0.2,
    },
});
