import { useNavigation } from '@react-navigation/native';
import { StyleSheet, View } from 'react-native';

import { Icon } from '@/components/ui/Icon';
import { Text } from '@/components/ui/Text';
import { useHistory } from '@/core/history';
import { space } from '@/design';
import { useT } from '@/i18n';
import { CouiCard, useCouiTheme } from '@/theme/coui17';
import { firstNonBlank } from '@/utils/text';

/** 卡高（dp） */
const CARD_HEIGHT = 72;
/** 图标底边长（dp） */
const ICON_WELL = 40;
/** 副题里最多列几首最近的歌 */
const RECENT_TITLES = 3;

/** 「最近播放」入口：24dp 无硬边框纯白超椭圆卡片 */
export function HistoryEntryCard() {
    const t = useT();
    const { colors } = useCouiTheme();
    const navigation = useNavigation();
    const history = useHistory();
    const recent = history
        .slice(0, RECENT_TITLES)
        .map(item => firstNonBlank(item.title) ?? t('media.unknownTitle'))
        .join(' / ');
    const subtitle = recent || t('history.empty');
    return (
        <View style={styles.wrap}>
            <CouiCard
                variant="group"
                onPress={() => navigation.navigate('History')}
                accessibilityLabel={t('home.a11y.openHistory')}
                style={styles.card}
            >
                <View
                    style={[
                        styles.iconWell,
                        { backgroundColor: colors.tertiaryContainer },
                    ]}
                >
                    <Icon name="history" size="md" color="primary" />
                </View>
                <View style={styles.text}>
                    <Text size="md" weight="bold" numberOfLines={1}>
                        {t('history.title')}
                    </Text>
                    <Text size="xs" color="textSecondary" numberOfLines={1}>
                        {subtitle}
                    </Text>
                </View>
                <Icon name="chevron-right" size="sm" color="textSecondary" />
            </CouiCard>
        </View>
    );
}

const styles = StyleSheet.create({
    wrap: {
        paddingHorizontal: 16,
    },
    card: {
        width: '100%',
        flexDirection: 'row',
        alignItems: 'center',
        gap: space.md,
        height: CARD_HEIGHT,
        paddingLeft: 14,
        paddingRight: 16,
    },
    iconWell: {
        width: ICON_WELL,
        height: ICON_WELL,
        borderRadius: 13,
        alignItems: 'center',
        justifyContent: 'center',
    },
    text: {
        flex: 1,
        minWidth: 0,
        gap: 3,
    },
});
