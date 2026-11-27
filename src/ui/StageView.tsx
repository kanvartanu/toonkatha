import { useEffect, useRef, useState } from 'preact/hooks';
import { AssetLibrary } from '../engine/assets';
import type { PlaceholderBackground } from '../engine/backgrounds';
import { STAGE_WIDTH } from '../engine/layout';
import { checkMesh } from '../engine/mesh/check';
import { buildCharacterMesh, compareMeshToParts } from '../engine/mesh-view';
import { PuppetView } from '../engine/puppet-view';
import { Stage } from '../engine/stage';
import { MeshDebugPanel, type CharacterMeshReport } from './MeshDebugPanel';
import { attachPinDragging } from './pin-dragging';

export type DebugMode = 'mesh' | null;

interface Props {
  background: PlaceholderBackground;
  characters: readonly string[];
  debug?: DebugMode;
}

interface DebugState {
  reports: CharacterMeshReport[];
  puppets: PuppetView[];
}

// Spreads the characters evenly around the middle of the stage.
export function characterSpots(count: number): number[] {
  const gap = 480;
  const first = STAGE_WIDTH / 2 - (gap * (count - 1)) / 2;
  return Array.from({ length: count }, (_, index) => first + index * gap);
}

export function StageView({ background, characters, debug = null }: Props) {
  const host = useRef<HTMLDivElement>(null);
  const [stage, setStage] = useState<Stage | null>(null);
  const [shownCharacters, setShownCharacters] = useState(0);
  const [debugState, setDebugState] = useState<DebugState | null>(null);
  const [, setBendCount] = useState(0);

  useEffect(() => {
    const element = host.current;
    if (!element) return;
    let cancelled = false;
    let created: Stage | null = null;
    Stage.create(element).then((result) => {
      if (cancelled) {
        result.destroy();
        return;
      }
      created = result;
      setStage(result);
    });
    return () => {
      cancelled = true;
      created?.destroy();
    };
  }, []);

  useEffect(() => {
    stage?.setBackground(background);
  }, [stage, background]);

  const characterKey = characters.join(',');
  useEffect(() => {
    if (!stage) return;
    let cancelled = false;
    let stopDragging: (() => void) | null = null;
    const ids = characterKey ? characterKey.split(',') : [];
    const spots = characterSpots(ids.length);
    (async () => {
      const library = await AssetLibrary.load(import.meta.env.BASE_URL);
      const loaded = await Promise.all(
        ids.map(async (id) => {
          const art = library.characterArt(id);
          return { art, textures: await library.loadCharacterTextures(art) };
        }),
      );
      if (cancelled) return;
      const built = loaded.map(({ art, textures }) => ({
        textures,
        character: buildCharacterMesh(stage.renderer, art, textures),
      }));
      let found: DebugState | null = null;
      if (debug === 'mesh') {
        found = {
          reports: built.map(({ character, textures }) => ({
            id: character.art.id,
            ...checkMesh(character.mesh, character.drawing),
            ...compareMeshToParts(stage.renderer, character, textures),
          })),
          puppets: built.map(({ character }) => new PuppetView(character, true)),
        };
        stopDragging = attachPinDragging(stage, found.puppets, () =>
          setBendCount((count) => count + 1),
        );
      }
      stage.setCharacters(
        built.map(({ character }, index) => ({ view: character.view, x: spots[index] ?? 0 })),
      );
      setShownCharacters(built.length);
      setDebugState(found);
    })();
    return () => {
      cancelled = true;
      stopDragging?.();
    };
  }, [stage, characterKey, debug]);

  return (
    <>
      <div
        ref={host}
        class="stage"
        data-testid="stage"
        data-ready={stage ? 'true' : 'false'}
        data-background={stage ? background : ''}
        data-characters={String(shownCharacters)}
      />
      {debugState && <MeshDebugPanel reports={debugState.reports} puppets={debugState.puppets} />}
    </>
  );
}
