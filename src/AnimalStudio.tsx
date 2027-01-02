import { useEffect, useRef, useState } from 'react';
import { ArrowUpRight, Bone, Columns2, Pause, Play, RotateCcw, Snail } from 'lucide-react';
import { species, type Species } from './components/animalMotion';
import {
  createAnimalStage,
  variants,
  gaits,
  type StageOptions,
  type StageStats,
} from './components/animalStage';
import './AnimalStudio.css';

const initial: StageOptions = {
  selected: 'deer',
  variant: 0,
  gait: 1,
  paused: false,
  slow: false,
  bones: false,
  compare: false,
};

export default function AnimalStudio() {
  const host = useRef<HTMLDivElement>(null);
  const stage = useRef<ReturnType<typeof createAnimalStage> | null>(null);
  const [options, set] = useState(initial);
  const [stats, setStats] = useState<StageStats | null>(null);
  const [error, setError] = useState('');
  const { selected, compare, variant, gait, paused, slow, bones } = options;
  const change = (values: Partial<StageOptions>) => set((previous) => ({ ...previous, ...values }));
  useEffect(() => {
    try {
      const controller = createAnimalStage(host.current!, initial, (data, failure) => {
        setStats(data);
        setError(failure ? 'Impossibile caricare il modello.' : '');
      });
      stage.current = controller;
      return () => {
        controller.dispose();
        stage.current = null;
      };
    } catch {
      setError('Vista 3D non disponibile su questo dispositivo.');
    }
  }, []);
  useEffect(() => stage.current?.change(options), [options]);
  return (
    <main className="animal-studio">
      <header>
        <div>
          <span>LINGUS</span> <i /> Studio della fauna
        </div>
        <a href="?live3d=1">
          Valle 3D <ArrowUpRight size={16} />
        </a>
      </header>
      <section className="animal-stage">
        <div
          className="animal-canvas"
          ref={host}
          role="img"
          aria-label={compare ? 'Animali in scala comune' : species[selected].name + ' in 3D'}
        />
        <div className="animal-title">
          <h1>{compare ? 'In scala' : species[selected].name}</h1>
          <span role="status">
            {error ||
              (stats
                ? (compare ? 'Altezza massima ' : 'Altezza ') +
                  stats.height.toFixed(2).replace('.', ',') +
                  ' m  ·  ' +
                  (bones
                    ? stats.joints + ' ossa'
                    : Math.round(stats.triangles).toLocaleString('it-IT') + ' triangoli')
                : 'Caricamento…')}
          </span>
          {error && stage.current && (
            <button onClick={() => stage.current?.retry()}>Riprova</button>
          )}
        </div>
        <div className="animal-tools">
          <button
            type="button"
            title="Ripristina vista"
            aria-label="Ripristina vista"
            onClick={() => stage.current?.reset()}
          >
            <RotateCcw size={18} />
          </button>
          <button
            type="button"
            aria-pressed={bones}
            aria-label="Scheletro"
            title="Scheletro"
            onClick={() => change({ bones: !bones })}
          >
            <Bone size={18} />
          </button>
        </div>
        <div className="animal-help">Trascina per ruotare · Allarga per avvicinare</div>
      </section>
      <section className="animal-controls" aria-label="Controlli dello studio">
        <div className="animal-options" role="group" aria-label="Animale">
          {(Object.keys(species) as Species[]).map((kind) => (
            <button
              key={kind}
              aria-pressed={!compare && selected === kind}
              onClick={() => change({ selected: kind, compare: false })}
            >
              {species[kind].name}
            </button>
          ))}
        </div>
        <div className="animal-options" role="group" aria-label="Corporatura">
          {variants.map((v, i) => (
            <button
              key={v.name}
              aria-pressed={variant === i}
              onClick={() => change({ variant: i })}
            >
              {v.name}
            </button>
          ))}
        </div>
        <div className="animal-options animal-play" role="group" aria-label="Movimento">
          <button
            aria-label={paused ? 'Riprendi' : 'Pausa'}
            title={paused ? 'Riprendi' : 'Pausa'}
            onClick={() => change({ paused: !paused })}
          >
            {paused ? <Play size={18} /> : <Pause size={18} />}
          </button>
          {gaits.map((label, i) => (
            <button
              key={label}
              aria-pressed={gait === i}
              onClick={() => change({ gait: i, paused: false })}
            >
              {label}
            </button>
          ))}
          <button
            title="Rallentatore"
            aria-label="Rallentatore"
            aria-pressed={slow}
            onClick={() => change({ slow: !slow })}
          >
            <Snail size={18} />
          </button>
        </div>
        <button
          className="animal-compare"
          aria-pressed={compare}
          onClick={() => change({ compare: !compare })}
        >
          <Columns2 size={17} />
          {compare ? 'Torna al singolo animale' : 'Confronta tutte le specie'}
        </button>
      </section>
    </main>
  );
}
