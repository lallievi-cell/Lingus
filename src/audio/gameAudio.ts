import type { GameState } from '../game/types';
import { institutionIds } from '../game/commandAcknowledgement';
import { CONTEXTUAL_WORDS, contextualDiscoveryKey } from '../game/contextualDiscovery';
import type { AudioLevels } from './audioPreferences';
import type { SoundscapeFrame, WorldAudioCue } from './worldAudio';

export type GameAudioCue = 'command' | 'spark' | 'birth' | 'loss' | 'disaster';
type SessionKey = string | number;
type AudioObservation = {
  time: number;
  commands: number;
  institutions: Set<string>;
  births: number;
  sparks: Set<string>;
  contextualDiscoveries: Map<string, number>;
  events: Set<string>;
  weather: Set<string>;
  infections: Set<string>;
  session: SessionKey;
};

/** Ephemeral event observation; no audio IDs, timers or randomness enter the save. */
export class GameAudioEvents {
  private previous?: AudioObservation;

  observe(state: GameState, audible: boolean, session: SessionKey = 0): GameAudioCue[] {
    if (!audible || !state.started) {
      this.previous = undefined;
      return [];
    }
    const current: AudioObservation = {
      time: state.time,
      commands: state.stats.commands,
      institutions: institutionIds(state),
      births: state.stats.births,
      sparks: new Set(state.sparks.filter((spark) => !spark.deferred).map((spark) => spark.id)),
      contextualDiscoveries: new Map(
        CONTEXTUAL_WORDS.flatMap((id) => {
          const at = state.eventTimes[contextualDiscoveryKey(id)];
          return typeof at === 'number' ? [[id, at] as const] : [];
        }),
      ),
      events: new Set((state.tribeEvents ?? []).map((event) => event.id)),
      weather: new Set(
        (['storm', 'drought', 'blizzard', 'lightning'] as const).filter(
          (kind) => state.disasters[kind],
        ),
      ),
      infections: new Set(
        state.units
          .filter((unit) => unit.hp > 0 && (unit.plagueUntil ?? 0) > state.time)
          .map((unit) => unit.id),
      ),
      session,
    };
    const previous = this.previous;
    this.previous = current;
    if (
      !previous ||
      session !== previous.session ||
      state.time < previous.time ||
      state.time - previous.time > 8 ||
      state.stats.commands < previous.commands
    )
      return [];

    const cues = new Set<GameAudioCue>();
    if (
      state.stats.commands > previous.commands ||
      [...current.institutions].some((id) => !previous.institutions.has(id))
    )
      cues.add('command');
    // Urban cohorts also have real births, without individual tribe-event identities.
    if (state.stats.births > previous.births) cues.add('birth');
    if (state.sparks.some((spark) => !spark.deferred && !previous.sparks.has(spark.id)))
      cues.add('spark');
    if (
      [...current.contextualDiscoveries].some(
        ([id, at]) =>
          at >= previous.time && at <= state.time && previous.contextualDiscoveries.get(id) !== at,
      )
    )
      cues.add('spark');
    for (const event of state.tribeEvents ?? []) {
      if (previous.events.has(event.id) || event.time < previous.time || event.time > state.time)
        continue;
      if (event.kind === 'birth') cues.add('birth');
      if (event.kind === 'death' && (event.lostWordIds?.length ?? 0) > 0) cues.add('loss');
    }
    if (
      [...current.weather].some((kind) => !previous.weather.has(kind)) ||
      [...current.infections].some((id) => !previous.infections.has(id))
    )
      cues.add('disaster');
    // One grave cue suffices if a disaster and the loss of a last custodian coincide.
    if (cues.has('loss')) cues.delete('disaster');
    return (['loss', 'disaster', 'birth', 'spark', 'command'] as const)
      .filter((cue) => cues.has(cue))
      .slice(0, 3);
  }
}

type Tone = {
  frequency: number;
  endFrequency?: number;
  offset: number;
  duration: number;
  volume: number;
  type?: OscillatorType;
  pan?: number;
};
type VoiceChannel = 'effects' | 'world' | 'ambience' | 'music';
type Voice = {
  oscillator: OscillatorNode | AudioBufferSourceNode;
  gain: GainNode;
  filter?: BiquadFilterNode;
  panner?: StereoPannerNode;
  channel: VoiceChannel;
};
type NoiseShape = {
  offset?: number;
  pan?: number;
  attack?: number;
  curve?: readonly number[];
};
export const GAME_AUDIO_VOICE_LIMIT = 12;
const SOUNDSCAPE_PERIOD = 4.45;
const MUSIC_PERIOD = 18;

const airCutoff = {
  coast: 830,
  sea: 800,
  plain: 670,
  forest: 1040,
  mountain: 1280,
  river: 740,
  wetland: 530,
  dryland: 890,
};
const windSwell = [0.72, 1, 0.86, 0.65, 0.78];
const waveSwell = [0.34, 0.88, 1, 0.69, 0.37];
const currentSwell = [0.84, 1, 0.91, 0.98, 0.82];
const emberSwell = [0.8, 0.96, 0.64, 0.92, 0.73];

const patterns: Record<GameAudioCue, Tone[]> = {
  command: [
    {
      frequency: 510,
      endFrequency: 170,
      offset: 0,
      duration: 0.1,
      volume: 0.035,
      type: 'triangle',
    },
    { frequency: 1620, endFrequency: 1190, offset: 0, duration: 0.055, volume: 0.011 },
  ],
  spark: [880, 1174.66, 1567.98].map((frequency, index) => ({
    frequency,
    offset: index * 0.065,
    duration: 0.28,
    volume: 0.026,
  })),
  birth: [523.25, 659.25, 783.99].map((frequency, index) => ({
    frequency,
    offset: index * 0.09,
    duration: 0.4,
    volume: 0.028,
  })),
  loss: [
    { frequency: 112, endFrequency: 48, offset: 0, duration: 0.65, volume: 0.06 },
    {
      frequency: 55,
      endFrequency: 42,
      offset: 0.03,
      duration: 0.45,
      volume: 0.022,
      type: 'triangle',
    },
  ],
  disaster: [
    { frequency: 88, endFrequency: 38, offset: 0, duration: 0.5, volume: 0.055 },
    {
      frequency: 132,
      endFrequency: 62,
      offset: 0.08,
      duration: 0.35,
      volume: 0.018,
      type: 'triangle',
    },
  ],
};

/** A single, gesture-unlocked context serves ambience and all event sounds. */
export class GameAudioSynth {
  private context?: AudioContext;
  private master?: GainNode;
  private voices = new Set<Voice>();
  private lastCue = new Map<GameAudioCue, number>();
  private lastWorldCue = new Map<WorldAudioCue['kind'], number>();
  private lastMusic = -Infinity;
  private lastSoundscape = -Infinity;
  private levels: AudioLevels = { master: 1, ambience: 1, effects: 1, music: 1 };
  private noiseBuffer?: AudioBuffer;
  private noiseOffset = 0;
  private soundscapeCycle = 0;
  private enabled = false;
  private visible = true;
  private disposed = false;

  constructor(private createContext: () => AudioContext = () => new AudioContext()) {}

  /** Call only from a user gesture. Effects never create or resume an AudioContext. */
  unlockFromGesture(onRunning?: () => void): boolean {
    if (this.disposed) return false;
    try {
      if (!this.context || this.context.state === 'closed') {
        this.silence();
        this.master?.disconnect();
        this.lastCue.clear();
        this.lastWorldCue.clear();
        this.lastMusic = -Infinity;
        this.noiseBuffer = undefined;
        this.context = this.createContext();
        this.master = this.context.createGain();
        this.master.gain.value = this.enabled && this.visible ? this.levels.master : 0;
        this.master.connect(this.context.destination);
      }
      const context = this.context;
      if (context.state !== 'running')
        void context.resume().then(
          () => {
            if (!this.disposed && this.context === context && context.state === 'running')
              onRunning?.();
          },
          () => {
            // Browser denial leaves audio quiet; there is no queued event retry.
          },
        );
      return true;
    } catch {
      return false;
    }
  }

  setAudible(enabled: boolean, visible = true) {
    if (this.enabled === enabled && this.visible === visible) return;
    this.enabled = enabled;
    this.visible = visible;
    this.updateMaster();
    if (!enabled || !visible) this.silence();
  }

  private updateMaster() {
    if (this.master && this.context) {
      this.master.gain.cancelScheduledValues(this.context.currentTime);
      this.master.gain.setValueAtTime(
        this.enabled && this.visible ? this.levels.master : 0,
        this.context.currentTime,
      );
    }
  }

  setLevels(value: Partial<AudioLevels>) {
    const next = { ...this.levels };
    for (const key of ['master', 'ambience', 'effects', 'music'] as const) {
      if (typeof value[key] === 'number' && Number.isFinite(value[key]))
        next[key] = Math.max(0, Math.min(1, value[key]));
    }
    if ((Object.keys(next) as (keyof AudioLevels)[]).every((key) => next[key] === this.levels[key]))
      return;
    // Replacing a mix never leaves a long ambient or musical voice at its old level.
    this.silence();
    this.levels = next;
    this.lastMusic = -Infinity;
    this.updateMaster();
  }

  playCue(cue: GameAudioCue): boolean {
    const context = this.context;
    if (!this.canPlay() || !context || this.levels.effects === 0) return false;
    const cooldown = cue === 'command' ? 0.08 : cue === 'loss' || cue === 'disaster' ? 0.65 : 0.35;
    if (context.currentTime - (this.lastCue.get(cue) ?? -Infinity) < cooldown) return false;
    const notes = patterns[cue];
    if (this.voices.size + notes.length > GAME_AUDIO_VOICE_LIMIT) {
      if (cue === 'loss' || cue === 'disaster') this.silence();
      else return false;
    }
    this.lastCue.set(cue, context.currentTime);
    for (const note of notes) this.tone(note);
    return true;
  }

  playAmbience(night: boolean): boolean {
    if (!this.canPlay() || this.levels.ambience === 0 || this.voices.size >= GAME_AUDIO_VOICE_LIMIT)
      return false;
    this.tone(
      {
        frequency: night ? 660 : 1450,
        endFrequency: night ? 440 : 2350,
        offset: 0,
        duration: 0.4,
        volume: 0.012,
      },
      'ambience',
    );
    return true;
  }

  /** Material envelopes are short, coalesced and quieter than discoveries or danger. */
  playWorldCue(cue: WorldAudioCue): boolean {
    const context = this.context;
    if (!context || !this.canPlay() || this.levels.effects === 0 || cue.volume <= 0) return false;
    const interval = cue.kind === 'step' ? 0.7 : cue.kind === 'animal' ? 2.5 : 0.26;
    if (
      context.currentTime - (this.lastWorldCue.get(cue.kind) ?? -Infinity) < interval ||
      this.voices.size + 3 > GAME_AUDIO_VOICE_LIMIT
    )
      return false;
    this.lastWorldCue.set(cue.kind, context.currentTime);
    const volume = Math.min(1, Math.max(0, cue.volume));
    const { pan } = cue;
    if (cue.kind === 'wood') {
      this.noise(0.105, 0.032 * volume, 670, 'bandpass', 'world', { pan });
      this.noise(0.09, 0.016 * volume, 2600, 'bandpass', 'world', { offset: 0.028, pan });
      this.tone(
        {
          frequency: 186,
          endFrequency: 95,
          offset: 0,
          duration: 0.1,
          volume: 0.019 * volume,
          type: 'triangle',
          pan,
        },
        'world',
      );
    } else if (cue.kind === 'stone') {
      this.noise(0.055, 0.038 * volume, 2300, 'highpass', 'world', { pan, attack: 0.002 });
      this.noise(0.09, 0.013 * volume, 3200, 'bandpass', 'world', { offset: 0.042, pan });
      this.tone(
        {
          frequency: 1780,
          endFrequency: 1490,
          offset: 0,
          duration: 0.075,
          volume: 0.013 * volume,
          pan,
        },
        'world',
      );
    } else if (cue.kind === 'fishing') {
      this.noise(0.28, 0.034 * volume, 1150, 'bandpass', 'world', { pan, attack: 0.023 });
      this.noise(0.16, 0.014 * volume, 2200, 'bandpass', 'world', { offset: 0.1, pan });
    } else if (cue.kind === 'delivery') {
      this.noise(0.17, 0.021 * volume, 630, 'lowpass', 'world', { pan });
      this.tone(
        {
          frequency: 124,
          endFrequency: 69,
          offset: 0.02,
          duration: 0.13,
          volume: 0.02 * volume,
          pan,
        },
        'world',
      );
    } else if (cue.kind === 'step') {
      this.noise(0.095, 0.016 * volume, 480, 'lowpass', 'world', { pan });
    } else if (cue.kind === 'meal') {
      this.noise(0.11, 0.01 * volume, 980, 'bandpass', 'world', { pan });
    } else {
      this.tone(
        {
          frequency: 185,
          endFrequency: 125,
          offset: 0,
          duration: 0.3,
          volume: 0.014 * volume,
          type: 'triangle',
          pan,
        },
        'world',
      );
      this.noise(0.22, 0.009 * volume, 650, 'bandpass', 'world', { pan });
    }
    return true;
  }

  /** Long textures overlap at the boundary; short calls leave space for work and language. */
  playSoundscape(frame: SoundscapeFrame): boolean {
    const context = this.context;
    if (
      !context ||
      !this.canPlay() ||
      this.levels.ambience === 0 ||
      context.currentTime - this.lastSoundscape < SOUNDSCAPE_PERIOD ||
      this.voices.size > GAME_AUDIO_VOICE_LIMIT - 2
    )
      return false;
    this.lastSoundscape = context.currentTime;
    const variation = this.soundscapeCycle++ % 4;
    const rough = frame.weather === 'storm' || frame.weather === 'blizzard';
    const cutoff = frame.terrain ? airCutoff[frame.terrain] : 690;
    this.noise(
      5.6,
      rough ? 0.042 : frame.night ? 0.017 : 0.025,
      frame.weather === 'blizzard'
        ? 920 + variation * 110
        : rough
          ? 1450 + variation * 110
          : cutoff * (frame.night ? 0.64 : 1),
      'lowpass',
      'ambience',
      { attack: 1.05, curve: windSwell, pan: [0.08, -0.16, -0.04, 0.13][variation] },
    );
    if (frame.water) {
      const shore = frame.water.kind === 'shore';
      this.noise(
        5.5,
        frame.water.level * (shore ? 0.064 : 0.05),
        shore ? 610 + variation * 60 : 1070,
        shore ? 'lowpass' : 'bandpass',
        'ambience',
        {
          attack: shore ? 1.3 : 0.95,
          curve: shore ? waveSwell : currentSwell,
          pan: frame.water.pan,
        },
      );
    }
    if (frame.fire > 0.03 && this.voices.size <= GAME_AUDIO_VOICE_LIMIT - 5) {
      const pan = frame.firePan;
      this.noise(5.3, 0.022 * frame.fire, 420, 'bandpass', 'ambience', {
        attack: 0.8,
        curve: emberSwell,
        pan,
      });
      this.noise(0.13, 0.024 * frame.fire, 1760, 'bandpass', 'ambience', {
        offset: 0.21 + variation * 0.29,
        attack: 0.003,
        pan,
      });
      this.noise(0.067, 0.021 * frame.fire, 2200 + variation * 270, 'highpass', 'ambience', {
        offset: 2.4 + variation * 0.36,
        attack: 0.003,
        pan,
      });
    } else if (!rough && !frame.night && frame.season !== 3) {
      const canopy = frame.terrain === 'forest' || frame.terrain === 'wetland';
      const pitch = (canopy ? 1930 : 1530) + variation * 105;
      const offset = 0.55 + variation * 0.78;
      const pan = [-0.5, 0.36, 0.17, -0.3][variation];
      if ((!canopy && variation === 3) || this.voices.size > GAME_AUDIO_VOICE_LIMIT - 5)
        return true;
      this.tone(
        {
          frequency: pitch,
          endFrequency: pitch * 1.44,
          offset,
          duration: 0.17,
          volume: 0.008,
          pan,
        },
        'ambience',
        0.025,
      );
      this.tone(
        {
          frequency: pitch * 1.32,
          endFrequency: pitch * 0.87,
          offset: offset + 0.19,
          duration: 0.15,
          volume: 0.005,
          pan,
        },
        'ambience',
        0.022,
      );
    } else if (
      !rough &&
      frame.night &&
      frame.season !== 3 &&
      variation % 2 === 0 &&
      this.voices.size <= GAME_AUDIO_VOICE_LIMIT - 5
    ) {
      const wet = frame.terrain === 'wetland' || frame.terrain === 'river';
      const frequency = wet ? 660 : 2910;
      for (const offset of [1.16, 1.33])
        this.tone(
          {
            frequency,
            endFrequency: frequency * 0.84,
            offset,
            duration: wet ? 0.17 : 0.065,
            volume: 0.006,
            pan: 0.4 - variation * 0.4,
          },
          'ambience',
          0.016,
        );
    }
    return true;
  }

  /** Sparse, gently swelling fifths leave space for the language and material sounds. */
  playMusic(frame: SoundscapeFrame): boolean {
    const context = this.context;
    if (
      !context ||
      !this.canPlay() ||
      this.levels.music === 0 ||
      context.currentTime - this.lastMusic < MUSIC_PERIOD ||
      this.voices.size + 3 > GAME_AUDIO_VOICE_LIMIT - 2
    )
      return false;
    this.lastMusic = context.currentTime;
    const root = [130.81, 146.83, 123.47, 110][frame.season % 4] * (frame.night ? 0.5 : 1);
    for (const [ratio, offset, volume] of [
      [1, 0, 0.013],
      [1.5, 0.45, 0.008],
      [frame.tense ? 1.125 : 2, 1.6, 0.005],
    ])
      this.tone({ frequency: root * ratio, offset, duration: 5.5, volume }, 'music', 1.2);
    return true;
  }

  /** Cancel all current and future notes; none can leak out after unmuting. */
  silence() {
    this.lastSoundscape = -Infinity;
    this.stopVoices();
  }

  /** Weather and time may change while a player command is still ringing. */
  stopAtmosphere() {
    this.lastSoundscape = -Infinity;
    this.lastMusic = -Infinity;
    this.stopVoices('ambience', 'music');
  }

  stopScene() {
    this.stopAtmosphere();
    this.stopVoices('world');
  }

  canPlayAtmosphere() {
    if (!this.canPlay()) return false;
    const now = this.context!.currentTime;
    return (
      (this.levels.ambience > 0 &&
        now - this.lastSoundscape >= SOUNDSCAPE_PERIOD &&
        this.voices.size <= GAME_AUDIO_VOICE_LIMIT - 2) ||
      (this.levels.music > 0 &&
        now - this.lastMusic >= MUSIC_PERIOD &&
        this.voices.size <= GAME_AUDIO_VOICE_LIMIT - 5)
    );
  }

  private stopVoices(...channels: VoiceChannel[]) {
    for (const voice of this.voices) {
      if (channels.length && !channels.includes(voice.channel)) continue;
      try {
        voice.oscillator.stop();
      } catch {
        /* An ended oscillator is already silent. */
      }
      this.release(voice);
    }
  }

  dispose() {
    this.disposed = true;
    this.silence();
    this.master?.disconnect();
    if (this.context && this.context.state !== 'closed') void this.context.close().catch(() => {});
    this.context = undefined;
    this.master = undefined;
    this.noiseBuffer = undefined;
  }

  private canPlay() {
    return (
      !this.disposed &&
      this.enabled &&
      this.visible &&
      this.levels.master > 0 &&
      this.context?.state === 'running'
    );
  }

  private release(voice: Voice) {
    if (!this.voices.delete(voice)) return;
    voice.oscillator.onended = null;
    voice.oscillator.disconnect();
    voice.gain.disconnect();
    voice.filter?.disconnect();
    voice.panner?.disconnect();
  }

  private connect(gain: GainNode, pan: number | undefined) {
    const context = this.context!;
    if (pan && typeof context.createStereoPanner === 'function') {
      const panner = context.createStereoPanner();
      panner.pan.value = Math.max(-1, Math.min(1, pan));
      gain.connect(panner);
      panner.connect(this.master!);
      return panner;
    }
    gain.connect(this.master!);
  }

  private tone(note: Tone, channel: VoiceChannel = 'effects', attack = 0.012) {
    const context = this.context!;
    const volume = note.volume * this.levels[channel === 'world' ? 'effects' : channel];
    if (volume <= 0 || this.voices.size >= GAME_AUDIO_VOICE_LIMIT) return;
    const oscillator = context.createOscillator(),
      gain = context.createGain();
    const start = context.currentTime + note.offset;
    oscillator.type = note.type ?? 'sine';
    oscillator.frequency.setValueAtTime(note.frequency, start);
    if (note.endFrequency)
      oscillator.frequency.exponentialRampToValueAtTime(
        note.endFrequency,
        start + note.duration * 0.65,
      );
    gain.gain.setValueAtTime(0, start);
    gain.gain.linearRampToValueAtTime(volume, start + Math.min(attack, note.duration * 0.25));
    gain.gain.exponentialRampToValueAtTime(0.0001, start + note.duration);
    oscillator.connect(gain);
    const voice = { oscillator, gain, channel, panner: this.connect(gain, note.pan) };
    this.voices.add(voice);
    oscillator.onended = () => this.release(voice);
    oscillator.start(start);
    oscillator.stop(start + note.duration + 0.01);
  }

  private noise(
    duration: number,
    volume: number,
    frequency: number,
    type: BiquadFilterType,
    channel: VoiceChannel,
    { offset = 0, attack = 0.006, pan, curve }: NoiseShape = {},
  ) {
    const context = this.context!;
    const level = this.levels[channel === 'world' ? 'effects' : channel];
    if (volume <= 0 || level === 0 || this.voices.size >= GAME_AUDIO_VOICE_LIMIT) return;
    if (
      typeof context.createBufferSource !== 'function' ||
      typeof context.createBuffer !== 'function' ||
      typeof context.createBiquadFilter !== 'function'
    ) {
      // Older/limited contexts can still offer a quiet tonal material cue.
      this.tone(
        { frequency, offset, duration: Math.min(duration, 0.2), volume: volume * 0.3, pan },
        channel,
      );
      return;
    }
    if (!this.noiseBuffer) {
      this.noiseBuffer = context.createBuffer(
        1,
        Math.ceil(context.sampleRate * 2),
        context.sampleRate,
      );
      const samples = this.noiseBuffer.getChannelData(0);
      let seed = 0x31647a81;
      for (let i = 0; i < samples.length; i++) {
        seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
        samples[i] = (seed / 4294967296) * 2 - 1;
      }
    }
    const source = context.createBufferSource(),
      filter = context.createBiquadFilter(),
      gain = context.createGain();
    source.buffer = this.noiseBuffer;
    source.loop = true;
    filter.type = type;
    filter.frequency.value = frequency;
    filter.Q.value = 0.6;
    const start = context.currentTime + offset;
    const peak = Math.min(attack, duration * 0.25);
    gain.gain.setValueAtTime(0, start);
    gain.gain.linearRampToValueAtTime(volume * level * (curve?.[0] ?? 1), start + peak);
    if (curve) {
      const body = duration - peak - 1;
      for (let i = 1; i < curve.length; i++)
        gain.gain.linearRampToValueAtTime(
          volume * level * curve[i],
          start + peak + (body * i) / (curve.length - 1),
        );
      gain.gain.linearRampToValueAtTime(0, start + duration);
    } else
      gain.gain.exponentialRampToValueAtTime(Math.min(0.0001, volume * level), start + duration);
    source.connect(filter);
    filter.connect(gain);
    const voice = { oscillator: source, filter, gain, channel, panner: this.connect(gain, pan) };
    this.voices.add(voice);
    source.onended = () => this.release(voice);
    source.start(start, (++this.noiseOffset * 0.137) % 1.7);
    source.stop(start + duration + 0.01);
  }
}
