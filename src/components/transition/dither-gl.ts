export type DitherOrigin = { x: number; y: number };

export type DitherRenderer = {
  /** progress 0..1; origin 0..1 from the top-left of the viewport */
  render(progress: number, origin: DitherOrigin): void;
  resize(): void;
  dispose(): void;
};

// One canvas pixel = one dither cell, in CSS px; the canvas is upscaled with image-rendering: pixelated.
const CELL = 5;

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
uniform float uProgress;
uniform vec2 uOrigin;
uniform vec3 uColor;
uniform vec2 uResolution;
uniform float uTime;

float bayer2(vec2 a) { a = floor(a); return fract(a.x / 2.0 + a.y * a.y * 0.75); }
float bayer4(vec2 a) { return bayer2(0.5 * a) * 0.25 + bayer2(a); }
float bayer8(vec2 a) { return bayer4(0.5 * a) * 0.25 + bayer2(a); }
float hash(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }

void main() {
  vec2 frag = gl_FragCoord.xy;
  vec2 uv = frag / uResolution;
  vec2 scale = vec2(uResolution.x / uResolution.y, 1.0);
  float d = length((uv - uOrigin) * scale) / length(scale);
  float grain = hash(frag + uTime * 17.0) - 0.5;
  float t = bayer8(frag) * 0.55 + d * 0.45 + grain * 0.04;
  // t spans about -0.02..1.01, so this is empty at 0 and full at 1
  float cover = step(t, uProgress * 1.1 - 0.05);
  gl_FragColor = vec4(uColor * cover, cover);
}
`;

export function createDitherRenderer(canvas: HTMLCanvasElement): DitherRenderer | null {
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
  let uProgress: WebGLUniformLocation | null = null;
  let uOrigin: WebGLUniformLocation | null = null;
  let uColor: WebGLUniformLocation | null = null;
  let uResolution: WebGLUniformLocation | null = null;
  let uTime: WebGLUniformLocation | null = null;
  let lost = false;
  let lastProgress = 0;
  let width = 1;
  let height = 1;
  const lastOrigin: DitherOrigin = { x: 0.5, y: 0.5 };
  const color = [0, 0, 0];
  let probe: CanvasRenderingContext2D | null = null;

  const compile = (type: number, src: string) => {
    const shader = gl.createShader(type);
    if (!shader) return null;
    gl.shaderSource(shader, src);
    gl.compileShader(shader);
    if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
      gl.deleteShader(shader);
      return null;
    }
    return shader;
  };

  const applyColor = () => gl.uniform3f(uColor, color[0], color[1], color[2]);

  // --transition-color can be any CSS color; a 1x1 2D canvas converts it to sRGB bytes
  const refreshColor = () => {
    if (!probe) {
      const c = document.createElement("canvas");
      c.width = c.height = 1;
      probe = c.getContext("2d", { willReadFrequently: true });
    }
    const raw = getComputedStyle(document.documentElement)
      .getPropertyValue("--transition-color")
      .trim();
    if (!probe || !raw) return;
    probe.clearRect(0, 0, 1, 1);
    probe.fillStyle = "#000"; // an invalid value leaves this in place
    probe.fillStyle = raw;
    probe.fillRect(0, 0, 1, 1);
    const data = probe.getImageData(0, 0, 1, 1).data;
    color[0] = data[0] / 255;
    color[1] = data[1] / 255;
    color[2] = data[2] / 255;
    applyColor();
  };

  const draw = () => {
    gl.clear(gl.COLOR_BUFFER_BIT);
    if (lastProgress <= 0) return;
    gl.uniform1f(uProgress, lastProgress);
    gl.uniform2f(uOrigin, lastOrigin.x, 1 - lastOrigin.y);
    gl.uniform1f(uTime, (performance.now() / 1000) % 64);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  };

  const applySize = () => {
    gl.viewport(0, 0, width, height);
    gl.uniform2f(uResolution, width, height);
  };

  const init = () => {
    const vs = compile(gl.VERTEX_SHADER, VERT);
    const fs = compile(gl.FRAGMENT_SHADER, FRAG);
    program = gl.createProgram();
    if (!vs || !fs || !program) return false;
    gl.attachShader(program, vs);
    gl.attachShader(program, fs);
    gl.linkProgram(program);
    gl.deleteShader(vs);
    gl.deleteShader(fs);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) return false;

    gl.useProgram(program);
    uProgress = gl.getUniformLocation(program, "uProgress");
    uOrigin = gl.getUniformLocation(program, "uOrigin");
    uColor = gl.getUniformLocation(program, "uColor");
    uResolution = gl.getUniformLocation(program, "uResolution");
    uTime = gl.getUniformLocation(program, "uTime");

    // one oversized triangle covers the viewport
    buffer = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    const aPos = gl.getAttribLocation(program, "aPos");
    gl.enableVertexAttribArray(aPos);
    gl.vertexAttribPointer(aPos, 2, gl.FLOAT, false, 0, 0);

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

  const onLost = (e: Event) => {
    e.preventDefault();
    lost = true;
  };
  const onRestored = () => {
    lost = !init();
    if (!lost) resize();
  };

  if (!init()) return null;
  canvas.addEventListener("webglcontextlost", onLost);
  canvas.addEventListener("webglcontextrestored", onRestored);
  const observer = new ResizeObserver(resize);
  observer.observe(canvas);
  resize();

  return {
    render(progress, origin) {
      if (lost) return;
      if (progress > 0 && lastProgress === 0) refreshColor();
      lastProgress = progress;
      lastOrigin.x = origin.x;
      lastOrigin.y = origin.y;
      draw();
    },
    resize,
    dispose() {
      observer.disconnect();
      canvas.removeEventListener("webglcontextlost", onLost);
      canvas.removeEventListener("webglcontextrestored", onRestored);
      if (!lost) {
        gl.deleteProgram(program);
        gl.deleteBuffer(buffer);
      }
    },
  };
}
