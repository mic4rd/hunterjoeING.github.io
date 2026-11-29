import type * as Phaser from 'phaser';
import type { HighwayDisplay } from '../ui/HighwayDisplay';

export const COCKPIT_HEIGHT_PX = 116;
export const COCKPIT_VALUE_PX = 14;
export const COCKPIT_PADDING_PX = 12;
const COCKPIT_WORLD_Y = 16000;

export function cockpitViewport(width: number, height: number) {
  const dashHeight = Math.min(COCKPIT_HEIGHT_PX, Math.max(1, height - 1));
  const roadHeight = Math.max(1, height - dashHeight);
  return { roadHeight, dashHeight, panelWidth: Math.max(1, Math.min(width - 16, 594)), roadZoomY: roadHeight / Math.max(1, height) };
}

export function cockpitReadoutLayout(width: number, height: number, timeScaleWidth: number) {
  const { panelWidth, dashHeight } = cockpitViewport(width, height);
  const x = Math.round((width - panelWidth) / 2);
  const screen = { x: x + 6, y: 10, width: panelWidth - 12, height: dashHeight - 20 };
  const left = screen.x + COCKPIT_PADDING_PX;
  const right = screen.x + screen.width - COCKPIT_PADDING_PX;
  const top = screen.y + COCKPIT_PADDING_PX;
  const bottom = screen.y + screen.height - COCKPIT_PADDING_PX;
  const stopX = left + Math.round((right - left) * .24);
  const speedX = right - Math.ceil(timeScaleWidth);
  return { x, panelWidth, dashHeight, screen, left, right, top, bottom, stopX, speedX };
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
    this.speed.setText(state.timeScale);
    const { x, panelWidth: w, dashHeight: h, screen, left, right, top, bottom, stopX, speedX } =
      cockpitReadoutLayout(this.width, this.height, Math.max(this.captions[2].width, this.speed.width));
    const g = this.panels.clear();
    const paint = (color: number, a: number, b: number, width: number, height: number, alpha = 1) => {
      g.fillStyle(color, alpha).fillRect(a, b, width, height);
    };

    paint(this.light ? 0x384b59 : 0x253340, 0, 0, this.width, 5);
    paint(0x1c2833, 0, 5, this.width, h - 5);
    paint(0x111b25, x, 4, w, h - 8);
    paint(this.light ? 0x8297a3 : 0x46606d, x + 3, 7, w - 6, h - 14);
    paint(0x081f28, screen.x, screen.y, screen.width, screen.height);
    paint(0x13333d, screen.x + 1, screen.y + 2, screen.width - 2, 5);
    for (let y = screen.y + 9; y < screen.y + screen.height; y += 4) {
      paint(0x71c6cf, screen.x + 1, y, screen.width - 2, 1, .065);
    }
    for (const side of [x - 20, x + w + 8]) {
      for (let y = 21; y < 82; y += 6) paint(0x415462, side, y, 12, 2);
    }
    for (const col of [stopX - 8, speedX - 8]) paint(0x355665, col, top, 1, 49);
    const socWidth = Math.max(12, stopX - left - 16);
    paint(0x2b4853, left, top + 41, socWidth, 7);
    paint(state.socPct < 15 ? 0xf99894 : 0x53d6b5, left, top + 41, Math.round(socWidth * state.socPct / 100), 7);

    for (const [i, col] of [left, stopX, speedX].entries()) this.captions[i].setPosition(col, top);
    this.battery.setPosition(left, top + 13).setText(state.socText);
    this.speed.setPosition(speedX, top + 13);
    const shortName = state.nextStop.replace(/^Tesla Supercharger\s+/, '');
    const stopWidth = Math.max(1, speedX - stopX - 12);
    this.stop.setPosition(stopX, top + 14);
    this.fitName(shortName, stopWidth);
    this.reach.setPosition(stopX, top + 32)
      .setColor(state.reachesNext ? '#8ef0b2' : '#ffa49f').setText(state.nextStatus);
    this.reach.setScale(Math.min(1, stopWidth / Math.max(1, this.reach.width)), 1);
    this.needs.setText(state.needs).setVisible(!!state.needs);
    if (state.needs) {
      const y = bottom - this.needs.height;
      this.needs.setPosition(left, y);
      paint(0x40606a, left, y - 3, right - left, 1);
    }
  }

  private fitName(name: string, width: number): void {
    this.stop.setText(name);
    if (this.stop.width <= width) return;
    const length = Math.max(1, Math.floor(name.length * width / this.stop.width) - 1);
    this.stop.setText(name.slice(0, length).trimEnd() + '…');
  }
}
