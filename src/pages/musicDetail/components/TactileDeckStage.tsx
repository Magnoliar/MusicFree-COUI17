import { useState } from 'react';
import { Pressable } from 'react-native';

import { DiscCaseOpener } from '@/components/disc';
import { PlaybackState, usePlaybackState } from '@/core/player';
import { useT } from '@/i18n';

type TactileVisualMode = 'cover' | 'disc';
function TactileDeckStage({
    size,
    title,
    artist,
    artwork,
    archived,
    onCoverPress,
}: {
    size: number;
    title: string;
    artist?: string;
    artwork?: string;
    archived: boolean;
    onCoverPress?: () => void;
}) {
    const [opened, setOpened] = useState(false);
    const playing = usePlaybackState() === PlaybackState.Playing;
    const t = useT();
    const open = opened && archived;
    return (
        <Pressable
            accessibilityRole="button"
            accessibilityLabel={
                !archived || open ? title : t('musicDetail.a11y.open')
            }
            onPress={() => {
                if (open || !archived) onCoverPress?.();
                else setOpened(true);
            }}
        >
            <DiscCaseOpener
                width={size}
                title={title}
                subtitle={artist}
                artwork={artwork}
                archiveState={archived ? 'archived' : 'streaming'}
                opened={open}
                playing={playing && (open || !archived)}
            />
        </Pressable>
    );
}
export { TactileDeckStage };
export type { TactileVisualMode };
