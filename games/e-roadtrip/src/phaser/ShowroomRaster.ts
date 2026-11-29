import { SHOWROOM_HEIGHT, SHOWROOM_WIDTH, showroomProjection, type ShowroomPoint } from './ShowroomGeometry';

export interface ShowroomFace {
  color: readonly [number, number, number];
  points: readonly ShowroomPoint[];
  glass?: 'left' | 'right' | 'roof' | 'windscreen' | 'backlight';
}

const LITTLE_ENDIAN = new Uint8Array(new Uint32Array([1]).buffer)[0] === 1;

type Pixel = ReturnType<ReturnType<typeof showroomProjection>>;

/** Rasterise the mesh on the low-resolution pixel grid, with a depth value for each pixel. */
export class ShowroomRaster {
  private readonly image: ImageData;
  private readonly rgba: Uint32Array;
  private readonly depth = new Float32Array(SHOWROOM_WIDTH * SHOWROOM_HEIGHT);

  constructor(ctx: CanvasRenderingContext2D) {
    this.image = ctx.createImageData(SHOWROOM_WIDTH, SHOWROOM_HEIGHT);
    this.rgba = new Uint32Array(this.image.data.buffer, this.image.data.byteOffset, this.depth.length);
  }

  public draw(ctx: CanvasRenderingContext2D, faces: readonly ShowroomFace[], yaw: number, reflect = false): void {
    this.rgba.fill(0);
    this.depth.fill(-Infinity);
    const project = showroomProjection(yaw, reflect ? -1 : 1);
    for (const { color, points, glass } of faces) {
      const rgba = LITTLE_ENDIAN ? (255 << 24 | color[2] << 16 | color[1] << 8 | color[0])
        : (color[0] << 24 | color[1] << 16 | color[2] << 8 | 255);
      const vertices = points.map(project);
      for (let i = 1; i < vertices.length - 1; i++) {
        const a = vertices[0], b = vertices[i], c = vertices[i + 1];
        if (glass) {
          // Exterior glazing has outward winding. Mirroring reverses that winding.
          const signedArea = (b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x);
          if (reflect ? signedArea <= 0 : signedArea >= 0) continue;
        }
        this.triangle(a, b, c, rgba);
      }
    }
    ctx.putImageData(this.image, 0, 0);
  }

  private triangle(a: Pixel, b: Pixel, c: Pixel, rgba: number): void {
    if (b.y < a.y) [a, b] = [b, a];
    if (c.y < a.y) [a, c] = [c, a];
    if (c.y < b.y) [b, c] = [c, b];
    const dy = c.y - a.y;
    const area = (b.x - a.x) * dy - (c.x - a.x) * (b.y - a.y);
    if (Math.abs(area) < .00001) return;
    const dzdx = ((b.depth - a.depth) * dy - (c.depth - a.depth) * (b.y - a.y)) / area;
    const dzdy = ((b.x - a.x) * (c.depth - a.depth) - (c.x - a.x) * (b.depth - a.depth)) / area;
    const longSlope = (c.x - a.x) / dy;
    // Half-open spans sample pixel centres. Adjacent faces own each boundary exactly once.
    for (let half = 0; half < 2; half++) {
      const lo = half ? b : a, hi = half ? c : b;
      const first = Math.max(0, Math.ceil(lo.y - .5));
      const last = Math.min(SHOWROOM_HEIGHT, Math.ceil(hi.y - .5));
      if (first >= last) continue;
      const shortSlope = (hi.x - lo.x) / (hi.y - lo.y);
      for (let y = first; y < last; y++) {
        const offsetY = y + .5 - a.y;
        const longX = a.x + offsetY * longSlope, shortX = lo.x + (y + .5 - lo.y) * shortSlope;
        const left = Math.max(0, Math.ceil(Math.min(longX, shortX) - .5));
        const right = Math.min(SHOWROOM_WIDTH, Math.ceil(Math.max(longX, shortX) - .5));
        let z = a.depth + offsetY * dzdy + (left + .5 - a.x) * dzdx;
        const stop = y * SHOWROOM_WIDTH + right;
        for (let i = y * SHOWROOM_WIDTH + left; i < stop; i++, z += dzdx) {
          // At equal depth the later trim owns the pixel (paint on a panel).
          if (z < this.depth[i] - .000001) continue;
          this.depth[i] = z;
          this.rgba[i] = rgba;
        }
      }
    }
  }
}
