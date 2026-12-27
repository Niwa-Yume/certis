import { useEffect, useState } from 'react';
import { Image, type ImageSourcePropType, Platform } from 'react-native';

export type Shape = {
    /** Largeur sur hauteur. */
    ratio: number;
    /** Centre du cadran, en part de l'image : la montre se place sur lui, pas sur le milieu du fichier. */
    x: number; y: number;
};

export function uriOf(source: ImageSourcePropType): string | null {
    if (typeof source === 'string') return source;
    if (source && typeof source === 'object' && 'uri' in source) return source.uri ?? null;
    return null;
}

const known = new Map<string, Shape>();

/**
 * Le centre d'une montre détourée : la rangée la plus large est celle de la couronne, à hauteur du cadran ;
 * l'axe est celui du bracelet, en haut et en bas. Lu sur une vignette de 96 px.
 */
function centreOf(img: HTMLImageElement, ratio: number): { x: number; y: number } {
    const h = 96, w = Math.max(8, Math.round(h * ratio));
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d', { willReadFrequently: true })!;
    ctx.drawImage(img, 0, 0, w, h);
    const { data } = ctx.getImageData(0, 0, w, h);
    const rows = Array.from({ length: h }, (_, y) => {
        let from = w, to = -1;
        for (let x = 0; x < w; x++) if (data[(y * w + x) * 4 + 3] > 128) { from = Math.min(from, x); to = x; }
        return { from, to, wide: to - from };
    });
    const max = Math.max(...rows.map((r) => r.wide));
    const widest = rows.map((r, y) => ({ ...r, y })).filter((r) => r.wide >= max * 0.985);
    const strap = rows.filter((r, y) => (y < h * 0.12 || y > h * 0.88) && r.wide > w * 0.08);
    const y = widest.reduce((sum, r) => sum + r.y, 0) / widest.length / h;
    const x = strap.length ? strap.reduce((sum, r) => sum + (r.from + r.to) / 2, 0) / strap.length / w : 0.5;
    return { x: Math.abs(x - 0.5) < 0.12 ? x : 0.5, y: y > 0.25 && y < 0.7 ? y : 0.46 };
}

/** Les proportions de la photo et, si elle est détourée, le centre de la montre. Null tant qu'on ne sait pas. */
export function useShape(source: ImageSourcePropType | null, cutout: boolean): Shape | null {
    const uri = source ? uriOf(source) : null;
    const [shape, setShape] = useState<Shape | null>(uri ? known.get(uri) ?? null : null);
    useEffect(() => {
        if (!uri) return setShape(null);
        const seen = known.get(uri);
        if (seen) return setShape(seen);
        let alive = true;
        const keep = (s: Shape) => { known.set(uri, s); if (alive) setShape(s); };
        const plain = () => Image.getSize(uri, (w, h) => keep({ ratio: w / h, x: 0.5, y: cutout ? 0.46 : 0.5 }), () => undefined);
        if (Platform.OS !== 'web' || !cutout) plain();
        else {
            const img = new window.Image();
            img.crossOrigin = 'anonymous';
            img.onload = () => {
                const ratio = img.naturalWidth / img.naturalHeight;
                try { keep({ ratio, ...centreOf(img, ratio) }); } catch { plain(); }
            };
            img.onerror = plain;
            img.src = uri;
        }
        return () => { alive = false; };
    }, [uri, cutout]);
    return shape;
}
