import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState, type DragEvent } from 'react';
import {
  ArrowRight,
  ArrowUpRight,
  AudioLines,
  BookOpen,
  ChevronDown,
  ChevronRight,
  CircleHelp,
  Clock3,
  Compass,
  Download,
  Flame,
  Heart,
  History,
  Hammer,
  Home,
  Leaf,
  MapPin,
  MessageCircle,
  Pause,
  Pencil,
  Play,
  Plus,
  RotateCcw,
  Save,
  Settings2,
  Shield,
  Sparkles,
  Sun,
  TreePine,
  Undo2,
  Upload,
  Users,
  Volume2,
  VolumeX,
  Wind,
  X,
  Zap,
} from 'lucide-react';
import { WorldMap } from './components/WorldMap';
const LiveThreeMap = lazy(() =>
  import('./components/ThreeTerrainPreview').then((module) => ({
    default: module.ThreeTerrainPreview,
  })),
);
import { MapTargetEmblem } from './components/MapTargetEmblem';
import { mapOrderFeedback, type MapOrderFeedback } from './components/mapOrderFeedback';
import { WorldAtlas, worldRegionLabel } from './components/WorldAtlas';
import { SaveRecoveryPanel } from './components/SaveRecoveryPanel';
import { SessionStatus } from './components/SessionStatus';
import { AudioSettings } from './components/AudioSettings';
import { useAudioPreferences } from './components/useAudioPreferences';
import { KnowledgeLineage } from './components/KnowledgeLineage';
import { DiscoveryConsequence } from './components/DiscoveryConsequence';
import { BuildDetails } from './components/BuildDetails';
import { InterfaceSettings } from './components/InterfaceSettings';
import { useInterfacePreferences } from './components/useInterfacePreferences';
import { PlaytestSummary } from './components/PlaytestSummary';
import { usePlaytestRecord } from './components/usePlaytestRecord';
import { browserSaves, useSessionSafety } from './session/useSessionSafety';
import { CampInventoryPanel } from './components/CampInventoryPanel';
import {
  describeAbility,
  formatVisibleNumber,
  describeHealth,
  describeHunger,
  describePeople,
} from './components/semanticReadability';
import { TribeMemberCard } from './components/TribeMemberCard';
import { WorkTeamPicker } from './components/WorkTeamPicker';
import {
  lastCustodianLabel,
  lifeStageLabel,
  physicalWarnings,
  sexLabel,
  unitLifeHint,
  visibleUnitName,
} from './components/unitReadability';
import { entityTargetPresentation, targetPresentation } from './components/targetPresentation';
import { BrandMark, Glyph } from './components/Glyph';
import { Modal } from './components/Modal';
import { LexiconPanel } from './components/LexiconPanel';
import {
  MapPicker,
  freshMapSeed,
  mapSeedValid,
  parseMapSeed,
  type MapChoice,
} from './components/MapPicker';
import { GrowthReadiness, IndividualGrowthReadiness } from './components/GrowthReadiness';
import { GuidedCouncil, CouncilRules } from './components/GuidedCouncil';
import { getCalendar, hasOpeningBalance, seasonStart } from './game/calendar';
import { getWorldSize, REGION_WORLD_SIZE } from './game/worldDimensions';
import { regionOfUnit, switchWorldRegion } from './game/worldRuntime';
import { resolveUnitSex } from './game/demography';
import { TeachingPanel } from './components/TeachingPanel';
import { MobileActionDock } from './components/MobileActionDock';
import { MobileWordPalette } from './components/MobileWordPalette';
import { useMobileViewport } from './components/useMobileViewport';
import { ContextualWordShelf } from './components/ContextualWordShelf';
import { ContextualDiscoveryNotice } from './components/ContextualDiscoveryNotice';
import { contextualDiscoveryKey, newContextualDiscoveries } from './game/contextualDiscovery';
import { SurvivalAdvisor } from './components/SurvivalAdvisor';
import { TaskOutcomes } from './components/TaskOutcomes';
import { getSurvivalAdvice } from './game/survivalAdvice';
import { appendTaskOutcomes, observeTaskOutcomes, type TaskOutcome } from './game/taskOutcomes';
import {
  allAdultsAnchor,
  isAllAdultsAnchor,
  recallTribe,
  selectableTribeAdults,
  tribeRecallDestination,
} from './game/tribeControl';
import { isCustomGroupAnchor } from './game/tribeSelection';
import { canRecallSpark } from './game/knowledgeRecovery';
import { canPrepareBriefLesson } from './game/teaching';
import { ForeignPressure } from './components/ForeignPressure';
import { resolveForeignUltimatum } from './game/foreignPolicy';
import { OpeningGuide } from './components/OpeningGuide';
import { OrderPreview } from './components/OrderPreview';
import { SeasonReadiness } from './components/SeasonReadiness';
import { BuildingWorkStatus, UnitWorkStatus } from './components/WorkStatus';
import {
  matchesTribeFilter,
  matchesTribeTask,
  type TribeFilter,
  type TribeTask,
} from './game/workDiagnostics';
import {
  acknowledgedTribeEventIds,
  forgottenWordHint,
  TribeEvents,
} from './components/TribeEvents';
import './components/Onboarding.css';
import './components/QualityOfLife.css';
import './components/SyntaxAssistant.css';
import { CivilizationPanel, type CivilizationMode } from './components/CivilizationPanel';
import { playerPopulation } from './game/imperial';
import { orderAcknowledged } from './game/commandAcknowledgement';
import { hasBuilding, isPlayerBuilding } from './game/runtime';
import {
  canTransmitWord,
  CUSTODIAN_RISK_LABELS,
  getCustodianStatuses,
  type CustodianStatus,
} from './game/custodianStatus';
import { BUILDING_NAMES, ERA_NAMES, INNATE_WORDS, WORD_ORDER, WORDS } from './game/content';
import {
  cognitiveSlots,
  compileSentence,
  createGame,
  dismissCampfire,
  getDogmaVectors,
  getObjective,
  getSeason,
  hasWord,
  inscribeDogma,
  issueCommand,
  parseGame,
  previewDogma,
  prepareCampfireCouncil,
  prepareBriefLesson,
  recallSpark,
  removeDogma,
  solveSpark,
} from './game/engine';
import type { GameState, Spark, Target, WordKind } from './game/types';
import { getSyntaxSuggestions, phraseRecallIssue, STARTER_PHRASES } from './game/syntaxAssistant';
import { useGameAudio } from './components/useGameAudio';
import type { AudioListener } from './audio/worldAudio';
import { Phrasebook } from './components/Phrasebook';
import { rememberPhrase, phraseKey } from './game/phrasebook';
import './components/PhrasebookAccess.css';

type Panel =
  | 'welcome'
  | 'guide'
  | 'lexicon'
  | 'settings'
  | 'campfire'
  | 'dogma'
  | 'restart'
  | 'milestone'
  | 'spark'
  | 'word-help'
  | 'readiness'
  | 'stocks'
  | 'recovery'
  | 'work-team'
  | 'world-atlas'
  | CivilizationMode
  | null;
const KIND_NAMES: Record<WordKind, string> = {
  S: 'Soggetto',
  V: 'Azione',
  O: 'Materia',
  M: 'Concetto',
  C: 'Condizione',
};

function loadEventPause(defaultValue: boolean) {
  try {
    const value = localStorage.getItem('lingus.pause-events');
    return value === null ? defaultValue : value === 'true';
  } catch {
    return defaultValue;
  }
}

function timeLabel(time: number) {
  return `${Math.floor(time / 60)
    .toString()
    .padStart(2, '0')}:${Math.floor(time % 60)
    .toString()
    .padStart(2, '0')}`;
}

function App() {
  const { interfacePreferences, setInterfacePreferences } = useInterfacePreferences();
  const { mobile, keyboardOpen } = useMobileViewport();
  const [wordBankRequest, setWordBankRequest] = useState(0);
  const [wordBankCloseRequest, setWordBankCloseRequest] = useState(0);
  const [wordBankOpen, setWordBankOpen] = useState(false);
  const [wordBankMode, setWordBankMode] = useState<'closed' | 'compact' | 'catalog'>('closed');
  const [editingSlot, setEditingSlot] = useState<number | null>(null);
  const onWordBankOpenChange = useCallback((open: boolean) => {
    setWordBankOpen(open);
    if (!open) setEditingSlot(null);
  }, []);
  const [initialSave] = useState(() => browserSaves.load());
  const [recoveryLoad, setRecoveryLoad] = useState(initialSave);
  const [game, setGame] = useState<GameState>(
    () => initialSave.game ?? createGame(freshMapSeed(), 'guided', 'random', REGION_WORLD_SIZE),
  );
  const [mapSession, setMapSession] = useState(0);
  const [showLiveThree, setShowLiveThree] = useState(() =>
    new URLSearchParams(window.location.search).get('live3d') === '1',
  );
  const [panel, setPanel] = useState<Panel>(() =>
    initialSave.issue ? 'recovery' : game.started ? null : 'welcome',
  );
  const [sentence, setSentence] = useState<string[]>([]);
  const [executorId, setExecutorId] = useState<string | undefined>();
  const [groupAnchor, setGroupAnchor] = useState<Target>({ type: 'point', ...game.home });
  const [selectingGroup, setSelectingGroup] = useState(false);
  const [target, setTarget] = useState<Target | null>(null);
  const [mobileTargetDetailsOpen, setMobileTargetDetailsOpen] = useState(false);
  const mapTargetToggleRef = useRef<HTMLButtonElement>(null);
  const [tab, setTab] = useState<'tribe' | 'chronicle'>('tribe');
  const [tribeFilter, setTribeFilter] = useState<TribeFilter>('all');
  const [tribeSort, setTribeSort] = useState<'original' | 'urgent'>('original');
  const [tribeTask, setTribeTask] = useState<TribeTask>('any');
  const [helpWordId, setHelpWordId] = useState<string | null>(null);
  const [councilInspection, setCouncilInspection] = useState(false);
  const [filter, setFilter] = useState<WordKind | 'all' | 'compatible'>('compatible');
  const [wordSearch, setWordSearch] = useState('');
  const [mobileSection, setMobileSection] = useState<'map' | 'tribe' | 'discovery'>('map');
  const [sparkId, setSparkId] = useState<string | null>(null);
  const [puzzle, setPuzzle] = useState<string[]>([]);
  const [puzzleFeedback, setPuzzleFeedback] = useState<{
    chosen: string[];
    correct: boolean[];
  } | null>(null);
  const [dogmaTarget, setDogmaTarget] = useState('C_01');
  const [dogmaVector, setDogmaVector] = useState('M_01');
  const [toast, setToast] = useState('');
  const [discoveryToastWord, setDiscoveryToastWord] = useState<string | null>(null);
  const [contextualNotices, setContextualNotices] = useState<string[]>([]);
  const contextualSnapshot = useRef({ game, session: mapSession });
  const [newMode, setNewMode] = useState<'guided' | 'classic'>(game.playMode ?? 'guided');
  const [newMap, setNewMap] = useState<MapChoice>(
    game.world ? 'world' : (game.mapGeneration?.mode ?? (game.started ? 'random' : 'seed-zero')),
  );
  const [newSeed, setNewSeed] = useState(
    game.world
      ? String(game.world.seed)
      : game.mapGeneration
        ? String(game.mapGeneration.seed)
        : '',
  );
  const newMapValid = newMap === 'seed-zero' || mapSeedValid(newSeed);
  const [pauseOnEvents, setPauseOnEvents] = useState(() =>
    loadEventPause(game.playMode === 'guided'),
  );
  const [dismissedEvents, setDismissedEvents] = useState<Set<string>>(() => new Set());
  const [focusRequest, setFocusRequest] = useState<{ x: number; y: number; nonce: number }>();
  const pendingPersonInspection = useRef<string | null>(null);
  const eventSnapshot = useRef(new Set((game.tribeEvents ?? []).map((event) => event.id)));
  const sparkSnapshot = useRef(
    new Set(game.sparks.filter((spark) => !spark.deferred).map((spark) => spark.id)),
  );
  const { audioPreferences, setAudioPreferences, sound, setSound } = useAudioPreferences();
  const [lexiconSearch, setLexiconSearch] = useState('');
  const [selectedTeachingWord, setSelectedTeachingWord] = useState<string>();
  const [hasSeenMilestone, setHasSeenMilestone] = useState(!!game.victory);
  const [phrasebookTab, setPhrasebookTab] = useState<
    'all' | 'construction' | 'recent' | 'favorites' | null
  >(null);
  const phrasebookTrigger = useRef<HTMLElement | null>(null);
  const [taskOutcomes, setTaskOutcomes] = useState<TaskOutcome[]>([]);
  const outcomeSnapshot = useRef(game);
  const [orderFeedback, setOrderFeedback] = useState<MapOrderFeedback | null>(null);
  const [pronunciationPulse, setPronunciationPulse] = useState(0);
  const fileInput = useRef<HTMLInputElement>(null);
  const sentenceSlotsRef = useRef<HTMLDivElement>(null);
  const previousSentenceLength = useRef(0);
  const personDetailsRef = useRef<HTMLDivElement>(null);
  // Reading replaces the map only on phones. Suspend the timer without changing
  // the player's pause choice, including pauses raised by session safety.
  const simulationSuspended = !!panel || (mobile && mobileSection !== 'map');
  const mapRegionKey = `${mapSession}:${game.world?.activeRegionId ?? 'local'}`;
  const audioListener = useRef<AudioListener | null>(null);
  const { unlockFromGesture } = useGameAudio(game, sound, {
    ambience: !simulationSuspended,
    sessionKey: mapRegionKey,
    levels: audioPreferences,
    listenerRef: audioListener,
  });
  const { saveStatus, saveNow, recordSaveResult, backgroundPause, dismissBackgroundPause } =
    useSessionSafety(game, setGame, initialSave, simulationSuspended);
  const playtest = usePlaytestRecord(game, mapSession, { paused: simulationSuspended });
  const season = getSeason(game);
  const slots = cognitiveSlots(game);
  const numbered = hasWord(game, 'O_08');
  const individuality = hasWord(game, 'S_02');
  const stockQuantity = (value: number, feminine = false) =>
    numbered
      ? formatVisibleNumber(value)
      : value <= 0
        ? feminine
          ? 'Esaurita'
          : 'Esaurito'
        : value < 5
          ? feminine
            ? 'Scarsa'
            : 'Scarso'
          : value < 20
            ? feminine
              ? 'Discreta'
              : 'Discreto'
            : 'Abbondante';
  const voiceMax = hasWord(game, 'S_07') ? 5 : 3;
  const voiceLabel = numbered
    ? `${Math.floor(game.voice)}/${voiceMax}`
    : game.voice < 1
      ? 'Esaurita'
      : game.voice >= voiceMax
        ? 'Piena'
        : 'Disponibile';
  const known = WORD_ORDER.filter((id) => hasWord(game, id));
  const unreadEvents = (game.tribeEvents ?? []).filter((event) => !dismissedEvents.has(event.id));
  const objective = getObjective(game);
  const survivalAdvice = getSurvivalAdvice(game);
  const compilation = compileSentence(game, sentence, target ?? undefined);
  const needsOrderTarget = compilation.requiresTarget && !target;
  const orderUsesVoice = !['law', 'dogma', 'tradition'].includes(compilation.kind ?? 'direct');
  const needsOrderVoice = compilation.valid && orderUsesVoice && game.voice < 1;
  const commandFeedback = !compilation.valid
    ? compilation.message
    : needsOrderTarget
      ? 'Scegli un bersaglio sulla mappa.'
      : needsOrderVoice
        ? 'Voce esaurita. Attendi che si ricarichi.'
        : compilation.message;
  const bankSentence = mobile && editingSlot !== null ? sentence.slice(0, editingSlot) : sentence;
  const syntax = getSyntaxSuggestions(game, bankSentence);
  const compatibleWords = new Set(syntax.tokenIds);
  const recentPhrases = (game.phrasebook ?? [])
    .filter((entry) => entry.lastUsedAt !== undefined)
    .sort((a, b) => (b.lastUsedAt ?? 0) - (a.lastUsedAt ?? 0))
    .slice(0, 8)
    .map((entry) => entry.tokens);
  const shownPhrases = recentPhrases.length
    ? recentPhrases
    : STARTER_PHRASES.filter((phrase) => !phraseRecallIssue(game, phrase));
  const ownedBuildings = game.buildings.filter((b) => isPlayerBuilding(game, b));
  const currentSpark = game.sparks.find((s) => !s.deferred && s.id === sparkId);
  const nextSpark = game.sparks.find((spark) => !spark.deferred);
  const queuedIntuitions = game.sparks.filter((spark) => spark.deferred).length;
  const suggestedWordIds = useMemo(() => {
    const set = new Set<string>();
    if (!target) return set;
    if (target.type === 'entity') {
      const ent = game.entities.find((e) => e.id === target.id);
      if (!ent) return set;
      if (ent.kind === 'tree') {
        set.add('O_03');
        set.add('V_04');
        set.add('V_03');
      } else if (ent.kind === 'berries') {
        set.add('V_02');
        set.add('V_04');
      } else if (ent.kind === 'stone') {
        set.add('O_02');
        set.add('V_04');
      } else if (['deer', 'wolf', 'alpha', 'mammoth'].includes(ent.kind)) {
        set.add('V_03');
        set.add('O_04');
        set.add('M_01');
      } else if (ent.kind === 'fishery') {
        set.add('V_04');
        set.add('O_04');
      } else if (
        ent.kind === 'corpse' ||
        ['meat', 'fish', 'cookedFish'].includes(ent.resource ?? '')
      ) {
        set.add('V_02');
        set.add('V_04');
        set.add('O_06');
      }
    } else if (target.type === 'point') {
      if (game.home && Math.hypot(target.x - game.home.x, target.y - game.home.y) <= 10) {
        set.add('O_01');
        set.add('V_01');
        set.add('V_05');
      } else {
        set.add('V_01');
      }
    } else if (target.type === 'building') {
      const b = game.buildings.find((item) => item.id === target.id);
      if (b?.kind === 'campfire') {
        set.add('O_05');
        set.add('V_04');
        set.add('O_03');
      }
      if (b?.kind === 'harbor') {
        set.add('V_06');
        set.add('O_03');
        set.add('O_01');
      }
    } else if (target.type === 'boat') {
      set.add('V_01');
      set.add('V_04');
      set.add('O_01');
      set.add('M_02');
    }
    return set;
  }, [target, game.entities, game.buildings, game.home]);
  const selectedUnit = target?.type === 'unit' ? game.units.find((u) => u.id === target.id) : null;
  const selectedEntity =
    target?.type === 'entity' ? game.entities.find((e) => e.id === target.id) : null;
  const selectedBuilding =
    target?.type === 'building' ? game.buildings.find((b) => b.id === target.id) : null;
  const targetDetails = targetPresentation(game, target);
  const targetHasMaritimeControls =
    game.mapGeneration?.maritimeRules === 1 &&
    (target?.type === 'boat' ||
      (target?.type === 'building' &&
        game.buildings.some(
          (building) =>
            building.id === target.id &&
            building.kind === 'harbor' &&
            building.completed !== false &&
            (!building.cityId ||
              game.cities.some(
                (city) => city.id === building.cityId && city.factionId === 'player',
              )),
        )));
  const targetSelectionKey = target
    ? `${target.type}:${target.id ?? `${Math.round(target.x)},${Math.round(target.y)}`}:${target.regionId ?? ''}`
    : '';
  useEffect(() => {
    setMobileTargetDetailsOpen(false);
  }, [targetSelectionKey, mobile]);
  useEffect(() => {
    if (!targetDetails || wordBankOpen) setMobileTargetDetailsOpen(false);
  }, [targetDetails, wordBankOpen]);
  const observedWorldRegion = useRef(game.world?.activeRegionId);
  useEffect(() => {
    const regionId = game.world?.activeRegionId;
    if (observedWorldRegion.current === regionId) return;
    observedWorldRegion.current = regionId;
    if (!regionId) return;
    const inspected = game.units.find(
      (unit) => unit.id === pendingPersonInspection.current && unit.hp > 0,
    );
    pendingPersonInspection.current = null;
    // Crossing changes local coordinates. A selection anchored at the old edge
    // must follow the real arriving party rather than point outside its group.
    const boat =
      groupAnchor.type === 'boat'
        ? game.boats?.find((entry) => entry.id === groupAnchor.id && entry.hp > 0)
        : undefined;
    const companion = game.units.find(
      (unit) =>
        unit.hp > 0 &&
        unit.age >= 4 &&
        !unit.boatId &&
        (!unit.factionId || unit.factionId === 'player'),
    );
    const point = inspected ?? boat ?? companion ?? game.home;
    setGroupAnchor(
      boat && !inspected
        ? { type: 'boat', id: boat.id, x: boat.x, y: boat.y }
        : { type: 'point', x: point.x, y: point.y },
    );
    setTarget(
      inspected ? { type: 'unit', id: inspected.id, x: inspected.x, y: inspected.y } : null,
    );
    setSentence([]);
    setExecutorId(
      inspected && (!inspected.factionId || inspected.factionId === 'player')
        ? inspected.id
        : undefined,
    );
    setSelectingGroup(false);
    setMobileTargetDetailsOpen(false);
    setOrderFeedback(null);
    setPhrasebookTab(null);
    setTaskOutcomes([]);
    outcomeSnapshot.current = game;
    setFocusRequest({ x: point.x, y: point.y, nonce: Date.now() });
    closeWordBank();
    setMobileSection(inspected ? 'tribe' : 'map');
    if (inspected) {
      setTab('tribe');
      setTribeFilter('all');
      setTribeTask('any');
      setPanel(null);
    }
  }, [game.world?.activeRegionId]);
  const targetName = selectedUnit
    ? hasWord(game, 'S_02')
      ? selectedUnit.name
      : 'Un compagno'
    : selectedEntity
      ? (entityTargetPresentation(game, selectedEntity)?.label ?? 'Risorsa')
      : selectedBuilding
        ? BUILDING_NAMES[selectedBuilding.kind]
        : target?.type === 'city'
          ? game.cities.find((c) => c.id === target.id)?.name
          : target?.type === 'battalion'
            ? (game.battalions.find((b) => b.id === target.id)?.name ?? 'Un battaglione')
            : target?.type === 'boat'
              ? (targetDetails?.label ?? 'Imbarcazione')
              : target
                ? target.regionId && game.world
                  ? `Confine verso ${worldRegionLabel(game, game.world.regions[target.regionId]?.x ?? Number(target.regionId.split(':')[0]), game.world.regions[target.regionId]?.y ?? Number(target.regionId.split(':')[1])).toLocaleLowerCase('it')}`
                  : (targetDetails?.label ?? 'Punto sulla mappa')
                : null;
  const commandComposed = compilation.valid && !needsOrderTarget && !needsOrderVoice;
  const commandStatus =
    sentence.length < 2
      ? 'draft'
      : needsOrderTarget
        ? 'target'
        : needsOrderVoice
          ? 'voice'
          : commandComposed
            ? 'ready'
            : 'invalid';
  const livingUnits = game.units.filter(
    (u) => u.hp > 0 && (u.factionId === undefined || u.factionId === 'player'),
  );
  const custodianStatuses = getCustodianStatuses(game);
  const custodianByUnit = new Map(custodianStatuses.map((status) => [status.unitId, status]));
  const endangeredCustodian = !game.urbanized
    ? custodianStatuses.find((status) => status.risk !== 'safe')
    : undefined;
  const selectedCustodian = selectedUnit ? custodianByUnit.get(selectedUnit.id) : undefined;
  const filteredUnits = livingUnits.filter(
    (unit) =>
      matchesTribeFilter(game, unit, tribeFilter, new Set(custodianByUnit.keys())) &&
      matchesTribeTask(unit, tribeTask),
  );
  if (tribeSort === 'urgent') {
    const priority = (unit: (typeof livingUnits)[number]) =>
      (unit.temp <= 20 ? 8 : 0) +
      (unit.hunger >= 95 ? 8 : unit.hunger >= 75 ? 3 : 0) +
      (unit.hp <= 30 ? 8 : 0) +
      (custodianByUnit.get(unit.id)?.risk === 'critical'
        ? 4
        : custodianByUnit.get(unit.id)?.risk === 'ageing'
          ? 1
          : 0);
    filteredUnits.sort((a, b) => priority(b) - priority(a));
  }
  const transmissionHint = (status: CustodianStatus) => {
    if (!hasWord(game, 'O_05')) return 'Proteggi questa memoria finché potrai tramandarla.';
    if (!hasBuilding(game, 'campfire')) return 'Per tramandare serve un falò acceso.';
    if (game.attention < 10)
      return canPrepareBriefLesson(game)
        ? 'Puoi preparare una lezione con il legno già nelle scorte.'
        : 'Apri il Falò per scegliere una parola e scoprire cosa serve per insegnarla.';
    if (!status.wordIds.some((id) => canTransmitWord(game, id)))
      return 'Non ci sono allievi disponibili per queste parole.';
    return 'Un nuovo custode può tenere viva questa memoria.';
  };
  const peopleCount = playerPopulation(game);
  const avgHunger = livingUnits.length
    ? livingUnits.reduce((n, u) => n + u.hunger, 0) / livingUnits.length
    : 0;
  const tribeInDanger = livingUnits.some(
    (unit) => unit.temp <= 20 || unit.hunger >= 75 || unit.hp <= 30,
  );
  const tribeCondition = livingUnits.some((unit) => unit.temp <= 20)
    ? 'Freddo intenso'
    : livingUnits.some((unit) => unit.hunger >= 95)
      ? 'Fame estrema'
      : livingUnits.some((unit) => unit.hp <= 30)
        ? 'Salute critica'
        : avgHunger > 75
          ? 'Affamata'
          : livingUnits.some((unit) => unit.hunger >= 75)
            ? 'Qualcuno ha fame'
            : avgHunger > 45
              ? 'In cerca di cibo'
              : 'Al sicuro';
  const sacredTargets = known.filter((id) => getDogmaVectors(id).some((v) => hasWord(game, v)));
  const activeDogmaTarget = sacredTargets.includes(dogmaTarget)
    ? dogmaTarget
    : (sacredTargets[0] ?? '');
  const sacredVectors = getDogmaVectors(activeDogmaTarget).filter((id) => hasWord(game, id));
  const activeDogmaVector = sacredVectors.includes(dogmaVector)
    ? dogmaVector
    : (sacredVectors[0] ?? '');
  const dogmaPreview = previewDogma(activeDogmaTarget, activeDogmaVector);

  const notify = useCallback((message: string, wordId?: string) => {
    setDiscoveryToastWord(wordId ?? null);
    setToast(message);
  }, []);
  const closePanel = useCallback(() => {
    setSelectedTeachingWord(undefined);
    setPanel(null);
    setPuzzle([]);
  }, []);
  const closeRecovery = useCallback(
    () => setPanel(game.started ? null : 'welcome'),
    [game.started],
  );

  useEffect(() => {
    const previous = contextualSnapshot.current;
    contextualSnapshot.current = { game, session: mapSession };
    if (previous.session !== mapSession || game.time < previous.game.time) {
      setContextualNotices([]);
      return;
    }
    const learned = newContextualDiscoveries(previous.game, game);
    setContextualNotices((current) => {
      const live = current.filter(
        (id) =>
          hasWord(game, id) &&
          game.time - (game.eventTimes[contextualDiscoveryKey(id)] ?? -Infinity) <= 18,
      );
      return learned.length
        ? [...new Set([...live, ...learned])]
        : live.length === current.length
          ? current
          : live;
    });
  }, [game, mapSession]);

  useEffect(() => {
    const previous = outcomeSnapshot.current;
    outcomeSnapshot.current = game;
    const incoming = observeTaskOutcomes(previous, game);
    if (incoming.length) setTaskOutcomes((current) => appendTaskOutcomes(current, incoming));
  }, [game]);

  useEffect(() => {
    if (editingSlot !== null && editingSlot >= sentence.length) setEditingSlot(null);
  }, [editingSlot, sentence.length]);

  useEffect(() => {
    const lengthChanged = previousSentenceLength.current !== sentence.length;
    previousSentenceLength.current = sentence.length;
    // Replacing a word keeps its position in view; only advancing/removing a
    // slot or explicitly choosing another one should move the phone strip.
    if (mobile && !lengthChanged && editingSlot === null) return;
    const strip = sentenceSlotsRef.current;
    if (!strip || strip.scrollWidth <= strip.clientWidth) return;
    const next = strip.children[editingSlot ?? Math.min(sentence.length, slots - 1)] as
      | HTMLElement
      | undefined;
    if (!next) return;
    const visible = strip.getBoundingClientRect(),
      slot = next.getBoundingClientRect();
    if (slot.right > visible.right) strip.scrollLeft += slot.right - visible.right;
    else if (slot.left < visible.left) strip.scrollLeft += slot.left - visible.left;
  }, [sentence, slots, mobile, editingSlot]);

  useEffect(() => {
    if (target?.type === 'unit')
      (
        personDetailsRef.current?.closest('.tribe-member') ?? personDetailsRef.current
      )?.scrollIntoView({ block: 'nearest' });
  }, [target?.type, target?.id, mobileSection]);

  useEffect(() => {
    const events = game.tribeEvents ?? [];
    const fresh = events.some((event) => !eventSnapshot.current.has(event.id));
    const idea = game.sparks.some(
      (spark) => !spark.deferred && !sparkSnapshot.current.has(spark.id),
    );
    eventSnapshot.current = new Set(events.map((event) => event.id));
    sparkSnapshot.current = new Set(
      game.sparks.filter((spark) => !spark.deferred).map((spark) => spark.id),
    );
    if (pauseOnEvents && game.started && (fresh || idea))
      setGame((current) => (current.paused ? current : { ...current, paused: true }));
  }, [game.tribeEvents, game.sparks, game.started, pauseOnEvents]);

  useEffect(() => {
    try {
      localStorage.setItem('lingus.pause-events', String(pauseOnEvents));
    } catch {
      /* Optional preference. */
    }
  }, [pauseOnEvents]);

  useEffect(() => {
    if (panel !== 'spark' || !puzzleFeedback) return;
    const timeout = window.setTimeout(closePanel, 2400);
    return () => window.clearTimeout(timeout);
  }, [panel, puzzleFeedback, closePanel]);

  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(() => setToast(''), 4500);
    return () => window.clearTimeout(timer);
  }, [toast]);

  useEffect(() => {
    if (
      game.gameOver &&
      panel &&
      panel !== 'restart' &&
      panel !== 'settings' &&
      panel !== 'recovery'
    ) {
      setPanel(null);
      return;
    }
    if (!game.campfirePending && councilInspection) setCouncilInspection(false);
    if (game.campfirePending && !panel && !game.gameOver && !councilInspection)
      setPanel('campfire');
    if (game.victory && !hasSeenMilestone && !panel) {
      setHasSeenMilestone(true);
      setPanel('milestone');
    }
  }, [
    game.campfirePending,
    game.victory,
    game.gameOver,
    hasSeenMilestone,
    panel,
    councilInspection,
  ]);

  useEffect(() => {
    const keydown = (e: KeyboardEvent) => {
      if (
        (e.target as HTMLElement).matches('input,textarea,select') ||
        panel ||
        phrasebookTab !== null
      )
        return;
      // A focused control keeps native Enter/Space activation. Recalling a
      // phrase or choosing a word must never also pronounce the old sentence.
      if (
        ['Enter', 'NumpadEnter', 'Space'].includes(e.code) &&
        (e.target as HTMLElement).closest('button,a,summary,[role="button"]')
      )
        return;
      if (e.code === 'Enter' || e.code === 'NumpadEnter') {
        if (game.started && sentence.length >= 2 && !game.campfirePending && !game.gameOver) {
          e.preventDefault();
          pronounce();
        }
      }
      if (e.code === 'Backspace' || e.code === 'Delete') {
        if (sentence.length > 0) {
          e.preventDefault();
          setSentence((s) => s.slice(0, -1));
        }
      }
      if (e.code === 'Space') {
        e.preventDefault();
        setGame((g) => ({ ...g, paused: !g.paused }));
      }
      if (e.code === 'Escape') {
        setSentence([]);
        setTarget(null);
      }
      if (['Digit1', 'Digit2', 'Digit3'].includes(e.code)) {
        const speed = [1, 2, 4][Number(e.code.slice(-1)) - 1] as 1 | 2 | 4;
        setGame((g) => ({ ...g, speed }));
      }
    };
    window.addEventListener('keydown', keydown);
    return () => window.removeEventListener('keydown', keydown);
  }, [panel, sentence, game, target, executorId, groupAnchor, phrasebookTab]);

  function addWord(id: string, fromPalette = false) {
    if (mobile && editingSlot !== null && editingSlot < sentence.length) {
      const next = sentence.map((word, index) => (index === editingSlot ? id : word));
      setSentence(next);
      setEditingSlot(null);
      setWordSearch('');
      const completion = getSyntaxSuggestions(game, next);
      if (fromPalette && completion.isComplete && !completion.hasContinuations) closeWordBank();
      return;
    }
    if (sentence.length >= slots) {
      notify(
        'Non ci sono altri spazi nella frase. Modifica una parola o amplia il linguaggio della tribù.',
      );
      return;
    }
    const next = [...sentence, id];
    setSentence(next);
    setWordSearch('');
    const completion = getSyntaxSuggestions(game, next);
    if (fromPalette && completion.isComplete && !completion.hasContinuations) closeWordBank();
  }

  function closeWordBank() {
    setWordBankCloseRequest((request) => request + 1);
    setEditingSlot(null);
  }

  useEffect(() => {
    if (mobile && (panel || mobileSection !== 'map')) closeWordBank();
  }, [mobile, panel, mobileSection]);

  useEffect(() => {
    if (panel || (mobile && mobileSection !== 'map')) setPhrasebookTab(null);
  }, [panel, mobile, mobileSection]);

  function editSentenceSlot(index: number) {
    setPhrasebookTab(null);
    if (!mobile) {
      if (sentence[index]) setSentence((current) => current.filter((_, at) => at !== index));
      return;
    }
    setEditingSlot(sentence[index] ? index : null);
    setWordSearch('');
    setFilter('compatible');
    setWordBankRequest((request) => request + 1);
  }

  function dropWord(e: DragEvent, at?: number) {
    e.preventDefault();
    const id = e.dataTransfer.getData('application/lingus-word');
    if (!hasWord(game, id)) return;
    if (at !== undefined && at < sentence.length)
      setSentence((s) => s.map((word, index) => (index === at ? id : word)));
    else addWord(id);
  }

  function handleSetGroupAnchor(anchor: Target) {
    setGroupAnchor(anchor);
    setSelectingGroup(false);
    notify(
      numbered
        ? 'Il gruppo comprende gli adulti entro 15 m dal punto scelto.'
        : 'Il gruppo comprende gli adulti vicini al punto scelto.',
    );
  }

  function chooseAllAdults() {
    setGroupAnchor(allAdultsAnchor(game));
    setSelectingGroup(false);
    notify('Selezionati gli adulti disponibili, anche lontani.');
  }

  function gatherAtCamp() {
    setOrderFeedback(null);
    const destination = tribeRecallDestination(game);
    const trace = { assignedUnitIds: [] as string[] };
    const next = recallTribe(game, trace);
    const success = orderAcknowledged(game, next);
    setGame(success ? rememberPhrase(next, ['S_01', 'V_01']) : next);
    if (success) {
      setOrderFeedback(mapOrderFeedback(game, next, trace));
      setGroupAnchor(allAdultsAnchor(game));
      setFocusRequest({ ...destination, nonce: Date.now() });
      setMobileSection('map');
    }
    notify(
      success
        ? 'Richiamo inviato: gli adulti si dirigono al riparo più protetto vicino al campo.'
        : next.logs[0]?.id !== game.logs[0]?.id
          ? (next.logs[0]?.text ?? 'Il richiamo non può essere eseguito.')
          : 'Non ci sono adulti disponibili per il richiamo.',
    );
  }

  function applyRecentPhrase(words: string[]) {
    const issue = phraseRecallIssue(game, words);
    if (issue) {
      notify(issue);
      return;
    }
    setSentence([...words]);
    setTarget(null);
    setPhrasebookTab(null);
    closeWordBank();
    const check = compileSentence(game, words);
    notify(
      `Frase richiamata: ${words.map((id) => WORDS[id].label).join(' · ')}.${check.valid ? ' Scegli o verifica il bersaglio, poi pronuncia.' : ` ${check.message}`}`,
    );
  }

  function focusTarget(picked: Target, inspect = false) {
    setTarget(picked);
    setSelectingGroup(false);
    if (
      picked.id &&
      ((picked.type === 'unit' &&
        game.units.some(
          (u) => u.id === picked.id && u.hp > 0 && (!u.factionId || u.factionId === 'player'),
        )) ||
        (picked.type === 'city' &&
          game.cities.some((c) => c.id === picked.id && c.factionId === 'player')) ||
        (picked.type === 'battalion' &&
          game.battalions.some((b) => b.id === picked.id && b.factionId === 'player')))
    )
      setExecutorId(picked.id);
    setFocusRequest({ x: picked.x, y: picked.y, nonce: Date.now() });
    setMobileSection(inspect ? 'tribe' : 'map');
    if (inspect) setTab('tribe');
  }

  function inspectPerson(id: string) {
    const unit = game.units.find((u) => u.id === id && u.hp > 0);
    if (unit) {
      focusTarget({ type: 'unit', id, x: unit.x, y: unit.y }, true);
      return;
    }
    const regionId = regionOfUnit(game, id);
    if (!regionId) return;
    const next = switchWorldRegion(game, regionId);
    if (next === game || !next.units.some((person) => person.id === id && person.hp > 0)) return;
    pendingPersonInspection.current = id;
    setGame(next);
  }

  function focusWorldRegion(regionId: string) {
    const next = switchWorldRegion(game, regionId);
    if (next === game) return;
    setGame(next);
    setTarget(null);
    setSentence([]);
    setExecutorId(undefined);
    const companion = next.units.find(
      (unit) => unit.hp > 0 && (!unit.factionId || unit.factionId === 'player'),
    );
    setGroupAnchor({
      type: 'point',
      x: companion?.x ?? next.home.x,
      y: companion?.y ?? next.home.y,
    });
    setSelectingGroup(false);
    setFocusRequest(undefined);
    setOrderFeedback(null);
    setPhrasebookTab(null);
    setTaskOutcomes([]);
    outcomeSnapshot.current = next;
    setTribeFilter('all');
    setTribeTask('any');
    closeWordBank();
    setMobileSection('map');
    setPanel(null);
  }

  function preparePhrase(words: string[], destination?: Target, selection?: Target) {
    const issue = phraseRecallIssue(game, words);
    if (issue) {
      notify(issue);
      return;
    }
    setSentence([...words]);
    setTarget(null);
    setMobileTargetDetailsOpen(false);
    if (selection) setGroupAnchor(selection);
    else if (groupAnchor.type === 'boat') setGroupAnchor({ type: 'point', ...game.home });
    setSelectingGroup(false);
    setPhrasebookTab(null);
    closeWordBank();
    setWordSearch('');
    setFilter('compatible');
    setPanel(null);
    setMobileSection('map');
    if (destination) focusTarget(destination);
    if (mobile) setToast('');
    else
      notify(
        selection?.type === 'boat'
          ? 'Equipaggio selezionato. Controlla il bersaglio, poi premi Pronuncia.'
          : 'Frase composta. Controlla il bersaglio, poi premi Pronuncia.',
      );
  }

  const closePhrasebook = useCallback(() => {
    setPhrasebookTab(null);
    phrasebookTrigger.current?.focus({ preventScroll: true });
  }, []);

  function openPhrasebook(tab: 'all' | 'construction', trigger: HTMLElement) {
    if (phrasebookTab === tab) {
      closePhrasebook();
      return;
    }
    phrasebookTrigger.current = trigger;
    closeWordBank();
    setPanel(null);
    setMobileSection('map');
    setSelectingGroup(false);
    for (const preview of document.querySelectorAll<HTMLDetailsElement>('.order-preview[open]'))
      preview.open = false;
    setPhrasebookTab(tab);
  }

  function libraryActions() {
    return (
      <>
        <button
          type="button"
          className="phrasebook-access"
          aria-label="Apri frasario"
          aria-expanded={phrasebookTab !== null && phrasebookTab !== 'construction'}
          aria-controls="game-phrasebook"
          onClick={(event) => openPhrasebook('all', event.currentTarget)}
        >
          <BookOpen size={17} aria-hidden="true" />
          <span>Frasi</span>
        </button>
        <button
          type="button"
          className="phrasebook-access"
          aria-label="Costruisci: apri le frasi degli edifici"
          aria-expanded={phrasebookTab === 'construction'}
          aria-controls="game-phrasebook"
          onClick={(event) => openPhrasebook('construction', event.currentTarget)}
        >
          <Hammer size={17} aria-hidden="true" />
          <span>Costruisci</span>
        </button>
      </>
    );
  }

  function showWordHelp(id: string) {
    playtest.recordAction('word-details-opened');
    setHelpWordId(id);
    setPanel('word-help');
  }

  function openGuide() {
    playtest.recordAction('help-opened');
    setPanel('guide');
  }

  function pronounce() {
    setOrderFeedback(null);
    playtest.recordAction('command-attempt');
    if (game.campfirePending) {
      notify('Concludi il consiglio al falò prima di inviare un nuovo ordine.');
      return;
    }
    const result = compileSentence(game, sentence, target ?? undefined);
    if (!result.valid) {
      notify(result.message);
      return;
    }
    if (result.requiresTarget && !target) {
      notify('Scegli un bersaglio sulla mappa, poi pronuncia la frase.');
      return;
    }
    if (game.voice < 1 && !['law', 'dogma', 'tradition'].includes(result.kind ?? 'direct')) {
      notify(
        numbered
          ? 'Non hai abbastanza Voce. Recuperi un punto ogni 10 secondi.'
          : 'Non hai abbastanza Voce. Attendi che si ricarichi.',
      );
      return;
    }
    const trace = { assignedUnitIds: [] as string[] };
    const next = issueCommand(game, sentence, target ?? undefined, executorId, groupAnchor, trace);
    const success = orderAcknowledged(game, next);
    const abandonedConstruction = trace.assignedUnitIds.some((id) => {
      const previous = game.units.find((unit) => unit.id === id);
      return (
        previous?.action === 'building' &&
        Object.values(previous.paidConstruction ?? {}).some((amount) => amount > 0)
      );
    });
    const remembered = success ? rememberPhrase(next, sentence) : next;
    const registered = remembered.phrasebook?.some((entry) => entry.id === phraseKey(sentence));
    setGame(remembered);
    if (success) {
      playtest.recordAction('command-accepted');
      setPronunciationPulse((previous) => previous + 1);
      closeWordBank();
      setOrderFeedback(mapOrderFeedback(game, next, trace));
    }
    notify(
      success
        ? abandonedConstruction
          ? 'L’ordine ha interrotto una costruzione già pagata. I materiali impegnati non tornano nelle scorte.'
          : registered
            ? 'La tribù ha ascoltato.'
            : 'Ordine inviato. Il frasario è pieno di preferite: rimuovi una stella per annotare nuove frasi.'
        : (next.logs[0]?.text ?? 'La tribù non può eseguire questo ordine.'),
    );
  }

  function openSpark(spark: Spark) {
    if (spark.deferred) return;
    setSparkId(spark.id);
    setPuzzle([]);
    setPuzzleFeedback(null);
    setPanel('spark');
  }

                const handleMapPick = (picked: Target) => {
                setOrderFeedback(null);
                setPhrasebookTab(null);
                setMobileTargetDetailsOpen(false);
                if (wordBankMode === 'catalog') closeWordBank();
                if (selectingGroup) {
                  handleSetGroupAnchor(picked);
                } else {
                  setTarget(picked);
                  if (
                    (picked.type === 'unit' &&
                      game.units.some(
                        (u) => u.id === picked.id && (!u.factionId || u.factionId === 'player'),
                      )) ||
                    (picked.type === 'battalion' &&
                      game.battalions.some(
                        (b) => b.id === picked.id && b.factionId === 'player',
                      )) ||
                    (picked.type === 'city' &&
                      game.cities.some((c) => c.id === picked.id && c.factionId === 'player'))
                  )
                    setExecutorId(picked.id);
                }
              };

  function attemptDiscovery() {
    if (!currentSpark) return;
    const result = solveSpark(game, currentSpark.id, puzzle);
    const success = hasWord(result, currentSpark.wordId);
    setGame(result);
    if (success) closePanel();
    else {
      const remaining = [...currentSpark.recipe];
      const correct = puzzle.map((id) => {
        const at = remaining.indexOf(id);
        if (at < 0) return false;
        remaining.splice(at, 1);
        return true;
      });
      setPuzzleFeedback({ chosen: [...puzzle], correct });
    }
    if (success)
      notify(
        `Una nuova parola: ${WORDS[currentSpark.wordId].label}. Il mondo è un po’ più grande.`,
        currentSpark.wordId,
      );
    else notify('L’intuizione si è affievolita. Osserva ancora e riprova dopo 15 secondi.');
  }

  function rememberDiscovery() {
    if (!currentSpark || !canRecallSpark(game, currentSpark.id)) return;
    const next = recallSpark(game, currentSpark.id);
    setGame(next);
    if (hasWord(next, currentSpark.wordId)) {
      closePanel();
      notify(
        `La tribù ritrova «${WORDS[currentSpark.wordId].label}» nell’esperienza appena vissuta.`,
        currentSpark.wordId,
      );
    }
  }

  function saveGame() {
    const result = saveNow(game, { reason: 'manual' });
    if (!result.ok)
      notify(
        result.issue?.message ?? 'Il browser non consente il salvataggio. Usa Esporta partita.',
      );
  }

  function exportGame() {
    downloadSave(
      JSON.stringify(game, null, 2),
      `lingus-${timeLabel(game.time).replace(':', '-')}.json`,
    );
    notify('Salvataggio esportato.');
  }

  function downloadSave(raw: string, filename = 'lingus-salvataggio-originale.json') {
    const url = URL.createObjectURL(new Blob([raw], { type: 'application/json' }));
    const link = document.createElement('a');
    link.href = url;
    link.download = filename;
    link.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  function openRecovery() {
    setRecoveryLoad(browserSaves.load());
    setPanel('recovery');
  }

  function activateStory(next: GameState) {
    setGame(next);
    setMapSession((session) => session + 1);
    setFocusRequest(undefined);
    setSelectingGroup(false);
    setOrderFeedback(null);
    setSentence([]);
    setPhrasebookTab(null);
    setTaskOutcomes([]);
    outcomeSnapshot.current = next;
    setWordSearch('');
    setFilter('compatible');
    setTarget(null);
    setPanel(null);
    setHasSeenMilestone(!!next.victory);
    setGroupAnchor({ type: 'point', ...next.home });
    setExecutorId(undefined);
    setTribeFilter('all');
    setTribeSort('original');
    setTribeTask('any');
    setHelpWordId(null);
    setCouncilInspection(false);
    setNewMode(next.playMode ?? 'classic');
    setNewMap(next.world ? 'world' : (next.mapGeneration?.mode ?? 'random'));
    setNewSeed(
      next.world
        ? String(next.world.seed)
        : next.mapGeneration
          ? String(next.mapGeneration.seed)
          : '',
    );
    setDismissedEvents(new Set());
    dismissBackgroundPause();
    eventSnapshot.current = new Set((next.tribeEvents ?? []).map((event) => event.id));
    sparkSnapshot.current = new Set(
      next.sparks.filter((spark) => !spark.deferred).map((spark) => spark.id),
    );
  }

  function preserveCurrentStory() {
    if (!game.started) return true;
    const result = browserSaves.archive(game);
    if (result.ok) return true;
    recordSaveResult(result);
    notify(
      'Non è stato possibile conservare la storia attuale. Esportala prima di cambiare partita.',
    );
    return false;
  }

  async function importGame(file?: File) {
    if (!file) return;
    try {
      if (file.size > 5_000_000) throw new Error('too large');
      const parsed = parseGame(await file.text());
      if (!parsed) throw new Error('invalid');
      if (!preserveCurrentStory()) return;
      const next = { ...parsed, paused: true };
      const saved = saveNow(next, { reason: 'restore', allowReplaceInvalid: true });
      if (!saved.ok) {
        notify(
          'Il file è leggibile, ma non è stato possibile salvarlo. La partita attuale resta aperta.',
        );
        return;
      }
      activateStory(next);
      notify('Partita importata in pausa.');
    } catch {
      notify('Impossibile aprire il file. Scegli un salvataggio di Lingus in formato JSON.');
    } finally {
      if (fileInput.current) fileInput.current.value = '';
    }
  }

  function previewMap(map: MapChoice, seedText: string, mode = newMode, chooseNew = false) {
    if (panel !== 'welcome' || (map !== 'seed-zero' && !mapSeedValid(seedText))) return;
    setGame((current) => {
      const seed =
        map === 'seed-zero'
          ? 6842
          : (parseMapSeed(seedText) ??
            (!chooseNew && current.mapGeneration?.mode === 'random'
              ? (current.world?.seed ?? current.mapGeneration.seed)
              : freshMapSeed(current.mapGeneration?.seed)));
      return createGame(
        seed,
        mode,
        map === 'seed-zero' ? 'seed-zero' : 'random',
        map === 'seed-zero' ? 500 : REGION_WORLD_SIZE,
        map === 'world',
      );
    });
  }

  function changeMap(map: MapChoice) {
    setNewMap(map);
    previewMap(map, newSeed);
  }

  function changeMapSeed(seed: string) {
    setNewSeed(seed);
    previewMap(newMap, seed, newMode, seed.trim() === '');
  }

  function chooseNewSeed() {
    const seed = String(freshMapSeed(parseMapSeed(newSeed) ?? game.mapGeneration?.seed));
    setNewSeed(seed);
    previewMap(newMap, seed);
  }

  function openRestart() {
    setNewMode(game.playMode ?? 'classic');
    setNewMap(game.world ? 'world' : (game.mapGeneration?.mode ?? 'random'));
    setNewSeed(String(freshMapSeed(game.world?.seed ?? game.mapGeneration?.seed)));
    setPanel('restart');
  }

  function beginStory() {
    if (!newMapValid) return;
    const begun = { ...game, started: true, paused: false };
    const saved = saveNow(begun, { reason: 'new-story', allowReplaceInvalid: true });
    if (saved.issue?.kind === 'conflict') {
      openRecovery();
      notify('Un’altra scheda ha cambiato la partita. Scegli quale storia riprendere.');
      return;
    }
    activateStory(begun);
    closePanel();
  }

  function restart() {
    if (!newMapValid) return;
    const seed =
      newMap === 'seed-zero'
        ? 6842
        : (parseMapSeed(newSeed) ?? freshMapSeed(game.mapGeneration?.seed));
    const fresh = {
      ...createGame(
        seed,
        newMode,
        newMap === 'seed-zero' ? 'seed-zero' : 'random',
        newMap === 'seed-zero' ? 500 : REGION_WORLD_SIZE,
        newMap === 'world',
      ),
      started: true,
    };
    if (!preserveCurrentStory()) return;
    if (!saveNow(fresh, { reason: 'new-story', allowReplaceInvalid: true }).ok) {
      notify('Il nuovo inizio non è stato salvato. La storia attuale resta aperta.');
      return;
    }
    activateStory(fresh);
    setPauseOnEvents(newMode === 'guided');
  }

  const renderWord = (id: string, inPuzzle = false, fromPalette = false) => {
    const word = WORDS[id],
      memory = game.words[id];
    const suggested = !inPuzzle && suggestedWordIds.has(id);
    const forgotten = !inPuzzle && memory?.retention === 0;
    const compatible = !inPuzzle && !forgotten && compatibleWords.has(id);
    return (
      <button
        key={id}
        className={`word-tile word-${word.kind} ${memory && memory.retention < 25 ? 'word-fragile' : ''} ${suggested ? 'word-suggested' : ''} ${forgotten ? 'word-forgotten' : ''} ${compatible ? 'word-compatible' : ''}`}
        aria-description={compatible ? 'Suggerita per il prossimo spazio della frase.' : undefined}
        aria-label={
          forgotten
            ? `${word.label}: parola perduta. ${forgottenWordHint(game, id)}`
            : `${word.label}: ${word.description}${suggested ? ' (consigliata per il bersaglio)' : ''}`
        }
        title={
          forgotten
            ? forgottenWordHint(game, id)
            : `${word.description}${suggested ? ' · Consigliata per il bersaglio attuale' : ''}`
        }
        disabled={forgotten}
        draggable={!inPuzzle && !forgotten}
        onDragStart={(e) => e.dataTransfer.setData('application/lingus-word', id)}
        onClick={() =>
          inPuzzle
            ? setPuzzle((p) => (p.length < (currentSpark?.recipe.length ?? 3) ? [...p, id] : p))
            : addWord(id, fromPalette)
        }
      >
        <span className="word-glyph">
          <Glyph id={id} size={25} />
        </span>
        <span className="word-label">{word.label}</span>
        <span className="word-kind">{forgotten ? 'Da riscoprire' : KIND_NAMES[word.kind]}</span>
        {memory && !INNATE_WORDS.includes(id) && (
          <span className="retention-line">
            <span style={{ width: `${memory.retention}%` }} />
          </span>
        )}
      </button>
    );
  };

  const nearbySelectionControls = () => (
    <>
      {groupAnchor.type === 'boat' && (
        <span className="maritime-group-context" role="status">
          Equipaggio della barca
        </span>
      )}
      <button
        className="text-button"
        data-map-selection
        onClick={() => setSelectingGroup((value) => !value)}
      >
        <Users size={13} />
        {selectingGroup ? 'Indica il centro sulla mappa' : 'Scegli il gruppo'}
        <span>{numbered ? 'raggio 15 m' : 'nelle vicinanze'}</span>
      </button>
      <button
        className="text-button camp-button"
        onClick={() => handleSetGroupAnchor({ type: 'point', ...game.home })}
        title={
          numbered
            ? 'Seleziona gli adulti entro quindici metri dal giaciglio, senza impartire ordini'
            : 'Seleziona gli adulti vicini al giaciglio, senza impartire ordini'
        }
      >
        <Home size={12} /> Vicini al campo
      </button>
      {sentence.includes('S_02') && (
        <span>
          Io: {game.units.find((unit) => unit.id === executorId)?.name ?? 'scegli un individuo'}
        </span>
      )}
      {selectingGroup && (
        <button className="text-button" onClick={() => setSelectingGroup(false)}>
          Annulla
        </button>
      )}
    </>
  );

  const selectedPersonDetails = selectedUnit ? (
    <div
      className="individual-card person-details"
      ref={personDetailsRef}
      id={`person-details-${selectedUnit.id}`}
      role="region"
      aria-label={`Dettagli di ${visibleUnitName(game, selectedUnit)}`}
    >
      <div>
        <strong className="selected-person-name">
          {game.urbanized ? visibleUnitName(game, selectedUnit) : 'Incarico e dettagli'}
        </strong>
        <button
          className="icon-button small"
          aria-label="Deseleziona individuo"
          onClick={() => {
            personDetailsRef.current
              ?.closest('.tribe-member')
              ?.querySelector<HTMLButtonElement>('.unit-card')
              ?.focus({ preventScroll: true });
            setTarget(null);
          }}
        >
          <X size={13} />
        </button>
      </div>
      <p className="person-demographics">
        {sexLabel(selectedUnit)} · {lifeStageLabel(selectedUnit)}
        {numbered &&
          ` · ${Math.floor(selectedUnit.age)} ${Math.floor(selectedUnit.age) === 1 ? 'stagione' : 'stagioni'}`}
        {individuality && selectedUnit.parentIds && (
          <>
            {' '}
            · Genitori:{' '}
            {selectedUnit.parentIds
              .map((id) => game.units.find((unit) => unit.id === id)?.name ?? 'un compagno')
              .join(' e ')}
          </>
        )}
      </p>
      {game.urbanized && (
        <div className="person-vitals">
          <span>
            <Heart size={15} /> {describeHealth(selectedUnit.hp, numbered)}
          </span>
          <span title="La fame aumenta senza cibo e diminuisce dopo un pasto.">
            <AppleIcon />{' '}
            {describeHunger(selectedUnit.hunger, numbered, resolveUnitSex(selectedUnit))}
          </span>
        </div>
      )}
      <UnitWorkStatus state={game} unit={selectedUnit} onFocus={focusTarget} />
      <button
        className="text-button"
        onClick={() =>
          focusTarget({
            type: 'unit',
            id: selectedUnit.id,
            x: selectedUnit.x,
            y: selectedUnit.y,
          })
        }
      >
        <MapPin size={12} /> Inquadra sulla mappa
      </button>
      {physicalWarnings(selectedUnit).some((warning) => warning.kind === 'cold') && (
        <p className="person-danger">
          {physicalWarnings(selectedUnit)
            .filter((warning) => warning.kind === 'cold')
            .map((warning) => warning.label)
            .join(' · ')}
        </p>
      )}
      <details className="person-more">
        <summary>Caratteristiche e crescita</summary>
        <p className="person-abilities">
          <span>Forza: {describeAbility(selectedUnit.strength, numbered)}</span>
          <span>Intelligenza: {describeAbility(selectedUnit.intelligence, numbered)}</span>
        </p>
        <p className="person-life-hint">{unitLifeHint(selectedUnit)}</p>
        <IndividualGrowthReadiness state={game} unit={selectedUnit} />
      </details>
      {selectedCustodian && (
        <div className={`individual-custody ${selectedCustodian.risk}`}>
          <strong>
            <MessageCircle size={13} /> {lastCustodianLabel(selectedUnit)}
          </strong>
          <p>{selectedCustodian.wordIds.map((id) => `«${WORDS[id].label}»`).join(' · ')}</p>
          {selectedCustodian.reasons.length > 0 && (
            <span className="custodian-reasons">
              {selectedCustodian.reasons.map((reason) => CUSTODIAN_RISK_LABELS[reason]).join(' · ')}
            </span>
          )}
        </div>
      )}
    </div>
  ) : null;

  return (
    <div
      className={`app tier-${game.tier} ${season.isNight && game.started ? 'night-mode' : ''} ${keyboardOpen ? 'is-mobile-keyboard' : ''} ${wordBankOpen ? `word-bank-open word-bank-${wordBankMode}` : ''}`}
      data-text-size={interfacePreferences.textSize}
      data-contrast={interfacePreferences.contrast}
    >
      <header className="topbar">
        <a
          className="brand"
          href="#"
          onClick={(e) => {
            e.preventDefault();
            openGuide();
          }}
          aria-label="Lingus, apri la guida"
        >
          <BrandMark />
          <strong>LINGUS</strong>
        </a>
        <div className="era-heading">
          <span className="eyebrow">Capitolo {['I', 'II', 'III', 'IV', 'V', 'VI'][game.tier]}</span>
          <span>{ERA_NAMES[game.tier]}</span>
        </div>
        <nav className="mobile-nav-bar" aria-label="Sezioni di gioco">
          <button
            type="button"
            className={`mobile-nav-btn ${mobileSection === 'map' ? 'active' : ''}`}
            aria-current={mobileSection === 'map' ? 'page' : undefined}
            onClick={() => setMobileSection('map')}
          >
            <Compass size={19} aria-hidden="true" />
            <span>Mappa</span>
          </button>
          <button
            type="button"
            className={`mobile-nav-btn ${mobileSection === 'tribe' ? 'active' : ''}`}
            aria-current={mobileSection === 'tribe' ? 'page' : undefined}
            onClick={() => setMobileSection('tribe')}
          >
            <Users size={19} aria-hidden="true" />
            <span className="nav-section-label">
              Tribù <small>({peopleCount})</small>
            </span>
          </button>
          <button
            type="button"
            className={`mobile-nav-btn ${mobileSection === 'discovery' ? 'active' : ''}`}
            aria-current={mobileSection === 'discovery' ? 'page' : undefined}
            onClick={() => setMobileSection('discovery')}
          >
            <Sparkles size={19} aria-hidden="true" />
            <span>Pensiero</span>
            {nextSpark && <span className="mobile-spark-dot" />}
          </button>
        </nav>
        <div className="world-strip">
          <div className="world-location">
            <span className="live-dot" />
            <span>{game.world ? 'LE TERRE DELLE MOLTE VOCI' : 'LA VALLE DELLE PRIME VOCI'}</span>
            <span className="strip-divider">/</span>
            <span>
              {game.world
                ? worldRegionLabel(
                    game,
                    game.world.regions[game.world.activeRegionId].x,
                    game.world.regions[game.world.activeRegionId].y,
                  )
                : game.tier === 0
                  ? 'Terra senza nome'
                  : 'Il nostro accampamento'}
            </span>
          </div>
          <div
            className="world-resources"
            aria-label={game.world ? 'Scorte della regione osservata' : undefined}
          >
            {hasWord(game, 'M_02') && (
              <>
                <span title="Scorte alimentari" className="stock-summary">
                  <AppleIcon />
                  <small>Cibo</small>
                  <span className="stock-value">
                    {stockQuantity(
                      game.resources.food +
                        game.resources.meat +
                        game.resources.cooked +
                        (game.resources.fish ?? 0) +
                        (game.resources.cookedFish ?? 0),
                    )}
                  </span>
                </span>
                <span title="Legno disponibile" className="stock-summary">
                  <TreePine size={15} />
                  <small>Legno</small>
                  <span className="stock-value">{stockQuantity(game.resources.wood)}</span>
                </span>
                <span title="Pietra disponibile" className="stock-summary">
                  <Glyph id="O_02" size={15} />
                  <small>Pietra</small>
                  <span className="stock-value">{stockQuantity(game.resources.stone, true)}</span>
                </span>
              </>
            )}
            {hasWord(game, 'C_01') && (
              <span className="season-chip">
                {season.isNight ? <Glyph id="C_01" size={15} /> : <Sun size={15} />}
                {hasWord(game, 'M_02')
                  ? `${season.name}${numbered ? ` · Anno ${season.year}` : ''}`
                  : season.isNight
                    ? 'È notte'
                    : 'È giorno'}
              </span>
            )}
          </div>
        </div>
        <div className="header-actions">
          <button className="text-button guide-button" onClick={openGuide}>
            <CircleHelp size={16} />
            <span>Come si gioca</span>
          </button>
          <span className="header-divider" />
          <button
            className="icon-button"
            aria-label={sound ? 'Disattiva suoni' : 'Attiva suoni'}
            aria-pressed={sound}
            onClick={() => {
              if (!sound && !unlockFromGesture()) {
                notify('Audio non disponibile su questo browser.');
                return;
              }
              setSound((s) => !s);
            }}
          >
            {sound ? <Volume2 size={19} /> : <VolumeX size={19} />}
          </button>
          <button
            className="icon-button"
            aria-label="Impostazioni e salvataggi"
            onClick={() => setPanel('settings')}
          >
            <Settings2 size={19} />
          </button>
        </div>
      </header>

      {!panel && (
        <SessionStatus
          status={saveStatus}
          backgroundPause={backgroundPause}
          onExport={exportGame}
          onRecovery={openRecovery}
          onResume={() => {
            dismissBackgroundPause();
            setGame((current) => ({ ...current, paused: false }));
          }}
        />
      )}

      <main className="game-layout" data-mobile-section={mobileSection}>
        <aside
          className={`tribe-panel ${mobileSection === 'tribe' ? 'mobile-visible' : ''}`}
          aria-label="La tribù"
        >
          <div className="side-tabs" role="tablist" aria-label="Pannello della tribù">
            <button
              role="tab"
              aria-selected={tab === 'tribe'}
              className={tab === 'tribe' ? 'active' : ''}
              onClick={() => setTab('tribe')}
            >
              La tribù <span>{peopleCount}</span>
            </button>
            <button
              role="tab"
              aria-selected={tab === 'chronicle'}
              className={tab === 'chronicle' ? 'active' : ''}
              onClick={() => setTab('chronicle')}
            >
              Cronaca
            </button>
          </div>
          {tab === 'tribe' ? (
            <>
              <div className="tribe-summary">
                <span>
                  <Users size={17} />
                  <b>{peopleCount}</b> {peopleCount === 1 ? 'anima' : 'anime'}
                </span>
                <span
                  className={tribeInDanger || avgHunger > 70 ? 'text-danger' : ''}
                  role="status"
                  aria-label="Condizioni della tribù"
                >
                  <span
                    className={`status-dot ${tribeInDanger || avgHunger > 70 ? 'amber' : ''}`}
                  />
                  {tribeCondition}
                </span>
                {tribeInDanger && (
                  <button
                    className="text-button tribe-urgent-shortcut"
                    aria-pressed={tribeFilter === 'urgent'}
                    onClick={() => {
                      setTribeFilter(tribeFilter === 'urgent' ? 'all' : 'urgent');
                      setTribeSort('urgent');
                    }}
                  >
                    {tribeFilter === 'urgent' ? 'Tutta la tribù' : 'Mostra urgenze'}
                  </button>
                )}
              </div>
              {!game.urbanized && individuality && (
                <button
                  type="button"
                  className="work-team-entry"
                  onClick={() => setPanel('work-team')}
                >
                  <Users size={17} />
                  <span>Dividi i compiti</span>
                  <ChevronRight size={15} />
                </button>
              )}
              {game.urbanized && (
                <button className="urban-summary-card" onClick={() => setPanel('settlement')}>
                  <Glyph id="S_09" size={30} />
                  <strong>
                    {game.cities.filter((c) => c.factionId === 'player').length} città
                  </strong>
                  <span>
                    {describePeople(peopleCount, numbered, 'population')} · quattro gruppi sociali
                  </span>
                  <span>
                    Osserva la capitale <ChevronRight size={13} />
                  </span>
                </button>
              )}
              {endangeredCustodian && (
                <div
                  className={`custodian-notice ${endangeredCustodian.risk}`}
                  aria-label="Ultimi custodi a rischio"
                  aria-description={transmissionHint(endangeredCustodian)}
                >
                  <div className="custodian-notice-heading">
                    <MessageCircle size={16} />
                    <strong>Una memoria da proteggere</strong>
                  </div>
                  <p>
                    {endangeredCustodian.displayName} è l’ultima voce di{' '}
                    {endangeredCustodian.wordIds
                      .slice(0, 3)
                      .map((id) => `«${WORDS[id].label}»`)
                      .join(', ')}
                    {endangeredCustodian.wordIds.length > 3 ? ' e di altre parole' : ''}.
                  </p>
                  <span className="custodian-reasons">
                    {endangeredCustodian.reasons
                      .map((reason) => CUSTODIAN_RISK_LABELS[reason])
                      .join(' · ')}
                  </span>

                  <details className="custodian-explanation">
                    <summary>Come proteggere questa memoria</summary>
                    <p className="custodian-help">
                      {hasWord(game, 'O_06')
                        ? 'Se il custode muore, queste parole scompaiono. '
                        : 'Queste parole vivono in una sola memoria. '}
                      {transmissionHint(endangeredCustodian)}
                    </p>
                  </details>
                  {hasWord(game, 'O_05') && (
                    <button
                      className="custodian-transmit"
                      disabled={!hasBuilding(game, 'campfire')}
                      onClick={() => setPanel('campfire')}
                    >
                      <Flame size={13} /> Tramanda al falò <ChevronRight size={12} />
                    </button>
                  )}
                </div>
              )}
              {!game.urbanized && (
                <details className="tribe-tools" aria-label="Gestione della tribù" key={mapSession}>
                  <summary>
                    Filtri e priorità
                    {tribeFilter !== 'all' || tribeTask !== 'any' ? ' · filtro attivo' : ''}
                  </summary>
                  <div className="tribe-filters" role="group" aria-label="Filtra la tribù">
                    {(
                      [
                        ['all', 'Tutti'],
                        ['urgent', 'In difficoltà'],
                        ['idle', 'Senza incarico'],
                        ['working', 'Al lavoro'],
                        ['recovering', 'In recupero'],
                        ['custodians', 'Ultimi custodi'],
                        ['young', 'Bambini'],
                      ] as const
                    ).map(([value, label]) => (
                      <button
                        key={value}
                        aria-pressed={tribeFilter === value}
                        onClick={() => setTribeFilter(value)}
                      >
                        {label}
                        {numbered
                          ? ` (${livingUnits.filter((u) => matchesTribeFilter(game, u, value, new Set(custodianByUnit.keys()))).length})`
                          : ''}
                      </button>
                    ))}
                  </div>
                  <label>
                    Attività
                    <select
                      aria-label="Filtra per attività"
                      value={tribeTask}
                      onChange={(event) => setTribeTask(event.target.value as TribeTask)}
                    >
                      <option value="any">Tutte le attività</option>
                      <option value="transport">Trasporto</option>
                      <option value="gathering">Raccolta e caccia</option>
                      <option value="craft">Artigianato e cucina</option>
                      <option value="guard">Sorveglianza</option>
                      <option value="building">Costruzione</option>
                      <option value="assigned">Incarichi agli edifici</option>
                    </select>
                  </label>
                  <label>
                    Ordine dell’elenco
                    <select
                      aria-label="Ordina la tribù"
                      value={tribeSort}
                      onChange={(event) =>
                        setTribeSort(event.target.value as 'original' | 'urgent')
                      }
                    >
                      <option value="original">Ordine abituale</option>
                      <option value="urgent">Prima le urgenze</option>
                    </select>
                  </label>
                </details>
              )}
              {game.urbanized && selectedPersonDetails}
              <div className="unit-list" aria-label="Membri della tribù">
                {!game.urbanized &&
                  filteredUnits.map((unit) => {
                    const spark = game.sparks.find((s) => !s.deferred && s.unitId === unit.id);
                    return (
                      <TribeMemberCard
                        key={unit.id}
                        state={game}
                        unit={unit}
                        selected={target?.id === unit.id}
                        custodian={custodianByUnit.get(unit.id)}
                        onActivate={() => {
                          if (spark) openSpark(spark);
                          else if (target?.id === unit.id) setTarget(null);
                          else {
                            focusTarget({ type: 'unit', id: unit.id, x: unit.x, y: unit.y }, true);
                          }
                        }}
                      >
                        {selectedUnit?.id === unit.id && selectedPersonDetails}
                      </TribeMemberCard>
                    );
                  })}
                {!game.urbanized && !filteredUnits.length && (
                  <p className="empty-tribe-filter">
                    Nessun compagno in questa categoria.{' '}
                    <button
                      className="text-button"
                      onClick={() => {
                        setTribeFilter('all');
                        setTribeTask('any');
                      }}
                    >
                      Mostra tutti
                    </button>
                  </p>
                )}
              </div>
              <div className="community-outlook">
                <GrowthReadiness state={game} />
                {hasWord(game, 'O_06') && (
                  <div className="cohesion-block">
                    <div>
                      <span>Coesione</span>
                      <strong>
                        {numbered
                          ? `${Math.round(game.cohesion)}%`
                          : game.cohesion > 70
                            ? 'Salda'
                            : game.cohesion > 30
                              ? 'Fragile'
                              : 'In crisi'}
                      </strong>
                    </div>
                    <div className="meter">
                      <span style={{ width: `${game.cohesion}%` }} />
                    </div>
                  </div>
                )}
              </div>
              {selectedBuilding && (
                <div className="selected-work-details">
                  <BuildingWorkStatus
                    state={game}
                    building={selectedBuilding}
                    onFocus={focusTarget}
                    onCompose={preparePhrase}
                  />
                </div>
              )}
              {ownedBuildings.length > 0 && (
                <div className="village-card">
                  <span className="eyebrow">IL NOSTRO LUOGO</span>
                  <div className="building-list">
                    {ownedBuildings.map((b) => (
                      <button
                        key={b.id}
                        title={
                          b.completed === false
                            ? 'Costruzione in corso'
                            : b.hp <= 0
                              ? 'Distrutto'
                              : b.active
                                ? 'Seleziona per vedere chi ci lavora e cosa produce'
                                : 'Seleziona per scoprire cosa impedisce il lavoro'
                        }
                        onClick={() =>
                          focusTarget({ type: 'building', id: b.id, x: b.x, y: b.y }, true)
                        }
                      >
                        <Glyph
                          id={
                            b.kind === 'campfire' ? 'O_05' : b.kind === 'menhir' ? 'M_03' : 'V_08'
                          }
                          size={16}
                        />
                        <span>{BUILDING_NAMES[b.kind]}</span>
                        <span
                          className={`status-dot ${!b.active || b.completed === false || b.hp <= 0 ? 'amber' : ''}`}
                        />
                      </button>
                    ))}
                  </div>
                </div>
              )}
              <SeasonReadiness
                state={game}
                onFocus={focusTarget}
                onCompose={preparePhrase}
                onRecipes={() => setPanel('recipes')}
              />
            </>
          ) : (
            <div className="chronicle-panel">
              <span className="eyebrow">TRACCE NELLA MEMORIA</span>
              <h2>La nostra storia</h2>
              <div className="event-list">
                {game.logs.map((log) => (
                  <article className={`event-entry event-${log.tone}`} key={log.id}>
                    <span className="event-marker" />
                    <small>{timeLabel(log.time)}</small>
                    <p>{log.text}</p>
                  </article>
                ))}
              </div>
            </div>
          )}
        </aside>

        <section
          className={`map-section ${mobileSection === 'map' ? 'mobile-visible' : ''}`}
          aria-label="Mappa e ordini"
        >
          <div className="map-notices" role="region" aria-label="Avvisi della valle" tabIndex={0}>
            {!survivalAdvice && contextualNotices[0] && (
              <ContextualDiscoveryNotice
                wordId={contextualNotices[0]}
                rediscovered={
                  (game.bornWords?.[contextualNotices[0]] ?? game.time) <
                  game.eventTimes[contextualDiscoveryKey(contextualNotices[0])]
                }
                onInspect={(id) => {
                  setContextualNotices((current) => current.filter((word) => word !== id));
                  setLexiconSearch(WORDS[id].label);
                  setPanel('lexicon');
                }}
                onDismiss={() => setContextualNotices((current) => current.slice(1))}
              />
            )}
            {survivalAdvice ? (
              <SurvivalAdvisor
                state={game}
                advice={survivalAdvice}
                onRecall={gatherAtCamp}
                onTeach={() => setPanel('campfire')}
                onFocus={focusTarget}
                onCompose={(words, destination) => {
                  if (!destination) setTarget(null);
                  preparePhrase(words, destination);
                }}
              />
            ) : !nextSpark && !contextualNotices[0] ? (
              <OpeningGuide
                state={game}
                onSpark={(id) => {
                  const spark = game.sparks.find((entry) => !entry.deferred && entry.id === id);
                  if (spark) openSpark(spark);
                }}
                onTeach={() => setPanel('campfire')}
                onGrowth={() => {
                  setMobileSection('tribe');
                  setTab('tribe');
                }}
                onHome={() => {
                  setFocusRequest({ ...game.home, nonce: Date.now() });
                  setTarget({ type: 'point', ...game.home });
                }}
              />
            ) : null}
            {!survivalAdvice && !nextSpark && !contextualNotices[0] && (
              <TaskOutcomes
                state={game}
                outcomes={taskOutcomes}
                onCompose={(words, destination) => {
                  if (!destination) setTarget(null);
                  preparePhrase(words, destination);
                }}
                onFocus={focusTarget}
                onDismiss={(id) =>
                  setTaskOutcomes((items) => items.filter((item) => item.id !== id))
                }
              />
            )}
            <ForeignPressure
              state={game}
              onResolve={(id, choice) =>
                setGame((current) => resolveForeignUltimatum(current, id, choice))
              }
              onFocus={(point) => {
                setMobileSection('map');
                setFocusRequest({ x: point.x, y: point.y, nonce: Date.now() });
              }}
            />
            {game.campfirePending && councilInspection && (
              <div className="council-inspection" role="status">
                <Flame size={14} />
                <span>Consiglio in attesa · il tempo resta fermo.</span>
                <button
                  className="text-button"
                  onClick={() => {
                    setCouncilInspection(false);
                    setPanel('campfire');
                  }}
                >
                  Torna al consiglio
                </button>
              </div>
            )}
            {nextSpark && (
              <button
                type="button"
                className="mobile-spark-pill"
                onClick={() => openSpark(nextSpark)}
                aria-label="Nuova intuizione disponibile"
              >
                <Sparkles size={14} className="spark-spin" />
                <span>
                  Scintilla:{' '}
                  {individuality
                    ? (game.units.find((u) => u.id === nextSpark.unitId)?.name ?? 'un compagno')
                    : 'un compagno'}
                </span>
                <span className="spark-timer-badge">
                  {Math.max(0, Math.ceil(nextSpark.expiresAt - game.time))}s
                </span>
              </button>
            )}
          </div>
          <div className="map-frame">
            {showLiveThree && (
              <button
                type="button"
                onClick={() => setShowLiveThree(false)}
                aria-label="Torna alla mappa 2D"
                style={{ position:'absolute',top:8,left:8,zIndex:20,padding:'0 12px',minHeight:40,border:'1px solid #b6aa90',borderRadius:10,background:'#24372df5',color:'#eee7d8',fontWeight:700 }}
              >
                Mappa 2D
              </button>
            )}
            {showLiveThree ? (
              <Suspense fallback={<p>Caricamento valle 3D…</p>}>
                <LiveThreeMap key={mapRegionKey} focusRequest={focusRequest} state={game} onSelect={handleMapPick} selectedTarget={target} orderFeedback={orderFeedback} />
              </Suspense>
            ) : (
            <WorldMap
              key={mapRegionKey}
              state={game}
              audioListener={audioListener}
              onInspectStocks={() => setPanel('stocks')}
              onOpenAtlas={game.world ? () => setPanel('world-atlas') : undefined}
              focusRequest={focusRequest}
              selectedTarget={target}
              groupAnchor={groupAnchor}
              isGroupActive={sentence.includes('S_01')}
              orderFeedback={orderFeedback}
              onSelectGroupAnchor={handleSetGroupAnchor}
              onPreparePhrase={preparePhrase}
              onFocusTarget={focusTarget}
              mobileDetailsOpen={mobile ? mobileTargetDetailsOpen : undefined}
              onMobileDetailsOpenChange={
                mobile
                  ? (open, restoreFocus) => {
                      setMobileTargetDetailsOpen(open);
                      if (restoreFocus) mapTargetToggleRef.current?.focus({ preventScroll: true });
                    }
                  : undefined
              }
              onSelect={handleMapPick}
              commandReady={compilation.valid && sentence.length >= 2}
              selectingGroup={selectingGroup}
              onSpark={(id) => {
                const spark = game.sparks.find((s) => !s.deferred && s.id === id);
                if (spark) openSpark(spark);
              }}
            />
            )}
            {hasWord(game, 'C_01') && !(mobile && mobileTargetDetailsOpen) && (
              <div className="day-cycle" style={showLiveThree?{bottom:'auto',top:8,left:'auto',right:8,transform:'none',pointerEvents:'none'}:undefined} data-night={season.isNight || undefined}>
                <span className="cycle-emblem" aria-hidden="true">
                  {season.isNight ? <Glyph id="C_01" size={17} /> : <Sun size={17} />}
                </span>
                <div className="cycle-readout">
                  <span className="cycle-track" aria-hidden="true">
                    <span style={{ left: `${season.progress * 100}%` }} />
                  </span>
                  <span className="cycle-countdown">
                    {numbered
                      ? `${Math.ceil(season.remaining)} s ${season.isNight ? 'all’alba' : 'alla notte'}`
                      : season.isNight
                        ? 'L’alba si avvicina'
                        : 'La luce scorre'}
                  </span>
                </div>
              </div>
            )}
          </div>
          <div className="map-toolbar">
            <span className="map-toolbar-selection">
              {targetName ? (
                <>
                  {mobile && targetDetails ? (
                    <button
                      type="button"
                      ref={mapTargetToggleRef}
                      className={`map-toolbar-target ${mobileTargetDetailsOpen ? 'active' : ''} ${targetHasMaritimeControls ? 'has-maritime' : ''}`}
                      onClick={() => setMobileTargetDetailsOpen((open) => !open)}
                      aria-expanded={mobileTargetDetailsOpen}
                      aria-controls={mobileTargetDetailsOpen ? 'map-target-details' : undefined}
                      title={targetName}
                      aria-label={
                        mobileTargetDetailsOpen
                          ? `Nascondi dettagli di ${targetName}`
                          : `Mostra dettagli di ${targetName}`
                      }
                    >
                      <MapTargetEmblem target={target} kind={targetDetails.kind} />
                      <strong>
                        {selectedEntity
                          ? targetName.replace(
                              / · (?:[\d.,]+(?: disponibili| salute)?|abbondante|scarso|poco|un piccolo cumulo)$/,
                              '',
                            )
                          : targetName}
                      </strong>
                    </button>
                  ) : (
                    <>
                      <MapTargetEmblem target={target} kind={targetDetails?.kind} />
                      <strong>{targetName}</strong>
                    </>
                  )}
                  <button
                    className="icon-button small"
                    onClick={() => setTarget(null)}
                    aria-label="Deseleziona bersaglio"
                  >
                    <X size={13} />
                  </button>
                </>
              ) : (
                'Scegli un bersaglio'
              )}
            </span>
            <div className="time-controls">
              <button
                className="icon-button preparation-button"
                onClick={() => setPanel('readiness')}
                aria-label="Controlla la prossima stagione"
                title="Preparazione alla prossima stagione"
              >
                <Leaf size={15} />
                <span>Preparazione</span>
              </button>
              <button
                className="icon-button time-toggle"
                onClick={() => setGame((g) => ({ ...g, paused: !g.paused }))}
                aria-label={game.paused ? 'Riprendi il tempo' : 'Metti in pausa'}
                aria-description={game.paused ? 'Il gioco è in pausa.' : 'Il tempo sta scorrendo.'}
                data-paused={game.started && game.paused}
                disabled={!game.started}
              >
                {game.paused ? (
                  <Play size={15} fill="currentColor" />
                ) : (
                  <Pause size={15} fill="currentColor" />
                )}
                {game.started && game.paused && (
                  <span className="time-toggle-label" aria-hidden="true">
                    In pausa
                  </span>
                )}
              </button>
              <div className="speed-controls">
                {([1, 2, 4] as const).map((speed) => (
                  <button
                    key={speed}
                    aria-label={`Velocità ${speed}x`}
                    aria-pressed={game.speed === speed}
                    className={game.speed === speed ? 'active' : ''}
                    onClick={() => setGame((g) => ({ ...g, speed }))}
                  >
                    {speed}×
                  </button>
                ))}
              </div>
              <label className="compact-speed">
                <select
                  aria-label="Velocità del tempo"
                  value={game.speed}
                  onChange={(event) => {
                    const speed = Number(event.currentTarget.value);
                    if (speed === 1 || speed === 2 || speed === 4)
                      setGame((current) => ({ ...current, speed }));
                  }}
                >
                  <option value={1}>1×</option>
                  <option value={2}>2×</option>
                  <option value={4}>4×</option>
                </select>
                <ChevronDown size={12} aria-hidden="true" />
              </label>
            </div>
          </div>
        </section>

        <aside
          className={`discovery-panel thought-rail ${mobileSection === 'discovery' ? 'mobile-visible' : ''}`}
          aria-labelledby="thought-heading"
        >
          <h2 id="thought-heading" className="thought-rail-heading">
            Pensiero
          </h2>
          <div className="thought-notebook">
            {nextSpark && (
              <button className="spark-card thought-spark" onClick={() => openSpark(nextSpark)}>
                <Sparkles size={19} aria-hidden="true" />
                <span>
                  <strong>Segui l’intuizione</strong>
                  <small>
                    {individuality
                      ? (game.units.find((u) => u.id === nextSpark.unitId)?.name ?? 'Un compagno')
                      : 'Un compagno'}{' '}
                    ha una Scintilla.
                  </small>
                  <small>
                    Svanisce tra{' '}
                    {numbered
                      ? `${Math.max(0, Math.ceil(nextSpark.expiresAt - game.time))} s`
                      : 'poco tempo'}
                  </small>
                </span>
                <ArrowUpRight size={16} aria-hidden="true" />
              </button>
            )}
            {queuedIntuitions > 0 && (
              <div className="queued-intuitions" role="status">
                <strong>
                  Intuizioni da approfondire{numbered ? ` · ${queuedIntuitions}` : ''}
                </strong>
                <span>Le esperienze restano in attesa mentre segui le Scintille disponibili.</span>
              </div>
            )}
            <section className="thought-objective" aria-labelledby="thought-objective-heading">
              <span className="thought-objective-label">Prossimo passo</span>
              <h3 id="thought-objective-heading">{objective.title}</h3>
              <p>{objective.description}</p>
              <div className="thought-objective-progress">
                <progress
                  aria-label="Progresso dell’obiettivo"
                  max={1}
                  value={Math.min(1, Math.max(0, objective.progress))}
                />
                <span>
                  {formatVisibleNumber(objective.current)}/{formatVisibleNumber(objective.total)}
                </span>
              </div>
            </section>
            {!nextSpark && (
              <p className="thought-empty">
                <Sparkles size={15} aria-hidden="true" /> Nessuna Scintilla attiva
              </p>
            )}
          </div>
          <nav className="thought-links" aria-label="Istituzioni della civiltà">
            <button className="thought-link" onClick={() => setPanel('lexicon')}>
              <BookOpen size={17} aria-hidden="true" />
              <span>
                <strong>Il lessico della tribù</strong>
                <small>
                  {known.length} parole · {slots} spazi di pensiero
                </small>
              </span>
              <ChevronRight size={15} aria-hidden="true" />
            </button>
            {hasWord(game, 'O_05') && (
              <button className="thought-link" onClick={() => setPanel('campfire')}>
                <Flame size={17} aria-hidden="true" />
                <span>
                  <strong>Attorno al falò</strong>
                  <small>Tramanda ciò che sai</small>
                </span>
                <ChevronRight size={15} aria-hidden="true" />
              </button>
            )}
            {hasWord(game, 'M_03') && (
              <button className="thought-link" onClick={() => setPanel('dogma')}>
                <Shield size={17} aria-hidden="true" />
                <span>
                  <strong>La Pietra Sacra</strong>
                  <small>
                    {game.dogmas.length}/
                    {ownedBuildings.some((b) => b.kind === 'temple' && b.hp > 0 && b.active)
                      ? 6
                      : 3}{' '}
                    dogmi scolpiti
                  </small>
                </span>
                <ChevronRight size={15} aria-hidden="true" />
              </button>
            )}
            <button className="thought-link" onClick={() => setPanel('recipes')}>
              <Glyph id="V_08" size={17} />
              <span>
                <strong>Le frasi della materia</strong>
                <small>Ricette e costruzioni</small>
              </span>
              <ChevronRight size={15} aria-hidden="true" />
            </button>
            {hasWord(game, 'C_02') && (
              <button className="thought-link" onClick={() => setPanel('traditions')}>
                <Glyph id="C_02" size={17} />
                <span>
                  <strong>Tradizioni e mestieri</strong>
                  <small>{game.traditions.length} frasi permanenti</small>
                </span>
                <ChevronRight size={15} aria-hidden="true" />
              </button>
            )}
            {hasWord(game, 'C_03') && (
              <button className="thought-link" onClick={() => setPanel('laws')}>
                <Glyph id="O_14" size={17} />
                <span>
                  <strong>Il codice dello Stato</strong>
                  <small>{game.laws.length} leggi attive</small>
                </span>
                <ChevronRight size={15} aria-hidden="true" />
              </button>
            )}
            {hasWord(game, 'S_05') && (
              <button className="thought-link" onClick={() => setPanel('world')}>
                <Glyph id="S_05" size={17} />
                <span>
                  <strong>Gli altri popoli</strong>
                  <small>Lingue e relazioni</small>
                </span>
                <ChevronRight size={15} aria-hidden="true" />
              </button>
            )}
            {game.tier >= 4 && (
              <button className="thought-link" onClick={() => setPanel('victory')}>
                <Glyph id="V_13" size={17} />
                <span>
                  <strong>Il destino della civiltà</strong>
                  <small>Tre condizioni di vittoria</small>
                </span>
                <ChevronRight size={15} aria-hidden="true" />
              </button>
            )}
            {target?.type === 'city' && (
              <button className="thought-link" onClick={() => setPanel('settlement')}>
                <Glyph id="S_09" size={17} />
                <span>
                  <strong>Osserva {targetName}</strong>
                </span>
                <ChevronRight size={15} aria-hidden="true" />
              </button>
            )}
          </nav>
        </aside>
        {toast && (
          <div className={`toast${discoveryToastWord ? ' discovery-toast' : ''}`} role="status">
            {discoveryToastWord && hasWord(game, discoveryToastWord) ? (
              <span className="discovery-toast-glyph" aria-hidden="true">
                <Glyph id={discoveryToastWord} />
              </span>
            ) : (
              <Sparkles size={16} aria-hidden="true" />
            )}
            <span>{toast}</span>
            <button
              className="icon-button small"
              aria-label="Nascondi notifica"
              onClick={() => setToast('')}
            >
              <X size={14} aria-hidden="true" />
            </button>
          </div>
        )}
      </main>

      <section
        className={`language-workbench mobile-ergonomic ${mobileSection !== 'map' ? 'mobile-hidden' : ''}`}
        aria-label="Costruttore di frasi"
      >
        <div className="composer-topline">
          <h2>Componi la frase</h2>
          <div
            className="voice-meter"
            title={
              numbered
                ? 'Ogni ordine diretto costa un punto Voce. Ne recuperi uno ogni 10 secondi.'
                : 'Gli ordini diretti consumano Voce, che si ricarica nel tempo.'
            }
          >
            <span>VOCE</span>
            {numbered ? (
              Array.from({ length: voiceMax }, (_, v) => v).map((v) => (
                <span key={v} className={`voice-pip ${game.voice >= v + 1 ? 'filled' : ''}`}>
                  <Wind size={13} />
                </span>
              ))
            ) : (
              <span className={`voice-pip ${game.voice >= 1 ? 'filled' : ''}`} aria-hidden="true">
                <Wind size={13} />
              </span>
            )}
            <small>{voiceLabel}</small>
          </div>
        </div>
        <div className="command-deck" data-command-composed={commandComposed || undefined}>
          <div className="workbench-tools-row">
            <div className="executor-selection">
              {!game.urbanized && (
                <button
                  className={`text-button all-adults-button ${isAllAdultsAnchor(groupAnchor) || (individuality && isCustomGroupAnchor(groupAnchor)) ? 'active' : ''}`}
                  aria-pressed={
                    isAllAdultsAnchor(groupAnchor) ||
                    (individuality && isCustomGroupAnchor(groupAnchor))
                  }
                  onClick={() =>
                    individuality && isCustomGroupAnchor(groupAnchor)
                      ? setPanel('work-team')
                      : chooseAllAdults()
                  }
                  title={
                    individuality && isCustomGroupAnchor(groupAnchor)
                      ? 'Rivedi le persone del gruppo scelto. La selezione è gratuita e non impartisce ordini.'
                      : 'Seleziona tutti gli adulti disponibili, anche lontani dal campo. La selezione è gratuita e non impartisce ordini.'
                  }
                >
                  <Users size={13} />
                  <span className="executor-label">
                    {individuality && isCustomGroupAnchor(groupAnchor)
                      ? 'Gruppo scelto'
                      : 'Tutti gli adulti'}
                  </span>
                </button>
              )}
              {!game.urbanized && (
                <button
                  className="text-button recall-tribe-button"
                  onClick={gatherAtCamp}
                  disabled={
                    !game.started ||
                    !!game.gameOver ||
                    !!game.victory ||
                    game.campfirePending ||
                    game.voice < 1 ||
                    !selectableTribeAdults(game).length
                  }
                  title="Richiama gli adulti al riparo vicino al campo. Costa un punto Voce e sostituisce gli incarichi in corso. I carichi trasportati restano a terra."
                >
                  <Home size={16} />
                  <span className="recall-label">
                    Raduna al campo
                    <small aria-hidden="true">{numbered ? '1 Voce' : 'Usa Voce'}</small>
                  </span>
                </button>
              )}
              <div className="secondary-selection-controls">
                {nearbySelectionControls()}
                <span className="group-hint desktop-only-hints">
                  (oppure doppio click o tasto destro sulla mappa)
                </span>
              </div>
            </div>
            <div className="composer-library-shortcuts" aria-label="Frasi e costruzioni">
              {libraryActions()}
            </div>
            {shownPhrases.length > 0 && (
              <div
                className="echo-shelf desktop-echo-shelf"
                aria-label={recentPhrases.length ? 'Frasi recenti' : 'Frasi suggerite'}
              >
                <span className="echo-label">
                  <History size={12} />
                  {recentPhrases.length ? 'Echi:' : 'Spunti:'}
                </span>
                {shownPhrases.map((phrase) => {
                  const unavailable = phraseRecallIssue(game, phrase);
                  const isActive =
                    phrase.length === sentence.length &&
                    phrase.every((id, i) => sentence[i] === id);
                  return (
                    <button
                      key={phrase.join('|')}
                      type="button"
                      className={`echo-chip ${isActive ? 'active' : ''}`}
                      onClick={() => applyRecentPhrase(phrase)}
                      disabled={!!unavailable}
                      title={
                        unavailable ??
                        'Ricompone la frase senza eseguirla. Controlla il bersaglio selezionato, poi premi Pronuncia.'
                      }
                    >
                      <span className="echo-chip-dot" />
                      {phrase.map((id) => WORDS[id]?.label).join(' · ')}
                    </button>
                  );
                })}
              </div>
            )}
          </div>
          <div className="composer-row">
            <div
              className="sentence-slots"
              ref={sentenceSlotsRef}
              role="group"
              aria-label="Spazi della frase"
              tabIndex={0}
              onDragOver={(e) => e.preventDefault()}
              onDrop={(e) => dropWord(e)}
            >
              {Array.from({ length: slots }, (_, i) => (
                <div className="slot-group" key={i}>
                  {i > 0 && <Plus size={13} className="slot-plus" />}
                  <button
                    className={`sentence-slot ${sentence[i] ? `filled word-${WORDS[sentence[i]]?.kind}` : ''} ${editingSlot === i ? 'editing' : ''}`}
                    data-next={i === sentence.length || undefined}
                    data-active={
                      mobile &&
                      wordBankOpen &&
                      (editingSlot === i || (editingSlot === null && i === sentence.length))
                    }
                    onDragOver={(e) => e.preventDefault()}
                    onDrop={(e) => {
                      e.stopPropagation();
                      dropWord(e, i);
                    }}
                    onClick={() => editSentenceSlot(i)}
                    disabled={mobile && i > sentence.length}
                    aria-pressed={mobile && sentence[i] ? editingSlot === i : undefined}
                    aria-label={
                      sentence[i]
                        ? `${mobile ? 'Modifica' : 'Rimuovi'} ${WORDS[sentence[i]].label}`
                        : `Spazio ${i + 1}: ${i === 0 ? 'chi?' : i === 1 ? 'cosa fa?' : 'con cosa?'}`
                    }
                  >
                    {sentence[i] ? (
                      <>
                        <Glyph id={sentence[i]} size={23} />
                        <strong key={sentence[i]}>{WORDS[sentence[i]].label}</strong>
                        {mobile ? (
                          <Pencil size={11} className="slot-edit" />
                        ) : (
                          <X size={11} className="slot-remove" />
                        )}
                      </>
                    ) : (
                      <>
                        <span>
                          {i === 0
                            ? 'Chi?'
                            : i === 1
                              ? 'Cosa fa?'
                              : i === 2
                                ? 'Con cosa?'
                                : 'Come?'}
                        </span>
                      </>
                    )}
                  </button>
                </div>
              ))}
            </div>
            <div className="composer-actions">
              <button
                className="icon-button undo-button"
                aria-label="Rimuovi ultima parola"
                title="Rimuovi ultima parola (Backspace)"
                disabled={!sentence.length}
                onClick={() => setSentence((s) => s.slice(0, -1))}
              >
                <Undo2 size={18} />
              </button>
              <button
                className="pronounce-button"
                onClick={pronounce}
                disabled={
                  !game.started || sentence.length < 2 || !!game.gameOver || game.campfirePending
                }
                title={
                  game.campfirePending ? 'Concludi prima il consiglio al falò' : 'Pronuncia (Invio)'
                }
              >
                <span>Pronuncia</span>
                <AudioLines size={18} aria-hidden="true" />
              </button>
            </div>
          </div>
        </div>
        <div
          className={`sentence-feedback ${sentence.length >= 2 && (!compilation.valid || needsOrderVoice) ? 'has-issue' : ''}`}
          data-draft={sentence.length >= 2 ? 'composed' : undefined}
          data-needs-target={needsOrderTarget || undefined}
          data-command-status={commandStatus}
          aria-live="polite"
        >
          <span className={`feedback-dot ${commandComposed ? 'valid' : ''}`} aria-hidden="true" />
          {pronunciationPulse > 0 && (
            <span key={pronunciationPulse} className="pronunciation-pulse" aria-hidden="true" />
          )}
          <span className="command-feedback-extended">
            {sentence.length === 0 ? 'Scegli chi agisce e cosa deve fare.' : commandFeedback}
          </span>
          <span className="command-feedback-compact">
            <span>{commandComposed ? (targetName ?? 'Frase composta') : commandFeedback}</span>
            {commandComposed && orderUsesVoice && (
              <strong>{numbered ? '1 Voce' : 'Usa Voce'}</strong>
            )}
          </span>
          <div className="keyboard-hints desktop-only-hints">
            <span>
              <kbd>INVIO</kbd> pronuncia
            </span>
            <span>
              <kbd>BACKSPACE</kbd> cancella
            </span>
            <span>
              <kbd>SPAZIO</kbd> pausa
            </span>
          </div>
        </div>
        <OrderPreview
          state={game}
          sentence={sentence}
          target={target ?? undefined}
          executorId={executorId}
          groupAnchor={groupAnchor}
        />
        {phrasebookTab !== null && !panel && (
          <Phrasebook
            key={`${mapSession}:${phrasebookTab}`}
            state={game}
            initialTab={phrasebookTab}
            draft={
              sentence.length >= 2 && (compilation.valid || compilation.requiresTarget)
                ? sentence
                : undefined
            }
            onChange={setGame}
            onUse={(words, suggestedTarget, suggestedGroup) => {
              preparePhrase(words, suggestedTarget, suggestedGroup);
              sentenceSlotsRef.current?.focus({ preventScroll: true });
            }}
            onClose={closePhrasebook}
          />
        )}
        <MobileActionDock
          libraryActions={libraryActions()}
          onBeforeWordToggle={() => setPhrasebookTab(null)}
          targetLabel={targetName}
          onClearTarget={() => setTarget(null)}
          sessionKey={mapSession}
          openRequest={wordBankRequest}
          closeRequest={wordBankCloseRequest}
          onOpenChange={onWordBankOpenChange}
          onModeChange={setWordBankMode}
          compactChildren={({ expand, close }) => (
            <MobileWordPalette
              state={game}
              sentence={bankSentence}
              renderWord={(id) => renderWord(id, false, true)}
              onExpand={() => {
                setFilter('all');
                setWordSearch('');
                expand();
              }}
              onClose={close}
              editingLabel={
                editingSlot !== null
                  ? `Sostituisci ${WORDS[sentence[editingSlot]]?.label ?? 'la parola'}`
                  : undefined
              }
              onRemoveEditingWord={() => {
                if (editingSlot !== null)
                  setSentence((words) => words.filter((_, index) => index !== editingSlot));
                closeWordBank();
              }}
            />
          )}
          onRemoveEditingWord={() => {
            if (editingSlot !== null)
              setSentence((words) => words.filter((_, index) => index !== editingSlot));
            closeWordBank();
          }}
          editingLabel={
            editingSlot !== null
              ? `Sostituisci ${WORDS[sentence[editingSlot]]?.label ?? 'la parola'}`
              : undefined
          }
          compactStatus={
            <span className="mobile-voice" aria-label={`Voce: ${voiceLabel}`}>
              <Wind size={14} />
              <b>{voiceLabel}</b>
            </span>
          }
        >
          <ContextualWordShelf
            mobileCatalog
            state={game}
            sentence={bankSentence}
            filter={filter}
            onFilterChange={setFilter}
            search={wordSearch}
            onSearchChange={setWordSearch}
            renderWord={renderWord}
            onOpenLexicon={() => setPanel('lexicon')}
          />
          <details className="mobile-order-tools">
            <summary>Persone e ordini</summary>
            <div className="mobile-selection-controls" aria-label="Selezione vicina sulla mappa">
              {nearbySelectionControls()}
            </div>
            {shownPhrases.length > 0 && (
              <div
                className="echo-shelf mobile-echo-shelf"
                aria-label={recentPhrases.length ? 'Frasi recenti' : 'Frasi suggerite'}
              >
                <span className="echo-label">
                  <History size={12} />
                  {recentPhrases.length ? 'Echi:' : 'Spunti:'}
                </span>
                {shownPhrases.map((phrase) => {
                  const unavailable = phraseRecallIssue(game, phrase);
                  const isActive =
                    phrase.length === sentence.length &&
                    phrase.every((id, i) => sentence[i] === id);
                  return (
                    <button
                      key={phrase.join('|')}
                      type="button"
                      className={`echo-chip ${isActive ? 'active' : ''}`}
                      onClick={() => applyRecentPhrase(phrase)}
                      disabled={!!unavailable}
                      title={
                        unavailable ??
                        'Ricompone la frase senza eseguirla. Controlla il bersaglio selezionato, poi premi Pronuncia.'
                      }
                    >
                      <span className="echo-chip-dot" />
                      {phrase.map((id) => WORDS[id]?.label).join(' · ')}
                    </button>
                  );
                })}
              </div>
            )}
          </details>
        </MobileActionDock>
      </section>
      {unreadEvents.length > 0 && !panel && game.started && (
        <div className="life-notifications">
          <TribeEvents
            state={game}
            events={unreadEvents}
            onInspect={inspectPerson}
            onWord={showWordHelp}
            onFocus={(id) => {
              const unit = game.units.find((u) => u.id === id);
              if (!unit) return;
              setMobileSection('map');
              setTarget({
                type: unit.hp > 0 ? 'unit' : 'point',
                id: unit.hp > 0 ? unit.id : undefined,
                x: unit.x,
                y: unit.y,
              });
              setFocusRequest({ x: unit.x, y: unit.y, nonce: Date.now() });
            }}
          />
          <button
            className="text-button"
            onClick={() =>
              setDismissedEvents(
                (previous) => new Set([...previous, ...acknowledgedTribeEventIds(unreadEvents)]),
              )
            }
          >
            Ho letto <X size={13} />
          </button>
        </div>
      )}
      {panel === 'work-team' && (
        <WorkTeamPicker
          state={game}
          selection={groupAnchor}
          sentence={sentence}
          target={target ?? undefined}
          onClose={closePanel}
          onApply={(anchor, tokens) => {
            setGroupAnchor(anchor);
            setSelectingGroup(false);
            setSentence(tokens);
            setEditingSlot(null);
            setMobileSection('map');
            closeWordBank();
            closePanel();
            notify('Gruppo scelto. Scegli il compito e il bersaglio, poi Pronuncia.');
          }}
        />
      )}

      {panel === 'word-help' && helpWordId && WORDS[helpWordId] && (
        <Modal
          title={`Riscoprire ${WORDS[helpWordId].label}`}
          onClose={closePanel}
          className="word-help-modal"
        >
          <p className="modal-intro">{forgottenWordHint(game, helpWordId)}</p>
          <div className="recovery-experience">
            <strong>Ricrea l’esperienza</strong>
            <p>{WORDS[helpWordId].event}</p>
            <p>{WORDS[helpWordId].hint}</p>
          </div>
          <p>Quando ricompare la Scintilla, ricomponi questi concetti:</p>
          <div className="recovery-words">
            {WORDS[helpWordId].recipe.map((id, i) => (
              <span key={`${id}-${i}`}>
                {hasWord(game, id) ? WORDS[id].label : 'Un concetto da riscoprire'}
              </span>
            ))}
          </div>
          <p>
            Usa gli ordini per rivivere questa esperienza. Quando appare una Scintilla, aprila per
            ritrovare la parola.
          </p>
          <div className="qol-actions">
            <button
              className="text-button"
              onClick={() => {
                setLexiconSearch(WORDS[helpWordId].label);
                setPanel('lexicon');
              }}
            >
              Apri nel lessico
            </button>
            <button className="text-button" onClick={() => setPanel('recipes')}>
              Costruzioni conosciute
            </button>
          </div>
        </Modal>
      )}
      {panel === 'recovery' && (
        <Modal
          title="Recupero e storie conservate"
          onClose={closeRecovery}
          className="recovery-modal"
        >
          <SaveRecoveryPanel
            load={recoveryLoad}
            candidates={recoveryLoad.recoveryCandidates}
            onRestore={(id) => {
              const candidate = recoveryLoad.recoveryCandidates.find((entry) => entry.id === id);
              if (!candidate) {
                notify('Questa copia non è più disponibile. Riapri il recupero.');
                return;
              }
              if (!preserveCurrentStory()) return;
              const next = { ...candidate.game, paused: true };
              const result = saveNow(next, {
                reason: 'restore',
                allowReplaceInvalid: true,
                resolveConflict: true,
              });
              if (result.ok) {
                activateStory(next);
                notify('Storia recuperata in pausa.');
              } else notify(result.issue?.message ?? 'Questa copia non è disponibile.');
            }}
            onExportRaw={(raw) => downloadSave(raw)}
            onDismiss={closeRecovery}
          />
          <button className="text-button" onClick={() => fileInput.current?.click()}>
            <Upload size={17} /> Importa un’altra partita
          </button>
        </Modal>
      )}
      {panel === 'world-atlas' && game.world && (
        <WorldAtlas
          state={game}
          selectedTarget={target}
          groupAnchor={groupAnchor}
          onClose={closePanel}
          onFocus={focusWorldRegion}
          onPrepare={preparePhrase}
        />
      )}
      {panel === 'stocks' && (
        <Modal
          title={
            game.world
              ? 'Scorte della regione osservata'
              : game.urbanized
                ? 'Scorte della capitale'
                : 'Scorte del campo'
          }
          onClose={closePanel}
          className="camp-inventory-modal"
        >
          <CampInventoryPanel
            state={game}
            onFocusCamp={() => {
              closePanel();
              setMobileSection('map');
              setFocusRequest({ ...game.home, nonce: Date.now() });
            }}
          />
        </Modal>
      )}
      {panel === 'readiness' && (
        <Modal
          title="Preparazione alla prossima stagione"
          onClose={closePanel}
          className="readiness-modal"
        >
          <SeasonReadiness
            expanded
            state={game}
            onFocus={(destination) => {
              closePanel();
              focusTarget(destination);
            }}
            onCompose={preparePhrase}
            onRecipes={() => setPanel('recipes')}
          />
        </Modal>
      )}

      {panel === 'welcome' && (
        <Modal
          title="Benvenuto in Lingus"
          className="welcome-modal"
          headerAction={
            <button
              className="text-button welcome-start"
              aria-label="Dai inizio alla storia"
              disabled={!newMapValid}
              onClick={beginStory}
            >
              Inizia <ArrowRight size={16} aria-hidden="true" />
            </button>
          }
        >
          <div className="opening-layout">
            <div className="opening-story">
              <div className="opening-cover">
                <div className="opening-brand">
                  <BrandMark size={34} />
                  <span>LINGUS</span>
                </div>
                <h2>Le prime parole</h2>
                <p>
                  Guida sette persone nella valle. Impara parole dalle loro esperienze e usale per
                  dare ordini.
                </p>
              </div>
              <ul className="opening-words" aria-label="Parole iniziali">
                {INNATE_WORDS.map((id) => (
                  <li key={id}>
                    <Glyph id={id} size={19} />
                    {WORDS[id].label}
                  </li>
                ))}
              </ul>
            </div>
            <div className="opening-setup">
              <div className="opening-setup-heading">
                <span>CAPITOLO I</span>
                <h2>Una nuova storia</h2>
              </div>
              <h3>Modalità di gioco</h3>
              <ModePicker
                value={newMode}
                onChange={(mode) => {
                  setNewMode(mode);
                  previewMap(newMap, newSeed, mode);
                  setPauseOnEvents(mode === 'guided');
                }}
              />
              <MapPicker
                value={newMap}
                seed={newSeed}
                onChange={changeMap}
                onSeedChange={changeMapSeed}
                onNewSeed={chooseNewSeed}
              />
              <label className="event-pause-setting">
                <input
                  type="checkbox"
                  checked={pauseOnEvents}
                  onChange={(event) => setPauseOnEvents(event.target.checked)}
                />
                <span>Pausa sulle Scintille e sugli eventi della tribù</span>
              </label>
              <div className="opening-help">
                <button className="text-button" onClick={openGuide}>
                  <CircleHelp size={15} /> Come si gioca
                </button>
                <button className="text-button" onClick={() => fileInput.current?.click()}>
                  <Upload size={15} /> Importa una storia
                </button>
              </div>
              <small className="opening-save-note">
                La partita viene salvata in questo browser.
              </small>
            </div>
          </div>
        </Modal>
      )}

      {panel === 'guide' && (
        <Modal
          title="Come si gioca"
          onClose={game.started ? closePanel : () => setPanel('welcome')}
          className="guide-modal"
        >
          <span className="eyebrow">OGNI ORDINE COMINCIA CON UNA FRASE.</span>
          <h2>Impara a dire il mondo.</h2>
          <p className="modal-intro">
            Guida la tribù attraverso le parole che conosce. Nuove esperienze daranno voce a nuove
            possibilità.
          </p>
          <div className="guide-steps">
            <article>
              <b>01</b>
              <div>
                <h3>Componi una frase</h3>
                <p>
                  Scegli le parole in basso o trascinale negli spazi. Inizia con{' '}
                  <strong>Gruppo · Colpire</strong>, seleziona un albero sulla mappa e premi{' '}
                  <strong>Pronuncia</strong>. Il lavoro può far nascere la prima intuizione.
                </p>
              </div>
            </article>
            <article>
              <b>02</b>
              <div>
                <h3>Vivi, osserva, comprendi</h3>
                <p>
                  Un’esperienza può accendere una <strong>Scintilla</strong>. Aprila, leggi
                  l’indizio e combina le parole già note per dare un nome a ciò che è accaduto.
                </p>
              </div>
            </article>
            <article>
              <b>03</b>
              <div>
                <h3>Preparati alla notte</h3>
                <p>
                  Le persone si nutrono per istinto. Puoi aiutarle con{' '}
                  <strong>Gruppo · Mangiare</strong> e un cespuglio. Esplora, prepara le scorte e
                  cerca riparo al calare del buio. Le nuove parole renderanno visibili altri aspetti
                  del mondo.
                </p>
              </div>
            </article>
            <article>
              <b>04</b>
              <div>
                <h3>Difendi la memoria</h3>
                <p>
                  Quando avrai il <strong>Fuoco</strong>, insegna le parole al falò: senza custodi,
                  il sapere scompare. I <strong>dogmi</strong> restituiscono coesione, ma vincolano
                  le azioni e diventano più difficili da abolire.
                </p>
              </div>
            </article>
          </div>
          <div className="guide-note">
            <Clock3 size={18} />
            <p>
              {hasOpeningBalance(game)
                ? 'Nel primo anno Guidato una stagione dura 150 secondi: 100 di luce e 50 di notte. Dal secondo anno dura 90 secondi: 60 di luce e 30 di notte.'
                : 'Una stagione dura 90 secondi: 60 di luce e 30 di notte.'}{' '}
              Usa <kbd>SPAZIO</kbd> per fermare il tempo e i tasti <kbd>1</kbd> <kbd>2</kbd>{' '}
              <kbd>3</kbd> per la velocità. All’inizio hai tre punti Voce. Ogni ordine diretto ne
              consuma uno; ne recuperi uno ogni 10 secondi.
            </p>
          </div>
          <button
            className="primary-button"
            disabled={!game.started && !newMapValid}
            onClick={() => {
              if (!game.started) {
                beginStory();
                return;
              }
              setGame((g) => ({ ...g, started: true, paused: false }));
              closePanel();
            }}
          >
            Ho quattro parole. Cominciamo. <ArrowRight size={17} />
          </button>
        </Modal>
      )}

      {panel === 'spark' && (
        <Modal title="La Scintilla Cognitiva" onClose={closePanel} className="spark-modal">
          <div className="modal-symbol">
            <Sparkles size={35} />
          </div>
          <span className="eyebrow">SCINTILLA COGNITIVA · IL TEMPO È FERMO</span>
          <h2>Qualcosa cerca un nome.</h2>
          {currentSpark ? (
            <>
              <p className="spark-context">{currentSpark.eventLabel}</p>
              <blockquote>{currentSpark.hint}</blockquote>
              <DiscoveryConsequence state={game} spark={currentSpark} />
              {canRecallSpark(game, currentSpark.id) && (
                <div className="recall-discovery">
                  <BookOpen size={20} />
                  <div>
                    <strong>Questa parola l’hai già compresa</strong>
                    <p>
                      La tribù ha rivissuto l’esperienza. Puoi ritrovare il concetto senza ripetere
                      il puzzle.
                    </p>
                    <button className="primary-button" onClick={rememberDiscovery}>
                      Ricorda la parola <Sparkles size={16} />
                    </button>
                  </div>
                </div>
              )}
              <details
                className={`discovery-puzzle ${canRecallSpark(game, currentSpark.id) ? 'optional-puzzle' : 'first-puzzle'}`}
                open={!canRecallSpark(game, currentSpark.id) || undefined}
                key={currentSpark.id}
              >
                <summary>Rifai il puzzle, se preferisci</summary>
                <p className="puzzle-label">Quali parole note spiegano questa esperienza?</p>
                <div className="puzzle-slots">
                  {Array.from({ length: currentSpark.recipe.length }, (_, i) => (
                    <button
                      key={i}
                      className={`puzzle-slot ${puzzle[i] ? 'filled' : ''}`}
                      onClick={() => setPuzzle((p) => p.filter((_, index) => index !== i))}
                      aria-label={
                        puzzle[i]
                          ? `Rimuovi ${WORDS[puzzle[i]].label} dall’intuizione`
                          : `Concetto ${i + 1}`
                      }
                    >
                      {puzzle[i] ? (
                        <>
                          <Glyph id={puzzle[i]} />
                          <span>{WORDS[puzzle[i]].label}</span>
                          <X size={11} />
                        </>
                      ) : (
                        <Plus size={20} />
                      )}
                    </button>
                  ))}
                </div>
                <div className="puzzle-words">{known.map((id) => renderWord(id, true))}</div>
                <div className="puzzle-warning">
                  <Zap size={14} />
                  Un errore indebolisce l’intuizione e richiede un’attesa prima di riprovare. Segui
                  l’indizio.
                </div>
                <button
                  className="primary-button"
                  onClick={attemptDiscovery}
                  disabled={puzzle.length !== currentSpark.recipe.length}
                >
                  Dai un nome all’intuizione <Sparkles size={17} />
                </button>
              </details>
            </>
          ) : (
            <>
              <p>L’intuizione si è indebolita. Puoi riprovare tra quindici secondi.</p>
              {puzzleFeedback && (
                <>
                  <p>I concetti corretti restano evidenziati in oro.</p>
                  <div className="puzzle-slots" aria-label="Esito dei concetti scelti">
                    {puzzleFeedback.chosen.map((id, i) => (
                      <span
                        key={i}
                        className={`puzzle-slot ${puzzleFeedback.correct[i] ? 'is-correct' : 'is-incorrect'}`}
                      >
                        <Glyph id={id} />
                        <span>{WORDS[id].label}</span>
                        <small>
                          {puzzleFeedback.correct[i] ? 'Concetto corretto' : 'Da ripensare'}
                        </small>
                      </span>
                    ))}
                  </div>
                </>
              )}
              <button className="primary-button" onClick={closePanel}>
                Torna alla valle <ArrowRight size={17} />
              </button>
            </>
          )}
        </Modal>
      )}

      {panel === 'lexicon' && (
        <Modal title="Il lessico della tribù" onClose={closePanel} className="lexicon-modal">
          <LexiconPanel
            state={game}
            initialSearch={lexiconSearch}
            onPrepareStele={(id) => {
              setSentence(['S_01', 'V_06', 'O_02', 'O_09']);
              setTarget({ type: 'point', id: `word:${id}`, ...game.home });
              closePanel();
            }}
            onOpenCampfire={(id) => {
              setSelectedTeachingWord(id);
              setPanel('campfire');
            }}
            onFocusUnit={(id) => {
              closePanel();
              inspectPerson(id);
            }}
          />
        </Modal>
      )}

      {panel === 'campfire' && (
        <Modal
          title="Attorno al falò"
          onClose={game.campfirePending ? undefined : closePanel}
          className={`campfire-modal ${hasOpeningBalance(game) ? 'opening-council' : ''}`}
          headerAction={
            game.campfirePending ? (
              <button
                className="text-button council-finish"
                onClick={() => {
                  setGame((current) => dismissCampfire(current));
                  closePanel();
                }}
              >
                Concludi consiglio
              </button>
            ) : undefined
          }
        >
          <TribeEvents
            state={game}
            events={(game.tribeEvents ?? []).filter(
              (event) => event.time >= seasonStart(game, getCalendar(game).seasonIndex - 1),
            )}
            summary
            onFocus={(id) => {
              const unit = game.units.find((u) => u.id === id);
              if (unit) {
                setCouncilInspection(game.campfirePending);
                closePanel();
                focusTarget({
                  type: unit.hp > 0 ? 'unit' : 'point',
                  id: unit.hp > 0 ? unit.id : undefined,
                  x: unit.x,
                  y: unit.y,
                });
              }
            }}
            onInspect={(id) => {
              setCouncilInspection(game.campfirePending);
              closePanel();
              inspectPerson(id);
            }}
            onWord={showWordHelp}
          />
          <GuidedCouncil
            state={game}
            onPrepare={() => setGame((current) => prepareCampfireCouncil(current))}
            onPrepareBrief={() => setGame((current) => prepareBriefLesson(current))}
          />

          <TeachingPanel
            initialWordId={selectedTeachingWord}
            state={game}
            onChange={setGame}
            onFocus={(destination) => {
              setCouncilInspection(game.campfirePending);
              closePanel();
              focusTarget(destination);
            }}
          />

          <details className="secondary-section">
            <summary>Le voci che hanno custodito il sapere</summary>
            <KnowledgeLineage
              state={game}
              onFocusUnit={(id) => {
                setCouncilInspection(game.campfirePending);
                closePanel();
                inspectPerson(id);
              }}
            />
          </details>
          <CouncilRules state={game} />
          <button
            className="primary-button"
            onClick={() => {
              setGame((g) => dismissCampfire(g));
              closePanel();
            }}
          >
            Custodiamo queste parole <ArrowRight size={17} />
          </button>
        </Modal>
      )}

      {panel === 'dogma' && (
        <Modal title="La Pietra Sacra" onClose={closePanel} className="dogma-modal">
          <p className="modal-intro">
            Un dogma nato da un trauma recente restituisce 40 punti Coesione. La sua regola
            vincolerà la tribù finché non verrà abolita.
          </p>
          {!ownedBuildings.some((b) => b.kind === 'menhir' && b.hp > 0) && (
            <div className="guide-note">
              <Glyph id="O_02" />
              <p>
                Serve una Pietra Sacra: <strong>Gruppo · Scheggiare · Pietra · Sacro</strong>.
                Costo: 20 unità di pietra.
              </p>
            </div>
          )}
          <div className="dogma-builder">
            <label>
              Un concetto
              <select value={activeDogmaTarget} onChange={(e) => setDogmaTarget(e.target.value)}>
                {sacredTargets.map((id) => (
                  <option key={id} value={id}>
                    {WORDS[id].label}
                  </option>
                ))}
              </select>
            </label>
            <span>è sacro, quindi</span>
            <label>
              Una regola
              <select value={activeDogmaVector} onChange={(e) => setDogmaVector(e.target.value)}>
                {sacredVectors.map((id) => (
                  <option key={id} value={id}>
                    {id === 'M_01'
                      ? 'È vietato'
                      : id === 'V_05'
                        ? 'Va protetto'
                        : id === 'V_02' || id === 'O_05'
                          ? 'Va offerto in sacrificio'
                          : id === 'C_02'
                            ? 'Va venerato sempre'
                            : id === 'M_04'
                              ? 'È proprietà privata'
                              : id === 'S_01'
                                ? 'Appartiene a tutti'
                                : id === 'O_01'
                                  ? 'È protetto al giaciglio'
                                  : id === 'O_06'
                                    ? 'Trasforma la morte in martirio'
                                    : id.startsWith('S_')
                                      ? `È riservato a ${WORDS[id].label}`
                                      : WORDS[id].label}
                  </option>
                ))}
              </select>
            </label>
          </div>
          <div className="dogma-preview">
            <h3>{dogmaPreview.name}</h3>
            <p>{dogmaPreview.description}</p>
          </div>
          <button
            className="primary-button"
            disabled={
              !activeDogmaTarget ||
              !activeDogmaVector ||
              !ownedBuildings.some((b) => b.kind === 'menhir' && b.hp > 0 && b.active) ||
              game.dogmas.length >=
                (ownedBuildings.some((b) => b.kind === 'temple' && b.hp > 0 && b.active) ? 6 : 3)
            }
            onClick={() => {
              const next = inscribeDogma(game, activeDogmaTarget, activeDogmaVector);
              setGame(next);
              notify(
                next.dogmas.length > game.dogmas.length
                  ? 'Il dogma è inciso. La coesione si rafforza, la libertà si restringe.'
                  : (next.logs[0]?.text ?? 'Questo dogma è già inciso.'),
              );
            }}
          >
            Scolpisci il dogma <HammerIcon />
          </button>
          <div className="dogma-list">
            {game.dogmas.map((d) => (
              <article key={d.id}>
                <div>
                  <h3>{d.name}</h3>
                  <span>
                    {numbered
                      ? `${d.age} ${d.age === 1 ? 'stagione' : 'stagioni'} · Peso culturale ${formatVisibleNumber(d.weight)}`
                      : `Radicamento ${d.weight >= 30 ? 'profondo' : d.weight >= 15 ? 'forte' : 'recente'}`}
                  </span>
                  <p>{d.description}</p>
                </div>
                <button
                  className="text-button text-danger"
                  title={
                    numbered
                      ? `Abolire costa ${Math.ceil(d.weight)} coesione`
                      : 'Abolire indebolisce la coesione: più il dogma è radicato, maggiore è il costo.'
                  }
                  onClick={() => setGame((g) => removeDogma(g, d.id))}
                >
                  Abolisci{' '}
                  <small>
                    {numbered ? `−${Math.ceil(d.weight)} coesione` : 'Indebolisce la coesione'}
                  </small>
                </button>
              </article>
            ))}
          </div>
        </Modal>
      )}

      {panel === 'settings' && (
        <Modal title="Impostazioni e salvataggi" onClose={closePanel} className="settings-modal">
          <p className="modal-intro">
            Salvataggio automatico attivo in questo browser. Esporta una copia per conservarla o
            continuare su un altro dispositivo.
          </p>
          <SessionStatus
            details
            status={saveStatus}
            onExport={exportGame}
            onRecovery={openRecovery}
            onResume={() => {
              closePanel();
              setGame((current) => ({ ...current, paused: false }));
            }}
          />
          <div className="settings-actions">
            <button onClick={saveGame}>
              <Save size={19} />
              <span>
                <strong>Salva adesso</strong>
                <small>Conserva la partita su questo dispositivo</small>
              </span>
              <ChevronRight size={17} />
            </button>
            <button onClick={exportGame}>
              <Download size={19} />
              <span>
                <strong>Esporta partita</strong>
                <small>Scarica una copia della partita in formato JSON</small>
              </span>
              <ChevronRight size={17} />
            </button>
            <button onClick={() => fileInput.current?.click()}>
              <Upload size={19} />
              <span>
                <strong>Importa partita</strong>
                <small>Riprendi un salvataggio precedente</small>
              </span>
              <ChevronRight size={17} />
            </button>
            <button className="restart-action" onClick={openRestart}>
              <RotateCcw size={19} />
              <span>
                <strong>Una nuova storia</strong>
                <small>Ricomincia con una nuova tribù</small>
              </span>
              <ChevronRight size={17} />
            </button>
          </div>
          <p className="mode-label">
            Partita {game.playMode === 'guided' ? 'Guidata' : 'Classica'}
            {game.playMode === 'guided'
              ? hasOpeningBalance(game)
                ? ' · Primo anno disteso'
                : ' · Calendario precedente'
              : ''}
            . Si sceglie all’inizio di una nuova storia.
          </p>
          <p className="current-map-info" aria-label="Mappa attuale">
            {game.mapGeneration ? (
              <>
                {game.world
                  ? 'Mondo · sedici regioni collegate'
                  : game.mapGeneration.mode === 'random'
                    ? 'Mappa casuale'
                    : 'Seed Zero'}
                {' · Seed '}
                <code>{game.world?.seed ?? game.mapGeneration.seed}</code>
                {' · '}
                {getWorldSize(game) === REGION_WORLD_SIZE ? 'Regione' : 'Valle'}
                {' · '}
                {getWorldSize(game).toLocaleString('it')} ×{' '}
                {getWorldSize(game).toLocaleString('it')} m
              </>
            ) : (
              'Mappa di una versione precedente · seed originale non disponibile'
            )}
          </p>
          <label className="event-pause-setting">
            <input
              type="checkbox"
              checked={pauseOnEvents}
              onChange={(event) => setPauseOnEvents(event.target.checked)}
            />
            <span>
              Pausa automatica sugli eventi importanti
              <small>
                Ferma il tempo quando appare una Scintilla, nasce o muore un compagno, oppure si
                perde una parola. Riprendi quando sei pronto.
              </small>
            </span>
          </label>
          <label className="event-pause-setting">
            <input
              type="checkbox"
              checked={showLiveThree}
              onChange={(event) => setShowLiveThree(event.target.checked)}
            />
            <span>
              Valle in 3D
              <small>
                Vista sperimentale per questa sessione. Usa Fauna per seguire gli animali scoperti.
                Puoi tornare alla mappa 2D in ogni momento.
              </small>
            </span>
          </label>
          <details className="settings-preferences">
            <summary>Suoni, musica e leggibilità</summary>
            <AudioSettings
              value={audioPreferences}
              onChange={setAudioPreferences}
              onUnlock={unlockFromGesture}
            />
            <InterfaceSettings value={interfacePreferences} onChange={setInterfacePreferences} />
          </details>
          <BuildDetails onBeforeReload={() => saveNow(game, { reason: 'manual' }).ok} />
          <PlaytestSummary
            summary={playtest.summary}
            onStart={playtest.startRecording}
            onStop={playtest.stopRecording}
            onExport={() => downloadSave(playtest.exportReport(), 'lingus-playtest.json')}
          />
          <div className="save-stats">
            <span>
              {game.stats.commands}
              <small>ordini pronunciati</small>
            </span>
            <span>
              {game.stats.discoveries}
              <small>parole scoperte</small>
            </span>
            <span>
              {game.stats.seasonsSurvived}
              <small>stagioni vissute</small>
            </span>
          </div>
        </Modal>
      )}

      {panel === 'restart' && (
        <Modal
          title="Cominciare una nuova storia"
          onClose={() => setPanel('settings')}
          className="confirm-modal"
        >
          <div className="restart-context">
            <p>
              La storia attuale verrà archiviata nel recupero. Esportala per conservarne anche una
              copia personale.
            </p>
          </div>
          <ModePicker value={newMode} onChange={setNewMode} />
          <MapPicker
            value={newMap}
            seed={newSeed}
            onChange={changeMap}
            onSeedChange={changeMapSeed}
            onNewSeed={chooseNewSeed}
          />
          <button className="primary-button" onClick={restart} disabled={!newMapValid}>
            Inizia una nuova storia <ArrowRight size={17} />
          </button>
          <button
            className="text-button"
            onClick={() => {
              exportGame();
              setPanel('settings');
            }}
          >
            Prima esporta la mia partita <Download size={15} />
          </button>
        </Modal>
      )}

      {panel === 'milestone' && (
        <Modal
          title="Una civiltà ha lasciato il suo segno"
          onClose={closePanel}
          className="milestone-modal"
        >
          <div className="modal-symbol">
            <Sun size={40} />
          </div>
          <span className="eyebrow">IL LINGUAGGIO HA CAMBIATO IL MONDO</span>
          <h2>
            {game.victory === 'imperial'
              ? 'Pax Universalis.'
              : game.victory === 'cultural'
                ? 'La Biblioteca Universale.'
                : 'Il Grande Risveglio.'}
          </h2>
          <p>{game.logs.find((l) => l.tone === 'discovery')?.text}</p>
          <button className="primary-button" onClick={() => setPanel('victory')}>
            Osserva la tua civiltà <ArrowRight size={17} />
          </button>
        </Modal>
      )}
      {panel &&
        ['traditions', 'laws', 'world', 'victory', 'settlement', 'recipes'].includes(panel) && (
          <Modal
            title="La civiltà delle parole"
            onClose={closePanel}
            className="civilization-modal"
          >
            <CivilizationPanel
              state={game}
              mode={panel as CivilizationMode}
              target={target}
              onChange={setGame}
              onClose={closePanel}
              onCompose={preparePhrase}
              onFocus={(destination) => {
                closeWordBank();
                setPhrasebookTab(null);
                focusTarget(destination);
              }}
            />
          </Modal>
        )}

      {game.gameOver && panel !== 'restart' && panel !== 'settings' && panel !== 'recovery' && (
        <Modal title="La storia della tribù è finita" className="gameover-modal">
          <div className="modal-symbol">
            <Wind size={40} />
          </div>
          <span className="eyebrow">ANCHE IL SILENZIO RACCONTA</span>
          <h2>Le voci si sono spente.</h2>
          <p>{game.gameOver}</p>
          <div className="save-stats">
            <span>
              {known.length}
              <small>parole ricordate</small>
            </span>
            <span>
              {game.stats.seasonsSurvived}
              <small>stagioni vissute</small>
            </span>
          </div>
          <button className="primary-button" onClick={openRestart}>
            Dai voce a un’altra storia <ArrowRight size={17} />
          </button>
          <button className="text-button" onClick={exportGame}>
            Esporta questa storia <Download size={15} />
          </button>
        </Modal>
      )}
      <input
        type="file"
        accept="application/json,.json"
        ref={fileInput}
        hidden
        onChange={(e) => void importGame(e.target.files?.[0])}
      />
    </div>
  );
}

function AppleIcon() {
  return <Glyph id="V_02" size={15} />;
}
function ModePicker({
  value,
  onChange,
}: {
  value: 'guided' | 'classic';
  onChange: (mode: 'guided' | 'classic') => void;
}) {
  return (
    <div className="mode-picker" role="group" aria-label="Modalità di gioco">
      <button type="button" aria-pressed={value === 'guided'} onClick={() => onChange('guided')}>
        <strong>Guidata</strong>
        <span className="choice-mark">Consigliata</span>
        <small>Più tempo per imparare, preparare il primo inverno e tramandare il sapere.</small>
      </button>
      <button type="button" aria-pressed={value === 'classic'} onClick={() => onChange('classic')}>
        <strong>Classica</strong>
        <small>Stagioni più rapide e sopravvivenza più impegnativa, con le regole originali.</small>
      </button>
      <details className="mode-rules">
        <summary>Confronta le regole</summary>
        {value === 'guided' ? (
          <ul>
            <li>Primo anno con stagioni da 150 secondi; dal secondo anno durano 90 secondi.</li>
            <li>Fondatori più giovani e primo inverno senza tormente.</li>
            <li>Trasporti, utensili e pasti possono proseguire durante il giorno.</li>
            <li>Più custodi possono insegnare insieme al Falò.</li>
          </ul>
        ) : (
          <ul>
            <li>Stagioni da 90 secondi e tormente possibili dal primo inverno.</li>
            <li>Qui si scopre dopo due notti; l’anziana iniziale ha quattordici stagioni.</li>
            <li>Ogni ordine diretto completa un trasporto o manufatto.</li>
            <li>Ogni lezione forma un nuovo custode.</li>
          </ul>
        )}
      </details>
    </div>
  );
}
function HammerIcon() {
  return <Glyph id="V_06" size={17} />;
}

export default App;
