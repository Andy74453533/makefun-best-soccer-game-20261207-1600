// Sound, synthesised with Web Audio — no audio files. A kick is a low thump, the whistle
// is two tones, a goal is a rising crowd swell, and a click is a short blip. Everything is
// guarded: with no gesture yet, or no audio device, the game stays silent instead of
// throwing.

export function createAudio() {
  let context = null;
  let muted = false;
  let cheerNodes = [];

  function ensure() {
    if (context) return context;
    try {
      const AudioContext = window.AudioContext || window.webkitAudioContext;
      if (!AudioContext) return null;
      context = new AudioContext();
    } catch {
      return null;
    }
    return context;
  }

  function tone(freq, dur, type, gainValue, when = 0) {
    const ctx = ensure();
    if (!ctx || muted) return;
    try {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = type;
      osc.frequency.value = freq;
      gain.gain.setValueAtTime(gainValue, ctx.currentTime + when);
      gain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + when + dur);
      osc.connect(gain).connect(ctx.destination);
      osc.start(ctx.currentTime + when);
      osc.stop(ctx.currentTime + when + dur + 0.02);
    } catch {
      // Audio is decoration: never let it break the game.
    }
  }

  function noise(dur, gainValue, filterFreq) {
    const ctx = ensure();
    if (!ctx || muted) return null;
    try {
      const length = Math.floor(ctx.sampleRate * dur);
      const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < length; i += 1) data[i] = Math.random() * 2 - 1;
      const source = ctx.createBufferSource();
      source.buffer = buffer;
      const filter = ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.value = filterFreq;
      const gain = ctx.createGain();
      gain.gain.setValueAtTime(gainValue, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + dur);
      source.connect(filter).connect(gain).connect(ctx.destination);
      source.start();
      return { source, gain };
    } catch {
      return null;
    }
  }

  return {
    /** Call on the first user gesture so the context is allowed to start. */
    unlock() {
      const ctx = ensure();
      if (ctx && ctx.state === 'suspended') {
        ctx.resume().catch(() => {});
      }
    },
    toggleMute() {
      muted = !muted;
      if (muted) {
        for (const node of cheerNodes) {
          try {
            node.source.stop();
          } catch {
            // Already stopped.
          }
        }
        cheerNodes = [];
      }
      return muted;
    },
    isMuted() {
      return muted;
    },
    kick(power) {
      tone(120 + power * 0.08, 0.09, 'sine', 0.5);
      noise(0.06, 0.25, 900);
    },
    click() {
      tone(660, 0.06, 'triangle', 0.18);
    },
    whistle(long) {
      tone(2350, long ? 0.55 : 0.22, 'square', 0.12);
      tone(2350, long ? 0.55 : 0.22, 'square', 0.12, long ? 0.65 : 0.3);
      if (long) tone(2350, 0.7, 'square', 0.12, 1.3);
    },
    goalCheer() {
      const ctx = ensure();
      if (!ctx || muted) return;
      const node = noise(2.4, 0.5, 1100);
      if (node) cheerNodes.push(node);
      tone(523, 0.5, 'triangle', 0.12, 0.05);
      tone(659, 0.5, 'triangle', 0.12, 0.12);
      tone(784, 0.7, 'triangle', 0.14, 0.2);
    },
  };
}
