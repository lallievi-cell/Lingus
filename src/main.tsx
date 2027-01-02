import React from 'react';
import ReactDOM from 'react-dom/client';
import '@fontsource-variable/dm-sans';
import '@fontsource/libre-caslon-display';
import App from './App';
import './styles.css';
import './components/InterfaceTheme.css';
import './components/MobileLayout.css';
import './components/MobileComposer.css';
import './components/MobileVisual.css';
import './components/MobileComposition.css';
import './components/InterfacePolish.css';
import './components/FieldInterface.css';
import './components/ThoughtRail.css';
import './components/DioramaShell.css';
import './components/DioramaComposer.css';
import './components/ValleyJournals.css';

const preview = new URLSearchParams(window.location.search).get('preview') === 'three';
const characterPreview = new URLSearchParams(window.location.search).get('preview') === 'character';
const animalPreview = new URLSearchParams(window.location.search).get('preview') === 'animal';
const AnimalStudio = React.lazy(() => import('./AnimalStudio'));
const CharacterStudio = React.lazy(() => import('./CharacterStudio'));
const ThreePreview = React.lazy(() => import('./ThreePreviewEntry'));

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    {animalPreview ? (
      <React.Suspense fallback={<p>Caricamento Animal Studio…</p>}><AnimalStudio /></React.Suspense>
    ) : characterPreview ? (
      <React.Suspense fallback={<p>Caricamento Character Studio…</p>}><CharacterStudio /></React.Suspense>
    ) : preview ? (
      <React.Suspense fallback={<p>Caricamento anteprima 3D…</p>}>
        <ThreePreview />
      </React.Suspense>
    ) : (
      <App />
    )}
  </React.StrictMode>,
);
