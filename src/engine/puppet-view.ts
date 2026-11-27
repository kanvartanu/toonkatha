import { Container, Graphics, type FederatedPointerEvent } from 'pixi.js';
import type { Point } from '../formats/common';
import { drawWireframe, type CharacterMesh } from './mesh-view';
import { skeletonFromParts } from './puppet/from-parts';
import { Puppet, type DragResult } from './puppet/puppet';
import { posedPins } from './puppet/skeleton';
import type { BendReport } from './puppet/skin';

const PIN_RADIUS = 7;

// A character mesh that bends with its pins. With `showPins`, the pins can be
// dragged and the bones and triangles are drawn on top (the debug view).
export class PuppetView {
  readonly character: CharacterMesh;
  readonly puppet: Puppet;
  readonly overlay = new Container({ label: 'pins' });
  private readonly wireframe = new Graphics({ label: 'wireframe' });
  private readonly bones = new Graphics({ label: 'bones' });
  private readonly handles = new Map<string, Graphics>();
  lastDrag: DragResult | null = null;

  constructor(character: CharacterMesh, showPins = false) {
    this.character = character;
    this.puppet = new Puppet(
      character.vertices,
      character.mesh.indices,
      skeletonFromParts(character.art),
    );
    if (showPins) {
      this.overlay.addChild(this.wireframe, this.bones);
      for (const pin of this.puppet.skeleton.pins) {
        const handle = new Graphics({ label: `pin-${pin.id}` })
          .circle(0, 0, PIN_RADIUS)
          .fill({ color: pin.parent === null ? 0xf08c00 : 0xffd43b })
          .stroke({ width: 2, color: 0x212529 });
        handle.eventMode = 'static';
        handle.cursor = 'grab';
        this.handles.set(pin.id, handle);
        this.overlay.addChild(handle);
      }
      character.view.addChild(this.overlay);
    }
    this.redraw();
  }

  get view(): Container {
    return this.character.view;
  }

  // Pin positions in character units, in the current pose.
  pins(): Map<string, Point> {
    return posedPins(this.puppet.skeleton, this.puppet.pose);
  }

  dragPin(id: string, target: Point): DragResult {
    this.lastDrag = this.puppet.dragPin(id, target);
    this.redraw();
    return this.lastDrag;
  }

  report(): BendReport {
    return this.puppet.check(this.puppet.pose);
  }

  onPinDown(listener: (id: string, event: FederatedPointerEvent) => void): void {
    for (const [id, handle] of this.handles) {
      handle.on('pointerdown', (event: FederatedPointerEvent) => listener(id, event));
    }
  }

  private redraw(): void {
    const { meshView } = this.character;
    meshView.vertices = this.puppet.bent.slice();
    if (this.handles.size === 0) return;
    drawWireframe(this.wireframe, this.character.mesh.indices, this.puppet.bent);
    const pins = this.pins();
    this.bones.clear();
    for (const pin of this.puppet.skeleton.pins) {
      if (pin.parent === null) continue;
      const from = pins.get(pin.parent) as Point;
      const to = pins.get(pin.id) as Point;
      this.bones.moveTo(from.x, from.y).lineTo(to.x, to.y);
    }
    this.bones.stroke({ width: 3, color: 0x212529, alpha: 0.8 });
    for (const [id, handle] of this.handles) {
      const at = pins.get(id) as Point;
      handle.position.set(at.x, at.y);
    }
  }
}
