// All sound is synthesized with WebAudio: an engine hum that follows the
// player's speed, a skid hiss while drifting, and short beeps and chimes for
// the countdown, laps and the finish. No audio files, no network.
export function createAudio() {
  let context = null;
  let engineOsc = null;
  let engineOsc2 = null;
  let engineGain = null;
  let engineFilter = null;
  let skidSource = null;
  let skidGain = null;
  let muted = false;
  let started = false;

  function ensure() {
    if (started) return;
    started = true;
    try {
      const Ctor = window.AudioContext || window.webkitAudioContext;
      if (!Ctor) return;
      context = new Ctor();
      engineOsc = context.createOscillator();
      engineOsc.type = 'sawtooth';
      engineOsc2 = context.createOscillator();
      engineOsc2.type = 'square';
      engineFilter = context.createBiquadFilter();
      engineFilter.type = 'lowpass';
      engineFilter.frequency.value = 900;
      engineGain = context.createGain();
      engineGain.gain.value = 0;
      engineOsc.connect(engineFilter);
      engineOsc2.connect(engineFilter);
      engineFilter.connect(engineGain);
      engineGain.connect(context.destination);
      engineOsc.start();
      engineOsc2.start();
      const noiseLength = context.sampleRate;
      const buffer = context.createBuffer(1, noiseLength, context.sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < noiseLength; i += 1) data[i] = Math.random() * 2 - 1;
      skidSource = context.createBufferSource();
      skidSource.buffer = buffer;
      skidSource.loop = true;
      const skidFilter = context.createBiquadFilter();
      skidFilter.type = 'bandpass';
      skidFilter.frequency.value = 1400;
      skidFilter.Q.value = 0.8;
      skidGain = context.createGain();
      skidGain.gain.value = 0;
      skidSource.connect(skidFilter);
      skidFilter.connect(skidGain);
      skidGain.connect(context.destination);
      skidSource.start();
    } catch {
      context = null;
    }
  }

  function beep(frequency, seconds, volume, when) {
    if (!context || muted) return;
    try {
      const osc = context.createOscillator();
      const gain = context.createGain();
      osc.type = 'sine';
      osc.frequency.value = frequency;
      gain.gain.setValueAtTime(0, context.currentTime + when);
      gain.gain.linearRampToValueAtTime(volume, context.currentTime + when + 0.01);
      gain.gain.exponentialRampToValueAtTime(0.001, context.currentTime + when + seconds);
      osc.connect(gain);
      gain.connect(context.destination);
      osc.start(context.currentTime + when);
      osc.stop(context.currentTime + when + seconds + 0.05);
    } catch {
      // Sound is garnish: never let it break the game.
    }
  }

  return {
    /** Call from any user gesture; browsers need one before sound starts. */
    unlock() {
      ensure();
      if (context && context.state === 'suspended') context.resume().catch(() => {});
    },
    toggleMute() {
      muted = !muted;
      return muted;
    },
    isMuted() {
      return muted;
    },
    /** Called every frame with the player's speed ratio 0..1 and drift state. */
    update(speedRatio, drifting, racing) {
      if (!context || muted) return;
      try {
        const target = racing ? 0.05 + 0.075 * speedRatio : 0;
        engineGain.gain.setTargetAtTime(target, context.currentTime, 0.08);
        const freq = 55 + speedRatio * 165;
        engineOsc.frequency.setTargetAtTime(freq, context.currentTime, 0.05);
        engineOsc2.frequency.setTargetAtTime(freq * 1.5 + 3, context.currentTime, 0.05);
        engineFilter.frequency.setTargetAtTime(500 + speedRatio * 1600, context.currentTime, 0.1);
        skidGain.gain.setTargetAtTime(drifting && racing ? 0.05 : 0, context.currentTime, 0.06);
      } catch {
        // Ignore audio errors mid-race.
      }
    },
    count() {
      beep(440, 0.14, 0.25, 0);
    },
    go() {
      beep(880, 0.4, 0.3, 0);
    },
    lap() {
      beep(660, 0.12, 0.22, 0);
      beep(990, 0.2, 0.22, 0.12);
    },
    finish() {
      beep(523, 0.16, 0.25, 0);
      beep(659, 0.16, 0.25, 0.16);
      beep(784, 0.16, 0.25, 0.32);
      beep(1046, 0.4, 0.28, 0.48);
    },
    bump() {
      beep(110, 0.12, 0.2, 0);
    },
  };
}
