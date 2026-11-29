import * as Phaser from 'phaser';
import type { VehicleSpec } from '../types';
import { createShowroomCar } from './ShowroomCar';
import { paintShowroom, pixelEllipse } from './ShowroomArt';
import { showroomDeck, SHOWROOM_HEIGHT, SHOWROOM_WIDTH, showroomProfile, showroomProjection, wheelContacts } from './ShowroomGeometry';
import { ShowroomRaster } from './ShowroomRaster';

const TEXTURE = 'er-showroom';
const ANGLE = .62;
const MOTION_STEP_MS = 48;

export class ShowroomScene extends Phaser.Scene {
  private art!: HTMLCanvasElement;
  private carLayer!: HTMLCanvasElement;
  private raster!: ShowroomRaster;
  private texture!: Phaser.Textures.CanvasTexture;
  private sceneImage!: Phaser.GameObjects.Image;
  private mesh!: ReturnType<typeof createShowroomCar>;
  private vehicle!: VehicleSpec;
  private contacts!: ReturnType<typeof wheelContacts>;
  private isLight!: () => boolean;
  private light = false;
  private yaw = ANGLE;
  private fixedYaw?: number;
  private dirty = true;
  private nextDraw = 0;
  private reduceMotion = false;

  constructor() {
    super({ key: 'ShowroomScene' });
  }

  init(data: { vehicle: VehicleSpec; isLight: () => boolean; fixedYaw?: number }): void {
    this.vehicle = data.vehicle;
    this.isLight = data.isLight;
    this.fixedYaw = data.fixedYaw;
    this.yaw = this.fixedYaw ?? ANGLE;
    this.dirty = true;
    this.nextDraw = 0;
  }

  create(): void {
    this.reduceMotion = this.fixedYaw !== undefined || window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    this.art = this.createLayer();
    this.carLayer = this.createLayer();
    this.raster = new ShowroomRaster(this.carLayer.getContext('2d')!);
    this.light = this.isLight();
    paintShowroom(this.art.getContext('2d')!, this.light);
    this.texture = this.textures.createCanvas(TEXTURE, SHOWROOM_WIDTH, SHOWROOM_HEIGHT)!;
    this.texture.setFilter(Phaser.Textures.FilterMode.NEAREST);
    this.setVehicle(this.vehicle);
    this.sceneImage = this.add.image(0, 0, TEXTURE);
    this.fitStage();
    this.draw();

    this.scale.on('resize', this.fitStage, this);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.scale.off('resize', this.fitStage, this);
      this.sceneImage.destroy();
      this.textures.remove(TEXTURE);
    });
  }

  setVehicle(vehicle: VehicleSpec): void {
    this.vehicle = vehicle;
    this.mesh = createShowroomCar(vehicle);
    this.contacts = wheelContacts(showroomProfile(vehicle));
    this.yaw = this.fixedYaw ?? ANGLE;
    this.dirty = true;
  }

  update(time: number, delta: number): void {
    const light = this.isLight();
    if (this.light !== light) {
      this.light = light;
      paintShowroom(this.art.getContext('2d')!, light);
      this.dirty = true;
    }
    if (!this.reduceMotion) this.yaw += Math.min(delta, 100) * .00027;
    if (this.dirty || (!this.reduceMotion && time >= this.nextDraw)) {
      this.draw();
      this.nextDraw = time + MOTION_STEP_MS;
    }
  }

  private createLayer(): HTMLCanvasElement {
    const canvas = document.createElement('canvas');
    canvas.width = SHOWROOM_WIDTH;
    canvas.height = SHOWROOM_HEIGHT;
    return canvas;
  }

  private fitStage(): void {
    const { width, height } = this.scale;
    const scale = Math.max(width / SHOWROOM_WIDTH, height / SHOWROOM_HEIGHT);
    const centerY = Math.max(height / 2, (SHOWROOM_HEIGHT / 2 - 8) * scale);
    this.sceneImage.setPosition(width / 2, centerY).setScale(scale);
  }

  private draw(): void {
    this.dirty = false;
    const ctx = this.texture.context;
    const car = this.carLayer.getContext('2d')!;
    ctx.drawImage(this.art, 0, 0);

    const { x, y, rx, ry } = showroomDeck();
    this.raster.draw(car, this.mesh, this.yaw, true);
    ctx.save();
    ctx.beginPath();
    ctx.ellipse(x, y, rx - 4, ry - 3, 0, 0, Math.PI * 2);
    ctx.clip();
    ctx.globalAlpha = this.light ? .12 : .10;
    ctx.drawImage(this.carLayer, 0, 0);
    ctx.restore();

    const project = showroomProjection(this.yaw);
    for (const contact of this.contacts) {
      const point = project(contact);
      pixelEllipse(ctx, point.x, point.y + 1, 11, 4, '#18263077');
      pixelEllipse(ctx, point.x, point.y, 7, 2, '#182630bf');
    }
    this.raster.draw(car, this.mesh, this.yaw);
    ctx.drawImage(this.carLayer, 0, 0);
    this.texture.refresh();
  }
}
