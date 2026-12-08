// A quiet eight-bar pentatonic loop, rendered once and played from an audio buffer.
const BEAT = 60 / 86;
const BAR = 4 * BEAT;
const CHORDS = [
  [48, 55, 64], [45, 52, 60], [50, 57, 64], [43, 55, 62],
  [48, 55, 64], [45, 52, 60], [50, 57, 67], [43, 55, 64],
];
const MELODY = [
  [[.5, 72], [1.5, 76], [2.5, 79]], [[1, 76], [2, 72], [2.75, 69]],
  [[.5, 74], [1.75, 76], [2.5, 81]], [[1, 79], [2.5, 74]],
  [[.5, 72], [1.5, 76], [2.5, 81]], [[.75, 79], [1.75, 76], [2.75, 72]],
  [[.5, 74], [1.5, 76], [2.75, 79]], [[.75, 76], [1.75, 74], [2.75, 67]],
];

function note(ctx, { midi, at, length, volume, attack = .012, pan = 0, waveform = 'sine' }) {
  const oscillator = ctx.createOscillator();
  const envelope = ctx.createGain();
  oscillator.type = waveform;
  oscillator.frequency.value = 440 * 2 ** ((midi - 69) / 12);
  envelope.gain.setValueAtTime(.0001, at);
  envelope.gain.exponentialRampToValueAtTime(volume, at + attack);
  envelope.gain.exponentialRampToValueAtTime(.0001, at + length);
  oscillator.connect(envelope);
  if (typeof ctx.createStereoPanner === 'function') {
    const speaker = ctx.createStereoPanner();
    speaker.pan.value = pan;
    envelope.connect(speaker).connect(ctx.destination);
  } else envelope.connect(ctx.destination);
  oscillator.start(at);
  oscillator.stop(at + length);
}

export async function renderJungleMusic() {
  const Offline = globalThis.OfflineAudioContext || globalThis.webkitOfflineAudioContext;
  if (!Offline) return null;
  const ctx = new Offline(2, Math.ceil(BAR * CHORDS.length * 22_050), 22_050);
  for (const [bar, chord] of CHORDS.entries()) {
    const at = bar * BAR;
    chord.forEach((midi, index) => {
      note(ctx, { midi, at: at + .03 * index, length: BAR - .16, volume: .061, attack: .41, pan: (index - 1) * .32 });
    });
    for (const beat of [0, 2.5]) {
      note(ctx, { midi: chord[0], at: at + beat * BEAT, length: .62, volume: beat ? .092 : .126, waveform: 'triangle' });
    }
    for (const [beat, midi] of MELODY[bar]) {
      const on = at + beat * BEAT;
      note(ctx, { midi, at: on, length: .69, volume: .135, pan: -.26 });
      note(ctx, { midi: midi + 12, at: on + .008, length: .24, volume: .038, pan: -.12 });
      note(ctx, { midi, at: on + .23, length: .48, volume: .033, pan: .35 });
    }
  }
  return ctx.startRendering();
}

export function createMusicLoop(context, master, settings, load, volumeScale = 1) {
  const level = context.createGain();
  level.gain.value = settings.musicVolume;
  level.connect(master);
  let playing = false;
  let track;
  let loop;
  let loading;
  let offset = 0;

  function stop() {
    if (!track) return;
    const now = context.currentTime;
    const { source, fade, started } = track;
    offset = (offset + Math.max(0, now - started)) % loop.duration;
    fade.gain.cancelScheduledValues(now);
    fade.gain.setTargetAtTime(0, now, .025);
    source.stop(now + .12);
    track = undefined;
  }

  function mix() {
    level.gain.setTargetAtTime(settings.musicVolume * volumeScale, context.currentTime, .13);
  }

  function sync() {
    mix();
    if (!playing || !settings.sound || !settings.music || settings.volume <= 0 || settings.musicVolume <= 0) {
      stop();
      return;
    }
    if (track) return;
    if (!loop) {
      loading ??= load().then(buffer => {
        if (buffer) {
          loop = buffer;
          sync();
        }
      }).catch(() => { /* Keep game effects available on audio-limited devices. */ });
      return;
    }
    try {
      const source = context.createBufferSource();
      const fade = context.createGain();
      const started = context.currentTime;
      source.buffer = loop;
      source.loop = true;
      source.connect(fade).connect(level);
      fade.gain.setValueAtTime(0, started);
      fade.gain.linearRampToValueAtTime(1, started + .24);
      source.onended = () => {
        source.disconnect();
        fade.disconnect();
      };
      source.start(started, offset);
      track = { source, fade, started };
    } catch { /* Playback is independent of the round. */ }
  }

  return {
    sync,
    setPlaying(active, restart = false) {
      if (restart) {
        stop();
        offset = 0;
      }
      playing = active;
      sync();
    },
  };
}
