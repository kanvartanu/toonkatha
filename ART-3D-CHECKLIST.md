# 3D character checklist

Use this for every 3D character: Bulu, Aloo, the animals, and later the parts for "Make your character". You can follow it yourself, or give it to an AI "image to 3D" tool or a 3D artist.

Put finished files in `MyCode\test-assets\3d\` and tell me the file names. I'll check each one and tell you exactly what's missing. Files in `test-assets` are never committed, so you can try things freely.

## 1. Rights (check first)

- [ ] You made the character yourself, or you have a licence to use it in a paid app.
- [ ] If an AI tool made the model, its terms allow commercial use of what it makes, on the plan you're using.
- [ ] Nothing is copied from another app, game, film or channel, even if that app lets you save or export it.

## 2. The file

- [ ] Format: **`.glb`**, the binary version of glTF 2.0, with everything in one file.
- [ ] Textures are inside the `.glb`, not separate files.
- [ ] No Draco compression for now. Plain or "meshopt" compression is fine.
- [ ] Size: **under 15 MB** per character. Under 8 MB is better.
- [ ] One character per file, standing on the ground, **facing the front**.
- [ ] File name: lowercase with dashes, such as `bulu.glb` or `aloo.glb`.

## 3. The model

- [ ] **Triangles:** 15,000 to 40,000 for a main character, under 15,000 for animals in the background. Most tools have a "reduce" or "decimate" option.
- [ ] **Textures:** at most 2048 × 2048 pixels, with one main colour texture. A normal map is optional.
- [ ] **Materials:** ordinary "standard" or "PBR" materials. No special shaders, as they won't come through.
- [ ] **Hair:** one sculpted solid shape, like chunky clay curls, not thousands of single strands. Strand hair can't run on a phone.
- [ ] **Eyes:** separate eyeballs if possible, so they can shine and look around.
- [ ] **Mouth:** a mouth shape that can open, with a dark inside, so the character can talk.
- [ ] **Clothes:** part of the same model and following the body. Separate floating pieces are fine for hats and glasses.
- [ ] **Scale:** any size is fine. The app scales characters itself.
- [ ] **Pose:** **T-pose** (arms straight out sideways) or **A-pose** (arms out and down at an angle). Not arms down against the body: that makes the skeleton fitting fail.

## 4. The skeleton (rig)

This is what makes good animation possible.

- [ ] **Human-shaped characters** (Bulu, Aloo, and animals that stand on two legs like Gajju) use a **standard human skeleton**. The easiest is a free auto-rigging tool that makes a "Mixamo-style" skeleton. Bone names like `mixamorig:Hips`, `Spine`, `LeftArm`, `LeftForeArm`, `LeftUpLeg` and `LeftLeg` work as they are. Other standard names, such as `LeftUpperArm` or `upper_arm.L`, also work.
- [ ] Must-have bones: hips, spine, chest, neck, head, both upper arms, forearms and hands, and both thighs, shins and feet.
- [ ] Nice to have: fingers, and bones for ears, tail and trunk, named clearly, such as `Tail1`, `Tail2`, `Trunk1`.
- [ ] **Four-legged animals** need their own animal skeleton and their own animations. Start with the two-legged characters.
- [ ] The skin follows the bones smoothly: bending an elbow must not tear or squash the body. Try one walk in the rigging tool before exporting.

## 5. Face shapes (blend shapes or "shape keys")

These let characters blink, talk and show feelings. The names don't have to match exactly; anything close works.

| Shape                               | Suggested name        | Needed?      |
| ----------------------------------- | --------------------- | ------------ |
| Both eyes closed                    | `blink` or `eyeBlink` | Must have    |
| Mouth open, as in "aa"              | `jawOpen` or `aa`     | Must have    |
| Big smile                           | `smile`               | Must have    |
| Mouth round, as in "oo"             | `oo`                  | Nice to have |
| Mouth wide, as in "ee"              | `ee`                  | Nice to have |
| Sad                                 | `sad`                 | Nice to have |
| Surprised (eyebrows up, mouth open) | `surprised`           | Nice to have |
| Angry (eyebrows down)               | `angry`               | Nice to have |

If a tool can't make face shapes, the character still works, but without blinking or talking. A 3D artist can add them later.

## 6. Movements (optional)

The app makes its own walk, wave, dance and idle moves for human-shaped characters. Moves inside the `.glb` file look better, and are used when present. Name each one after what it does:

- [ ] `idle` (standing and breathing)
- [ ] `walk`
- [ ] `run`
- [ ] `wave`
- [ ] `dance`
- [ ] `jump`
- [ ] `clap`
- [ ] `sit`
- [ ] `talk` (body only, small gestures)

From an animation library, export them **in place**, not moving forward: the app moves the character itself. Include them all in the same `.glb` as the character.

## 7. Style, so everything matches

- [ ] Soft, rounded, friendly shapes, like Bulu TV: big heads, big shiny eyes, small bodies.
- [ ] Bright, warm colours, with no very dark or neon areas.
- [ ] The same style for every character, including the "Make your character" parts.
- [ ] Faces are readable on a small phone screen: big eyes, a clear mouth.

## 8. "Make your character" parts (later)

For the child's own avatar, each choice is a separate small model that fits the same base body:

- base body and head (one per body type)
- hairstyles: short, curly, plaits, bun, patka, and so on
- outfits: t-shirt and shorts, frock, kurta, and so on
- extras: glasses, cap, bindi, bangles

Each part uses the base body's skeleton, so it moves with it. Skin, hair and clothes colours are changed by the app, so make each part in a light neutral colour.

## What happens when you send a file

I load it in the 3D test page and check, then report back:

1. that it opens, and its size, triangle count and texture sizes
2. which skeleton bones were found, and whether walk and wave look right
3. which face shapes were found, and whether blinking and talking work
4. its speed on your phone
