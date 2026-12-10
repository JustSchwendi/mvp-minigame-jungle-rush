import { createMusicLoop, renderJungleMusic } from './music.js';

const FILES = {
  menu: 'JUNGLE_RUSH_start_screen_theme.mp3',
  hit: 'ElevenLabs_button_success_Flashing_light.mp3',
  miss: 'button-fail.mp3',
  retro: 'ElevenLabs_Retro_8-bit_game_start_jingle,_upbeat_and_nostalgic.mp3',
  victory: 'ElevenLabs_Arcade_victory_fanfare.mp3',
  record: 'mission_success.mp3',
  mega: 'mission_success.mp3',
};
const CUES = {
  hit: { gain: .58, offset: .09 },
  miss: { gain: .73, offset: 0 },
  retro: { gain: .68, offset: 0 },
  victory: { gain: .62, offset: .16 },
  record: { gain: .92, offset: 0, delay: 1.27 },
  mega: { gain: .88, offset: 0 },
};

export function createAudio(settings) {
  let context;
  let master;
  let menu;
  let round;
  let scene = 'silent';
  const pending = new Map();
  const buffers = new Map();
  const activeCues = new Map();
  const activeTones = new Set();
  const audible = () => settings.sound && settings.volume > 0;

  function load(name) {
    if (!pending.has(name)) {
      const request = fetch(new URL(`../sounds/${FILES[name]}`, import.meta.url)).then(async response => {
        if (!response.ok) return null;
        const buffer = await context.decodeAudioData(await response.arrayBuffer());
        buffers.set(name, buffer);
        return buffer;
      }).catch(() => null);
      pending.set(name, request);
    }
    return pending.get(name);
  }

  function switchMusic(restartRound = false) {
    menu?.setPlaying(scene === 'menu');
    round?.setPlaying(scene === 'round', restartRound);
  }

  function unlock() {
    if (!audible()) return;
    try {
      const Audio = globalThis.AudioContext || globalThis.webkitAudioContext;
      if (!Audio) return;
      if (!context) {
        context = new Audio();
        master = context.createGain();
        master.gain.value = settings.volume;
        const limiter = context.createDynamicsCompressor();
        limiter.threshold.value = -18;
        master.connect(limiter).connect(context.destination);
        round = createMusicLoop(context, master, settings, renderJungleMusic);
        menu = createMusicLoop(context, master, settings, () => load('menu'));
        switchMusic();
        Object.keys(CUES).forEach(load);
      }
      if (context.state !== 'running') void context.resume().catch(() => {});
    } catch { /* Audio availability never delays a round. */ }
  }

  function stopCue(name) {
    const cue = activeCues.get(name);
    if (!cue) return;
    activeCues.delete(name);
    const now = context.currentTime;
    cue.gain.gain.setTargetAtTime(0, now, .012);
    try { cue.source.stop(now + .05); } catch { /* Already ended. */ }
  }

  function stopEffects() {
    for (const name of activeCues.keys()) stopCue(name);
    for (const oscillator of activeTones) {
      try { oscillator.stop(); } catch { /* Already ended. */ }
    }
    activeTones.clear();
  }

  function sync() {
    if (master) master.gain.setTargetAtTime(settings.sound ? settings.volume : 0, context.currentTime, .014);
    menu?.sync();
    round?.sync();
    if (!audible()) stopEffects();
  }

  function playCues(names, gains = {}) {
    if (!audible() || !master) return;
    // Both record cues share this timestamp. Offsets trim silence from the supplied takes.
    const at = context.currentTime + .008;
    for (const name of names) {
      const buffer = buffers.get(name);
      if (!buffer) continue;
      stopCue(name);
      try {
        const source = context.createBufferSource();
        const gain = context.createGain();
        const cue = { source, gain };
        source.buffer = buffer;
        const spec = CUES[name];
        gain.gain.value = gains[name] ?? spec.gain;
        source.connect(gain).connect(master);
        source.onended = () => {
          source.disconnect();
          gain.disconnect();
          if (activeCues.get(name) === cue) activeCues.delete(name);
        };
        source.start(at + (spec.delay ?? 0), spec.offset);
        activeCues.set(name, cue);
      } catch { /* One missing sound does not interrupt the next cue. */ }
    }
  }

  function tone(frequency, delay, length, volume, waveform = 'sine') {
    if (!audible() || !master || activeTones.size >= 16) return;
    try {
      const start = context.currentTime + delay;
      const oscillator = context.createOscillator();
      const envelope = context.createGain();
      oscillator.type = waveform;
      oscillator.frequency.value = frequency;
      envelope.gain.setValueAtTime(.0001, start);
      envelope.gain.exponentialRampToValueAtTime(volume, start + .009);
      envelope.gain.exponentialRampToValueAtTime(.0001, start + length);
      oscillator.connect(envelope).connect(master);
      oscillator.onended = () => {
        activeTones.delete(oscillator);
        oscillator.disconnect();
        envelope.disconnect();
      };
      oscillator.start(start);
      oscillator.stop(start + length + .025);
      activeTones.add(oscillator);
    } catch { /* Keep playing when the device interrupts the audio context. */ }
  }

  return {
    unlock,
    sync,
    stopEffects,
    setScene(next, restartRound = false) {
      if (scene === next && !restartRound) return;
      scene = next;
      switchMusic(restartRound);
    },
    tap() { tone(493.88, 0, .1, .07, 'triangle'); },
    wrong() {
      playCues(['miss']);
      if (!buffers.has('miss')) tone(196, 0, .34, .18, 'triangle');
    },
    correct(milestone, mega) {
      playCues(mega ? ['hit', 'mega'] : milestone ? ['hit', 'retro'] : ['hit']);
      if (!buffers.has('hit')) tone(523.25, 0, .22, .1);
    },
    finish(record) {
      if (record) playCues(['retro', 'victory', 'record'], { retro: .17 });
      else playCues(['retro']);
    },
  };
}
