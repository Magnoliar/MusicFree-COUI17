import { discAnnulus, discLabelIdentity } from './discLabelGeometry';

it('同一曲目保持电镀色与编号，曲目间可派生四种金属色', () => {
    expect(discLabelIdentity('曲目/1')).toEqual(discLabelIdentity('曲目/1'));
    const labels = Array.from({ length: 32 }, (_, i) =>
        discLabelIdentity(String(i)),
    );
    expect(new Set(labels.map(label => label.finish)).size).toBe(4);
    expect(new Set(labels.map(label => label.serial)).size).toBe(32);
    expect(labels.every(label => /^[A-F0-9]{8}$/.test(label.serial))).toBe(
        true,
    );
    expect(discLabelIdentity('曲目/1').bars).not.toBe(
        discLabelIdentity('曲目/2').bars,
    );
});

it('金属外圈和透明内环共用盘心，中心孔保留为反向路径', () => {
    expect(discAnnulus(50, 6)).toContain('M50 0a50 50 0 1 1');
    expect(discAnnulus(50, 6)).toContain('M50 44a6 6 0 1 0');
});
