// Synthesized WebAudio: short blips and thuds for UI/combat, plus a quiet
// two-chord lute-ish pad loop. No audio files, everything is oscillators + noise.
export function createAudio() {
  let ctx = null;
  let master = null;
  let muted = false;
  let musicTimer = 0;
  let chordStep = 0;

  function ensure() {
    if (ctx) {
      if (ctx.state === 'suspended') ctx.resume().catch(() => {});
      return true;
    }
    try {
      ctx = new (window.AudioContext || window.webkitAudioContext)();
      master = ctx.createGain();
      master.gain.value = 0.5;
      master.connect(ctx.destination);
      return true;
    } catch {
      return false;
    }
  }

  function tone(freq, dur, type = 'sine', gain = 0.18, slideTo = null, delay = 0) {
    if (muted || !ensure()) return;
    try { toneInner(freq, dur, type, gain, slideTo, delay); } catch { /* audio must never break the game */ }
  }

  function toneInner(freq, dur, type, gain, slideTo, delay) {
    const t0 = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const env = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t0);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(Math.max(30, slideTo), t0 + dur);
    env.gain.setValueAtTime(gain, t0);
    env.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
    osc.connect(env).connect(master);
    osc.start(t0);
    osc.stop(t0 + dur + 0.02);
  }

  function noise(dur, gain = 0.2, filterFreq = 1200, delay = 0) {
    if (muted || !ensure()) return;
    try { noiseInner(dur, gain, filterFreq, delay); } catch { /* audio must never break the game */ }
  }

  function noiseInner(dur, gain, filterFreq, delay) {
    const t0 = ctx.currentTime + delay;
    const length = Math.max(1, Math.floor(ctx.sampleRate * dur));
    const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i += 1) data[i] = (Math.random() * 2 - 1) * (1 - i / length);
    const src = ctx.createBufferSource();
    src.buffer = buffer;
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = filterFreq;
    const env = ctx.createGain();
    env.gain.setValueAtTime(gain, t0);
    env.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
    src.connect(filter).connect(env).connect(master);
    src.start(t0);
  }

  const CHORDS = [
    [196.0, 246.9, 293.7], // G major
    [174.6, 220.0, 261.6], // F major
    [164.8, 196.0, 246.9], // E minor
    [146.8, 220.0, 293.7], // D
  ];

  return {
    get muted() { return muted; },
    unlock() { ensure(); },
    toggleMute() { muted = !muted; return muted; },
    select() { tone(660, 0.07, 'triangle', 0.12); },
    move() { noise(0.09, 0.06, 700); tone(220, 0.08, 'sine', 0.05, 180); },
    attack() { noise(0.14, 0.22, 2400); tone(320, 0.12, 'sawtooth', 0.06, 90); },
    bow() { tone(900, 0.16, 'sine', 0.1, 300); noise(0.1, 0.08, 3000); },
    fireball() { noise(0.45, 0.3, 900); tone(110, 0.4, 'sine', 0.22, 45); },
    hit() { noise(0.12, 0.24, 1000); tone(150, 0.14, 'square', 0.08, 70); },
    crit() { tone(1180, 0.18, 'triangle', 0.16, 1560); noise(0.18, 0.26, 1800); },
    miss() { noise(0.16, 0.1, 3500); tone(520, 0.14, 'sine', 0.06, 760); },
    heal() { [523, 659, 784].forEach((f, i) => tone(f, 0.22, 'sine', 0.1, null, i * 0.09)); },
    levelUp() { [392, 523, 659, 784].forEach((f, i) => tone(f, 0.26, 'triangle', 0.13, null, i * 0.1)); },
    death() { tone(220, 0.5, 'sawtooth', 0.1, 55); noise(0.3, 0.12, 600); },
    stun() { tone(880, 0.1, 'square', 0.07, 660); tone(880, 0.1, 'square', 0.07, 660, 0.14); },
    endTurn() { tone(392, 0.14, 'triangle', 0.12); tone(330, 0.2, 'triangle', 0.12, null, 0.13); },
    victory() { [392, 523, 659, 784, 1047].forEach((f, i) => tone(f, 0.42, 'triangle', 0.15, null, i * 0.14)); },
    defeat() { [330, 262, 196, 147].forEach((f, i) => tone(f, 0.5, 'triangle', 0.14, null, i * 0.2)); },
    /** Called every frame; plays one soft chord every ~3.4 s when in a mission. */
    updateMusic(dt, playing) {
      if (!playing || muted || !ctx) return;
      musicTimer -= dt;
      if (musicTimer > 0) return;
      musicTimer = 3.4;
      const chord = CHORDS[chordStep % CHORDS.length];
      chordStep += 1;
      chord.forEach((f, i) => tone(f, 3.2, 'triangle', 0.028, null, i * 0.12));
      tone(chord[0] / 2, 3.2, 'sine', 0.04);
    },
  };
}
