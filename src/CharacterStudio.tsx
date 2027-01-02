import { useEffect, useRef, useState } from 'react';
import {
  ArrowUpRight,
  Bone,
  ChevronLeft,
  ChevronRight,
  Pause,
  Play,
  RotateCcw,
  Snail,
} from 'lucide-react';
import { peopleNames, type Body } from './components/personModel';
import {
  createPersonStage,
  gestures,
  initialPerson,
  type PersonOptions,
} from './components/personStage';
import './AnimalStudio.css';
import './CharacterStudio.css';

const actions = Object.keys(gestures) as PersonOptions['kind'][];
const bodies = Object.keys(peopleNames) as Body[];

export default function CharacterStudio() {
  const host = useRef<HTMLDivElement>(null);
  const stage = useRef<ReturnType<typeof createPersonStage> | null>(null);
  const [options, set] = useState(initialPerson);
  const [status, report] = useState('Caricamento…');
  const { body, kind, paused, bones, slow } = options;
  const change = (v: Partial<PersonOptions>) => set((o) => ({ ...o, ...v }));
  const cycle = (step: number) =>
    change({
      kind: actions[(actions.indexOf(kind) + step + actions.length) % actions.length],
      paused: false,
    });
  useEffect(() => {
    try {
      const engine = createPersonStage(host.current!, initialPerson, report);
      stage.current = engine;
      return () => {
        engine.dispose();
        stage.current = null;
      };
    } catch {
      report('Vista 3D non disponibile su questo dispositivo.');
    }
  }, []);
  useEffect(() => stage.current?.change(options), [options]);
  return (
    <main className="animal-studio people-studio">
      <header>
        <div>
          <span>LINGUS</span>
          <i /> Abitanti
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
          aria-label={peopleNames[body] + ' · ' + gestures[kind]}
        />
        <div className="animal-title">
          <h1>{peopleNames[body]}</h1>
          <span role="status">{status || (bones ? '19 ossa · ' : '') + gestures[kind]}</span>
          {status === 'Modello non disponibile' && (
            <button onClick={() => stage.current?.retry()}>Riprova</button>
          )}
        </div>
        <div className="animal-tools">
          <button
            aria-label="Ripristina vista"
            title="Ripristina vista"
            onClick={() => stage.current?.reset()}
          >
            <RotateCcw size={18} />
          </button>
          <button
            aria-label="Scheletro"
            title="Scheletro"
            aria-pressed={bones}
            onClick={() => change({ bones: !bones })}
          >
            <Bone size={18} />
          </button>
        </div>
        <div className="animal-help">Trascina per ruotare · Allarga per avvicinare</div>
      </section>
      <section className="animal-controls" aria-label="Controlli dello studio">
        <div className="animal-options people-model" role="group" aria-label="Abitante">
          {bodies.map((b) => (
            <button key={b} aria-pressed={body === b} onClick={() => change({ body: b })}>
              {peopleNames[b]}
            </button>
          ))}
        </div>
        <div className="animal-options people-action">
          <button aria-label="Gesto precedente" onClick={() => cycle(-1)}>
            <ChevronLeft size={20} />
          </button>
          <select
            aria-label="Gesto"
            value={kind}
            onChange={(e) =>
              change({ kind: e.target.value as PersonOptions['kind'], paused: false })
            }
          >
            {actions.map((k) => (
              <option key={k} value={k}>
                {gestures[k]}
              </option>
            ))}
          </select>
          <button aria-label="Gesto successivo" onClick={() => cycle(1)}>
            <ChevronRight size={20} />
          </button>
        </div>
        <div className="animal-options people-play">
          <button onClick={() => change({ paused: !paused })}>
            {paused ? <Play size={17} /> : <Pause size={17} />}
            {paused ? 'Riprendi' : 'Pausa'}
          </button>
          <button aria-pressed={slow} onClick={() => change({ slow: !slow })}>
            <Snail size={18} />
            Rallenta
          </button>
        </div>
      </section>
    </main>
  );
}
