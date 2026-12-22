import {
  compileProgram,
  resolveCssColor,
  setupFullscreenTriangle,
  watchContext,
} from "@/lib/webgl";

export type NavBox = { rect: DOMRect; progress: number };

export type NavDitherRenderer = {
  /** progress per box: 0 = nothing, 0.5 = full ink, 1 = cleared; rects in viewport CSS px */
  render(boxes: NavBox[]): void;
  resize(): void;
  dispose(): void;
};

// One canvas pixel = one dither cell, in CSS px; the canvas is upscaled with image-rendering: pixelated.
const CELL = 5;
const MAX_BOXES = 8;

const VERT = `
attribute vec2 aPos;
void main() { gl_Position = vec4(aPos, 0.0, 1.0); }
`;

const FRAG = `
#ifdef GL_FRAGMENT_PRECISION_HIGH
precision highp float;
#else
precision mediump float;
#endif
uniform vec4 uRects[${MAX_BOXES}];
uniform float uProgress[${MAX_BOXES}];
uniform int uCount;
uniform vec3 uColor;
uniform float uTime;

float bayer2(vec2 a) { a = floor(a); return fract(a.x / 2.0 + a.y * a.y * 0.75); }
float bayer4(vec2 a) { return bayer2(0.5 * a) * 0.25 + bayer2(a); }
float bayer8(vec2 a) { return bayer4(0.5 * a) * 0.25 + bayer2(a); }
float hash(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }

void main() {
  vec2 frag = gl_FragCoord.xy;
  float cover = 0.0;
  for (int i = 0; i < ${MAX_BOXES}; i++) {
    if (i >= uCount) break;
    vec4 r = uRects[i];
    if (frag.x < r.x || frag.x >= r.z || frag.y < r.y || frag.y >= r.w) continue;
    float xInBox = (frag.x - r.x) / (r.z - r.x);
    float grain = hash(frag + uTime * 17.0) - 0.5;
    float t = bayer8(frag) * 0.55 + xInBox * 0.45 + grain * 0.04;
    float p = uProgress[i];
    // same rule as inkCovers() in components/nav/reveal.ts
    bool ink = p < 0.5 ? t < p * 2.2 - 0.05 : t >= (2.0 * p - 1.0) * 1.1 - 0.05;
    if (ink) cover = 1.0;
  }
  gl_FragColor = vec4(uColor * cover, cover);
}
`;

export function createNavDitherRenderer(canvas: HTMLCanvasElement): NavDitherRenderer | null {
  const ctx = canvas.getContext("webgl", {
    alpha: true,
    premultipliedAlpha: true,
    antialias: false,
    depth: false,
    stencil: false,
    powerPreference: "low-power",
  });
  if (!ctx) return null;
  const gl: WebGLRenderingContext = ctx;

  let program: WebGLProgram | null = null;
  let buffer: WebGLBuffer | null = null;
  let uRects: WebGLUniformLocation | null = null;
  let uProgress: WebGLUniformLocation | null = null;
  let uCount: WebGLUniformLocation | null = null;
  let uColor: WebGLUniformLocation | null = null;
  let uTime: WebGLUniformLocation | null = null;
  let lost = false;
  let drawing = false;
  let boxes: NavBox[] = [];
  let width = 1;
  let height = 1;
  const color = [0, 0, 0];
  const rects = new Float32Array(MAX_BOXES * 4);
  const progress = new Float32Array(MAX_BOXES);

  const applyColor = () => gl.uniform3f(uColor, color[0], color[1], color[2]);

  const refreshColor = () => {
    if (resolveCssColor("--transition-color", color)) applyColor();
  };

  const draw = () => {
    gl.clear(gl.COLOR_BUFFER_BIT);
    const count = Math.min(boxes.length, MAX_BOXES);
    const sx = width / Math.max(1, canvas.clientWidth);
    const sy = height / Math.max(1, canvas.clientHeight);
    const viewH = canvas.clientHeight;
    let live = false;
    for (let i = 0; i < count; i++) {
      const { rect, progress: p } = boxes[i];
      // GL is y-up
      rects.set([rect.left * sx, (viewH - rect.bottom) * sy, rect.right * sx, (viewH - rect.top) * sy], i * 4);
      progress[i] = p;
      if (p > 0 && p < 1) live = true;
    }
    if (!live) {
      drawing = false;
      return;
    }
    gl.uniform4fv(uRects, rects);
    gl.uniform1fv(uProgress, progress);
    gl.uniform1i(uCount, count);
    gl.uniform1f(uTime, (performance.now() / 1000) % 64);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  };

  const applySize = () => gl.viewport(0, 0, width, height);

  const init = () => {
    program = compileProgram(gl, VERT, FRAG);
    if (!program) return false;

    gl.useProgram(program);
    uRects = gl.getUniformLocation(program, "uRects");
    uProgress = gl.getUniformLocation(program, "uProgress");
    uCount = gl.getUniformLocation(program, "uCount");
    uColor = gl.getUniformLocation(program, "uColor");
    uTime = gl.getUniformLocation(program, "uTime");
    buffer = setupFullscreenTriangle(gl, program);

    gl.clearColor(0, 0, 0, 0);
    applyColor();
    applySize();
    return true;
  };

  const resize = () => {
    if (lost) return;
    width = Math.max(1, Math.ceil(canvas.clientWidth / CELL));
    height = Math.max(1, Math.ceil(canvas.clientHeight / CELL));
    if (canvas.width !== width || canvas.height !== height) {
      canvas.width = width;
      canvas.height = height;
    }
    applySize();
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
    render(next) {
      if (lost) return;
      boxes = next;
      const wasDrawing = drawing;
      drawing = next.some((b) => b.progress > 0 && b.progress < 1);
      if (drawing && !wasDrawing) refreshColor();
      draw();
    },
    resize,
    dispose() {
      observer.disconnect();
      unwatch();
      if (!lost) {
        gl.deleteProgram(program);
        gl.deleteBuffer(buffer);
      }
    },
  };
}
