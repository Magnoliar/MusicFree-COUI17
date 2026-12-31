import { caseFaces, faceMatrix, rotateVertex } from './discMesh';

it('加厚展示盒保持侧壁与前后面共边', () => {
    const faces = caseFaces(142, 125);
    expect(faces).toHaveLength(5);
    const right = faces.find(face => face.name === 'right')!;
    expect(right.width).toBeCloseTo(14.2);
    expect(right.center[0]).toBe(71);
    expect(right.center[2]).toBeCloseTo(-7.1);
    expect(faces.find(face => face.name === 'back')!.center[2]).toBeCloseTo(
        -14.2,
    );
});

it('侧转后正面消失而侧壁法线朝向镜头，翻背后背板朝前', () => {
    expect(rotateVertex([0, 0, 1], 90, 0)[2]).toBeCloseTo(0);
    expect(rotateVertex([-1, 0, 0], 90, 0)[2]).toBeCloseTo(1);
    expect(rotateVertex([0, 0, -1], 180, 0)[2]).toBeCloseTo(1);
});

it('前面与背面有不同的透视齐次坐标，任意姿态下投影有限', () => {
    const front = faceMatrix(142, 35, 20);
    const back = faceMatrix(142, 35, 20, [0, 0, -10.4]);
    expect(front[15]).not.toBe(back[15]);
    for (const yaw of [-180, -90, 0, 90, 180]) {
        for (const face of caseFaces(142, 125)) {
            expect(
                faceMatrix(142, yaw, 28, face.center, face.u, face.v).every(
                    Number.isFinite,
                ),
            ).toBe(true);
        }
    }
});
