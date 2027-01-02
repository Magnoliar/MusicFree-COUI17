/**
 * 金属激光蚀刻透明纹理离屏烘焙器（供 Anchor M 双击翻面懒生成）
 *
 * 工程约束：
 * - Skia 2.14 JsiSkParagraphBuilder 无 dispose() 方法（仅 SkParagraph 拥有 dispose），严禁调用 builder.dispose()
 * - Skia 2.14 SkPath 为不可变对象，须通过 Skia.PathBuilder.Make()...detach() 构建并在 finally 释放路径、段落、画笔与离屏画布
 */
import {
    Skia,
    TextAlign,
    type SkImage,
    type SkPaint,
    type SkParagraph,
    type SkPath,
} from '@shopify/react-native-skia';

/** 金属蚀刻纹理默认分辨率（px）：较旧版 1536 节省 75% 显存且在 86% 屏宽下锐利清晰 */
export const DEFAULT_ETCHED_SIZE = 768;

/** 金属激光蚀刻纹理元信息（全部来自真实曲目与路由，绝不伪造英文） */
export interface EtchedLabelMeta {
    mediaKey: string;
    title: string;
    artist: string;
    formatLabel: string;
    yearLabel?: string;
    catalogLabel: string;
}

/** 确定性伪随机生成器，供金属面装饰条形码使用 */
function seededRandom(seedInput: string): () => number {
    let state = 1315423911;
    for (let i = 0; i < seedInput.length; i++) {
        state = (state * 33 + seedInput.charCodeAt(i)) % 2147483647;
    }
    return () => {
        state = (state * 48271) % 2147483647;
        return state / 2147483647;
    };
}

/** 离屏烘焙金属激光蚀刻透明纹理（供 Anchor M 双击翻面使用） */
export function buildEtchedMetallicSkiaImage(
    meta: EtchedLabelMeta,
    size = DEFAULT_ETCHED_SIZE,
): SkImage | null {
    const surface = Skia.Surface.MakeOffscreen(size, size);
    if (!surface) {
        return null;
    }

    const paints: SkPaint[] = [];
    const paths: SkPath[] = [];
    const paragraphs: SkParagraph[] = [];

    const makePaint = (color: string, strokeWidth = 0): SkPaint => {
        const p = Skia.Paint();
        p.setColor(Skia.Color(color));
        p.setAntiAlias(true);
        if (strokeWidth > 0) {
            p.setStyle(1);
            p.setStrokeWidth(strokeWidth);
        }
        paints.push(p);
        return p;
    };

    const drawParagraph = (
        text: string,
        fontSize: number,
        bold: boolean,
        align: TextAlign,
        x: number,
        y: number,
        maxWidth: number,
        color = '#10202a',
    ) => {
        if (!text.trim()) {
            return;
        }
        const builder = Skia.ParagraphBuilder.Make({
            maxLines: 1,
            ellipsis: '…',
            textAlign: align,
        });
        builder.pushStyle({
            color: Skia.Color(color),
            fontSize,
            fontStyle: { weight: bold ? 700 : 500 },
        });
        builder.addText(text);
        builder.pop();
        const para = builder.build();
        para.layout(maxWidth);
        paragraphs.push(para);
        para.paint(surface.getCanvas(), x, y);
    };

    try {
        const canvas = surface.getCanvas();
        canvas.clear(Skia.Color('#00000000'));

        const cx = size / 2;
        const cy = size / 2;
        const unit = size / 768;

        // 同心精密光盘校准刻线（严格采用 Skia 2.14 PathBuilder.Make()...detach()）
        const ringPaint = makePaint('rgba(16, 32, 42, 0.58)', 1.6 * unit);
        const fineRingPaint = makePaint('rgba(16, 32, 42, 0.32)', 1.0 * unit);

        const outerRingBuilder = Skia.PathBuilder.Make();
        outerRingBuilder.addCircle(cx, cy, size * 0.448);
        outerRingBuilder.addCircle(cx, cy, size * 0.432);
        const outerRingPath = outerRingBuilder.detach();
        outerRingBuilder.dispose();
        paths.push(outerRingPath);
        canvas.drawPath(outerRingPath, fineRingPaint);

        const innerRingBuilder = Skia.PathBuilder.Make();
        innerRingBuilder.addCircle(cx, cy, size * 0.175);
        innerRingBuilder.addCircle(cx, cy, size * 0.158);
        const innerRingPath = innerRingBuilder.detach();
        innerRingBuilder.dispose();
        paths.push(innerRingPath);
        canvas.drawPath(innerRingPath, ringPaint);

        const titleFontSize = (meta.title.length > 14 ? 32 : 40) * unit;
        drawParagraph(
            meta.title,
            titleFontSize,
            true,
            TextAlign.Center,
            size * 0.16,
            size * 0.16,
            size * 0.68,
        );
        if (meta.artist) {
            drawParagraph(
                meta.artist,
                18 * unit,
                false,
                TextAlign.Center,
                size * 0.2,
                size * 0.245,
                size * 0.6,
                'rgba(16, 32, 42, 0.85)',
            );
        }

        const leftSpecs = [
            meta.catalogLabel,
            meta.formatLabel,
            'STEREO',
            '44.1 kHz',
        ];
        leftSpecs.forEach((line, idx) => {
            drawParagraph(
                line,
                13 * unit,
                idx === 0,
                TextAlign.Left,
                size * 0.11,
                size * 0.445 + idx * 18 * unit,
                size * 0.26,
            );
        });

        drawParagraph(
            'COMPACT',
            18 * unit,
            true,
            TextAlign.Right,
            size * 0.62,
            size * 0.455,
            size * 0.27,
        );
        drawParagraph(
            'DISC',
            28 * unit,
            true,
            TextAlign.Right,
            size * 0.62,
            size * 0.488,
            size * 0.27,
        );

        const hallmarkPaint = makePaint('#142630', 6 * unit);
        const hallmarkBuilder = Skia.PathBuilder.Make();
        hallmarkBuilder.addCircle(cx, size * 0.725, 22 * unit);
        const hallmarkPath = hallmarkBuilder.detach();
        hallmarkBuilder.dispose();
        paths.push(hallmarkPath);
        canvas.drawPath(hallmarkPath, hallmarkPaint);

        const barPaint = makePaint('#10202a');
        const rng = seededRandom(`${meta.mediaKey}|${meta.title}`);
        let bx = size * 0.39;
        const barEnd = size * 0.61;
        const barY = size * 0.805;
        const barH = 19 * unit;
        while (bx < barEnd) {
            const w = (1.5 + Math.floor(rng() * 3.5)) * unit;
            canvas.drawRect(Skia.XYWHRect(bx, barY, w, barH), barPaint);
            bx += w + (1.5 + Math.floor(rng() * 3)) * unit;
        }

        const footerParts = [
            meta.yearLabel,
            meta.formatLabel,
            meta.catalogLabel,
        ].filter(Boolean);
        drawParagraph(
            footerParts.join('  /  '),
            12 * unit,
            false,
            TextAlign.Center,
            size * 0.16,
            size * 0.848,
            size * 0.68,
        );

        surface.flush();
        return surface.makeImageSnapshot();
    } finally {
        paragraphs.forEach(p => {
            try {
                p.dispose();
            } catch {
                // 忽略已释放
            }
        });
        paths.forEach(p => {
            try {
                p.dispose();
            } catch {
                // 忽略已释放
            }
        });
        paints.forEach(p => {
            try {
                p.dispose();
            } catch {
                // 忽略已释放
            }
        });
        surface.dispose();
    }
}
