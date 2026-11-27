# 3D test (spike)

This branch (`spike-3d`) is a quick test of whether ToonKatha could be 3D. It isn't part of the app, and the Day 1 to 7 work on `master` is unchanged. Day 8 hasn't started.

## How to see it

Run these in PowerShell:

```powershell
cd C:\Tanu\WorkArea\ToonKathaApp\MyCode
```

```powershell
git switch spike-3d
```

```powershell
npm ci
```

```powershell
npm run dev
```

Then open http://localhost:5173/3d.html in Chrome or Edge.

To see it on your phone, the phone and the computer must be on the same Wi-Fi:

1. Stop the dev server (Ctrl+C) and run `npm run dev:phone` instead.
2. Vite prints a "Network" address, such as `http://192.168.1.5:5173/`. On the phone, open that address with `3d.html` on the end.
3. The speed shows at the bottom of the panel, in frames a second. 30 or more is smooth.

`dev:phone` makes the dev server reachable from other devices on your Wi-Fi, so only use it at home and stop it when you're done.

To go back to the main work, run `git switch master`.

## What's on the page

- **Gajju, Mishti, a child and a drawing**, all in 3D with cartoon shading and outlines. Drag on the scene to look around them. Pinch or scroll to zoom.
- **Moves:** Stand, Walk, Wave, Dance and Walk in a circle. The cat's tail swings, the elephant's trunk curls and its ears flap.
- **Night,** with a moon and stars, and **Turn camera**.
- **The child's face:** one shared 3D body, with a face from a photo or a drawn face.
  - Choose a picture, then drag it and use Zoom and Turn so the face fills the oval and the eyes sit on the circles.
  - **Photo face** puts the picture itself on the head.
  - **Cartoon face** draws a cartoon face in the child's own skin and hair colours, read from the picture.
- **The child's drawing:** choose a photo of a drawing on plain paper. The paper is removed and the drawing is puffed up into a soft 3D shape, like a cushion, that hops and dances.

Everything happens in the browser. The page has a security rule that blocks it from sending anything to another server, and a test checks that.

## Findings

1. **3D works and runs offline.** Three.js 0.187.0 draws the scene, and none of its code sends data anywhere. On this computer the page runs at 60 frames a second. The real check is your phone (see above).
2. **MediaPipe was removed.** Google's MediaPipe face tracker (`@mediapipe/tasks-vision` 1.2.3) contains code that sends usage logs to `https://odml.pa.googleapis.com/v1/log`. That breaks "nothing may leave the phone", so it isn't used. The face is lined up by hand with an oval guide instead. That's private, needs no extra download, and also works for drawn faces, where face tracking would fail.
3. **Photo face:** it looks like the child from the front and from small angles. From the side it stretches, and the edge of the face shows on the head, because a front photo has no side information.
4. **Cartoon face:** it works from every angle and matches the cartoon world, but looks less like the child's exact face.
5. **Drawings:** inflating works for any drawing, fully on the device. The shape is always closed, with no holes; a test checks this on several shapes. A drawing has no joints, so it moves as one piece (hop, sway, spin, squash). It can't walk with separate legs unless we find the legs in the drawing.
6. **The placeholder 3D characters** are built from simple shapes in code, with joints. Turning a hand can't change the belly, and the cat's tail swings more than 45 degrees each way; tests check both. Real characters would be 3D models from an artist, with skeletons and animations.

## What would be reused if we go 3D

- From this test: the face guide and both face styles, the drawing inflater (which uses the Day 6 and 7 mesh code), the moves and joints, and the 3D stage.
- Unchanged: the story side (formats, seeded randomness, and later the story engine, narration and saving).
- Replaced: the 2D puppet bending from Days 6 and 7. The plan file would need rewriting from section 4 on, which I'd only do with your OK.

## Packages added on this branch

| Package        | Version | Type | Used for           |
| -------------- | ------- | ---- | ------------------ |
| `three`        | 0.187.0 | app  | 3D drawing (WebGL) |
| `@types/three` | 0.187.0 | dev  | Types for Three.js |

## Tests on this branch

- `tests/unit/spike3d.test.ts`: 19 tests covering finding a drawing on paper, inflating it into a closed shape, the moves, the joints, and lining up a face.
- `tests/e2e/spike3d.spec.ts`: 4 screen tests on phone and tablet:
  - the page draws, with no requests outside the app
  - the moves, night, the face styles and the camera work
  - chosen pictures are used
  - sending data to another server is blocked
