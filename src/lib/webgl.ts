function compile(gl: WebGLRenderingContext, type: number, src: string) {
  const shader = gl.createShader(type);
  if (!shader) return null;
  gl.shaderSource(shader, src);
  gl.compileShader(shader);
  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
    if (process.env.NODE_ENV !== "production") {
      const stage = type === gl.VERTEX_SHADER ? "vertex" : "fragment";
      console.error(`WebGL ${stage} shader failed to compile:`, gl.getShaderInfoLog(shader));
    }
    gl.deleteShader(shader);
    return null;
  }
  return shader;
}

/** Compiles and links a program; returns null (and frees everything) on any failure. */
export function compileProgram(
  gl: WebGLRenderingContext,
  vertSrc: string,
  fragSrc: string,
): WebGLProgram | null {
  const vs = compile(gl, gl.VERTEX_SHADER, vertSrc);
  const fs = compile(gl, gl.FRAGMENT_SHADER, fragSrc);
  const program = gl.createProgram();
  if (!vs || !fs || !program) {
    if (vs) gl.deleteShader(vs);
    if (fs) gl.deleteShader(fs);
    if (program) gl.deleteProgram(program);
    return null;
  }
  gl.attachShader(program, vs);
  gl.attachShader(program, fs);
  gl.bindAttribLocation(program, 0, "aPos"); // lets several programs share one triangle buffer
  gl.linkProgram(program);
  gl.deleteShader(vs);
  gl.deleteShader(fs);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
    if (process.env.NODE_ENV !== "production") {
      console.error("WebGL program failed to link:", gl.getProgramInfoLog(program));
    }
    gl.deleteProgram(program);
    return null;
  }
  return program;
}

/** One oversized triangle that covers the viewport, bound to the `aPos` attribute. The program must be in use. */
export function setupFullscreenTriangle(
  gl: WebGLRenderingContext,
  program: WebGLProgram,
) {
  const buffer = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  const aPos = gl.getAttribLocation(program, "aPos");
  gl.enableVertexAttribArray(aPos);
  gl.vertexAttribPointer(aPos, 2, gl.FLOAT, false, 0, 0);
  return buffer;
}

/** Wires context loss/restore events; returns the unsubscribe function. */
export function watchContext(
  canvas: HTMLCanvasElement,
  onLost: () => void,
  onRestored: () => void,
) {
  const lost = (e: Event) => {
    e.preventDefault();
    onLost();
  };
  canvas.addEventListener("webglcontextlost", lost);
  canvas.addEventListener("webglcontextrestored", onRestored);
  return () => {
    canvas.removeEventListener("webglcontextlost", lost);
    canvas.removeEventListener("webglcontextrestored", onRestored);
  };
}

let probe: CanvasRenderingContext2D | null = null;

/**
 * Resolves a CSS custom property holding any color (oklch, hex, ...) to sRGB 0..1 in `out`.
 * A 1x1 2D canvas does the conversion. Returns false, leaving `out` untouched, if unresolved.
 */
export function resolveCssColor(varName: string, out: ArrayLike<number> & { [i: number]: number }) {
  if (!probe) {
    const c = document.createElement("canvas");
    c.width = c.height = 1;
    probe = c.getContext("2d", { willReadFrequently: true });
  }
  const raw = getComputedStyle(document.documentElement).getPropertyValue(varName).trim();
  if (!probe || !raw) return false;
  probe.clearRect(0, 0, 1, 1);
  probe.fillStyle = "#000"; // an invalid value leaves this in place
  probe.fillStyle = raw;
  probe.fillRect(0, 0, 1, 1);
  const data = probe.getImageData(0, 0, 1, 1).data;
  out[0] = data[0] / 255;
  out[1] = data[1] / 255;
  out[2] = data[2] / 255;
  return true;
}
