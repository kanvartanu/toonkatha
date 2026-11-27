import { useEffect, useRef, useState } from 'preact/hooks';
import { AssetLibrary } from '../engine/assets';
import type { PlaceholderBackground } from '../engine/backgrounds';
import { STAGE_WIDTH } from '../engine/layout';
import { checkMesh, type MeshReport } from '../engine/mesh/check';
import {
  buildCharacterMesh,
  buildWireframe,
  compareMeshToParts,
  type Comparison,
} from '../engine/mesh-view';
import { Stage } from '../engine/stage';

export type DebugMode = 'mesh' | null;

interface Props {
  background: PlaceholderBackground;
  characters: readonly string[];
  debug?: DebugMode;
}

export interface CharacterMeshReport extends MeshReport, Comparison {
  id: string;
}

// The mesh debug view passes when every character is fully covered, has no
// bad or overlapping triangles, and looks the same as its parts (under 1% of
// the pixels compared).
export const MAX_MESH_DIFFERENCE = 0.01;

export function meshReportPasses(report: CharacterMeshReport): boolean {
  return (
    report.triangles > 0 &&
    report.compared > 0 &&
    report.uncovered === 0 &&
    report.badTriangles === 0 &&
    report.overlapping === 0 &&
    report.difference < MAX_MESH_DIFFERENCE
  );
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
  const [reports, setReports] = useState<CharacterMeshReport[] | null>(null);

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
      let found: CharacterMeshReport[] | null = null;
      if (debug === 'mesh') {
        found = built.map(({ character, textures }) => {
          character.view.addChild(buildWireframe(character));
          return {
            id: character.art.id,
            ...checkMesh(character.mesh, character.drawing),
            ...compareMeshToParts(stage.renderer, character, textures),
          };
        });
      }
      stage.setCharacters(
        built.map(({ character }, index) => ({ view: character.view, x: spots[index] ?? 0 })),
      );
      setShownCharacters(built.length);
      setReports(found);
    })();
    return () => {
      cancelled = true;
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
      {reports && <MeshReportPanel reports={reports} />}
    </>
  );
}

function MeshReportPanel({ reports }: { reports: CharacterMeshReport[] }) {
  const passes = reports.every(meshReportPasses);
  return (
    <div class="debug-panel" data-testid="mesh-report" data-passes={String(passes)}>
      <strong>Mesh check: {passes ? 'pass' : 'FAIL'}</strong>
      {reports.map((report) => (
        <div key={report.id} data-testid={`mesh-report-${report.id}`}>
          {report.id}: {report.triangles} triangles, {report.vertices} points, uncovered{' '}
          {report.uncovered}, bad {report.badTriangles}, overlapping {report.overlapping},
          difference {(report.difference * 100).toFixed(2)}% of {report.compared} pixels
        </div>
      ))}
    </div>
  );
}
