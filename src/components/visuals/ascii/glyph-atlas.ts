import type { AsciiDogConfig } from "./config";

type AtlasConfig = Pick<AsciiDogConfig, "cellSize" | "rampCandidates" | "rampSize" | "maxDpr">;

/** Device pixels per glyph cell; the atlas tile and the shader grid both use this so glyphs map 1:1. */
export const cellDevicePx = ({ cellSize, maxDpr }: Pick<AtlasConfig, "cellSize" | "maxDpr">) =>
  Math.max(4, Math.round(cellSize * Math.min(window.devicePixelRatio || 1, maxDpr)));

/**
 * One row of square tiles, white on transparent, ordered by ink density: a leading space, then
 * `rampSize - 1` glyphs picked at evenly spaced coverage levels from the candidates the font really
 * renders. The ramp length is atlas.width / atlas.height.
 */
export async function createGlyphAtlas(config: AtlasConfig): Promise<HTMLCanvasElement> {
  const tile = cellDevicePx(config);
  const family =
    getComputedStyle(document.documentElement).getPropertyValue("--font-pixelta").trim() ||
    "monospace";
  const font = `${Math.round(tile * 0.95)}px ${family}, monospace`;
  // the font may not be in use yet on this page, so request it explicitly
  await document.fonts.load(font).catch(() => []);
  await document.fonts.ready;

  const glyphs = [...new Set(config.rampCandidates)].filter((ch) => ch !== " ");

  // measure: draw every candidate once and count its ink
  const probe = document.createElement("canvas");
  probe.width = tile * glyphs.length;
  probe.height = tile;
  const pctx = probe.getContext("2d", { willReadFrequently: true });
  const measured: { ch: string; ink: number }[] = [];
  if (pctx) {
    pctx.font = font;
    pctx.fillStyle = "#fff";
    pctx.textAlign = "center";
    pctx.textBaseline = "middle";
    glyphs.forEach((ch, i) => pctx.fillText(ch, i * tile + tile / 2, tile / 2));
    const data = pctx.getImageData(0, 0, probe.width, tile).data;
    glyphs.forEach((ch, i) => {
      let sum = 0;
      for (let y = 0; y < tile; y++) {
        const row = y * probe.width * 4 + i * tile * 4;
        for (let x = 0; x < tile; x++) sum += data[row + x * 4 + 3];
      }
      const ink = sum / (255 * tile * tile);
      if (ink > 0.002) measured.push({ ch, ink });
    });
  }
  measured.sort((a, b) => a.ink - b.ink);

  // pick evenly spaced coverage levels between the lightest and heaviest glyph
  const picked: string[] = [];
  const want = Math.max(1, config.rampSize - 1);
  if (measured.length <= want) {
    measured.forEach((m) => picked.push(m.ch));
  } else {
    const lo = measured[0].ink;
    const hi = measured[measured.length - 1].ink;
    const used = new Set<number>();
    for (let k = 0; k < want; k++) {
      const target = lo + ((hi - lo) * k) / Math.max(1, want - 1);
      let best = -1;
      measured.forEach((m, i) => {
        if (used.has(i)) return;
        if (best < 0 || Math.abs(m.ink - target) < Math.abs(measured[best].ink - target)) best = i;
      });
      used.add(best);
    }
    [...used].sort((a, b) => a - b).forEach((i) => picked.push(measured[i].ch));
  }
  const ramp = [" ", ...picked];

  const canvas = document.createElement("canvas");
  canvas.width = tile * ramp.length;
  canvas.height = tile;
  const ctx = canvas.getContext("2d");
  if (!ctx) return canvas;
  ctx.font = font;
  ctx.fillStyle = "#fff";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ramp.forEach((ch, i) => ctx.fillText(ch, i * tile + tile / 2, tile / 2));
  return canvas;
}

export function uploadAtlas(gl: WebGLRenderingContext, atlas: HTMLCanvasElement) {
  const texture = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, texture);
  gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, 0);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, atlas);
  // NPOT texture: no mipmaps, clamped, nearest
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  return texture;
}
