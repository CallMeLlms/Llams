import {
  compileProgram,
  resolveCssColor,
  setupFullscreenTriangle,
  watchContext,
} from "@/lib/webgl";
import type { AsciiDogConfig } from "./config";
import { createDogSim, DOG_FLOATS, MAX_DOGS } from "./dog-sim";
import { uploadAtlas } from "./glyph-atlas";

export type AsciiDogRenderer = {
  render(timeSec: number): void;
  resize(): void;
  dispose(): void;
};

const VERT = `
attribute vec2 aPos;
void main() { gl_Position = vec4(aPos, 0.0, 1.0); }
`;

const PRECISION = `
#ifdef GL_FRAGMENT_PRECISION_HIGH
precision highp float;
#else
precision mediump float;
#endif
`;

const BAYER = `
float bayer2(vec2 a) { a = floor(a); return fract(a.x / 2.0 + a.y * a.y * 0.75); }
float bayer4(vec2 a) { return bayer2(0.5 * a) * 0.25 + bayer2(a); }
float bayer8(vec2 a) { return bayer4(0.5 * a) * 0.25 + bayer2(a); }
`;

// Pass 1 runs once per glyph cell (grid resolution). Everything is in cells, origin bottom-left, y up,
// the same space the simulation uses. Output: R = brightness, G = coverage, B = ground shadow.
const FRAG_GRID = `${PRECISION}
#define MAX_DOGS ${MAX_DOGS}
uniform vec4 uDogs[${MAX_DOGS * (DOG_FLOATS / 4)}];
uniform float uCount;
uniform float uLen;
uniform vec3 uLight;
uniform vec2 uShadow;
uniform float uEdge;

float sdSeg(vec2 p, vec2 a, vec2 b, float r) {
  vec2 pa = p - a;
  vec2 ba = b - a;
  float h = clamp(dot(pa, ba) / dot(ba, ba), 0.0, 1.0);
  return length(pa - ba * h) - r;
}
// capsule whose radius blends from r1 at a to r2 at b
float sdTaper(vec2 p, vec2 a, vec2 b, float r1, float r2) {
  vec2 pa = p - a;
  vec2 ba = b - a;
  float h = clamp(dot(pa, ba) / dot(ba, ba), 0.0, 1.0);
  return length(pa - ba * h) - mix(r1, r2, h);
}
float smin(float a, float b, float k) {
  float h = max(k - abs(a - b), 0.0) / k;
  return min(a, b) - h * h * k * 0.25;
}
float dome(float d, float w) {
  float s = clamp(-d / w, 0.0, 1.0);
  return sqrt(1.0 - (1.0 - s) * (1.0 - s));
}

float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float vnoise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x),
             mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x), f.y);
}

// Height (0..1) of the whole pack at p, the distance to the nearest silhouette in dmin,
// and a fur value offset (-/+ brightness) of the dog on top.
float scene(vec2 p, out float dmin, out float fur) {
  float h = 0.0;
  dmin = 1000.0;
  fur = 0.0;
  for (int i = 0; i < MAX_DOGS; i++) {
    if (float(i) >= uCount) break;
    vec4 a = uDogs[i * 4];
    vec4 b = uDogs[i * 4 + 1];
    vec4 c = uDogs[i * 4 + 2];
    vec4 e = uDogs[i * 4 + 3];
    vec2 j0 = a.xy;
    vec2 j1 = a.zw;
    vec2 j2 = b.xy;
    vec2 j3 = b.zw;
    vec2 j4 = c.xy;
    if (distance(p, 0.5 * (j1 + j2)) > 0.75 * uLen) continue;

    float L = uLen;
    float spd = e.x;
    float rest = e.y;
    float fat = 1.0 + 0.12 * rest;
    vec2 dir = vec2(cos(c.z), sin(c.z));
    vec2 nrm = vec2(-dir.y, dir.x);

    // Torso about 2:1 (wide chest, narrower hips, rounded rump), a thin neck that pinches in, a round
    // head clearly wider than the neck, and a short tapered snout. smin only blends parts of one dog.
    float body = sdTaper(p, j1, j2, 0.11 * L * fat, 0.09 * L * fat);
    body = smin(body, sdSeg(p, j0, j1, 0.065 * L), 0.03 * L);
    body = smin(body, length(p - j0) - 0.08 * L, 0.02 * L);
    body = smin(body, sdTaper(p, j0, j0 + dir * 0.085 * L, 0.05 * L, 0.025 * L), 0.02 * L);

    // floppy ears stick out on both sides of the head and flap with the gait
    float flap = sin(c.w * 2.0) * spd * 0.025 * L;
    vec2 eb = j0 - dir * 0.01 * L;
    vec2 e1b = eb + nrm * 0.07 * L;
    vec2 e2b = eb - nrm * 0.07 * L;
    float ears = min(
      sdSeg(p, e1b, e1b - dir * 0.05 * L + nrm * (0.075 * L + flap), 0.032 * L),
      sdSeg(p, e2b, e2b - dir * 0.05 * L - nrm * (0.075 * L - flap), 0.032 * L));

    // short legs with paw tips, splayed outward so they show beyond the body while swinging:
    // front pair from the shoulders, back pair from the hips, diagonal pairs in step (trot)
    vec2 dc = normalize(j0 - j1);
    vec2 dh = normalize(j1 - j2);
    vec2 nc = vec2(-dc.y, dc.x);
    vec2 nh = vec2(-dh.y, dh.x);
    float amp = (0.035 + 0.08 * spd) * L * (1.0 - rest);
    float sw = sin(c.w);
    float splay = 0.015 * L * abs(sw);
    float outF = mix(0.15 * L + splay, 0.12 * L, rest);
    float outB = mix(0.125 * L + splay, 0.105 * L, rest);
    float lr = 0.028 * L;
    float pr = 0.04 * L;
    vec2 sFL = j1 + nc * 0.085 * L;
    vec2 sFR = j1 - nc * 0.085 * L;
    vec2 sBL = j2 + nh * 0.07 * L;
    vec2 sBR = j2 - nh * 0.07 * L;
    vec2 fFL = j1 + nc * outF + dc * amp * sw;
    vec2 fFR = j1 - nc * outF - dc * amp * sw;
    vec2 fBL = j2 + nh * outB - dh * amp * sw;
    vec2 fBR = j2 - nh * outB + dh * amp * sw;
    float legs = min(
      min(min(sdSeg(p, sFL, fFL, lr), length(p - fFL) - pr), min(sdSeg(p, sFR, fFR, lr), length(p - fFR) - pr)),
      min(min(sdSeg(p, sBL, fBL, lr), length(p - fBL) - pr), min(sdSeg(p, sBR, fBR, lr), length(p - fBR) - pr)));

    float tail = sdTaper(p, j3, j4, 0.05 * L, 0.025 * L);

    dmin = min(dmin, min(min(body, ears), min(legs, tail)));
    float hb = dome(body, 0.08 * L);
    float dh2 = max(max(hb, 0.8 * dome(ears, 0.025 * L)), max(0.55 * dome(legs, 0.025 * L), 0.6 * dome(tail, 0.025 * L)));
    if (dh2 > h) {
      h = dh2;
      // low-frequency fur variation and a darker back stripe, in the dog's own frame
      vec2 ax = normalize(j0 - j2);
      vec2 lp = vec2(dot(p - j1, ax), dot(p - j1, vec2(-ax.y, ax.x)));
      float n = vnoise(lp / (0.18 * L) + float(i) * 7.3) * 2.0 - 1.0;
      float sl = lp.y / (0.04 * L);
      float stripe = exp(-sl * sl) * smoothstep(-0.32 * L, -0.2 * L, lp.x) * (1.0 - smoothstep(0.1 * L, 0.2 * L, lp.x));
      fur = (0.14 * n - 0.16 * stripe) * smoothstep(0.0, 0.35, hb);
    }
  }
  return h;
}

void main() {
  vec2 p = gl_FragCoord.xy;
  float d;
  float ds;
  float fur;
  float f1;
  float f2;
  float h0 = scene(p, d, fur);
  scene(p - uShadow, ds, f1); // the shadow is the pack's silhouette sampled at an offset
  float shadow = clamp(0.5 - ds / uEdge, 0.0, 1.0) * 0.9;
  if (d > uEdge) {
    gl_FragColor = vec4(0.0, 0.0, shadow, 1.0);
    return;
  }

  const float E = 0.4;
  float e1;
  float e2;
  float hx = scene(p + vec2(E, 0.0), e1, f1);
  float hy = scene(p + vec2(0.0, E), e2, f2);
  float hs = 0.1 * uLen;
  vec3 n = normalize(vec3(-hs * (hx - h0) / E, -hs * (hy - h0) / E, 1.0));
  float diff = max(dot(n, normalize(uLight)), 0.0);
  float r = 1.0 - n.z;
  float b = clamp(0.2 + 0.85 * diff + 0.25 * r * r + fur, 0.0, 1.0);
  float cov = uEdge > 0.0 ? clamp(0.5 - d / uEdge, 0.0, 1.0) : step(d, 0.0);
  gl_FragColor = vec4(b, cov, shadow, 1.0);
}
`;

// Pass 2 runs at full resolution: grid texel -> dither -> glyph from the atlas.
const FRAG_GLYPH = `${PRECISION}
uniform sampler2D uGlyphs;
uniform sampler2D uGrid;
uniform vec2 uGridSize;
uniform float uCell;
uniform float uRamp;
uniform vec3 uColor;
${BAYER}
void main() {
  vec2 frag = gl_FragCoord.xy;
  vec2 cell = floor(frag / uCell);
  vec2 inCell = fract(frag / uCell);
  vec3 g = texture2D(uGrid, (cell + 0.5) / uGridSize).rgb;

  float idx = 0.0;
  float ink = 1.0;
  if (g.g > bayer8(cell)) {
    idx = max(1.0, floor(g.r * (uRamp - 1.0) + 0.5)); // covered cells never fall back to a space
    ink = mix(0.35, 1.0, g.r);                         // tone stays continuous between glyph steps
  } else if (g.b * 0.9 > bayer8(cell + vec2(3.0, 5.0))) {
    idx = min(g.b > 0.5 ? 2.0 : 1.0, uRamp - 1.0);    // sparse lowest-density glyphs for the ground shadow
    ink = 0.3;
  }
  float a = texture2D(uGlyphs, vec2((idx + inCell.x) / uRamp, 1.0 - inCell.y)).a * ink;
  gl_FragColor = vec4(uColor * a, a);
}
`;

export function createAsciiDogRenderer(
  canvas: HTMLCanvasElement,
  config: AsciiDogConfig,
  atlas: HTMLCanvasElement,
): AsciiDogRenderer | null {
  const ctx = canvas.getContext("webgl", {
    alpha: true,
    premultipliedAlpha: true,
    antialias: false,
    depth: false,
    stencil: false,
  });
  if (!ctx) return null;
  const gl: WebGLRenderingContext = ctx;
  // uDogs alone takes 32 vec4s; bail out on GPUs that cannot hold it
  if (gl.getParameter(gl.MAX_FRAGMENT_UNIFORM_VECTORS) < 48) return null;

  const sim = createDogSim(config);
  const cell = atlas.height; // device px per glyph cell; the atlas tile matches it

  let gridProgram: WebGLProgram | null = null;
  let glyphProgram: WebGLProgram | null = null;
  let buffer: WebGLBuffer | null = null;
  let atlasTexture: WebGLTexture | null = null;
  let gridTexture: WebGLTexture | null = null;
  let framebuffer: WebGLFramebuffer | null = null;
  let uDogs: WebGLUniformLocation | null = null;
  let uCount: WebGLUniformLocation | null = null;
  let uLen: WebGLUniformLocation | null = null;
  let uGridSize: WebGLUniformLocation | null = null;
  let uColor: WebGLUniformLocation | null = null;
  let lost = false;
  let lastTime = NaN;
  let width = 1;
  let height = 1;
  let cols = 1;
  let rows = 1;
  const color = [0, 0, 0];

  const allocateGrid = () => {
    gl.activeTexture(gl.TEXTURE1);
    gl.bindTexture(gl.TEXTURE_2D, gridTexture);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, cols, rows, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
  };

  const applySizeUniforms = () => {
    gl.useProgram(gridProgram);
    gl.uniform1f(uCount, sim.count);
    gl.uniform1f(uLen, sim.length);
    gl.useProgram(glyphProgram);
    gl.uniform2f(uGridSize, cols, rows);
    gl.uniform3f(uColor, color[0], color[1], color[2]);
  };

  const init = () => {
    gridProgram = compileProgram(gl, VERT, FRAG_GRID);
    glyphProgram = compileProgram(gl, VERT, FRAG_GLYPH);
    if (!gridProgram || !glyphProgram) return false;

    buffer = setupFullscreenTriangle(gl, gridProgram);
    gl.clearColor(0, 0, 0, 0);

    gl.useProgram(gridProgram);
    uDogs = gl.getUniformLocation(gridProgram, "uDogs");
    uCount = gl.getUniformLocation(gridProgram, "uCount");
    uLen = gl.getUniformLocation(gridProgram, "uLen");
    gl.uniform3f(gl.getUniformLocation(gridProgram, "uLight"), ...config.lightDir);
    gl.uniform2f(gl.getUniformLocation(gridProgram, "uShadow"), ...config.shadowOffset);
    gl.uniform1f(gl.getUniformLocation(gridProgram, "uEdge"), config.edgeDither);

    gl.useProgram(glyphProgram);
    uGridSize = gl.getUniformLocation(glyphProgram, "uGridSize");
    uColor = gl.getUniformLocation(glyphProgram, "uColor");
    gl.uniform1i(gl.getUniformLocation(glyphProgram, "uGlyphs"), 0);
    gl.uniform1i(gl.getUniformLocation(glyphProgram, "uGrid"), 1);
    gl.uniform1f(gl.getUniformLocation(glyphProgram, "uCell"), cell);
    gl.uniform1f(gl.getUniformLocation(glyphProgram, "uRamp"), atlas.width / atlas.height);

    gl.activeTexture(gl.TEXTURE0);
    atlasTexture = uploadAtlas(gl, atlas);

    gridTexture = gl.createTexture();
    gl.activeTexture(gl.TEXTURE1);
    gl.bindTexture(gl.TEXTURE_2D, gridTexture);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    allocateGrid();
    framebuffer = gl.createFramebuffer();
    gl.bindFramebuffer(gl.FRAMEBUFFER, framebuffer);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, gridTexture, 0);
    applySizeUniforms();
    return true;
  };

  const draw = () => {
    // pass 1: the dogs, one fragment per glyph cell
    gl.bindFramebuffer(gl.FRAMEBUFFER, framebuffer);
    gl.viewport(0, 0, cols, rows);
    gl.useProgram(gridProgram);
    gl.uniform4fv(uDogs, sim.data);
    gl.drawArrays(gl.TRIANGLES, 0, 3);

    // pass 2: glyphs at full resolution
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.viewport(0, 0, width, height);
    gl.useProgram(glyphProgram);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  };

  const resize = () => {
    if (lost) return;
    const dpr = Math.min(window.devicePixelRatio || 1, config.maxDpr);
    width = Math.max(1, Math.round(canvas.clientWidth * dpr));
    height = Math.max(1, Math.round(canvas.clientHeight * dpr));
    if (canvas.width !== width || canvas.height !== height) {
      canvas.width = width;
      canvas.height = height;
    }
    const c = Math.max(1, Math.ceil(width / cell));
    const r = Math.max(1, Math.ceil(height / cell));
    if (c !== cols || r !== rows) {
      cols = c;
      rows = r;
      allocateGrid();
    }
    sim.resize(cols, rows);
    // theme changes land here too; cheap enough off the frame path
    resolveCssColor("--ascii-color", color);
    applySizeUniforms();
    draw();
  };

  const onRestored = () => {
    lost = !init();
    if (!lost) resize();
  };

  if (!init()) return null;
  const unwatch = watchContext(canvas, () => (lost = true), onRestored);
  const observer = new ResizeObserver(resize);
  observer.observe(canvas);
  resize();

  return {
    render(timeSec) {
      if (lost) return;
      // the first call only draws the initial layout (also what reduced motion shows)
      if (!Number.isNaN(lastTime)) sim.step(timeSec - lastTime);
      lastTime = timeSec;
      draw();
    },
    resize,
    dispose() {
      observer.disconnect();
      unwatch();
      if (!lost) {
        gl.deleteProgram(gridProgram);
        gl.deleteProgram(glyphProgram);
        gl.deleteBuffer(buffer);
        gl.deleteTexture(atlasTexture);
        gl.deleteTexture(gridTexture);
        gl.deleteFramebuffer(framebuffer);
      }
    },
  };
}
