import * as Phaser from 'phaser';
import type { ERoadtripBridge } from './GameBridge';
import { buildManoeuvreView } from './ManoeuvreView';
import { loadCaravan, buildScotlandRoad, type RoadView } from './ScotlandRoad';
import type { TrailerRig } from './TrailerRig';

export class SingleTrackScene extends Phaser.Scene {
  private frame!: (dt: number) => void;

  constructor() { super('SingleTrackScene'); }

  preload() {
    const data = this.scene.settings.data as { touring?: RoadView; rig?: TrailerRig };
    loadCaravan(this, (data.rig ?? data.touring)!.van);
  }

  create({ bridge, touring, rig }: { bridge: ERoadtripBridge; touring?: RoadView; rig?: TrailerRig }) {
    if (rig) {
      const draw = buildManoeuvreView(this, rig, bridge.plan.vehicleId);
      this.frame = dt => {
        const { up, down, left, right } = bridge.touch;
        const steer = Number(right) - Number(left);
        if (!bridge.paused) rig.step(dt, Number(up) - Number(down), steer);
        draw(steer);
      };
    } else {
      const draw = buildScotlandRoad(this, touring!);
      this.frame = dt => draw(bridge.paused ? 0 : dt);
    }
    this.frame(0);
  }

  update(_time: number, delta: number) { this.frame(Math.min(0.05, delta / 1000)); }
}
