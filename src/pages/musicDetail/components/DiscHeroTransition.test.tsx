import { View } from 'react-native';
import { GestureDetector } from 'react-native-gesture-handler';
import { act, create, type ReactTestRenderer } from 'react-test-renderer';

import { setDiscHeroOrigin } from '@/infra/discHeroOrigin';

import { DiscHeroSurface, DiscHeroTransition } from './DiscHeroTransition';

const mockBack = jest.fn();
const mockDispatch = jest.fn();
let mockRemove: (event: { data: { action: { type: string } } }) => void;
const mockNavigation = { goBack: mockBack, dispatch: mockDispatch };
const mockAnimatedStyles: (() => { transform?: Record<string, unknown>[] })[] =
    [];
jest.mock('react-native', () => {
    const actual = jest.requireActual('react-native');
    const React = jest.requireActual('react');
    return {
        StyleSheet: actual.StyleSheet,
        TurboModuleRegistry: actual.TurboModuleRegistry,
        useWindowDimensions: () => ({ width: 400, height: 900 }),
        View: React.forwardRef(
            (
                props: { children?: React.ReactNode },
                ref: React.Ref<unknown>,
            ) => {
                React.useImperativeHandle(ref, () => ({
                    measureInWindow: (
                        callback: (...values: number[]) => void,
                    ) => callback(40, 200, 300, 264),
                }));
                return React.createElement('View', props, props.children);
            },
        ),
    };
});
jest.mock('@react-navigation/native', () => ({
    useNavigation: () => mockNavigation,
    usePreventRemove: (_enabled: boolean, callback: typeof mockRemove) => {
        mockRemove = callback;
    },
}));
jest.mock('react-native-gesture-handler', () => ({
    GestureDetector: 'Detector',
    usePanGesture: (config: unknown) => config,
}));
jest.mock('react-native-reanimated', () => ({
    __esModule: true,
    default: { View: jest.requireActual('react-native').View },
    useSharedValue: (value: unknown) =>
        jest.requireActual('react').useRef({ value }).current,
    useAnimatedStyle: (callback: () => unknown) => {
        mockAnimatedStyles.push(
            callback as (typeof mockAnimatedStyles)[number],
        );
        return callback();
    },
    cancelAnimation: jest.fn(),
    withSpring: (
        value: number,
        _config: unknown,
        done?: (finished: boolean) => void,
    ) => {
        done?.(true);
        return value;
    },
}));
jest.mock('react-native-worklets', () => ({
    scheduleOnRN: (
        callback: (...args: unknown[]) => void,
        ...args: unknown[]
    ) => callback(...args),
}));

let renderer: ReactTestRenderer;
afterEach(() => {
    act(() => renderer?.unmount());
    jest.clearAllMocks();
    mockAnimatedStyles.length = 0;
});

function render() {
    setDiscHeroOrigin({
        x: 20,
        y: 800,
        width: 36,
        height: 32,
        source: 'musicBar',
    });
    act(() => {
        renderer = create(
            <DiscHeroTransition>
                <DiscHeroSurface width={300} height={264}>
                    <View testID="model" />
                </DiscHeroSurface>
            </DiscHeroTransition>,
            {
                createNodeMock: () => ({
                    measureInWindow: (
                        callback: (...values: number[]) => void,
                    ) => callback(40, 200, 300, 264),
                }),
            },
        );
    });
    return renderer.root.findByType(GestureDetector).props.gesture;
}

it('只挂载一份模型，向下拖动未达阈值回正，越阈值或轻甩请求返回', () => {
    const gesture = render();
    expect(
        renderer.root
            .findAllByProps({ testID: 'model' })
            .filter(node => node.type === View),
    ).toHaveLength(1);
    expect(gesture.activeOffsetY).toBe(14);
    expect(gesture.failOffsetX).toEqual([-18, 18]);
    act(() => {
        gesture.onActivate();
        gesture.onUpdate({ translationY: 20 });
        gesture.onDeactivate({
            translationY: 20,
            velocityY: 0,
            canceled: false,
        });
    });
    expect(mockBack).not.toHaveBeenCalled();
    act(() =>
        gesture.onDeactivate({
            translationY: 100,
            velocityY: 0,
            canceled: false,
        }),
    );
    expect(mockBack).toHaveBeenCalledTimes(1);
    act(() =>
        gesture.onDeactivate({
            translationY: 20,
            velocityY: 900,
            canceled: false,
        }),
    );
    expect(mockBack).toHaveBeenCalledTimes(2);
});

it('硬件返回沿同一回程结束后派发原始导航动作', () => {
    render();
    act(() => mockRemove({ data: { action: { type: 'GO_BACK' } } }));
    expect(mockDispatch).toHaveBeenCalledWith({ type: 'GO_BACK' });
});

it('拖至回程终点时仰俯 55 度并按原始屏幕坐标等比归位，取消后回正', () => {
    const gesture = render();
    const pose = () =>
        mockAnimatedStyles
            .map(style => style())
            .find(style =>
                style.transform?.some(transform => 'rotateX' in transform),
            )!.transform!;
    act(() => {
        gesture.onActivate();
        gesture.onUpdate({ translationY: 264 * 1.4 });
    });
    expect(pose()).toEqual(
        expect.arrayContaining([
            { rotateX: '55deg' },
            { rotateZ: '-8deg' },
            { translateX: -152 },
            { translateY: 484 },
            { scale: 0.12 },
        ]),
    );
    act(() =>
        gesture.onDeactivate({
            translationY: 400,
            velocityY: 900,
            canceled: true,
        }),
    );
    expect(
        parseFloat(
            String(pose().find(transform => 'rotateX' in transform)!.rotateX),
        ),
    ).toBeCloseTo(0);
    expect(mockBack).not.toHaveBeenCalled();
});
