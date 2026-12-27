// La matière : un mur ou un fond de boîte, éclairés par une seule lampe (docs/adr/0024-la-lumiere.md).
// Un nuanceur WebGL2, sans bibliothèque. Un seul contexte pour toute l'app : il peint, chaque surface en
// garde une copie dans son propre canvas. Rien ne tourne au repos, une image n'est refaite que si la lampe,
// la figure ou la taille changent.

export type Surface = {
    width: number; height: number;
    /** Centre et rayon de la minuterie, en pixels CSS. Rayon nul : pas de figure. */
    cx: number; cy: number; radius: number;
    /** wall : index en relief sur un mur ; back : fond de boîte usiné, index gravés. */
    form: 'wall' | 'back';
    /** Soixante longueurs, en part du rayon. */
    ticks: ArrayLike<number>;
    /** Teinte de la matière. */
    tint: string;
    /** Vers la lampe, dans le plan (x à droite, y en bas), et sa hauteur (tangente de l'angle). */
    light: [number, number]; raise: number;
    /** 0 éteinte, 1 allumée ; chaleur de 0 (midi) à 1 (rasante, le soir). */
    power: number; warmth: number;
    /** Part de la fenêtre projetée sur le mur, et le point qu'elle éclaire. */
    pane: number; wx: number; wy: number;
    /** Là où on lit, la fenêtre s'efface : axe dans la surface, puis début et fin du passage, en part de sa taille. */
    quiet?: [number, number, number, number];
    /** Côté d'un carreau de tapisserie, en pixels ; 0 pour un mur enduit. */
    tile: number;
    /** Matière lumineuse dans les index : couleur et intensité. */
    glow: string; glowing: number;
    /** Index posés, de 0 à 60 ; index que la seconde en cours éclaire, ou -1. */
    drawn: number; second: number;
    /** 0 entière, 1 rompue : la moitié basse ne répond plus. */
    broken: number;
    grain: number;
};

const VERTEX = `#version 300 es
in vec2 a; void main() { gl_Position = vec4(a, 0., 1.); }`;

const FRAGMENT = `#version 300 es
precision highp float;
out vec4 o;
uniform vec2 uRes, uC, uL, uW;
uniform float uPx, uTile, uR, uT[60], uE, uPow, uWarm, uForm, uPane, uGlowing, uDraw, uSec, uBreak, uGrain;
uniform vec3 uBase, uGlow;
uniform vec4 uQuiet;
const float PI = 3.14159265;

float hash(vec2 p) { vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
float noise(vec2 p) {
    vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f);
    return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y);
}
mat2 turn(float a) { float c = cos(a), s = sin(a); return mat2(c, -s, s, c); }

// Distance au trait situé n positions plus loin que le plus proche (négative dedans), et combien il est posé.
vec3 tickAt(vec2 p, float shift) {
    float r = length(p), turns = atan(p.x, -p.y) / (2. * PI) * 60.;
    float n = floor(turns + .5) + shift, i = mod(n, 60.);
    float da = (turns - n) / 60. * 2. * PI;
    float len = uT[int(i)] * uR, top = uR * .985;
    vec2 q = vec2(r * sin(da), r * cos(da) - (top - len * .5));
    float half_ = max(uR * (uForm < .5 ? .0125 : .0078), .9);
    vec2 d = abs(q) - vec2(half_, len * .5);
    return vec3(length(max(d, 0.)) + min(max(d.x, d.y), 0.), clamp(uDraw - i, 0., 1.), i);
}
// Signature rompue : le métal se fend de 9 h à 3 h, et la moitié basse glisse. Elle ne répond plus à l'autre.
float crack(vec2 p) { return p.y - uR * (.34 - .10 * p.x / uR + .035 * sin(p.x / uR * 5.) + .05 * (noise(vec2(p.x / uR * 7., 3.)) - .5) + .022 * (noise(vec2(p.x / uR * 26., 9.)) - .5)); }
vec2 split(vec2 p) { return uBreak > 0. && crack(p) > 0. ? turn(.105 * uBreak) * (p - vec2(.03, .035) * uR * uBreak) : p; }

float relief(vec2 p, float H, float bevel) {
    vec3 k = tickAt(p, 0.);
    float aa = .6 / uPx;
    return H * k.y * smoothstep(-aa, bevel + aa, -k.x);
}

// La tapisserie d'un cadran, agrandie en mur : des pyramides tronquées, séparées par des gorges.
float tapestry(vec2 p) {
    vec2 f = abs(fract((p - uC) / uTile) - .5) * 2.;
    float m = max(f.x, f.y);
    float side = 1. - smoothstep(.70, .93, m);
    float fine = (cos((p.x - uC.x + p.y - uC.y) / uTile * PI * 12.) * .5 + .5) * step(m, .70) * .035;
    return uTile * .115 * (side - fine);
}

// La fenêtre de l'atelier, projetée en biais : deux colonnes de trois carreaux, plus floue à mesure qu'elle s'éloigne.
float window_(vec2 p) {
    vec2 u = p / max(uRes.y, 520.);
    vec2 axis = normalize(uL), side = vec2(-axis.y, axis.x);
    vec2 q = vec2(dot(u, side), dot(u, axis));
    q.x += q.y * .34;
    float soft = mix(.13, .022, smoothstep(-.7, .75, q.y));
    float m = 0.;
    for (int c = 0; c < 2; c++) for (int l = 0; l < 3; l++) {
        vec2 at = vec2(float(c) * .40 - .20, float(l) * .52 - .50);
        vec2 d = abs(q - at) - vec2(.165, .22);
        m += (1. - smoothstep(-soft, soft, d.x)) * (1. - smoothstep(-soft, soft, d.y));
    }
    return min(m, 1.);
}

void main() {
    vec2 px = vec2(gl_FragCoord.x, uRes.y * uPx - gl_FragCoord.y) / uPx;
    vec2 whole = px - uC, p = split(whole);
    float r = length(p), rift = uBreak > 0. ? crack(whole) : 1e4;
    float tall = uE;
    vec3 L = normalize(vec3(uL, tall));
    vec3 key = mix(vec3(1., .985, .955), vec3(1., .80, .56), uWarm);
    vec3 amb = mix(vec3(.40, .45, .53), vec3(.34, .36, .46), uWarm);

    // La lampe est d'un côté : la surface s'assombrit en s'en éloignant.
    float along = dot(px - uRes * .5, uL) / (.5 * length(uRes));
    float fall = mix(.30, 1.18, smoothstep(-1.05, .95, along));

    vec3 col; float lit = 1.; float spec = 0.; vec3 base = uBase;
    float inRing = uR > 0. ? step(uR * .72, r) * step(r, uR * 1.35) : 0.;

    if (uForm < .5) {
        float pane = mix(.8, .16 + 1.12 * window_(px - uW) * smoothstep(uQuiet.z, uQuiet.w, dot(px / uRes, uQuiet.xy)), uPane);
        // Enduit : une ondulation lente, puis un grain fin.
        float coat = (noise(px * .013) - .5) * .05 + (noise(px * .11) - .5) * .022 + (noise(px * .55) - .5) * .02;
        if (uTile > 0.) {
            // Plus présente autour de la montre, effacée là où on lit.
            float here = 1. - smoothstep(.55, 1.5, length((px - uW) / max(uRes.y, 520.)));
            vec2 e = vec2(.6, 0.);
            vec2 g = vec2(tapestry(px + e.xy) - tapestry(px - e.xy), tapestry(px + e.yx) - tapestry(px - e.yx)) / 1.2;
            vec3 N = normalize(vec3(-g * .55 * here, 1.));
            lit *= clamp(dot(N, L) / L.z, 0., 2.2);
            spec += pow(max(dot(N, normalize(L + vec3(0, 0, 1))), 0.), 40.) * smoothstep(.05, .3, length(g)) * here * .4;
        }
        if (inRing > 0.) {
            float H = uR * .025, bev = max(uR * .0062, 1.);
            float h = relief(p, H, bev);
            vec2 e = vec2(.6, 0.);
            vec2 g = vec2(relief(p + e.xy, H, bev) - relief(p - e.xy, H, bev), relief(p + e.yx, H, bev) - relief(p - e.yx, H, bev)) / 1.2;
            float topped = smoothstep(.55, .95, h / H);
            vec3 N = normalize(vec3(-g, 1.5));
            float ndl = clamp(dot(N, L) / L.z, 0., 2.6);
            lit = mix(lit, 1., smoothstep(0., .5, h / H));
            lit *= ndl;
            spec += pow(max(dot(N, normalize(L + vec3(0, 0, 1))), 0.), 22.) * smoothstep(.1, .5, length(g)) * 1.6;
            // Dessus de l'index : poli, donc plus clair que le mur.
            base = mix(base, base * 1.28 + .012, topped);
            // Ombre portée : on remonte vers la lampe et on cherche ce qui dépasse.
            float reach = H / tall, sh = 1., jit = hash(gl_FragCoord.xy);
            for (int i = 0; i < 14; i++) {
                float t = reach * (float(i) + .25 + .75 * jit) / 14.;
                float over = relief(p + uL * t, H, bev) - (h + t * tall);
                sh = min(sh, 1. - smoothstep(-.2, .8 + t * .06, over));
            }
            lit *= mix(.26, 1., sh);
        }
        float light = pane * lit * fall * uPow;
        col = base * (1. + coat) * (amb * .52 * mix(.8, 1.1, fall) * mix(.12, 1., uPow) + key * light * 1.18);
        col += key * spec * .12 * light;
    } else {
        float R = uR * 1.055;
        vec2 dir = p / max(r, .001), across = vec2(-dir.y, dir.x);
        float ang = atan(p.y, p.x), bow = abs(dot(dir, uL)), fan = abs(dot(across, uL));
        {
            float sheen, tone, cutAll = 0.; vec2 lean = vec2(0.);
            float edge = smoothstep(R - uR * .032, R - uR * .026, r);
            if (r > uR * .816) {
                // Satiné circulaire : le reflet s'ouvre en deux éventails, dans l'axe de la lampe.
                float grainy = noise(vec2(r * 2.2, ang * 2.5)) * .6 + noise(vec2(r * 5.3, ang * 1.3)) * .4;
                sheen = pow(bow, 3.2) * 1.45 + pow(bow, 18.) * .8; tone = .76 + (grainy - .5) * .30;
            } else if (r > uR * .628) {
                // Microbillé : mat, à peine plus sombre.
                sheen = .20 + .25 * dot(dir, uL) * .5; tone = .60 + (noise(px * 1.3) - .5) * .10;
            } else {
                // Soleillé : les traits partent du centre, le reflet est en croix avec le précédent.
                float rays = noise(vec2(ang * 95., 1.)) * .55 + noise(vec2(ang * 260., 4.)) * .45;
                sheen = pow(fan, 4.5) * 1.05 + pow(fan, 26.) * .5; tone = .68 + (rays - .5) * .24;
            }
            // Deux gorges polies, tournées dans la matière.
            for (int i = 0; i < 2; i++) {
                float at = uR * (i == 0 ? .816 : .628), d = r - at, w = max(uR * .0065, 1.1);
                float g = exp(-d * d / (w * w));
                lean += dir * (-d / w) * g * 1.5; tone *= 1. - .30 * g;
            }
            // Chanfrein poli.
            lean += dir * edge * 1.35; tone = mix(tone, .95, edge); sheen = mix(sheen, 0., edge);
            float cut = 0.;
            if (inRing > 0. && r < uR) {
                float H = uR * .016, bev = max(uR * .0055, 1.);
                vec2 e = vec2(.75, 0.);
                vec2 g = vec2(relief(p + e.xy, H, bev) - relief(p - e.xy, H, bev), relief(p + e.yx, H, bev) - relief(p - e.yx, H, bev)) / 1.5;
                vec3 k = tickAt(p, 0.); cut = k.y * (1. - smoothstep(-.7 / uPx, .7 / uPx, k.x));
                lean += g * 1.1; tone *= mix(1., .30, cut); sheen *= 1. - cut; cutAll = (1. - smoothstep(0., 3. / uPx + bev, k.x)) * k.y * .85;
            }
            vec3 N = normalize(vec3(lean, 1.));
            float ndl = max(dot(N, L), 0.) / L.z;
            float polish = pow(max(dot(N, normalize(L + vec3(0, 0, 1))), 0.), 30.) * smoothstep(.15, .7, length(lean)) * (1. - cutAll);
            float light = fall * uPow;
            col = base * tone * (amb * .62 * mix(.15, 1., uPow) + key * light * (.62 * clamp(ndl, 0., 2.4) + .95 * sheen));
            col += key * light * (polish * .85 + sheen * .035);
            // La lampe se devine sur le poli, à l'opposé aussi, plus faible.
            col += key * light * edge * pow(max(-dot(dir, uL), 0.), 6.) * .10;
        }
    }

    if (inRing > 0. && uGlowing > 0.) {
        float lively = rift > 0. && rift < 1e3 ? 1. - .86 * uBreak : 1.;
        for (int j = -2; j <= 2; j++) {
            vec3 k = tickAt(p, float(j));
            float beat = uSec < 0. ? 0. : exp(-mod(uSec - k.z + 60., 60.) * .55);
            float fill = (1. - smoothstep(-.7 / uPx, .7 / uPx, k.x)) * k.y, halo = exp(-max(k.x, 0.) / (uR * .020)) * k.y;
            col = mix(col, uGlow * (.74 + .9 * beat), fill * uGlowing * lively * .95);
            col += uGlow * halo * uGlowing * lively * (.020 + .22 * beat) * (1. - fill);
        }
    }

    if (uBreak > 0.) {
        float w = uR * .011 * uBreak;
        col *= mix(1., smoothstep(-w * .2, w * 1.4, abs(rift - w)), .94);
        col += key * uPow * uBase * 1.6 * exp(-pow((rift + w * .8) / (w * .5), 2.)) * step(r, uR * 1.03);
    }

    // Vignette légère, puis grain à la taille du pixel : il casse les paliers des dégradés sombres.
    vec2 v = px / uRes - .5; col *= 1. - dot(v, v) * .22;
    vec3 s = pow(max(col, 0.), vec3(1. / 2.2));
    vec2 cell = gl_FragCoord.xy;
    float n = hash(cell) + hash(cell + 71.7) - 1.;
    s += n * uGrain * mix(.55, 1., sqrt(max(s.g, 0.)));
    o = vec4(s, 1.);
}`;

type Gl = { gl: WebGL2RenderingContext; canvas: HTMLCanvasElement; program: WebGLProgram; at: Record<string, WebGLUniformLocation | null> | null; done: number | null };
let shared: Gl | null | undefined;

function open(): Gl | null {
    if (shared !== undefined) return shared;
    shared = null;
    if (typeof document === 'undefined') return null;
    const canvas = document.createElement('canvas');
    const gl = canvas.getContext('webgl2', { alpha: false, antialias: false, depth: false, stencil: false, preserveDrawingBuffer: false });
    if (!gl) return null;
    const compile = (type: number, source: string) => {
        const shader = gl.createShader(type)!;
        gl.shaderSource(shader, source);
        gl.compileShader(shader);
        return shader;
    };
    const program = gl.createProgram()!;
    gl.attachShader(program, compile(gl.VERTEX_SHADER, VERTEX));
    gl.attachShader(program, compile(gl.FRAGMENT_SHADER, FRAGMENT));
    gl.linkProgram(program);
    // Compiler peut prendre une seconde sur certaines machines : on ne bloque pas la page, on attend à côté.
    const parallel = gl.getExtension('KHR_parallel_shader_compile') as { COMPLETION_STATUS_KHR: number } | null;
    // Contexte perdu (veille, mémoire) : la dernière image reste dans chaque surface, on rouvrira à la prochaine.
    canvas.addEventListener('webglcontextlost', () => { shared = undefined; });
    shared = { gl, canvas, program, at: null, done: parallel?.COMPLETION_STATUS_KHR ?? null };
    return shared;
}

const UNIFORMS = ['uRes', 'uC', 'uL', 'uW', 'uTile', 'uPx', 'uR', 'uT', 'uE', 'uPow', 'uWarm', 'uForm', 'uPane', 'uGlowing', 'uDraw', 'uSec', 'uBreak', 'uGrain', 'uBase', 'uGlow', 'uQuiet'];

/** Vrai quand le nuanceur est prêt ; faux tant qu'il se compile. */
function ready(ctx: Gl): boolean {
    const { gl, program } = ctx;
    if (ctx.at) return true;
    if (ctx.done !== null && !gl.getProgramParameter(program, ctx.done)) return false;
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) { shared = null; return false; }
    gl.useProgram(program);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    const a = gl.getAttribLocation(program, 'a');
    gl.enableVertexAttribArray(a);
    gl.vertexAttribPointer(a, 2, gl.FLOAT, false, 0, 0);
    ctx.at = Object.fromEntries(UNIFORMS.map((name) => [name, gl.getUniformLocation(program, name)]));
    return true;
}

export const matterAvailable = () => open() !== null;

let software: boolean | undefined;
/** Rendu par le processeur (pas de carte graphique) : on peint une fois, sans animer. */
export function matterSlow(): boolean {
    if (software !== undefined) return software;
    const gl = open()?.gl;
    if (!gl) return (software = true);
    const info = gl.getExtension('WEBGL_debug_renderer_info');
    const name = String(gl.getParameter(info ? info.UNMASKED_RENDERER_WEBGL : gl.RENDERER));
    return (software = /swiftshader|llvmpipe|softpipe|basic render/i.test(name));
}

const linear = (hex: string) => [1, 3, 5].map((i) => (parseInt(hex.slice(i, i + 2), 16) / 255) ** 2.2);

/** Peint une surface dans `target`, à `scale` pixels par pixel CSS. Faux si le nuanceur n'est pas encore prêt : rappeler à l'image suivante. */
export function paint(target: HTMLCanvasElement, s: Surface, scale: number): boolean {
    const ctx = open();
    if (!ctx) return true;
    if (!ready(ctx)) return shared === null;
    const w = Math.max(1, Math.round(s.width * scale)), h = Math.max(1, Math.round(s.height * scale));
    const to = target.getContext('2d', { alpha: false });
    if (!to) return true;
    const { gl, canvas } = ctx, at = ctx.at!;
    if (canvas.width < w || canvas.height < h) {
        canvas.width = Math.max(canvas.width, w);
        canvas.height = Math.max(canvas.height, h);
    }
    gl.viewport(0, 0, w, h);
    gl.uniform2f(at.uRes, w / scale, h / scale);
    gl.uniform1f(at.uPx, scale);
    gl.uniform2f(at.uC, s.cx, s.cy);
    gl.uniform2f(at.uW, s.wx, s.wy);
    gl.uniform1f(at.uTile, s.tile);
    gl.uniform1f(at.uR, s.radius);
    gl.uniform1fv(at.uT, Float32Array.from(s.ticks));
    const n = Math.hypot(...s.light) || 1;
    gl.uniform2f(at.uL, s.light[0] / n, s.light[1] / n);
    gl.uniform1f(at.uE, s.raise);
    gl.uniform1f(at.uPow, s.power);
    gl.uniform1f(at.uWarm, s.warmth);
    gl.uniform1f(at.uForm, s.form === 'back' ? 1 : 0);
    gl.uniform1f(at.uPane, s.pane);
    gl.uniform1f(at.uGlowing, s.glowing);
    gl.uniform1f(at.uDraw, s.drawn);
    gl.uniform1f(at.uSec, s.second);
    gl.uniform1f(at.uBreak, s.broken);
    gl.uniform1f(at.uGrain, s.grain);
    gl.uniform4fv(at.uQuiet, s.quiet ?? [1, 0, -2, -1]);
    gl.uniform3fv(at.uBase, linear(s.tint));
    gl.uniform3fv(at.uGlow, linear(s.glow));
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    if (target.width !== w || target.height !== h) { target.width = w; target.height = h; }
    to.drawImage(canvas, 0, canvas.height - h, w, h, 0, 0, w, h);
    return true;
}
