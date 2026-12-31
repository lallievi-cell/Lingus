import { useMemo, useState } from 'react';
import { createGame } from './game/engine';
import { seasonStart, seasonLength } from './game/calendar';
import { ThreeTerrainPreview } from './components/ThreeTerrainPreview';

export default function ThreePreviewEntry() {
  const base = useMemo(() => createGame(6842, 'guided'), []);
  const [season, setSeason] = useState(0);
  const [phase, setPhase] = useState(0.33);
  const [weather, setWeather] = useState('clear');
  const [expanded, setExpanded] = useState(true);
  const state = useMemo(() => ({
    ...base,
    time: seasonStart(base, season) + seasonLength(base, season) * phase,
    disasters: {
      ...base.disasters,
      storm: weather === 'storm',
      blizzard: weather === 'blizzard',
      drought: weather === 'drought',
      lightning: false,
    },
  }), [base, season, phase, weather]);
  const controlStyle = { background: '#263b32', color: '#eee7d8', border: '1px solid #667c69', borderRadius: 6, padding: '7px 8px', minWidth: 0 };
  return (
    <main style={{ width: '100vw', height: '100dvh', position: 'relative' }}>
      <ThreeTerrainPreview state={state} />
      <div style={{
        position: 'absolute', top: 12, left: 12, right: 12, maxWidth: 390,
        padding: 12, background: '#1c3028ee', color: '#eee7d8',
        borderRadius: 12, border: '1px solid #667c69',
      }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
          <strong>Lingus — Studio ambientale</strong>
          <button type="button" style={controlStyle} onClick={() => setExpanded(!expanded)} aria-expanded={expanded}>
            {expanded ? 'Riduci' : 'Espandi'}
          </button>
        </div>
        {expanded && <>
          <p style={{ fontSize: 12, margin: '8px 0' }}>Scena di verifica indipendente dai salvataggi.</p>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
            <label style={{ display: 'grid', gap: 4, fontSize: 12 }}>Stagione
              <select style={controlStyle} value={season} onChange={(e) => setSeason(Number(e.target.value))}>
                {['Primavera', 'Estate', 'Autunno', 'Inverno'].map((name, i) => <option key={name} value={i}>{name}</option>)}
              </select>
            </label>
            <label style={{ display: 'grid', gap: 4, fontSize: 12 }}>Meteo
              <select style={controlStyle} value={weather} onChange={(e) => setWeather(e.target.value)}>
                <option value="clear">Sereno</option><option value="storm">Temporale</option>
                <option value="blizzard">Tormenta</option><option value="drought">Siccità</option>
              </select>
            </label>
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 4, marginTop: 10 }}>
            {[['Alba', 0.02], ['Giorno', 0.33], ['Tramonto', 0.64], ['Notte', 0.85]].map(([name, value]) =>
              <button key={name} type="button" style={{ ...controlStyle, borderColor: phase === value ? '#e7bd7d' : '#667c69' }} onClick={() => setPhase(Number(value))}>{name}</button>)}
          </div>
          <label style={{ display: 'grid', gap: 4, fontSize: 12, marginTop: 10 }}>Fase del ciclo
            <input type="range" min="0" max="0.99" step="0.01" value={phase} onChange={(e) => setPhase(Number(e.target.value))} />
          </label>
          <a href={window.location.pathname + '?live3d=1'} style={{ color: '#e7bd7d', fontSize: 12 }}>Torna alla partita</a>
        </>}
      </div>
    </main>
  );
}
