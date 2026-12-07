import { useEffect, useRef } from 'react';
import { CharacterId } from '../../shared/types';
import { drawCharacterPreview } from '../renderer';

interface Props {
  characterId: CharacterId;
  size?: number;
  animate?: boolean;
  className?: string;
}

export function CharacterCanvasIcon({
  characterId,
  size = 64,
  animate = false,
  className = '',
}: Props) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    if (!animate) {
      drawCharacterPreview(canvas, characterId, 0);
      return;
    }
    let raf = 0;
    const loop = (t: number) => {
      drawCharacterPreview(canvas, characterId, t);
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [characterId, animate]);

  return (
    <canvas
      ref={canvasRef}
      width={size}
      height={size}
      className={className}
      style={{ width: size, height: size }}
    />
  );
}
