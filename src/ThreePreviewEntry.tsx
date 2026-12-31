import { useMemo } from 'react';
import { createGame } from './game/engine';
import { ThreeTerrainPreview } from './components/ThreeTerrainPreview';

export default function ThreePreviewEntry() {
  const state = useMemo(() => createGame(6842, 'guided'), []);
  return (
    <main style={{ width: '100vw', height: '100dvh', position: 'relative' }}>
      <ThreeTerrainPreview state={state} />
      <div
        style={{
          position: 'absolute',
          top: 12,
          left: 12,
          padding: 12,
          background: '#1c3028',
          color: '#eee7d8',
        }}
      >
        <strong>Lingus — anteprima tecnica 3D</strong>
        <p>Scena di verifica, non una partita salvata.</p>
        <a href={window.location.pathname} style={{ color: '#e7bd7d' }}>
          Torna al gioco
        </a>
      </div>
    </main>
  );
}
