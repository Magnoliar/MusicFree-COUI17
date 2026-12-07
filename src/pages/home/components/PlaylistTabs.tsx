/**
 * 首页歌单分区切换栏（COUI 17 分段胶囊版）
 */
import { useNavigation } from '@react-navigation/native';
import { useCallback } from 'react';
import { StyleSheet, View } from 'react-native';

import { IconButton, iconButtonEdgeInset } from '@/components/ui/IconButton';
import { layout } from '@/design';
import { useT } from '@/i18n';
import { CouiSegmented } from '@/theme/coui17';
import { showActionSheetPanel } from '@/widgets/overlays/ActionSheetPanel';
import { promptImportMediaFromPlugins } from '@/widgets/overlays/importMedia';

export type PlaylistTab = 'local' | 'starred';

/** ColorOS 17 歌单区头：分段胶囊切换本地与收藏歌单，右侧保留新建与批量导入入口 */
export function PlaylistTabs({
    tab,
    onTab,
    onCreate,
}: {
    tab: PlaylistTab;
    onTab: (tab: PlaylistTab) => void;
    onCreate: () => void;
}) {
    const t = useT();
    const navigation = useNavigation();

    const openOverflowMenu = useCallback(() => {
        showActionSheetPanel({
            items: [
                {
                    icon: 'list-checks',
                    label: t('home.playlists.batchManage'),
                    onPress: () =>
                        navigation.navigate('PlaylistEditor', { tab }),
                },
                {
                    icon: 'import',
                    label: t('importMedia.music'),
                    separatorBefore: true,
                    onPress: () => promptImportMediaFromPlugins('music'),
                },
                {
                    icon: 'import',
                    label: t('importMedia.playlist'),
                    onPress: () => promptImportMediaFromPlugins('playlist'),
                },
            ],
        });
    }, [t, tab, navigation]);

    return (
        <View style={styles.head}>
            <View style={styles.segWrap}>
                <CouiSegmented<PlaylistTab>
                    compact
                    value={tab}
                    onChange={onTab}
                    options={[
                        { value: 'local', label: t('home.playlists.local') },
                        {
                            value: 'starred',
                            label: t('home.playlists.starred'),
                        },
                    ]}
                />
            </View>
            <View style={styles.actions}>
                <IconButton
                    icon="plus"
                    accessibilityLabel={t('home.a11y.createPlaylist')}
                    onPress={onCreate}
                />
                <IconButton
                    icon="ellipsis-vertical"
                    accessibilityLabel={t('common.more')}
                    onPress={openOverflowMenu}
                />
            </View>
        </View>
    );
}

const styles = StyleSheet.create({
    head: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        paddingLeft: layout.screenGutter,
        paddingRight: iconButtonEdgeInset(layout.screenGutter),
        gap: 12,
    },
    segWrap: {
        width: 196,
    },
    actions: {
        flexDirection: 'row',
        alignItems: 'center',
    },
});
