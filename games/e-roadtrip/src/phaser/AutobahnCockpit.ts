import type * as Phaser from 'phaser';
import type { HighwayDisplay } from '../ui/HighwayDisplay';

export const COCKPIT_HEIGHT_PX = 116;
export const COCKPIT_PADDING_PX = 12;
const COCKPIT_WORLD_Y = 16000;

export function cockpitViewport(width: number, height: number) {
  const dashHeight = Math.min(COCKPIT_HEIGHT_PX, Math.max(1, height - 1));
  const roadHeight = Math.max(1, height - dashHeight);
  return { roadHeight, dashHeight, panelWidth: Math.max(1, Math.min(width - 12, 650)), roadZoomY: roadHeight / Math.max(1, height) };
}

export function cockpitReadoutLayout(width: number, height: number) {
  const viewport = cockpitViewport(width, height);
  const { panelWidth, dashHeight } = viewport;
  const x = Math.round((width - panelWidth) / 2);
  const screen = { x: x + 6, y: 10, width: panelWidth - 12, height: dashHeight - 20 };
  const narrow = width < 340;
  const compact = width < 480;
  const sidePadding = narrow ? 6 : COCKPIT_PADDING_PX;
  const left = screen.x + sidePadding;
  const right = screen.x + screen.width - sidePadding;
  const top = screen.y + COCKPIT_PADDING_PX;
  const bottom = screen.y + screen.height - COCKPIT_PADDING_PX;
  const gap = narrow ? 4 : compact ? 5 : 8;
  const span = right - left - 3 * gap;
  const batteryWidth = Math.max(37, Math.round(span * .16));
  const speedWidth = Math.max(narrow ? 70 : 74, Math.round(span * (compact ? .24 : .27)));
  const scaleWidth = Math.max(62, Math.round(span * .19));
  const stopWidth = Math.max(0, span - batteryWidth - speedWidth - scaleWidth);
  const stopX = left + batteryWidth + gap;
  const speedX = stopX + stopWidth + gap;
  const scaleX = speedX + speedWidth + gap;
  return { ...viewport, x, screen, left, right, top, bottom, gap, hitHeight: 56,
    stopX, speedX, scaleX, batteryWidth, stopWidth, speedWidth, scaleWidth };
}

export class AutobahnCockpit {
  private readonly frame: Phaser.GameObjects.Container;
  private readonly panels: Phaser.GameObjects.Graphics;
  private readonly camera: Phaser.Cameras.Scene2D.Camera;
  private readonly caption: Phaser.GameObjects.Text;
  private readonly battery: Phaser.GameObjects.Text;
  private readonly needs: Phaser.GameObjects.Text;
  private width = 0;
  private layout?: ReturnType<typeof cockpitReadoutLayout>;
  private state?: HighwayDisplay;
  private light = false;

  constructor(private readonly scene: Phaser.Scene) {
    this.camera = scene.cameras.add(0, 0, 1, 1);
    this.camera.setScroll(0, COCKPIT_WORLD_Y).setBackgroundColor('#101923');
    this.frame = scene.add.container(0, COCKPIT_WORLD_Y).setVisible(false);
    scene.cameras.main.ignore(this.frame);

    this.panels = scene.add.graphics();
    this.frame.add(this.panels);
    this.caption = this.text('AKKU', 10, '#a5c3ca');
    this.battery = this.text('', 21, '#ecfff9');
    this.needs = this.text('', 11, '#ffd79a');
  }

  public resize(width: number, height: number): ReturnType<typeof cockpitReadoutLayout> {
    this.width = width;
    const layout = cockpitReadoutLayout(width, height);
    this.layout = layout;
    const { roadHeight, dashHeight, roadZoomY } = layout;
    // Compress the visible road into its own viewport. World coordinates and traffic stay the same.
    this.scene.cameras.main.setViewport(0, 0, width, roadHeight).setZoom(1, roadZoomY).centerOn(width / 2, height / 2);
    this.camera.setViewport(0, roadHeight, width, dashHeight);
    this.draw();
    return layout;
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
    if (!state || !this.layout) return;
    const { x, panelWidth: w, dashHeight: h, screen, left, right, top, bottom, gap,
      stopX, speedX, scaleX, batteryWidth } = this.layout;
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
    for (const col of [stopX, speedX, scaleX]) paint(0x355665, col - gap / 2, top, 1, 44);
    paint(0x2b4853, left, top + 41, batteryWidth, 7);
    paint(state.socPct < 15 ? 0xf99894 : 0x53d6b5, left, top + 41, Math.round(batteryWidth * state.socPct / 100), 7);

    this.caption.setPosition(left, top);
    this.battery.setPosition(left, top + 13).setText(state.socText);
    this.battery.setScale(Math.min(1, batteryWidth / Math.max(1, this.battery.width)), 1);
    this.needs.setText(state.needs).setVisible(!!state.needs);
    if (state.needs) {
      this.needs.setPosition(stopX, bottom - this.needs.height);
      this.needs.setScale(Math.min(1, (right - stopX) / Math.max(1, this.needs.width)), 1);
    }
  }
}
