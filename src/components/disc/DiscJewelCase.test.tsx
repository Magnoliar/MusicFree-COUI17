import { LinearGradient } from 'expo-linear-gradient';
import { Text } from 'react-native';
import { GestureDetector } from 'react-native-gesture-handler';
import { act, create, type ReactTestRenderer } from 'react-test-renderer';

import { couiDarkColors, couiLightColors } from '@/theme/coui17/colors';
import { couiTypography } from '@/theme/coui17/typography';

import { DiscCaseOpener } from './DiscCaseOpener';
import { DiscDotWaveform } from './DiscDotWaveform';
import { DiscJewelCase } from './DiscJewelCase';
import { getDiscOptics } from './discOpticalShader';
import { DiscShowcaseStage } from './DiscShowcaseStage';

let mockDark = false;
const mockLoadSkia = jest.fn();
jest.mock('@shopify/react-native-skia', () => {
    mockLoadSkia();
    return { Skia: {} };
});
jest.mock('expo-linear-gradient', () => ({ LinearGradient: 'Gradient' }));
jest.mock('expo-image', () => ({ Image: 'ExpoImage' }));
jest.mock('react-native-svg', () => ({
    __esModule: true,
    default: 'Svg',
    Path: 'Path',
    Circle: 'Circle',
}));
jest.mock('react-native-gesture-handler', () => ({
    GestureDetector: 'Detector',
    usePanGesture: (g: unknown) => g,
    useTapGesture: (g: unknown) => g,
    useExclusiveGestures: (pan: unknown, tap: unknown) => ({ pan, tap }),
}));
jest.mock('react-native-worklets', () => ({
    scheduleOnRN: (fn: (...args: unknown[]) => void, ...args: unknown[]) =>
        fn(...args),
}));
jest.mock('react-native-reanimated', () => ({
    __esModule: true,
    default: { View: jest.requireActual('react-native').View },
    Easing: { bezier: jest.fn() },
    useSharedValue: (value: number) =>
        jest.requireActual('react').useRef({ value }).current,
    useAnimatedStyle: (fn: () => unknown) => fn(),
    useDerivedValue: (fn: () => unknown) => ({
        get value() {
            return fn();
        },
    }),
    useAnimatedReaction: jest.fn(),
    withSpring: (v: number) => v,
    withTiming: (v: number) => v,
    cancelAnimation: jest.fn(),
}));
function mockTheme() {
    return {
        isDark: mockDark,
        colors: mockDark ? couiDarkColors : couiLightColors,
        typography: couiTypography,
    };
}
jest.mock('@/theme/coui17/CouiProvider', () => ({ useCouiTheme: mockTheme }));

let tree: ReactTestRenderer;
function render(element: React.ReactElement) {
    act(() => {
        tree = create(element);
    });
    return tree.root;
}
afterEach(() => {
    act(() => tree?.unmount());
    mockDark = false;
});

it('compact 直接合成，不初始化 Skia', () => {
    const root = render(<DiscJewelCase title="A" variant="compact" />);
    expect(mockLoadSkia).not.toHaveBeenCalled();
    expect(root.findAllByType(LinearGradient).length).toBeGreaterThan(0);
});

it.each([false, true])(
    '无 RuntimeEffect 时保留盘面、书脊与主题材质，暗色 %s',
    dark => {
        mockDark = dark;
        const colors = dark ? couiDarkColors : couiLightColors;
        const root = render(
            <DiscJewelCase
                variant="showcase"
                title="Archive"
                subtitle="2007"
                artwork="cover.jpg"
            />,
        );
        expect(getDiscOptics()).toBeNull();
        expect(root.findAllByType(Text).map(n => n.props.children)).toEqual([
            'Archive',
            '2007',
        ]);
        const gradients = root
            .findAllByType(LinearGradient)
            .map(n => n.props.colors);
        expect(gradients).toContainEqual(colors.jewelSpectrum);
        expect(gradients.flat()).toContain(colors.archiveSpinePaper);
        expect(gradients.flat()).toContain(colors.glassBorder);
    },
);

it('闭盒时不分发盘面点击，展开后可点', () => {
    const press = jest.fn();
    const record = { title: 'Archive', onDiscPress: press };
    const root = render(<DiscCaseOpener {...record} opened={false} />);
    const buttons = () =>
        root.findAll(
            node =>
                node.props.accessibilityRole === 'button' && node.props.onPress,
        );
    expect(buttons()).toHaveLength(0);
    act(() => tree.update(<DiscCaseOpener {...record} opened />));
    buttons()[0]!.props.onPress();
    expect(press).toHaveBeenCalledTimes(1);
});

it.each(['wave', 'shelf'] as const)(
    '%s 中心点击返回注入的唱片，外围点击不选中',
    mode => {
        const items = Array.from({ length: 30 }, (_, id) => ({
            id,
            title: String(id),
        }));
        const select = jest.fn();
        const root = render(
            <DiscShowcaseStage
                mode={mode}
                items={items}
                width={320}
                initialIndex={12}
                onSelectItem={select}
            />,
        );
        const { tap } = root.findByType(GestureDetector).props.gesture;
        tap.onActivate({ x: 0, y: 0 });
        tap.onActivate({ x: 160, y: 160 });
        expect(select).toHaveBeenCalledTimes(1);
        expect(select).toHaveBeenCalledWith(items[12]);
    },
);

it('波形点按和拖动均按秒提交，超出右边界截断到结尾', () => {
    const events: (string | number)[] = [];
    const root = render(
        <DiscDotWaveform
            seed={12}
            duration={120}
            position={0}
            onSeekStart={() => events.push('start')}
            onSeekChange={v => events.push(v)}
            onSeekEnd={v => events.push('end', v)}
        />,
    );
    const detector = root.findByType(GestureDetector);
    act(() =>
        detector.props.children.props.onLayout({
            nativeEvent: { layout: { width: 300 } },
        }),
    );
    const { tap, pan } = detector.props.gesture;
    act(() => tap.onActivate({ x: 75 }));
    act(() => {
        pan.onActivate({ x: 150 });
        pan.onUpdate({ x: 320 });
        pan.onDeactivate({ canceled: false });
    });
    expect(events).toEqual([
        'start',
        30,
        'end',
        30,
        'start',
        60,
        120,
        'end',
        120,
    ]);
});
