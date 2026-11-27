import { useEffect, useRef, useState } from 'preact/hooks';
import { AssetLibrary } from '../engine/assets';
import type { PlaceholderBackground } from '../engine/backgrounds';
import { buildCharacterView } from '../engine/character-view';
import { STAGE_WIDTH } from '../engine/layout';
import { Stage } from '../engine/stage';

interface Props {
  background: PlaceholderBackground;
  characters: readonly string[];
}

// Spreads the characters evenly around the middle of the stage.
export function characterSpots(count: number): number[] {
  const gap = 480;
  const first = STAGE_WIDTH / 2 - (gap * (count - 1)) / 2;
  return Array.from({ length: count }, (_, index) => first + index * gap);
}

export function StageView({ background, characters }: Props) {
  const host = useRef<HTMLDivElement>(null);
  const [stage, setStage] = useState<Stage | null>(null);
  const [shownCharacters, setShownCharacters] = useState(0);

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
    const ids = characterKey ? characterKey.split(',') : [];
    const spots = characterSpots(ids.length);
    (async () => {
      const library = await AssetLibrary.load(import.meta.env.BASE_URL);
      const views = await Promise.all(
        ids.map(async (id, index) => {
          const art = library.characterArt(id);
          const textures = await library.loadCharacterTextures(art);
          return { view: buildCharacterView(art, textures), x: spots[index] ?? 0 };
        }),
      );
      if (cancelled) {
        for (const { view } of views) view.destroy({ children: true });
        return;
      }
      stage.setCharacters(views);
      setShownCharacters(views.length);
    })();
    return () => {
      cancelled = true;
    };
  }, [stage, characterKey]);

  return (
    <div
      ref={host}
      class="stage"
      data-testid="stage"
      data-ready={stage ? 'true' : 'false'}
      data-background={stage ? background : ''}
      data-characters={String(shownCharacters)}
    />
  );
}
