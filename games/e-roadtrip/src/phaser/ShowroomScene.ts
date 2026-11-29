import * as Phaser from 'phaser';
import type { VehicleSpec } from '../types';
import { createShowroomCar } from './ShowroomCar';
import { paintShowroom, SHOWROOM_HEIGHT, SHOWROOM_WIDTH } from './ShowroomArt';

const TEXTURE = 'er-showroom';
const ANGLE = .62;
const FLOOR_Y = 217;
const MOTION_STEP_MS = 48;

export class ShowroomScene extends Phaser.Scene {
  private art!: HTMLCanvasElement;
  private carLayer!: HTMLCanvasElement;
  private texture!: Phaser.Textures.CanvasTexture;
  private sceneImage!: Phaser.GameObjects.Image;
  private paintCar!: ReturnType<typeof createShowroomCar>;
  private vehicle!: VehicleSpec;
  private isLight!: () => boolean;
  private light = false;
  private yaw = ANGLE;
  private dirty = true;
  private nextDraw = 0;
  private reduceMotion = false;

  constructor() {
    super({ key: 'ShowroomScene' });
  }

  init(data: { vehicle: VehicleSpec; isLight: () => boolean }): void {
    this.vehicle = data.vehicle;
    this.isLight = data.isLight;
    this.yaw = ANGLE;
    this.dirty = true;
    this.nextDraw = 0;
  }

  create(): void {
    this.reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    this.art = this.createLayer();
    this.carLayer = this.createLayer();
    this.light = this.isLight();
    paintShowroom(this.art.getContext('2d')!, this.light);
    this.texture = this.textures.createCanvas(TEXTURE, SHOWROOM_WIDTH, SHOWROOM_HEIGHT)!;
    this.texture.setFilter(Phaser.Textures.FilterMode.NEAREST);
    this.paintCar = createShowroomCar(this.vehicle);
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
    this.paintCar = createShowroomCar(vehicle);
    this.yaw = ANGLE;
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
    this.sceneImage.setPosition(width / 2, height / 2)
      .setScale(Math.max(width / SHOWROOM_WIDTH, height / SHOWROOM_HEIGHT));
  }

  private draw(): void {
    this.dirty = false;
    const ctx = this.texture.context;
    const car = this.carLayer.getContext('2d')!;
    const { width, height } = this.carLayer;
    car.clearRect(0, 0, width, height);
    this.paintCar(car, this.yaw, width / 2, FLOOR_Y, 56);

    ctx.drawImage(this.art, 0, 0);
    ctx.save();
    ctx.globalAlpha = .19;
    ctx.translate(0, FLOOR_Y * 1.37);
    ctx.scale(1, -.37);
    ctx.drawImage(this.carLayer, 0, 0);
    ctx.restore();

    ctx.fillStyle = 'rgba(16,25,32,.43)';
    ctx.beginPath();
    ctx.ellipse(width / 2 + 6, FLOOR_Y + 2, 104, 21, Math.sin(this.yaw) * .15, 0, Math.PI * 2);
    ctx.fill();
    ctx.drawImage(this.carLayer, 0, 0);
    this.texture.refresh();
  }
}
