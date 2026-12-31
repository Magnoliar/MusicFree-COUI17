import {
    useNavigation,
    usePreventRemove,
    type NavigationAction,
} from '@react-navigation/native';
import {
    createContext,
    useContext,
    useEffect,
    useRef,
    useState,
    useLayoutEffect,
    useMemo,
    type ReactNode,
} from 'react';
import {
    StyleSheet,
    useWindowDimensions,
    View,
    type ViewInstance,
} from 'react-native';
import { GestureDetector, usePanGesture } from 'react-native-gesture-handler';
import Animated, {
    cancelAnimation,
    useAnimatedStyle,
    useSharedValue,
    withSpring,
    type SharedValue,
} from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';

import {
    takeDiscHeroOrigin,
    type DiscHeroOrigin,
} from '@/infra/discHeroOrigin';
import { triggerHaptic } from '@/infra/haptics';

const spring = { damping: 28, stiffness: 230, mass: 0.9 };
interface HeroSurface {
    children: ReactNode;
    x: number;
    y: number;
    width: number;
    height: number;
    pagerPosition?: SharedValue<number>;
}
const HeroContext = createContext<{
    progress: SharedValue<number>;
    origin: DiscHeroOrigin | null;
    interruptExit: () => void;
    setSurface: React.Dispatch<React.SetStateAction<HeroSurface | null>>;
} | null>(null);

function DiscHeroTransition({ children }: { children: ReactNode }) {
    const [origin] = useState(takeDiscHeroOrigin);
    const progress = useSharedValue(origin ? 0 : 1);
    const navigation = useNavigation();
    const [exitAction, setExitAction] = useState<NavigationAction | null>(null);
    const exiting = useRef(false);
    const [surface, setSurface] = useState<HeroSurface | null>(null);
    const rootRef = useRef<ViewInstance>(null);
    const root = useSharedValue({ x: 0, y: 0 });
    const context = useMemo(
        () => ({
            progress,
            origin,
            setSurface,
            interruptExit: () => {
                exiting.current = false;
            },
        }),
        [progress, origin],
    );
    useEffect(() => {
        // 坐标未到前保持首帧，HeroSurface 测量后启动。
        if (!origin) progress.value = withSpring(1, spring);
    }, [origin, progress]);
    usePreventRemove(!exitAction, ({ data }) => {
        if (exiting.current) return;
        exiting.current = true;
        triggerHaptic('click');
        progress.value = withSpring(0, spring, done => {
            if (done) scheduleOnRN(setExitAction, data.action);
        });
    });
    useEffect(() => {
        if (exitAction) navigation.dispatch(exitAction);
    }, [exitAction, navigation]);
    return (
        <HeroContext.Provider value={context}>
            <View
                ref={rootRef}
                collapsable={false}
                style={styles.root}
                onLayout={() =>
                    rootRef.current?.measureInWindow((x, y) => {
                        root.value = { x, y };
                    })
                }
            >
                {children}
                {surface ? (
                    <DiscHeroLayer surface={surface} root={root} />
                ) : null}
            </View>
        </HeroContext.Provider>
    );
}

function HeroFade({
    children,
    background = false,
    order = 0,
}: {
    children: ReactNode;
    background?: boolean;
    order?: number;
}) {
    const hero = useContext(HeroContext);
    const progress = hero?.progress;
    const style = useAnimatedStyle(() => {
        const p = Math.max(0, Math.min(1, progress?.value ?? 1));
        const opacity = Math.max(0, (p - order * 0.09) / (1 - order * 0.09));
        return {
            opacity,
            transform: [{ translateY: background ? 0 : (1 - p) * 18 }],
        };
    });
    return (
        <Animated.View style={[background && StyleSheet.absoluteFill, style]}>
            {children}
        </Animated.View>
    );
}

// 模型常驻全屏同一棵树，PagerView 只留测量槽，不裁切飞往迷你播条的回程。
function DiscHeroLayer({
    surface,
    root,
}: {
    surface: HeroSurface;
    root: SharedValue<{ x: number; y: number }>;
}) {
    const { width, height, children, pagerPosition, x, y } = surface;
    const hero = useContext(HeroContext);
    const progress = hero?.progress;
    const source = hero?.origin;
    const interruptExit = hero?.interruptExit;
    const navigation = useNavigation();
    const start = useSharedValue(1);
    const back = () => navigation.goBack();
    const pan = usePanGesture({
        activeOffsetY: 14,
        failOffsetX: [-18, 18],
        maxPointers: 1,
        onActivate: () => {
            'worklet';
            if (!progress) return;
            cancelAnimation(progress);
            if (interruptExit) scheduleOnRN(interruptExit);
            start.value = progress.value;
        },
        onUpdate: e => {
            'worklet';
            if (progress)
                progress.value = Math.max(
                    0,
                    Math.min(
                        1,
                        start.value -
                            Math.max(0, e.translationY) / (height * 1.4),
                    ),
                );
        },
        onDeactivate: e => {
            'worklet';
            if (!progress) return;
            if (
                !e.canceled &&
                (e.translationY > height * 0.27 || e.velocityY > 850)
            )
                scheduleOnRN(back);
            else progress.value = withSpring(1, spring);
        },
    });
    const style = useAnimatedStyle(() => {
        const p = Math.max(0, Math.min(1, progress?.value ?? 1));
        const arc = Math.sin(p * Math.PI);
        const page = Math.min(1, Math.max(0, pagerPosition?.value ?? 0));
        return {
            opacity: 1 - page,
            left: x - root.value.x,
            top: y - root.value.y,
            pointerEvents: page > 0.1 ? ('none' as const) : ('auto' as const),
            transform: [
                {
                    translateX: source
                        ? (source.x + source.width / 2 - x - width / 2) *
                          (1 - p)
                        : 0,
                },
                {
                    translateY: source
                        ? (source.y + source.height / 2 - y - height / 2) *
                          (1 - p)
                        : (1 - p) * height,
                },
                {
                    scale: source
                        ? 1 + (source.width / Math.max(1, width) - 1) * (1 - p)
                        : 0.65 + p * 0.35,
                },
                { scale: 1 - page * 0.25 },
                { perspective: width * 4 },
                { rotateX: `${(1 - p) * 55 - arc * 18}deg` },
                { rotateY: `${(1 - p) * -28 + arc * 16 - page * 65}deg` },
                { rotateZ: `${(1 - p) * -8 + arc * 5}deg` },
                { scale: 1 + arc * 0.045 },
            ],
        };
    });
    return (
        <GestureDetector gesture={pan}>
            <Animated.View style={[styles.layer, { width, height }, style]}>
                {children}
            </Animated.View>
        </GestureDetector>
    );
}

function DiscHeroSurface({
    children,
    width,
    height,
    pagerPosition,
}: {
    children: ReactNode;
    width: number;
    height: number;
    pagerPosition?: SharedValue<number>;
}) {
    const hero = useContext(HeroContext);
    const ref = useRef<ViewInstance>(null);
    const { width: viewportWidth } = useWindowDimensions();
    const measured = useRef(false);
    const measure = () =>
        ref.current?.measureInWindow((x, y, w, h) => {
            if (w <= 0 || h <= 0) return;
            hero?.setSurface({
                children,
                // PagerView 滚动改变屏幕坐标，Hero 的落点固定在封面页的原槽位。
                x: x + (pagerPosition?.value ?? 0) * viewportWidth,
                y,
                width: w,
                height: h,
                pagerPosition,
            });
            if (!measured.current) {
                measured.current = true;
                if (hero)
                    hero.progress.value = withSpring(1, spring, done => {
                        if (done) scheduleOnRN(triggerHaptic, 'snap');
                    });
            }
        });
    useLayoutEffect(measure, [
        children,
        width,
        height,
        pagerPosition,
        hero,
        viewportWidth,
    ]);
    return (
        <View
            ref={ref}
            collapsable={false}
            onLayout={measure}
            style={{ width, height }}
        />
    );
}

function useDiscHeroProgress() {
    return useContext(HeroContext)?.progress;
}

const styles = StyleSheet.create({
    root: { flex: 1 },
    layer: { position: 'absolute' },
});

export { DiscHeroTransition, DiscHeroSurface, HeroFade, useDiscHeroProgress };
