import type * as Phaser from 'phaser';
import type { HighwayDisplay } from '../ui/HighwayDisplay';

export const COCKPIT_HEIGHT_PX = 116;
export const COCKPIT_VALUE_PX = 14;
const COCKPIT_WORLD_Y = 16000;

export function cockpitViewport(width: number, height: number) {
  const dashHeight = Math.min(COCKPIT_HEIGHT_PX, Math.max(1, height - 1));
  const roadHeight = Math.max(1, height - dashHeight);
  return { roadHeight, dashHeight, panelWidth: Math.max(1, Math.min(width - 16, 594)), roadZoomY: roadHeight / Math.max(1, height) };
}

export class AutobahnCockpit {
  private readonly frame: Phaser.GameObjects.Container;
  private readonly panels: Phaser.GameObjects.Graphics;
  private readonly camera: Phaser.Cameras.Scene2D.Camera;
  private readonly captions: Phaser.GameObjects.Text[];
  private readonly battery: Phaser.GameObjects.Text;
  private readonly stop: Phaser.GameObjects.Text;
  private readonly reach: Phaser.GameObjects.Text;
  private readonly speed: Phaser.GameObjects.Text;
  private readonly needs: Phaser.GameObjects.Text;
  private width = 0;
  private height = 0;
  private state?: HighwayDisplay;
  private light = false;

  constructor(private readonly scene: Phaser.Scene) {
    this.camera = scene.cameras.add(0, 0, 1, 1);
    this.camera.setScroll(0, COCKPIT_WORLD_Y).setBackgroundColor('#101923');
    this.frame = scene.add.container(0, COCKPIT_WORLD_Y).setVisible(false);
    scene.cameras.main.ignore(this.frame);

    this.panels = scene.add.graphics();
    this.frame.add(this.panels);
    this.captions = ['AKKU', 'NÄCHSTER HALT', 'ZEITRAFFER'].map(label => this.text(label, 10, '#a5c3ca'));
    this.battery = this.text('', 21, '#ecfff9');
    this.stop = this.text('', COCKPIT_VALUE_PX, '#ecfff9');
    this.reach = this.text('', COCKPIT_VALUE_PX, '#8ef0b2');
    this.speed = this.text('', 21, '#ecfff9');
    this.needs = this.text('', COCKPIT_VALUE_PX, '#ffd79a');
  }

  public resize(width: number, height: number): void {
    this.width = width;
    this.height = height;
    const { roadHeight, dashHeight, roadZoomY } = cockpitViewport(width, height);
    // Compress the visible road into its own viewport. World coordinates and traffic stay the same.
    this.scene.cameras.main.setViewport(0, 0, width, roadHeight).setZoom(1, roadZoomY).centerOn(width / 2, height / 2);
    this.camera.setViewport(0, roadHeight, width, dashHeight);
    this.draw();
  }

  public update(display: HighwayDisplay | undefined, overlayOpen: boolean, light: boolean): void {
    this.frame.setVisible(!!display && !overlayOpen);
    if (display === this.state && this.light === light) return;
    this.state = display;
    this.light = light;
    this.draw();
  }

  private text(label: string, px: number, color: string): Phaser.GameObjects.Text {
    const text = this.scene.add.text(0, 0, label, {
      fontFamily: 'monospace', fontSize: `${px}px`, color, resolution: 2
    });
    this.frame.add(text);
    return text;
  }

  private draw(): void {
    const state = this.state;
    if (!state || !this.width || !this.height) return;
    const { panelWidth: w, dashHeight: h } = cockpitViewport(this.width, this.height);
    const x = Math.round((this.width - w) / 2);
    const batteryX = x + 13;
    const stopX = x + Math.round(w * .251);
    const speedX = x + w - 70;
    const g = this.panels.clear();
    const paint = (color: number, a: number, b: number, width: number, height: number, alpha = 1) => {
      g.fillStyle(color, alpha).fillRect(a, b, width, height);
    };

    paint(this.light ? 0x384b59 : 0x253340, 0, 0, this.width, 5);
    paint(0x1c2833, 0, 5, this.width, h - 5);
    paint(0x111b25, x, 4, w, h - 7);
    paint(this.light ? 0x8297a3 : 0x46606d, x + 4, 4, w - 8, h - 8);
    paint(0x081f28, x + 7, 10, w - 14, h - 20);
    paint(0x13333d, x + 8, 12, w - 16, 5);
    for (let y = 19; y < h - 10; y += 4) paint(0x71c6cf, x + 8, y, w - 16, 1, .065);
    for (const side of [x - 20, x + w + 8]) {
      for (let y = 21; y < 82; y += 6) paint(0x415462, side, y, 12, 2);
    }
    for (const col of [stopX - 8, speedX - 8]) paint(0x355665, col, 24, 1, 49);
    const socWidth = Math.max(12, stopX - batteryX - 17);
    paint(0x2b4853, batteryX, 65, socWidth, 7);
    paint(state.socPct < 15 ? 0xf99894 : 0x53d6b5, batteryX, 65, Math.round(socWidth * state.socPct / 100), 7);
    paint(0x77d6ba, x + 9, h - 6, 16, 2);
    paint(0x496470, x + w - 25, h - 6, 16, 2);

    for (const [i, col] of [batteryX, stopX, speedX].entries()) this.captions[i].setPosition(col, 23);
    this.battery.setPosition(batteryX, 36).setText(state.socText);
    this.speed.setPosition(speedX, 36).setText(state.timeScale);
    const shortName = state.nextStop.replace(/^Tesla Supercharger\s+/, '');
    this.stop.setPosition(stopX, 37);
    this.fitName(shortName, speedX - stopX - 12);
    this.reach.setPosition(stopX, 56)
      .setColor(state.reachesNext ? '#8ef0b2' : '#ffa49f').setText(state.nextStatus);
    this.needs.setPosition(batteryX, 83).setText(state.needs).setVisible(!!state.needs);
    if (state.needs) paint(0x40606a, batteryX, 79, w - 26, 1);
  }

  private fitName(name: string, width: number): void {
    this.stop.setText(name);
    if (this.stop.width <= width) return;
    const length = Math.max(1, Math.floor(name.length * width / this.stop.width) - 1);
    this.stop.setText(name.slice(0, length).trimEnd() + '…');
  }
}
