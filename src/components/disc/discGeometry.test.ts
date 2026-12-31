import {
    clampIndex,
    discLayout,
    discPose,
    discWaveform,
    snapDiscIndex,
} from './discGeometry';

describe('唱片空间几何', () => {
    it('盘面与托盘同心，书脊留在左侧', () => {
        const { width, height, diameter, spine, left, top } = discLayout(270);
        expect(width / height).toBeCloseTo(714 / 628);
        expect(spine / width).toBeCloseTo(78 / 714);
        expect(left).toBeGreaterThan(spine);
        expect(left + diameter / 2).toBeCloseTo((width + spine) / 2);
        expect(top + diameter / 2).toBeCloseTo(height / 2);
    });

    it('Wave 沿对角线展开，焦点前推并增强高光', () => {
        const center = discPose(0, 0);
        const next = discPose(1, 0);
        expect(center.x).toBe(0);
        expect(center.y).toBe(0);
        expect(next.y).toBeGreaterThan(0);
        expect(discPose(-1, 0).y).toBeCloseTo(-next.y);
        expect(center.roll).not.toBe(next.roll);
        expect(center.scale).toBeGreaterThan(next.scale);
        expect(center.highlight).toBeGreaterThan(next.highlight);
    });

    it('Shelf 正中露出书脊，两侧投影镜像对称', () => {
        expect(discPose(0, 1)).toMatchObject({
            pitch: 0,
            yaw: 90,
            x: 0,
            y: 0,
        });
        expect(discPose(0, 1).roll).toBeCloseTo(0);
        for (const d of [0.05, 0.5, 1, 2, 3]) {
            const a = discPose(-d, 1);
            const b = discPose(d, 1);
            expect(a.yaw + b.yaw).toBeCloseTo(180);
            expect(a.x).toBeCloseTo(-b.x);
            expect(a.scale).toBe(b.scale);
            expect(a.y).toBeCloseTo(0);
        }
    });

    it('跨态插值连续，经过中心时角度不跳变', () => {
        const wave = discPose(1, 0);
        const shelf = discPose(1, 1);
        const mid = discPose(1, 0.5);
        for (const key of Object.keys(mid) as (keyof typeof mid)[]) {
            expect(mid[key]).toBeCloseTo((wave[key] + shelf[key]) / 2);
        }
        expect(discPose(-0.0001, 0.5).yaw).toBeCloseTo(
            discPose(0.0001, 0.5).yaw,
            2,
        );
        expect(discPose(1, 1.1)).toEqual(shelf);
    });

    it('快速滑动按速度跨项，首尾和空集合均不越界', () => {
        expect(snapDiscIndex(3.1, 0, 8)).toBe(3);
        expect(snapDiscIndex(3.1, 10, 8)).toBe(5);
        expect(snapDiscIndex(3.1, -10, 8)).toBe(2);
        expect(snapDiscIndex(6, 30, 8)).toBe(7);
        expect(snapDiscIndex(1, -30, 8)).toBe(0);
        expect(clampIndex(2, 0)).toBe(0);
    });
});

it('同一曲目包络可重现，半高有界且随种子变化', () => {
    const samples = discWaveform('archive', 128, 7);
    expect(samples).toHaveLength(128);
    expect(samples).toEqual(discWaveform('archive', 128, 7));
    expect(samples).not.toEqual(discWaveform(42, 128, 7));
    expect(new Set(samples).size).toBeGreaterThan(3);
    expect(samples.every(n => Number.isInteger(n) && n >= 0 && n <= 7)).toBe(
        true,
    );
    expect(discWaveform('archive', 0, 7)).toEqual([]);
});
