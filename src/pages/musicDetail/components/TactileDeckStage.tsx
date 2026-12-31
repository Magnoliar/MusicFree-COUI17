import { useEffect, useRef, useState } from 'react';
import { View } from 'react-native';
import {
    Easing,
    useSharedValue,
    withSequence,
    withTiming,
} from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';

import { DiscPlaybackStage } from '@/components/disc';
import {
    PlaybackState,
    player,
    usePlaybackState,
    useCanSkipInQueue,
} from '@/core/player';
import { triggerHaptic } from '@/infra/haptics';

import { useDiscHeroProgress } from './DiscHeroTransition';

type TactileVisualMode = 'cover' | 'disc' | 'metallic' | 'printed';
function TactileDeckStage({
    size,
    title,
    artist,
    artwork,
    archived,
    trackKey,
    format,
    visualMode,
    onVisualModeChange,
}: {
    size: number;
    title: string;
    artist?: string;
    artwork?: string;
    archived: boolean;
    trackKey: string;
    format?: string;
    visualMode?: Exclude<TactileVisualMode, 'cover'>;
    onVisualModeChange?: (mode: Exclude<TactileVisualMode, 'cover'>) => void;
    onCoverPress?: () => void;
}) {
    const [opened, setOpened] = useState(false);
    const [localMode, setLocalMode] =
        useState<Exclude<TactileVisualMode, 'cover'>>('disc');
    const mode = visualMode ?? localMode;
    const changeMode = (next: Exclude<TactileVisualMode, 'cover'>) => {
        setLocalMode(next);
        onVisualModeChange?.(next);
    };
    const playing = usePlaybackState() === PlaybackState.Playing;
    const heroProgress = useDiscHeroProgress();
    const canSkip = useCanSkipInQueue();
    const slide = useSharedValue(0);
    const incoming = useRef({
        trackKey,
        size,
        title,
        artist,
        artwork,
        archived,
    });
    incoming.current = { trackKey, size, title, artist, artwork, archived };
    const [display, setDisplay] = useState(incoming.current);
    const lastKey = useRef(trackKey);
    useEffect(() => {
        if (lastKey.current === trackKey) return;
        lastKey.current = trackKey;
        slide.value = withTiming(-incoming.current.size, { duration: 160 });
        const timer = setTimeout(() => {
            const next = incoming.current;
            setDisplay(next);
            slide.value = next.size;
            slide.value = withSequence(
                withTiming(next.size * 0.06, {
                    duration: 250,
                    easing: Easing.out(Easing.cubic),
                }),
                withTiming(0, { duration: 100 }, done => {
                    if (done) scheduleOnRN(triggerHaptic, 'snap');
                }),
            );
        }, 160);
        return () => clearTimeout(timer);
    }, [trackKey, slide]);
    // 封面补全或收藏变化不能取消正在进行的换碟。
    useEffect(() => {
        setDisplay(previous =>
            previous.trackKey === trackKey ? incoming.current : previous,
        );
    }, [trackKey, title, artist, artwork, archived]);
    return (
        <View>
            <DiscPlaybackStage
                mode={mode}
                heroProgress={heroProgress}
                trackKey={display.trackKey}
                format={format}
                width={size}
                exchange={slide}
                title={display.title}
                subtitle={display.artist}
                artwork={display.artwork}
                archiveState={display.archived ? 'archived' : 'streaming'}
                opened={opened}
                onOpenedChange={value => {
                    setOpened(value);
                    if (value) changeMode('metallic');
                }}
                onDiscPress={() => {
                    if (mode === 'disc') changeMode('metallic');
                    else if (mode === 'metallic') changeMode('printed');
                    else {
                        changeMode('disc');
                        setOpened(false);
                    }
                }}
                onDiscSwipe={direction => {
                    if (!canSkip) return;
                    triggerHaptic('click');
                    const action =
                        direction === 'next'
                            ? player.skipToNext()
                            : player.skipToPrevious();
                    action.catch(() => {});
                }}
                onHaptic={triggerHaptic}
                playing={playing}
            />
        </View>
    );
}
export { TactileDeckStage };
export type { TactileVisualMode };
