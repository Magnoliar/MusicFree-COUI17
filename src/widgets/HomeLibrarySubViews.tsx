import { useNavigation } from '@react-navigation/native';
import { Platform, Pressable, Text, ScrollView } from 'react-native';

import { useLocalMusicList } from '@/core/localMusic';
import { space, layout } from '@/design';
import { useT } from '@/i18n';
import { useCouiTheme } from '@/theme/coui17';
import { showActionSheetPanel } from '@/widgets/overlays/ActionSheetPanel';
export function LibraryQuickGrid({
    favoriteCount,
    historyCount,
    onOpenFavorite,
}: {
    favoriteCount: number;
    historyCount: number;
    onOpenFavorite: () => void;
}) {
    const navigation = useNavigation();

    const t = useT();
    const local = useLocalMusicList();
    const { colors, typography } = useCouiTheme();
    const openChartsHub = () => {
        showActionSheetPanel({
            title: '榜单与广场',
            items: [
                {
                    icon: 'trophy',
                    label: '热歌榜单',
                    onPress: () => navigation.navigate('TopList'),
                },
                {
                    icon: 'flame',
                    label: '推荐歌单广场',
                    onPress: () => navigation.navigate('RecommendPlaylists'),
                },
            ],
        });
    };

    const links = [
        {
            label: t('media.favoritePlaylist'),
            count: favoriteCount,
            open: onOpenFavorite,
        },
        {
            label: t('home.disc.history'),
            count: historyCount,
            open: () => navigation.navigate('History'),
        },
        {
            label: t('home.disc.local'),
            count: Platform.OS === 'android' ? local.length : undefined,
            open: () =>
                navigation.navigate(
                    Platform.OS === 'android'
                        ? 'LocalMusic'
                        : 'DownloadManager',
                ),
        },
        { label: t('home.disc.charts'), count: undefined, open: openChartsHub },
    ];
    return (
        <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={{
                paddingHorizontal: layout.screenGutter,
                gap: space.lg,
            }}
        >
            {links.map(link => (
                <Pressable
                    key={link.label}
                    onPress={link.open}
                    style={{
                        flexDirection: 'row',
                        alignItems: 'baseline',
                        gap: space.xs,
                        paddingVertical: space.md,
                    }}
                >
                    <Text
                        allowFontScaling={false}
                        style={[
                            typography.subtitle,
                            { color: colors.onSurface },
                        ]}
                    >
                        {link.label}
                    </Text>
                    <Text
                        allowFontScaling={false}
                        style={[
                            typography.editorialIndex,
                            { color: colors.onSurfaceSecondary },
                        ]}
                    >
                        {link.count ?? '↗'}
                    </Text>
                </Pressable>
            ))}
        </ScrollView>
    );
}
