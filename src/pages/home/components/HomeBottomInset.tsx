/**
 * 首页列表底部留白垫片
 * 为底部悬浮毛玻璃胶囊导航栏与迷你播放胶囊留足呼吸安全区
 */
import { View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useHasCurrentMusic } from '@/core/player';

/** 首页底部避让垫片 */
export function HomeBottomInset() {
    const insets = useSafeAreaInsets();
    const hasCurrent = useHasCurrentMusic();
    const height = Math.max(insets.bottom, 12) + (hasCurrent ? 140 : 82);
    return <View style={{ height }} />;
}
