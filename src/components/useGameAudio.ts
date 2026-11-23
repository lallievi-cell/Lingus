import { useCallback, useEffect, useRef, useState, type RefObject } from 'react';
import { GameAudioEvents, GameAudioSynth } from '../audio/gameAudio';
import type { GameState } from '../game/types';
import { getCalendar } from '../game/calendar';
import type { AudioLevels } from '../audio/audioPreferences';
import {
  GameWorldAudioEvents,
  nearbyFire,
  soundscapeFrame,
  type AudioListener,
} from '../audio/worldAudio';

type AudioOptions = {
  ambience?: boolean;
  sessionKey?: string | number;
  levels?: AudioLevels;
  listener?: AudioListener;
  listenerRef?: RefObject<AudioListener | null>;
};

export function useGameAudio(state: GameState, enabled: boolean, options: AudioOptions = {}) {
  const [visible, setVisible] = useState(() => document.visibilityState !== 'hidden');
  const synth = useRef<GameAudioSynth | null>(null);
  const events = useRef(new GameAudioEvents());
  const worldEvents = useRef(new GameWorldAudioEvents());
  const currentEnabled = useRef(enabled);
  currentEnabled.current = enabled;
  const latest = useRef({ state, ...options });
  latest.current = { state, ...options };
  const instance = useCallback(() => (synth.current ??= new GameAudioSynth()), []);
  const refreshAtmosphere = useCallback(() => {
    const { state, ambience, listener, listenerRef } = latest.current;
    const audio = synth.current;
    if (
      !currentEnabled.current ||
      document.visibilityState === 'hidden' ||
      !state.started ||
      state.paused ||
      state.gameOver ||
      ambience === false ||
      !audio?.canPlayAtmosphere()
    )
      return;
    const frame = soundscapeFrame(state, listenerRef?.current ?? listener);
    audio.playSoundscape(frame);
    audio.playMusic(frame);
  }, []);
  const unlockFromGesture = useCallback(() => {
    const audio = instance();
    if (latest.current.levels) audio.setLevels(latest.current.levels);
    audio.setAudible(currentEnabled.current, document.visibilityState !== 'hidden');
    return audio.unlockFromGesture(refreshAtmosphere);
  }, [instance, refreshAtmosphere]);

  // A replaced/imported game cannot inherit the last scene's still-ringing voices.
  // Clear them before scheduling the new scene's ambience.
  useEffect(() => {
    synth.current?.silence();
  }, [options.sessionKey]);

  useEffect(() => {
    const onVisibility = () => {
      const next = document.visibilityState !== 'hidden';
      // Rebase at both edges, even if React batches a quick hide/show pair.
      events.current.observe(latest.current.state, false, latest.current.sessionKey);
      worldEvents.current.observe(latest.current.state, false, latest.current.sessionKey);
      if (!next) synth.current?.setAudible(currentEnabled.current, false);
      setVisible(next);
    };
    // Foreground effects never resume audio: a new trusted interaction can do so.
    const onGesture = (event: Event) => {
      if (!event.isTrusted) return;
      if (
        currentEnabled.current &&
        document.visibilityState !== 'hidden' &&
        latest.current.state.started
      ) {
        unlockFromGesture();
      }
    };
    document.addEventListener('visibilitychange', onVisibility);
    document.addEventListener('pointerdown', onGesture);
    document.addEventListener('keydown', onGesture);
    return () => {
      document.removeEventListener('visibilitychange', onVisibility);
      document.removeEventListener('pointerdown', onGesture);
      document.removeEventListener('keydown', onGesture);
      synth.current?.dispose();
      synth.current = null;
    };
  }, [unlockFromGesture]);

  useEffect(() => {
    const audible = enabled && visible && state.started;
    if (options.levels) synth.current?.setLevels(options.levels);
    synth.current?.setAudible(audible, visible);
    const effects = audible && options.levels?.master !== 0 && options.levels?.effects !== 0;
    const cues = events.current.observe(state, effects, options.sessionKey);
    const world = worldEvents.current.observe(
      state,
      effects && !state.paused && !state.gameOver && options.ambience !== false,
      options.sessionKey,
      options.listenerRef?.current ?? options.listener,
    );
    for (const cue of cues) synth.current?.playCue(cue);
    if (!cues.some((cue) => cue === 'loss' || cue === 'disaster'))
      for (const cue of world) synth.current?.playWorldCue(cue);
  }, [
    state,
    enabled,
    visible,
    options.sessionKey,
    options.levels,
    options.listener,
    options.listenerRef,
    options.ambience,
  ]);

  const active =
    enabled &&
    visible &&
    state.started &&
    !state.paused &&
    !state.gameOver &&
    options.ambience !== false &&
    options.levels?.master !== 0 &&
    (options.levels?.ambience !== 0 || options.levels?.music !== 0);
  useEffect(() => {
    if (!active) return;
    // Geometry is sampled only when the synth has space for a new texture.
    const interval = window.setInterval(refreshAtmosphere, 800);
    return () => {
      window.clearInterval(interval);
      synth.current?.stopAtmosphere();
    };
  }, [active, refreshAtmosphere, options.sessionKey]);

  const scenePaused =
    !state.started || state.paused || state.gameOver || options.ambience === false;
  useEffect(() => {
    if (scenePaused) synth.current?.stopScene();
  }, [scenePaused]);

  const calendar = active ? getCalendar(state) : undefined;
  const hasFire =
    active && nearbyFire(state, options.listenerRef?.current ?? options.listener).fire > 0.03;
  useEffect(() => {
    if (!active) return;
    synth.current?.stopAtmosphere();
    refreshAtmosphere();
  }, [
    active,
    refreshAtmosphere,
    options.sessionKey,
    options.levels,
    options.listener?.x,
    options.listener?.y,
    state.home.x,
    state.home.y,
    calendar?.isNight,
    calendar?.season,
    state.disasters.storm,
    state.disasters.blizzard,
    state.disasters.drought,
    hasFire,
  ]);

  return { unlockFromGesture };
}
