import type { FederatedPointerEvent } from 'pixi.js';
import type { PuppetView } from '../engine/puppet-view';
import type { Stage } from '../engine/stage';

// Lets the pins of the given puppets be dragged with a finger or the mouse.
// Returns a function that stops it.
export function attachPinDragging(
  stage: Stage,
  puppets: readonly PuppetView[],
  onChange: () => void,
): () => void {
  const root = stage.app.stage;
  root.eventMode = 'static';
  root.hitArea = stage.app.screen;
  let active: { puppet: PuppetView; id: string } | null = null;

  for (const puppet of puppets) {
    puppet.onPinDown((id, event) => {
      active = { puppet, id };
      event.stopPropagation();
    });
  }
  const move = (event: FederatedPointerEvent) => {
    if (!active) return;
    active.puppet.dragPin(active.id, active.puppet.view.toLocal(event.global));
    onChange();
  };
  const end = () => {
    active = null;
  };
  root.on('globalpointermove', move);
  root.on('pointerup', end);
  root.on('pointerupoutside', end);
  return () => {
    root.off('globalpointermove', move);
    root.off('pointerup', end);
    root.off('pointerupoutside', end);
  };
}
