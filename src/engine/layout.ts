// The stage is designed at a fixed size. The safe area always fits on screen;
// wider or taller screens see more of the background around it.
export const STAGE_WIDTH = 1600;
export const STAGE_HEIGHT = 900;

// Backgrounds are drawn bigger than the safe area so they cover every screen
// shape from 4:3 tablets to 21:9 phones without gaps.
export const BACKGROUND_WIDTH = 2400;
export const BACKGROUND_HEIGHT = 1200;

export interface Rect {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface StageLayout {
  scale: number;
  offsetX: number;
  offsetY: number;
  // The part of the stage (in stage units) that is visible on screen.
  visible: Rect;
}

export function computeLayout(screenWidth: number, screenHeight: number): StageLayout {
  if (!(screenWidth > 0 && screenHeight > 0)) {
    throw new Error(
      `computeLayout: screen size must be positive, got ${screenWidth}x${screenHeight}`,
    );
  }
  const scale = Math.min(screenWidth / STAGE_WIDTH, screenHeight / STAGE_HEIGHT);
  const offsetX = (screenWidth - STAGE_WIDTH * scale) / 2;
  const offsetY = (screenHeight - STAGE_HEIGHT * scale) / 2;
  const visible = {
    x: (0 - offsetX) / scale,
    y: (0 - offsetY) / scale,
    width: screenWidth / scale,
    height: screenHeight / scale,
  };
  return { scale, offsetX, offsetY, visible };
}

export function backgroundCovers(visible: Rect): boolean {
  const left = (STAGE_WIDTH - BACKGROUND_WIDTH) / 2;
  const top = (STAGE_HEIGHT - BACKGROUND_HEIGHT) / 2;
  return (
    visible.x >= left &&
    visible.y >= top &&
    visible.x + visible.width <= left + BACKGROUND_WIDTH &&
    visible.y + visible.height <= top + BACKGROUND_HEIGHT
  );
}
