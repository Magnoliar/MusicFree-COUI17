/**
 * 48dp 点阵声波进度条回归测试：
 * - 拖动过程仅本地预览，松手才提交 player.seekTo()
 * - 乐观 seek 值超时兜底（防止不可 seek 源导致进度条冻住）
 * - 居中嵌入的音质 / 路线徽标可点击响应
 */
import { act, create, type ReactTestRenderer } from 'react-test-renderer';

import { Progress, PROGRESS_SCRUB_HIT_HEIGHT } from './Progress';

const mockProgress = { position: 10, duration: 200, buffered: 40 };
const mockSeekTo = jest.fn((_sec: number) => Promise.resolve());
let latestPanConfig: {
    onActivate?: (e: { x: number }) => void;
    onUpdate?: (e: { x: number }) => void;
    onDeactivate?: (e: { canceled: boolean }) => void;
} = {};
let latestTapConfig: {
    onActivate?: (e: { x: number }) => void;
} = {};

jest.mock('react-native-gesture-handler', () => ({
    GestureDetector: ({ children }: { children: unknown }) => children,
    usePanGesture: (cfg: typeof latestPanConfig) => {
        latestPanConfig = cfg;
        return cfg;
    },
    useTapGesture: (cfg: typeof latestTapConfig) => {
        latestTapConfig = cfg;
        return cfg;
    },
    useExclusiveGestures: (pan: unknown) => pan,
}));
jest.mock('react-native-reanimated', () => {
    const { useRef } = jest.requireActual('react');
    const { View } = jest.requireActual('react-native');
    return {
        __esModule: true,
        default: { View },
        useSharedValue: (v: unknown) => {
            const ref = useRef({ value: v });
            return ref.current;
        },
        useAnimatedStyle: (fn: () => unknown) => fn(),
        withSpring: (v: unknown) => v,
    };
});
jest.mock('react-native-worklets', () => ({
    scheduleOnRN: (fn: (...args: unknown[]) => void, ...args: unknown[]) =>
        fn(...args),
}));
jest.mock('@/components/ui/Text', () => ({ Text: 'Text' }));
jest.mock('@/core/player', () => ({
    player: { seekTo: (sec: number) => mockSeekTo(sec) },
    useProgress: () => mockProgress,
}));
jest.mock('@/design', () => ({
    radius: { full: 999 },
    space: { xs: 4, sm: 8 },
    useColors: () => ({
        coverBorder: '#222',
        coverAccent: '#fff',
        coverText: '#ffffff',
        coverTextSecondary: '#999999',
    }),
}));
jest.mock('@/i18n', () => ({ useT: () => (key: string) => key }));
jest.mock('@/infra/haptics', () => ({ triggerHaptic: jest.fn() }));

let renderer!: ReactTestRenderer;

function scrubber() {
    return renderer.root.findByProps({ testID: 'macro-progress-scrubber' });
}

function mountProgress(props?: {
    qualityBadgeLabel?: string;
    onQualityBadgePress?: () => void;
}) {
    act(() => {
        renderer = create(<Progress {...props} />);
    });
    // 注入 200dp 轨道宽度以便按比例换算 seek 秒数
    act(() => {
        scrubber().props.onLayout({
            nativeEvent: { layout: { width: 200, height: 48 } },
        });
    });
}

beforeEach(() => {
    jest.useFakeTimers();
    mockProgress.position = 10;
    mockProgress.duration = 200;
    mockProgress.buffered = 40;
    mockSeekTo.mockClear();
    latestPanConfig = {};
    latestTapConfig = {};
});

afterEach(() => {
    act(() => renderer.unmount());
    jest.useRealTimers();
});

it('热区默认高度为 48dp，拖动仅预览、松手才提交 seekTo', async () => {
    mountProgress();
    expect(scrubber().props.style).toEqual(
        expect.arrayContaining([
            expect.objectContaining({ height: PROGRESS_SCRUB_HIT_HEIGHT }),
        ]),
    );

    act(() => {
        latestPanConfig.onActivate?.({ x: 80 });
        latestPanConfig.onUpdate?.({ x: 120 });
    });
    expect(mockSeekTo).not.toHaveBeenCalled();
    expect(scrubber().props.accessibilityValue.now).toBe(120);

    await act(async () => {
        latestPanConfig.onDeactivate?.({ canceled: false });
    });
    expect(mockSeekTo).toHaveBeenCalledTimes(1);
    expect(mockSeekTo).toHaveBeenCalledWith(120);
});

it('single tap commits seek immediately', () => {
    mountProgress();
    act(() => {
        latestTapConfig.onActivate?.({ x: 80 });
    });
    expect(mockSeekTo).toHaveBeenCalledTimes(1);
    expect(mockSeekTo).toHaveBeenCalledWith(80);
});

it('position 追不上目标：超时后放弃乐观值、回到真实进度', async () => {
    mountProgress();
    await act(async () => {
        latestPanConfig.onActivate?.({ x: 120 });
        latestPanConfig.onDeactivate?.({ canceled: false });
    });
    expect(scrubber().props.accessibilityValue.now).toBe(120);
    act(() => jest.advanceTimersByTime(1199));
    expect(scrubber().props.accessibilityValue.now).toBe(120);
    act(() => jest.advanceTimersByTime(1));
    expect(scrubber().props.accessibilityValue.now).toBe(10);
});

it('连续 seek：以最后一次为准重新计时', async () => {
    mountProgress();
    await act(async () => {
        latestPanConfig.onActivate?.({ x: 120 });
        latestPanConfig.onDeactivate?.({ canceled: false });
    });
    act(() => jest.advanceTimersByTime(1000));
    await act(async () => {
        latestPanConfig.onActivate?.({ x: 150 });
        latestPanConfig.onDeactivate?.({ canceled: false });
    });
    act(() => jest.advanceTimersByTime(1000));
    expect(scrubber().props.accessibilityValue.now).toBe(150);
    act(() => jest.advanceTimersByTime(200));
    expect(scrubber().props.accessibilityValue.now).toBe(10);
});

it('duration 为 0 或手势取消时不提交 seekTo 且游标自动复位', async () => {
    mockProgress.duration = 0;
    mockProgress.position = 0;
    mountProgress();
    await act(async () => {
        latestPanConfig.onActivate?.({ x: 140 });
        latestPanConfig.onUpdate?.({ x: 160 });
        latestPanConfig.onDeactivate?.({ canceled: false });
    });
    expect(mockSeekTo).not.toHaveBeenCalled();
    expect(scrubber().props.accessibilityValue.now).toBe(0);

    // 正常时长下手势被取消也必须回退预览且不提交 seek
    act(() => renderer.unmount());
    mockProgress.duration = 200;
    mockProgress.position = 10;
    mountProgress();
    await act(async () => {
        latestPanConfig.onActivate?.({ x: 120 });
        latestPanConfig.onDeactivate?.({ canceled: true });
    });
    expect(mockSeekTo).not.toHaveBeenCalled();
    expect(scrubber().props.accessibilityValue.now).toBe(10);
});

it('居中音质微标渲染并响应点击', () => {
    const onPress = jest.fn();
    mountProgress({
        qualityBadgeLabel: 'FLAC | NAS',
        onQualityBadgePress: onPress,
    });
    const badge = renderer.root.findByProps({
        accessibilityLabel: '音质与路线 FLAC | NAS',
    });
    act(() => {
        badge.props.onPress();
    });
    expect(onPress).toHaveBeenCalledTimes(1);
});
