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

- **Gajju, Mishti, a child and a drawing**, all in 3D. Drag on the scene to look around them. Pinch or scroll to zoom.
- **Two looks:** **Soft 3D** (the default) has smooth, softly lit surfaces, shiny eyes and soft shadows, like modern 3D cartoons. **Cartoon outlines** has flat shades with dark outlines. Everyone blinks.
- **Park or Room picture:** the room puts a picture behind the characters, with their shadows on its floor. Choose your own picture ("Own room picture"), such as one of your AI-made rooms; it stays on your computer.
- **3D character (.glb):** choose a real character file, made as described in `ART-3D-CHECKLIST.md`. The panel reports its size, triangles, which skeleton bones and face shapes were found, and the moves inside it. **Load test character** shows a stand-in made in code that goes through the same steps. A character with a human skeleton walks, waves and dances with the app's own moves, blinks, and talks when **Talk** is on. Moves stored in the file are used when their names match.
- **A character from a sheet of views:** choose a picture with the front, back and side views, left to right, on a plain light background ("Views sheet"), or open http://localhost:5173/3d.html?views=Bulu.jpg to build from a sheet in `test-assetsiews`. The page carves a rounded 3D shape from the outlines, paints it from the pictures, puts a human skeleton inside, and shows only that character, close up ("Only this character" switches back). It walks, waves and dances with the app's moves.
- **Make your character:** a separate window to build the child's avatar (skin, hair, hair colour, eyes, clothes, clothes colour and extras), turning live in 3D. **Colours from the face picture** suggests skin and hair colours from the chosen face picture. **Use this character** puts the avatar in the scene, and it's remembered on this device. The parts are placeholders made in code; real ones would be 3D models in the Bulu TV style.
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
6. **Real 3D characters can be moved by the app.** The test character arrives in a T-pose with a Mixamo-style skeleton, like files from free auto-rigging tools. The app finds its bones by name (Mixamo, Blender and other common names), brings the arms down, and walks, waves and dances it. It blinks, talks and smiles through its face shapes. All of this is tested.
7. **A character from a sheet of views works, as a stand-in.** Bulu was built from your sheet in under a second, on the device, with your exact colours, face, cap and clothes, and a 17-bone skeleton. Its limits:
   - Hollows no outline shows (under the chin, the eyes) are filled in, and the face is painted, not sculpted. The shadow under the chin shows as a dark patch.
   - Where the arms join the t-shirt, small tears open at the armpit when an arm lifts high, because arm and body are carved as one surface there.
   - No face shapes, so no blinking or talking.
   - About 90,000 triangles, more than the checklist's budget, so it needs checking on your phone.

   For the final characters, a model from an AI 3D tool or an artist will still look and move better.

8. **The look is now the art's job.** With the soft lighting, the remaining gap to Bulu TV is the characters themselves: sculpted models with proper faces and hair. See `ART-3D-CHECKLIST.md`.
9. **The placeholder 3D characters** are built from simple shapes in code, with joints. Turning a hand can't change the belly, and the cat's tail swings more than 45 degrees each way; tests check both. Real characters would be 3D models from an artist, with skeletons and animations.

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
- `tests/unit/spike3d-real.test.ts`: 16 tests covering finding skeleton bones by their names from different tools, bringing the arms down from a T-pose, walking and waving a real skeleton, face shapes (blink, talk, smile), fitting a loaded character to the stage, using moves from the file, and the avatar maker (every option builds, stands on the ground, and only real options are accepted from saved data).
- `tests/unit/spike3d-views.test.ts`: 8 tests covering finding views on a sheet (and leaving small extras out), keeping small light areas while opening big closed-off gaps, measuring the crotch, arms and neck, the skeleton, the size, that parts that move apart never share a triangle, and that the surface faces outwards.
- `tests/e2e/spike3d.spec.ts`: 8 screen tests on phone and tablet:
  - the page draws, with no requests outside the app
  - the moves, night, the face styles and the camera work
  - chosen pictures are used
  - sending data to another server is blocked
  - a .glb character file is read, with its 17 bones and its face shapes
  - the avatar choices show at once, are used, and are remembered after a reload
  - a room picture works in both looks
  - a character is built from a sheet of views, with 17 bones
