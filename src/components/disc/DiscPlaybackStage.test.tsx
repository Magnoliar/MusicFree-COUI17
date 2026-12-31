import { act, create, type ReactTestRenderer } from 'react-test-renderer';


import { DiscCaseOpener } from './DiscCaseOpener';
import { DiscMetallicLabel } from './DiscMetallicLabel';
import { DiscPlaybackStage } from './DiscPlaybackStage';

import type { SharedValue } from 'react-native-reanimated';

const mockStyles: (() => { opacity: number })[] = [];
jest.mock('./DiscCaseOpener', () => ({ DiscCaseOpener: 'Case' }));
jest.mock('./DiscMetallicLabel', () => ({ DiscMetallicLabel: 'Label' }));
jest.mock('react-native-gesture-handler', () => ({
    GestureDetector: 'Detector',
    usePanGesture: (config: unknown) => config,
    useTapGesture: (config: unknown) => config,
    useExclusiveGestures: (...gestures: unknown[]) => gestures,
}));
jest.mock('react-native-reanimated', () => ({
    __esModule: true,
    default: { View: jest.requireActual('react-native').View },
    Easing: { bezier: jest.fn() },
    useSharedValue: (value: unknown) =>
        jest.requireActual('react').useRef({ value }).current,
    useDerivedValue: (fn: () => unknown) => ({
        get value() {
            return fn();
        },
    }),
    useAnimatedStyle: (fn: () => { opacity: number }) => {
        mockStyles.push(fn);
        return fn();
    },
    useFrameCallback: jest.fn(),
    withSpring: (value: number) => value,
    withTiming: (
        value: number,
        _config: unknown,
        done?: (finished: boolean) => void,
    ) => {
        done?.(true);
        return value;
    },
    withSequence: (...values: number[]) => values.at(-1),
    cancelAnimation: jest.fn(),
}));
jest.mock('react-native-worklets', () => ({
    scheduleOnRN: (fn: (...args: unknown[]) => void, ...args: unknown[]) =>
        fn(...args),
}));
let renderer: ReactTestRenderer;
afterEach(() => {
    act(() => renderer?.unmount());
    mockStyles.length = 0;
});

it('回程进度将外露金属盘收回闭盒，常驻盒体和盘面各一份', () => {
    const progress = { value: 1 } as SharedValue<number>;
    act(() => {
        renderer = create(
            <DiscPlaybackStage
                mode="metallic"
                title="Music"
                trackKey="a"
                opened
                heroProgress={progress}
            />,
        );
    });
    expect(mockStyles[0]!().opacity).toBe(0);
    expect(mockStyles[1]!().opacity).toBe(1);
    progress.value = 0;
    expect(mockStyles[0]!().opacity).toBe(1);
    expect(mockStyles[1]!().opacity).toBe(0);
    expect(renderer.root.findAllByType(DiscCaseOpener)).toHaveLength(1);
    expect(renderer.root.findAllByType(DiscMetallicLabel)).toHaveLength(1);
    expect(renderer.root.findByType(DiscCaseOpener).props.heroProgress).toBe(
        progress,
    );
});

it('印画翻转在转到侧面后替换材质，回盒时恢复金属标签', () => {
    const stage = (mode: 'disc' | 'metallic' | 'printed') => (
        <DiscPlaybackStage
            mode={mode}
            title="Music"
            trackKey="a"
            opened={false}
        />
    );
    act(() => {
        renderer = create(stage('metallic'));
    });
    expect(renderer.root.findByType(DiscMetallicLabel).props.printed).toBe(
        false,
    );
    act(() => renderer.update(stage('printed')));
    expect(renderer.root.findByType(DiscMetallicLabel).props.printed).toBe(
        true,
    );
    act(() => renderer.update(stage('disc')));
    expect(renderer.root.findByType(DiscMetallicLabel).props.printed).toBe(
        false,
    );
});
