import { Application, Container } from 'pixi.js';
import { GROUND_Y, buildPlaceholderBackground, type PlaceholderBackground } from './backgrounds';
import { computeLayout, type StageLayout } from './layout';

export const LAYER_NAMES = ['background', 'characters', 'captions'] as const;
export type LayerName = (typeof LAYER_NAMES)[number];

const MAX_RESOLUTION = 2;

export class Stage {
  readonly app: Application;
  readonly world = new Container({ label: 'world' });
  readonly layers: Record<LayerName, Container>;
  private currentLayout: StageLayout;
  private currentBackground: PlaceholderBackground | null = null;

  private constructor(app: Application) {
    this.app = app;
    this.layers = {
      background: new Container({ label: 'background' }),
      characters: new Container({ label: 'characters' }),
      captions: new Container({ label: 'captions' }),
    };
    for (const name of LAYER_NAMES) this.world.addChild(this.layers[name]);
    app.stage.addChild(this.world);
    this.currentLayout = this.applyLayout();
    app.renderer.on('resize', () => {
      this.currentLayout = this.applyLayout();
    });
  }

  static async create(host: HTMLElement): Promise<Stage> {
    const app = new Application();
    await app.init({
      resizeTo: host,
      background: 0x000000,
      antialias: true,
      autoDensity: true,
      resolution: Math.min(window.devicePixelRatio || 1, MAX_RESOLUTION),
      preference: 'webgl',
    });
    app.canvas.setAttribute('data-testid', 'stage-canvas');
    host.appendChild(app.canvas);
    return new Stage(app);
  }

  get renderer() {
    return this.app.renderer;
  }

  get layout(): StageLayout {
    return this.currentLayout;
  }

  get background(): PlaceholderBackground | null {
    return this.currentBackground;
  }

  setBackground(name: PlaceholderBackground): void {
    if (name === this.currentBackground) return;
    for (const child of this.layers.background.removeChildren()) child.destroy({ children: true });
    this.layers.background.addChild(buildPlaceholderBackground(name));
    this.currentBackground = name;
  }

  // Replaces the characters on stage. Each one stands on the ground at its x.
  setCharacters(characters: readonly { view: Container; x: number }[]): void {
    for (const child of this.layers.characters.removeChildren()) child.destroy({ children: true });
    for (const { view, x } of characters) {
      view.position.set(x, GROUND_Y);
      this.layers.characters.addChild(view);
    }
  }

  destroy(): void {
    this.app.destroy({ removeView: true }, { children: true });
  }

  private applyLayout(): StageLayout {
    const { width, height } = this.app.screen;
    const layout = computeLayout(width, height);
    this.world.scale.set(layout.scale);
    this.world.position.set(layout.offsetX, layout.offsetY);
    return layout;
  }
}
