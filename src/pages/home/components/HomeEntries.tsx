/**
 * 首页 COUI 17 快捷宫格入口
 * 展示红心收藏、本地音乐/歌单、NAS 囤囤鼠同步中心、以及榜单推荐快捷入口
 */
import { useNavigation } from '@react-navigation/native';
import { Platform } from 'react-native';

import { isDownloadSupported } from '@/core/download';
import { useNasHoarderQueue } from '@/core/nasHoarder';
import { useLocalPlaylists, useStarredPlaylists } from '@/core/playlist';
import { useT } from '@/i18n';

import { EntryCards, type EntryCardItem } from './EntryCards';
import { HistoryEntryCard } from './HistoryEntryCard';

/** ColorOS 17 首页快捷宫格 */
export function HomeEntries() {
    const t = useT();
    const navigation = useNavigation();
    const localPlaylists = useLocalPlaylists();
    const starredPlaylists = useStarredPlaylists();
    const hoarderQueue = useNasHoarderQueue();

    const favoriteSheet = localPlaylists.find(p => p.kind === 'favorite');
    const favoriteCount = favoriteSheet?.musicCount ?? 0;
    const totalPlaylistsCount = localPlaylists.length + starredPlaylists.length;
    const nasCount = hoarderQueue.completedCount + hoarderQueue.activeCount;

    const items: EntryCardItem[] = [
        {
            key: 'favorite',
            label: '红心收藏',
            icon: 'heart',
            count: favoriteCount,
            tone: 'danger',
            a11yLabel: '打开红心收藏歌单',
            onPress: () => {
                if (favoriteSheet) {
                    navigation.navigate('PlaylistDetail', {
                        id: favoriteSheet.id,
                    });
                } else {
                    navigation.navigate('History');
                }
            },
        },
        {
            key: 'nasHoarder',
            label: '最近入库',
            icon: 'database',
            count: nasCount,
            tone: 'success',
            a11yLabel: '打开 NAS 囤囤鼠同步中心',
            onPress: () => navigation.navigate('Settings'),
        },
    ];

    if (Platform.OS === 'android') {
        items.push({
            key: 'localMusic',
            label: t('localMusic.title'),
            icon: 'folder-open',
            count: localPlaylists.length,
            tone: 'primary',
            a11yLabel: t('home.a11y.openLocalMusic'),
            onPress: () => navigation.navigate('LocalMusic'),
        });
    } else {
        items.push({
            key: 'topList',
            label: t('topList.title'),
            icon: 'trophy',
            count: totalPlaylistsCount,
            tone: 'primary',
            a11yLabel: t('home.a11y.openTopList'),
            onPress: () => navigation.navigate('TopList'),
        });
    }

    if (isDownloadSupported) {
        items.push({
            key: 'downloadManager',
            label: t('downloadManager.title'),
            icon: 'download',
            count: totalPlaylistsCount,
            tone: 'neutral',
            a11yLabel: t('home.a11y.openDownloadManager'),
            onPress: () => navigation.navigate('DownloadManager'),
        });
    } else {
        items.push({
            key: 'recommend',
            label: t('recommendPlaylists.title'),
            icon: 'flame',
            tone: 'neutral',
            a11yLabel: t('home.a11y.openRecommendPlaylists'),
            onPress: () => navigation.navigate('RecommendPlaylists'),
        });
    }

    return <EntryCards featured={<HistoryEntryCard />} items={items} />;
}
