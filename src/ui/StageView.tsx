import { useEffect, useRef, useState } from 'preact/hooks';
import type { PlaceholderBackground } from '../engine/backgrounds';
import { Stage } from '../engine/stage';

interface Props {
  background: PlaceholderBackground;
}

export function StageView({ background }: Props) {
  const host = useRef<HTMLDivElement>(null);
  const [stage, setStage] = useState<Stage | null>(null);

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

  return (
    <div
      ref={host}
      class="stage"
      data-testid="stage"
      data-ready={stage ? 'true' : 'false'}
      data-background={stage ? background : ''}
    />
  );
}
