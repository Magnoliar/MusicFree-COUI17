import { LinearGradient } from 'expo-linear-gradient';
import { Text } from 'react-native';
import { GestureDetector } from 'react-native-gesture-handler';
import { act, create, type ReactTestRenderer } from 'react-test-renderer';

import { couiDarkColors, couiLightColors } from '@/theme/coui17/colors';
import { discMaterials } from '@/theme/coui17/discMaterials';
import { couiTypography } from '@/theme/coui17/typography';

import { DiscCaseOpener } from './DiscCaseOpener';
import { DiscDotWaveform } from './DiscDotWaveform';
import { DiscJewelCase } from './DiscJewelCase';
import { DiscMetallicLabel } from './DiscMetallicLabel';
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
    Defs: 'Defs',
    Stop: 'Stop',
    LinearGradient: 'SvgGradient',
    Text: 'SvgText',
    TextPath: 'TextPath',
}));
jest.mock('react-native-gesture-handler', () => ({
    GestureDetector: 'Detector',
    usePanGesture: (g: unknown) => g,
    useTapGesture: (g: unknown) => g,
    useExclusiveGestures: (pan: unknown, tap: unknown, discTap: unknown) => ({
        pan,
        tap,
        discTap,
    }),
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
    useFrameCallback: jest.fn(),
    FadeInDown: { duration: jest.fn() },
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
        expect([
            ...new Set(root.findAllByType(Text).map(n => n.props.children)),
        ]).toEqual(expect.arrayContaining(['Archive', '2007']));
        const gradients = root
            .findAllByType(LinearGradient)
            .map(n => n.props.colors);
        expect(gradients).toContainEqual(colors.jewelSpectrum);
        expect(gradients.flat()).toContain(
            dark ? discMaterials.spine.black : discMaterials.spine.ivory,
        );
        expect(gradients.flat()).toContain(colors.glassBorder);
    },
);

it('闭盒时不分发盘面点击，展开后可点', () => {
    const press = jest.fn();
    const record = { title: 'Archive', onDiscPress: press };
    const root = render(<DiscCaseOpener {...record} opened={false} />);
    const tap = () =>
        root.findByType(GestureDetector).props.gesture.discTap.onActivate();
    act(tap);
    expect(press).not.toHaveBeenCalled();
    act(() => tree.update(<DiscCaseOpener {...record} opened />));
    act(tap);
    expect(press).toHaveBeenCalledTimes(1);
});

it.each([false, true])(
    '金属盘仅标注真实曲目信息，无封面的印画态回退蚀刻排版，暗色 %s',
    dark => {
        mockDark = dark;
        const root = render(
            <DiscMetallicLabel
                diameter={300}
                title="真实曲名"
                artist="真实艺人"
                trackKey="music/42"
                format="FLAC"
                printed
            />,
        );
        expect(
            root.findAll(node => node.props.children === '真实曲名').length,
        ).toBeGreaterThan(0);
        expect(
            root.findAll(node => node.props.children === '真实艺人').length,
        ).toBeGreaterThan(0);
        expect(
            root.findAll(node => node.props.children === 'FLAC').length,
        ).toBeGreaterThan(0);
        expect(JSON.stringify(tree.toJSON())).not.toMatch(
            /copyright|reserved|compact disc|manufactured/i,
        );
        expect(JSON.stringify(tree.toJSON())).not.toContain(
            String.fromCharCode(183),
        );
    },
);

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

it('流媒体保留透明实体盒，边缘拖动可连续开合', () => {
    const root = render(
        <DiscCaseOpener
            title="Promo"
            opened={false}
            archiveState="streaming"
        />,
    );
    const { pan } = root.findByType(GestureDetector).props.gesture;
    act(() => pan.onActivate({ x: 370, translationX: 0 }));
    act(() => pan.onUpdate({ translationX: -152, translationY: 0 }));
    const opaqueShells = root.findAll(
        node => node.props.style && node.props.pointerEvents === 'none',
    );
    expect(opaqueShells.length).toBeGreaterThan(4);
    act(() => pan.onDeactivate());
});

it('中央慢拖用于倾斜，快速横甩才请求换碟', () => {
    const swipe = jest.fn();
    const root = render(
        <DiscCaseOpener title="Promo" opened={false} onDiscSwipe={swipe} />,
    );
    const { pan } = root.findByType(GestureDetector).props.gesture;
    act(() => pan.onActivate({ x: 190, translationX: 0 }));
    act(() =>
        pan.onDeactivate({
            velocityX: -400,
            translationX: -100,
            canceled: false,
        }),
    );
    expect(swipe).not.toHaveBeenCalled();
    act(() =>
        pan.onDeactivate({
            velocityX: -1100,
            translationX: -100,
            canceled: false,
        }),
    );
    expect(swipe).toHaveBeenCalledWith('next');
});
