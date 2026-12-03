// All sound is synthesized with WebAudio — no audio files, no network. A low
// oscillator hum follows the speed, a filtered noise loop is the rain and the wind,
// and short blips mark the countdown, the nitro whoosh and the bumps. Everything
// starts on the first user gesture; before that the game is silent.
export function createAudio() {
  let context = null;
  let engine = null;
  let engineGain = null;
  let rainGain = null;
  let master = null;

  function ensure() {
    if (context) return true;
    try {
      const AC = window.AudioContext ?? window.webkitAudioContext;
      if (!AC) return false;
      context = new AC();
      master = context.createGain();
      master.gain.value = 0.5;
      master.connect(context.destination);
      // Engine: two detuned saws through a low-pass, gain follows the speed.
      engine = context.createOscillator();
      const engine2 = context.createOscillator();
      const filter = context.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = 900;
      engineGain = context.createGain();
      engineGain.gain.value = 0;
      engine.type = 'sawtooth';
      engine2.type = 'square';
      engine.frequency.value = 70;
      engine2.frequency.value = 35;
      engine.connect(filter);
      engine2.connect(filter);
      filter.connect(engineGain);
      engineGain.connect(master);
      engine.start();
      engine2.start();
      // Rain and wind: looped white noise through a band-pass, gain set per weather.
      const len = context.sampleRate * 2;
      const buffer = context.createBuffer(1, len, context.sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
      const noise = context.createBufferSource();
      noise.buffer = buffer;
      noise.loop = true;
      const band = context.createBiquadFilter();
      band.type = 'bandpass';
      band.frequency.value = 1400;
      band.Q.value = 0.6;
      rainGain = context.createGain();
      rainGain.gain.value = 0;
      noise.connect(band);
      band.connect(rainGain);
      rainGain.connect(master);
      noise.start();
      return true;
    } catch {
      return false;
    }
  }

  function blip(freq, dur, type, vol) {
    if (!ensure()) return;
    const t = context.currentTime;
    const osc = context.createOscillator();
    const gain = context.createGain();
    osc.type = type ?? 'sine';
    osc.frequency.value = freq;
    gain.gain.setValueAtTime(vol ?? 0.15, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + dur);
    osc.connect(gain);
    gain.connect(master);
    osc.start(t);
    osc.stop(t + dur);
  }

  function whoosh() {
    if (!ensure()) return;
    const t = context.currentTime;
    const len = context.sampleRate;
    const buffer = context.createBuffer(1, len, context.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
    const src = context.createBufferSource();
    src.buffer = buffer;
    const filter = context.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(400, t);
    filter.frequency.exponentialRampToValueAtTime(2400, t + 0.5);
    const gain = context.createGain();
    gain.gain.setValueAtTime(0.35, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.5);
    src.connect(filter);
    filter.connect(gain);
    gain.connect(master);
    src.start(t);
  }

  return {
    unlock() { ensure(); },
    engineHum(speedRatio, drifting) {
      if (!ensure()) return;
      const t = context.currentTime;
      engineGain.gain.setTargetAtTime(0.05 + speedRatio * 0.11, t, 0.08);
      engine.frequency.setTargetAtTime(60 + speedRatio * 170 + (drifting ? 30 : 0), t, 0.06);
    },
    setRain(amount) {
      if (!ensure()) return;
      rainGain.gain.setTargetAtTime(amount * 0.12, context.currentTime, 0.3);
    },
    countdownBeep(go) {
      blip(go ? 880 : 440, go ? 0.5 : 0.18, 'sine', 0.2);
    },
    nitroWhoosh() { whoosh(); },
    bumpThud() { blip(90, 0.15, 'triangle', 0.3); },
    featChime() { blip(660, 0.12, 'sine', 0.15); setTimeout(() => blip(990, 0.2, 'sine', 0.15), 90); },
    silence() {
      if (!context) return;
      engineGain.gain.setTargetAtTime(0, context.currentTime, 0.05);
      rainGain.gain.setTargetAtTime(0, context.currentTime, 0.1);
    },
  };
}
