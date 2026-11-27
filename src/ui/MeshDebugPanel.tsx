import type { MeshReport } from '../engine/mesh/check';
import type { Comparison } from '../engine/mesh-view';
import type { PuppetView } from '../engine/puppet-view';

export interface CharacterMeshReport extends MeshReport, Comparison {
  id: string;
}

// The mesh check passes when every character is fully covered, has no bad or
// overlapping triangles, and looks the same as its parts (under 1% of the
// pixels compared).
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

interface Props {
  reports: CharacterMeshReport[];
  puppets: PuppetView[];
}

// The debug panel: the mesh check from loading, and the live bend of each
// puppet. Pin positions on screen are listed in data-pins for the tests.
export function MeshDebugPanel({ reports, puppets }: Props) {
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
      <strong>Bend (drag the yellow pins)</strong>
      {puppets.map((puppet) => {
        const bend = puppet.report();
        const drag = puppet.lastDrag;
        const screen = Object.fromEntries(
          [...puppet.pins()].map(([id, at]) => {
            const point = puppet.view.toGlobal(at);
            return [id, { x: Math.round(point.x), y: Math.round(point.y) }];
          }),
        );
        return (
          <div
            key={puppet.character.art.id}
            data-testid={`bend-${puppet.character.art.id}`}
            data-pins={JSON.stringify(screen)}
            data-flipped={String(bend.flipped)}
            data-smallest={bend.smallestArea.toFixed(3)}
            data-last-fraction={drag ? drag.fraction.toFixed(3) : ''}
          >
            {puppet.character.art.id}: flipped {bend.flipped}, smallest triangle{' '}
            {(bend.smallestArea * 100).toFixed(0)}% of its size
            {drag && drag.fraction < 1
              ? `, last drag stopped at ${(drag.fraction * 100).toFixed(0)}% to keep the mesh safe`
              : ''}
          </div>
        );
      })}
    </div>
  );
}
