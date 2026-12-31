import { act, create, type ReactTestRenderer } from 'react-test-renderer';

import { DiscCaseOpener } from '@/components/disc';

import { TactileDeckStage } from './TactileDeckStage';

jest.mock('@/components/disc', () => ({ DiscCaseOpener: 'DiscCase' }));
jest.mock('@/core/player', () => ({
    PlaybackState: { Playing: 'playing' },
    usePlaybackState: () => 'playing',
    useCanSkipInQueue: () => true,
}));
jest.mock('react-native-reanimated', () => ({
    useSharedValue: (value: number) =>
        jest.requireActual('react').useRef({ value }).current,
    withTiming: (value: number) => value,
    withSequence: (...values: number[]) => values.at(-1),
    Easing: { out: (value: unknown) => value, cubic: jest.fn() },
}));
jest.mock('react-native-worklets', () => ({ scheduleOnRN: jest.fn() }));

let renderer: ReactTestRenderer;
beforeEach(() => jest.useFakeTimers());
afterEach(() => {
    act(() => renderer?.unmount());
    jest.useRealTimers();
});

function stage(trackKey: string, artwork: string) {
    return (
        <TactileDeckStage
            size={300}
            title={trackKey}
            trackKey={trackKey}
            artwork={artwork}
            archived={false}
        />
    );
}

it('换碟途中补全封面不取消出盘，落槽使用最新封面，快速切歌只装入最后一张', () => {
    act(() => {
        renderer = create(stage('a', 'a.jpg'));
    });
    act(() => renderer.update(stage('b', '')));
    act(() => jest.advanceTimersByTime(80));
    act(() => renderer.update(stage('b', 'b.jpg')));
    expect(renderer.root.findByType(DiscCaseOpener).props.artwork).toBe(
        'a.jpg',
    );
    act(() => jest.advanceTimersByTime(80));
    expect(renderer.root.findByType(DiscCaseOpener).props.artwork).toBe(
        'b.jpg',
    );
    expect(renderer.root.findByType(DiscCaseOpener).props.exchange.value).toBe(
        0,
    );

    act(() => renderer.update(stage('c', 'c.jpg')));
    act(() => jest.advanceTimersByTime(80));
    act(() => renderer.update(stage('d', 'd.jpg')));
    act(() => jest.advanceTimersByTime(160));
    expect(renderer.root.findByType(DiscCaseOpener).props.title).toBe('d');
    expect(renderer.root.findByType(DiscCaseOpener).props.exchange.value).toBe(
        0,
    );
});
