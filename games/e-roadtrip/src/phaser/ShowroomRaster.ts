import { SHOWROOM_HEIGHT, SHOWROOM_WIDTH, showroomProjection, type ShowroomPoint } from './ShowroomGeometry';

export interface ShowroomFace {
  color: readonly [number, number, number];
  points: readonly ShowroomPoint[];
}

type Pixel = ReturnType<ReturnType<typeof showroomProjection>>;

/** Rasterise the mesh on the low-resolution pixel grid, with a depth value for each pixel. */
export class ShowroomRaster {
  private readonly image: ImageData;
  private readonly depth = new Float32Array(SHOWROOM_WIDTH * SHOWROOM_HEIGHT);

  constructor(ctx: CanvasRenderingContext2D) {
    this.image = ctx.createImageData(SHOWROOM_WIDTH, SHOWROOM_HEIGHT);
  }

  public draw(ctx: CanvasRenderingContext2D, faces: readonly ShowroomFace[], yaw: number, reflect = false): void {
    this.image.data.fill(0);
    this.depth.fill(-Infinity);
    const project = showroomProjection(yaw, reflect ? -1 : 1);
    for (const { color, points } of faces) {
      const vertices = points.map(project);
      for (let i = 1; i < vertices.length - 1; i++) this.triangle(vertices[0], vertices[i], vertices[i + 1], color);
    }
    ctx.putImageData(this.image, 0, 0);
  }

  private triangle(a: Pixel, b: Pixel, c: Pixel, color: ShowroomFace['color']): void {
    const edge = (p: Pixel, q: Pixel, x: number, y: number) => (x - p.x) * (q.y - p.y) - (y - p.y) * (q.x - p.x);
    const area = edge(a, b, c.x, c.y);
    if (Math.abs(area) < .001) return;
    const left = Math.max(0, Math.floor(Math.min(a.x, b.x, c.x)));
    const right = Math.min(SHOWROOM_WIDTH - 1, Math.ceil(Math.max(a.x, b.x, c.x)));
    const top = Math.max(0, Math.floor(Math.min(a.y, b.y, c.y)));
    const bottom = Math.min(SHOWROOM_HEIGHT - 1, Math.ceil(Math.max(a.y, b.y, c.y)));
    const data = this.image.data;
    for (let y = top; y <= bottom; y++) {
      for (let x = left; x <= right; x++) {
        const wa = edge(b, c, x + .5, y + .5) / area;
        const wb = edge(c, a, x + .5, y + .5) / area;
        const wc = 1 - wa - wb;
        if (wa < 0 || wb < 0 || wc < 0) continue;
        const z = wa * a.depth + wb * b.depth + wc * c.depth;
        const i = y * SHOWROOM_WIDTH + x;
        if (z <= this.depth[i]) continue;
        this.depth[i] = z;
        data[i * 4] = color[0];
        data[i * 4 + 1] = color[1];
        data[i * 4 + 2] = color[2];
        data[i * 4 + 3] = 255;
      }
    }
  }
}
