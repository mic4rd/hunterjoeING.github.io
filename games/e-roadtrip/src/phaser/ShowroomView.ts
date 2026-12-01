import type { VehicleSpec } from '../types';
import { paintShowroom, pixelEllipse } from './ShowroomArt';
import { createShowroomCar } from './ShowroomCar';
import { showroomDeck, SHOWROOM_DENSITY, SHOWROOM_HEIGHT, SHOWROOM_WIDTH, showroomProfile, showroomProjection, wheelContacts } from './ShowroomGeometry';
import { ShowroomRaster } from './ShowroomRaster';

const JUNIPER_DENSITY = 2;
const MIRROR_DENSITY = .5;
// Crop the empty room above and below the compact turntable without changing its camera.
const CARD_TOP = 228;
const CARD_HEIGHT = 504;

function layer(density = 1): CanvasRenderingContext2D {
  const canvas = document.createElement('canvas');
  canvas.width = SHOWROOM_WIDTH * density;
  canvas.height = SHOWROOM_HEIGHT * density;
  return canvas.getContext('2d')!;
}

export class ShowroomView {
  private readonly art = layer();
  private readonly car = layer();
  private readonly mirror = layer(MIRROR_DENSITY);
  private raster!: ShowroomRaster;
  private bodyDensity = 0;
  private readonly mirrorRaster = new ShowroomRaster(this.mirror, MIRROR_DENSITY);
  private readonly models = new Map<VehicleSpec, ReturnType<typeof createShowroomCar>>();
  private mesh!: ReturnType<typeof createShowroomCar>;
  private contacts!: ReturnType<typeof wheelContacts>;
  private poseMesh?: ReturnType<typeof createShowroomCar>;
  private poseYaw?: number;
  private artZoom?: number;
  private light?: boolean;

  constructor(vehicle: VehicleSpec, private readonly compact = false) {
    this.setVehicle(vehicle);
  }

  setVehicle(vehicle: VehicleSpec): void {
    const density = vehicle.id === 'tesla_model_y_lr' ? JUNIPER_DENSITY : 1;
    if (this.bodyDensity !== density) {
      this.bodyDensity = density;
      this.car.canvas.width = SHOWROOM_WIDTH * density;
      this.car.canvas.height = SHOWROOM_HEIGHT * density;
      this.raster = new ShowroomRaster(this.car, density);
      this.poseMesh = undefined;
    }
    let mesh = this.models.get(vehicle);
    if (!mesh) {
      mesh = createShowroomCar(vehicle);
      const oldest = this.models.keys().next().value;
      if (this.models.size >= 3 && oldest) this.models.delete(oldest);
    }
    this.models.delete(vehicle);
    this.models.set(vehicle, mesh);
    this.mesh = mesh;
    this.contacts = wheelContacts(showroomProfile(vehicle));
  }

  fitCanvas(canvas: HTMLCanvasElement): void {
    canvas.width = SHOWROOM_WIDTH;
    canvas.height = this.compact ? CARD_HEIGHT : SHOWROOM_HEIGHT;
  }

  draw(ctx: CanvasRenderingContext2D, light: boolean, yaw: number, zoom: number): boolean {
    const zoomChanged = this.artZoom !== zoom;
    const artChanged = zoomChanged || this.light !== light;
    const poseChanged = zoomChanged || this.poseMesh !== this.mesh || this.poseYaw !== yaw;
    if (!artChanged && !poseChanged) return false;
    if (artChanged) {
      if (this.compact) this.art.clearRect(0, 0, SHOWROOM_WIDTH, SHOWROOM_HEIGHT);
      paintShowroom(this.art, light, zoom, !this.compact);
      this.light = light;
      this.artZoom = zoom;
    }
    if (poseChanged) {
      this.mirrorRaster.draw(this.mirror, this.mesh, yaw, true, zoom);
      this.raster.draw(this.car, this.mesh, yaw, false, zoom);
      this.poseMesh = this.mesh;
      this.poseYaw = yaw;
    }

    ctx.save();
    ctx.imageSmoothingEnabled = false;
    if (this.compact) {
      ctx.clearRect(0, 0, SHOWROOM_WIDTH, CARD_HEIGHT);
      ctx.translate(0, -CARD_TOP);
    }
    ctx.drawImage(this.art.canvas, 0, 0);
    const { x, y, rx, ry } = showroomDeck(zoom);
    ctx.save();
    ctx.beginPath();
    ctx.ellipse(x, y, rx - 4 * SHOWROOM_DENSITY, ry - 3 * SHOWROOM_DENSITY, 0, 0, Math.PI * 2);
    ctx.clip();
    ctx.globalAlpha = light ? .10 : .085;
    ctx.drawImage(this.mirror.canvas, 0, 0, SHOWROOM_WIDTH, SHOWROOM_HEIGHT);
    ctx.restore();

    const project = showroomProjection(yaw, 1, zoom);
    // The underbody shades the ground between the tire patches.
    ctx.beginPath();
    for (const [i, n] of [0, 1, 3, 2].entries()) {
      const [w, , z] = this.contacts[n];
      const point = project([w * 1.04, 0, z * 1.18]);
      if (i === 0) ctx.moveTo(point.x, point.y);
      else ctx.lineTo(point.x, point.y);
    }
    ctx.closePath();
    ctx.fillStyle = '#15263053';
    ctx.fill();
    const shadowScale = SHOWROOM_DENSITY * zoom;
    for (const contact of this.contacts) {
      const point = project(contact);
      pixelEllipse(ctx, point.x, point.y + shadowScale, 11 * shadowScale, 4 * shadowScale, '#18263077');
      pixelEllipse(ctx, point.x, point.y, 7 * shadowScale, 2 * shadowScale, '#182630bf');
    }
    if (this.bodyDensity > 1) {
      ctx.imageSmoothingEnabled = true;
      ctx.drawImage(this.car.canvas, 0, 0, SHOWROOM_WIDTH, SHOWROOM_HEIGHT);
    } else ctx.drawImage(this.car.canvas, 0, 0);
    ctx.restore();
    return true;
  }

  dispose(): void {
    for (const { canvas } of [this.art, this.car, this.mirror]) canvas.width = canvas.height = 0;
    this.models.clear();
  }
}
