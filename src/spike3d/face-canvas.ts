import { GUIDE, hex, pictureToGuide, sampleRegion, type Alignment, type Colour } from './face';
import { median } from './inflate';

// 3D TEST (spike): drawing face textures on a canvas, in the browser.

export const FACE_SIZE = 512;

export interface Picture {
  image: CanvasImageSource;
  width: number;
  height: number;
}

function canvas(size: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const element = document.createElement('canvas');
  element.width = size;
  element.height = size;
  const context = element.getContext('2d', { willReadFrequently: true });
  if (context === null) throw new Error('This browser cannot draw on a canvas');
  return [element, context];
}

export function drawAligned(
  context: CanvasRenderingContext2D,
  picture: Picture,
  alignment: Alignment,
  size: number,
): void {
  const m = pictureToGuide(alignment, picture.width, picture.height);
  context.save();
  context.setTransform(m.a * size, m.b * size, m.c * size, m.d * size, m.e * size, m.f * size);
  context.drawImage(picture.image, 0, 0, picture.width, picture.height);
  context.restore();
}

export function sampleColours(
  picture: Picture,
  alignment: Alignment,
): { skin: Colour; hair: Colour } {
  const size = 128;
  const [, context] = canvas(size);
  drawAligned(context, picture, alignment, size);
  const pixels = context.getImageData(0, 0, size, size).data;
  const found = { skin: [[], [], []] as number[][], hair: [[], [], []] as number[][] };
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const region = sampleRegion((x + 0.5) / size, (y + 0.5) / size);
      const i = (y * size + x) * 4;
      if (region === null || pixels[i + 3]! < 128) continue;
      for (let c = 0; c < 3; c++) found[region][c]!.push(pixels[i + c]!);
    }
  }
  const pick = (values: number[][], fallback: Colour): Colour =>
    values[0]!.length < 10
      ? fallback
      : [median(values[0]!), median(values[1]!), median(values[2]!)];
  return { skin: pick(found.skin, [241, 194, 145]), hair: pick(found.hair, [45, 32, 28]) };
}

// The picture itself on the face, fading softly into skin colour outside the
// oval.
export function photoFace(picture: Picture, alignment: Alignment, skin: Colour): HTMLCanvasElement {
  const [result, context] = canvas(FACE_SIZE);
  context.fillStyle = hex(skin);
  context.fillRect(0, 0, FACE_SIZE, FACE_SIZE);
  const [face, faceContext] = canvas(FACE_SIZE);
  drawAligned(faceContext, picture, alignment, FACE_SIZE);
  const [mask, maskContext] = canvas(FACE_SIZE);
  maskContext.filter = `blur(${FACE_SIZE * 0.025}px)`;
  maskContext.fillStyle = '#fff';
  maskContext.beginPath();
  const { oval } = GUIDE;
  maskContext.ellipse(
    oval.x * FACE_SIZE,
    oval.y * FACE_SIZE,
    oval.rx * FACE_SIZE * 0.92,
    oval.ry * FACE_SIZE * 0.92,
    0,
    0,
    Math.PI * 2,
  );
  maskContext.fill();
  faceContext.globalCompositeOperation = 'destination-in';
  faceContext.drawImage(mask, 0, 0);
  context.drawImage(face, 0, 0);
  return result;
}

// A cartoon face in the child's own skin and hair colours.
export function cartoonFace(skin: Colour, hair: Colour): HTMLCanvasElement {
  const [result, c] = canvas(FACE_SIZE);
  const s = FACE_SIZE;
  c.fillStyle = hex(skin);
  c.fillRect(0, 0, s, s);
  c.lineCap = 'round';
  for (const eye of GUIDE.eyes) {
    const x = eye.x * s;
    const y = eye.y * s;
    c.fillStyle = '#ffffff';
    c.beginPath();
    c.ellipse(x, y, s * 0.055, s * 0.07, 0, 0, Math.PI * 2);
    c.fill();
    c.fillStyle = '#3b2a20';
    c.beginPath();
    c.ellipse(x, y + s * 0.01, s * 0.036, s * 0.048, 0, 0, Math.PI * 2);
    c.fill();
    c.fillStyle = '#ffffff';
    c.beginPath();
    c.arc(x + s * 0.012, y - s * 0.012, s * 0.012, 0, Math.PI * 2);
    c.fill();
    c.strokeStyle = hex(hair);
    c.lineWidth = s * 0.018;
    c.beginPath();
    c.arc(x, y - s * 0.02, s * 0.07, Math.PI * 1.2, Math.PI * 1.8);
    c.stroke();
    c.fillStyle = 'rgba(240, 110, 120, 0.35)';
    c.beginPath();
    c.ellipse(
      x + (x < s / 2 ? -1 : 1) * s * 0.03,
      y + s * 0.13,
      s * 0.045,
      s * 0.03,
      0,
      0,
      Math.PI * 2,
    );
    c.fill();
  }
  c.strokeStyle = 'rgba(120, 70, 50, 0.6)';
  c.lineWidth = s * 0.012;
  c.beginPath();
  c.arc(s * 0.5, s * 0.585, s * 0.022, Math.PI * 0.15, Math.PI * 0.85);
  c.stroke();
  c.strokeStyle = '#8a3b3b';
  c.lineWidth = s * 0.016;
  c.beginPath();
  c.arc(GUIDE.mouth.x * s, (GUIDE.mouth.y - 0.06) * s, s * 0.08, Math.PI * 0.2, Math.PI * 0.8);
  c.stroke();
  return result;
}

// The lining-up view: the picture with the oval guide over it.
export function drawGuideView(
  context: CanvasRenderingContext2D,
  picture: Picture | null,
  alignment: Alignment,
  size: number,
): void {
  context.fillStyle = '#d8d4cc';
  context.fillRect(0, 0, size, size);
  if (picture) drawAligned(context, picture, alignment, size);
  const { oval, eyes, mouth } = GUIDE;
  context.save();
  context.fillStyle = 'rgba(20, 20, 30, 0.45)';
  context.beginPath();
  context.rect(0, 0, size, size);
  context.ellipse(oval.x * size, oval.y * size, oval.rx * size, oval.ry * size, 0, 0, Math.PI * 2);
  context.fill('evenodd');
  context.strokeStyle = '#ffffff';
  context.lineWidth = 2;
  context.setLineDash([6, 5]);
  context.beginPath();
  context.ellipse(oval.x * size, oval.y * size, oval.rx * size, oval.ry * size, 0, 0, Math.PI * 2);
  context.stroke();
  context.setLineDash([]);
  context.strokeStyle = '#ffe066';
  for (const point of [...eyes, mouth]) {
    context.beginPath();
    context.arc(point.x * size, point.y * size, size * 0.025, 0, Math.PI * 2);
    context.stroke();
  }
  context.restore();
}
