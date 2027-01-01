const LEVEL = 0.55;

export function createSound({ onStateChange } = {}) {
  let ctx = null;
  let master = null;
  let room = null;
  let noise = null;
  let enabled = false;
  let closed = false;

  function emitState() {
    if (closed || !onStateChange || document.hidden) return;
    if (!enabled) return onStateChange('off');
    if (!ctx) return onStateChange('error');
    if (ctx.state === 'running') return onStateChange('on');
    if (ctx.state === 'suspended') return onStateChange('blocked');
    onStateChange('error');
  }

  function onCtxState() {
    emitState();
  }

  function build() {
    const Audio = window.AudioContext || window.webkitAudioContext;
    if (!Audio) return false;
    try {
      ctx = new Audio();
    } catch {
      return false;
    }
    ctx.addEventListener('statechange', onCtxState);
    master = ctx.createGain();
    master.gain.value = 0;
    const limiter = ctx.createDynamicsCompressor();
    limiter.threshold.value = -14;
    master.connect(limiter).connect(ctx.destination);

    const length = ctx.sampleRate * 4;
    noise = ctx.createBuffer(1, length, ctx.sampleRate);
    const data = noise.getChannelData(0);
    for (let i = 0; i < length; i++) data[i] = Math.random() * 2 - 1;

    room = ctx.createGain();
    room.gain.value = 0.5;
    room.connect(master);
    bed('lowpass', 210, 0.34, 0.07, 60);
    bed('bandpass', 2600, 0.018, 0.11, 700);
    for (const [frequency, level] of [[50, 0.05], [100, 0.022]]) {
      const hum = ctx.createOscillator();
      const gain = ctx.createGain();
      hum.frequency.value = frequency;
      gain.gain.value = level;
      hum.connect(gain).connect(room);
      hum.start();
    }
    return true;
  }

  function bed(type, frequency, level, rate, depth) {
    const source = ctx.createBufferSource();
    const filter = ctx.createBiquadFilter();
    const gain = ctx.createGain();
    const drift = ctx.createOscillator();
    const amount = ctx.createGain();
    source.buffer = noise;
    source.loop = true;
    filter.type = type;
    filter.frequency.value = frequency;
    gain.gain.value = level;
    drift.frequency.value = rate;
    amount.gain.value = depth;
    drift.connect(amount).connect(filter.frequency);
    source.connect(filter).connect(gain).connect(room);
    source.start();
    drift.start();
  }

  function envelope(level, attack, length, at = 0) {
    const t = ctx.currentTime + at;
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, t);
    gain.gain.exponentialRampToValueAtTime(level, t + attack);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + length);
    gain.connect(master);
    return gain;
  }

  function sweep({ type = 'bandpass', from, to, q = 0.9, level, attack, length, at = 0 }) {
    const t = ctx.currentTime + at;
    const source = ctx.createBufferSource();
    const filter = ctx.createBiquadFilter();
    source.buffer = noise;
    filter.type = type;
    filter.Q.value = q;
    filter.frequency.setValueAtTime(from, t);
    filter.frequency.exponentialRampToValueAtTime(to, t + length);
    source.connect(filter).connect(envelope(level, attack, length, at));
    source.start(t, Math.random() * 3, length + 0.05);
  }

  function tone({ type = 'sine', from, to = from, level, attack = 0.005, length, at = 0 }) {
    const t = ctx.currentTime + at;
    const osc = ctx.createOscillator();
    osc.type = type;
    osc.frequency.setValueAtTime(from, t);
    osc.frequency.exponentialRampToValueAtTime(to, t + length);
    osc.connect(envelope(level, attack, length, at));
    osc.start(t);
    osc.stop(t + length + 0.05);
  }

  const cues = {
    lift() {
      sweep({ from: 180, to: 1500, level: 0.4, attack: 0.35, length: 0.9 });
      tone({ from: 55, to: 110, level: 0.35, attack: 0.25, length: 0.9 });
      [880, 1318, 1760].forEach((f, i) => tone({ from: f, level: 0.045, attack: 0.02, length: 1.1, at: 0.3 + i * 0.08 }));
    },
    turn() {
      sweep({ from: 900, to: 4200, level: 0.32, attack: 0.1, length: 0.28 });
      sweep({ from: 3200, to: 700, level: 0.24, attack: 0.02, length: 0.2, at: 0.2 });
    },
    close() {
      sweep({ from: 1800, to: 300, level: 0.32, attack: 0.08, length: 0.32 });
      tone({ from: 130, to: 48, level: 0.6, length: 0.3, at: 0.24 });
    },
    rift() {
      tone({ type: 'sawtooth', from: 55, to: 57, level: 0.07, attack: 0.5, length: 2.2 });
      [220, 330, 441].forEach((f, i) => tone({ from: f, to: f * 1.01, level: 0.08, attack: 0.4, length: 2.2, at: i * 0.12 }));
    },
    lamp() {
      sweep({ type: 'highpass', from: 2400, to: 3800, level: 0.42, attack: 0.002, length: 0.035 });
      tone({ type: 'square', from: 420, to: 180, level: 0.08, attack: 0.002, length: 0.04 });
    },
    monitor() {
      [620, 930].forEach((f, i) => tone({ type: 'square', from: f, level: 0.05, length: 0.09, at: i * 0.08 }));
    },
    mug() {
      [1870, 2960, 4310].forEach((f, i) => tone({ from: f, level: 0.13 / (i + 1), attack: 0.002, length: 0.5 - i * 0.12 }));
    },
    enter() {
      sweep({ from: 200, to: 5200, level: 0.5, attack: 0.5, length: 1.1 });
      tone({ from: 90, to: 32, level: 0.8, attack: 0.01, length: 1, at: 0.12 });
    },
  };

  const onVisibility = () => {
    if (!ctx || closed) return;
    if (document.hidden) ctx.suspend();
    else if (enabled) void ctx.resume().then(emitState, emitState);
  };
  document.addEventListener('visibilitychange', onVisibility);

  return {
    setEnabled(next) {
      if (closed) return;
      enabled = next;
      if (next && !ctx && !build()) {
        emitState();
        return;
      }
      if (!ctx) {
        emitState();
        return;
      }
      master.gain.setTargetAtTime(next ? LEVEL : 0, ctx.currentTime, 0.12);
      if (next) {
        if (ctx.state === 'running') {
          emitState();
        } else {
          // Report blocked honestly until the browser actually allows playback.
          emitState();
          void ctx.resume().then(emitState, emitState);
        }
      } else {
        emitState();
      }
    },
    play(name) {
      if (closed || !enabled || !ctx || ctx.state !== 'running') return;
      cues[name]?.();
    },
    setReading(reading) {
      if (room && !closed) room.gain.setTargetAtTime(reading ? 0.26 : 0.5, ctx.currentTime, 0.8);
    },
    dispose() {
      if (closed) return;
      closed = true;
      document.removeEventListener('visibilitychange', onVisibility);
      if (!ctx) return;
      ctx.removeEventListener('statechange', onCtxState);
      master.gain.setTargetAtTime(0, ctx.currentTime, 0.03);
      room.gain.setTargetAtTime(0, ctx.currentTime, 0.03);
      const activeCtx = ctx;
      ctx = null;
      setTimeout(() => {
        if (activeCtx.state !== 'closed') void activeCtx.close().catch(() => {});
      }, 180);
    },
  };
}
