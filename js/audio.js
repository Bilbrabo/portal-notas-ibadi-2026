(() => {
  'use strict';

  const globalNS = (window.IBADI = window.IBADI || {});

  // Progressão contemplativa quente: Cmaj9 -> Am9 -> Fmaj7 -> G6
  const PAD_CHORDS = [
    [261.63, 329.63, 392.0, 493.88, 587.33],
    [220.0, 261.63, 329.63, 392.0, 493.88],
    [174.61, 220.0, 261.63, 329.63, 392.0],
    [196.0, 246.94, 293.66, 329.63, 440.0]
  ];
  const HARP_SCALE = [523.25, 587.33, 659.25, 783.99, 880.0, 1046.5];

  const AudioEngine = (() => {
    let ctx = null;
    let masterGain = null;
    let masterLimiter = null;
    let musicBus = null;
    let sfxBus = null;
    let sfxFilter = null;
    let delayNode = null;

    let sfxEnabled = true;
    let musicEnabled = true;
    let musicPlaying = false;
    let musicStartedOnce = false;
    let chordIndex = 0;
    let chordTimer = null;
    let harpTimer = null;
    let suspendedByVisibility = false;

    const listeners = new Set();

    function notify() {
      const state = {
        sfxEnabled,
        musicEnabled,
        musicPlaying: musicPlaying && musicEnabled && !suspendedByVisibility
      };
      listeners.forEach(fn => {
        try {
          fn(state);
        } catch {}
      });
    }

    function createPanner(panStart, panEnd, startTime, duration) {
      if (ctx && typeof ctx.createStereoPanner === 'function') {
        const panner = ctx.createStereoPanner();
        const clamp = v => Math.max(-1, Math.min(1, v));
        panner.pan.setValueAtTime(clamp(panStart), startTime);
        if (typeof panEnd === 'number' && duration > 0) {
          panner.pan.linearRampToValueAtTime(clamp(panEnd), startTime + duration);
        }
        return panner;
      }
      return ctx.createGain();
    }

    function ensureContext() {
      if (ctx) {
        if (ctx.state === 'suspended') {
          ctx.resume().catch(() => {});
        }
        return ctx;
      }

      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return null;

      ctx = new AudioCtx();
      const now = ctx.currentTime;

      masterGain = ctx.createGain();
      masterGain.gain.setValueAtTime(0.92, now);

      // Limiter suave no barramento master para evitar clipping em alto-falantes mobile
      if (typeof ctx.createDynamicsCompressor === 'function') {
        masterLimiter = ctx.createDynamicsCompressor();
        masterLimiter.threshold.setValueAtTime(-7, now);
        masterLimiter.knee.setValueAtTime(12, now);
        masterLimiter.ratio.setValueAtTime(8, now);
        masterLimiter.attack.setValueAtTime(0.003, now);
        masterLimiter.release.setValueAtTime(0.16, now);
        masterGain.connect(masterLimiter);
        masterLimiter.connect(ctx.destination);
      } else {
        masterGain.connect(ctx.destination);
      }

      musicBus = ctx.createGain();
      musicBus.gain.setValueAtTime(0.0001, now);

      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(680, now);
      filter.Q.setValueAtTime(0.65, now);

      // Eco estéreo suave para ambiência espacial
      delayNode = ctx.createDelay(1.0);
      delayNode.delayTime.setValueAtTime(0.38, now);
      const feedback = ctx.createGain();
      feedback.gain.setValueAtTime(0.26, now);
      const delayFilter = ctx.createBiquadFilter();
      delayFilter.type = 'lowpass';
      delayFilter.frequency.setValueAtTime(880, now);

      delayNode.connect(delayFilter);
      delayFilter.connect(feedback);
      feedback.connect(delayNode);
      delayFilter.connect(musicBus);

      filter.connect(musicBus);
      musicBus.connect(masterGain);

      // Guardamos o nó de filtro no musicBus para as vozes do pad
      musicBus._padTarget = filter;
      musicBus._delayTarget = delayNode;

      sfxFilter = ctx.createBiquadFilter();
      sfxFilter.type = 'lowpass';
      sfxFilter.frequency.setValueAtTime(3400, now);
      sfxFilter.Q.setValueAtTime(0.5, now);

      sfxBus = ctx.createGain();
      sfxBus.gain.setValueAtTime(0.85, now);
      sfxBus.connect(sfxFilter);
      sfxFilter.connect(masterGain);

      return ctx;
    }

    function playPadChord(freqs) {
      if (!ctx || !musicPlaying || !musicEnabled || suspendedByVisibility) return;
      const now = ctx.currentTime;
      const dur = 6.2;

      // Camada sub-grave quente uma oitava abaixo da tônica
      const subOsc = ctx.createOscillator();
      const subGain = ctx.createGain();
      subOsc.type = 'sine';
      subOsc.frequency.setValueAtTime(freqs[0] * 0.5, now);
      subGain.gain.setValueAtTime(0.0001, now);
      subGain.gain.linearRampToValueAtTime(0.13, now + 2.1);
      subGain.gain.setValueAtTime(0.13, now + dur - 2.2);
      subGain.gain.exponentialRampToValueAtTime(0.0001, now + dur);
      subOsc.connect(subGain);
      subGain.connect(musicBus._padTarget);
      subOsc.start(now);
      subOsc.stop(now + dur + 0.05);

      const dir = chordIndex % 2 === 0 ? 1 : -1;
      freqs.forEach((freq, i) => {
        const osc1 = ctx.createOscillator();
        const osc2 = ctx.createOscillator();
        const vGain = ctx.createGain();
        const spread = (0.1 + i * 0.045) * (i % 2 === 0 ? dir : -dir);
        const panner = createPanner(spread, -spread * 0.85, now, dur);

        osc1.type = 'sine';
        osc2.type = 'triangle';
        osc1.frequency.setValueAtTime(freq, now);
        osc2.frequency.setValueAtTime(freq * 1.0022, now); // leve chorus quente

        const peak = i === 0 ? 0.145 : 0.088;
        vGain.gain.setValueAtTime(0.0001, now);
        vGain.gain.linearRampToValueAtTime(peak, now + 1.8);
        vGain.gain.setValueAtTime(peak, now + dur - 2.1);
        vGain.gain.exponentialRampToValueAtTime(0.0001, now + dur);

        osc1.connect(vGain);
        osc2.connect(vGain);
        vGain.connect(panner);
        panner.connect(musicBus._padTarget);

        osc1.start(now);
        osc2.start(now);
        osc1.stop(now + dur + 0.05);
        osc2.stop(now + dur + 0.05);
      });
    }

    function scheduleNextHarpSparkle() {
      clearTimeout(harpTimer);
      if (!musicPlaying || !musicEnabled || suspendedByVisibility) return;

      const delayMs = 2400 + Math.random() * 2600;
      harpTimer = setTimeout(() => {
        if (!ctx || !musicPlaying || !musicEnabled || suspendedByVisibility) return;
        const now = ctx.currentTime;
        const freq = HARP_SCALE[Math.floor(Math.random() * HARP_SCALE.length)];
        const osc = ctx.createOscillator();
        const shimmer = ctx.createOscillator();
        const shimmerGain = ctx.createGain();
        const gain = ctx.createGain();
        const panStart = (Math.random() - 0.5) * 0.6;
        const panner = createPanner(panStart, panStart * 0.4, now, 2.4);

        osc.type = 'sine';
        osc.frequency.setValueAtTime(freq, now);
        shimmer.type = 'sine';
        shimmer.frequency.setValueAtTime(freq * 2, now);

        shimmerGain.gain.setValueAtTime(0.12, now);
        shimmerGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.85);

        gain.gain.setValueAtTime(0.0001, now);
        gain.gain.linearRampToValueAtTime(0.03, now + 0.022);
        gain.gain.exponentialRampToValueAtTime(0.0001, now + 2.4);

        osc.connect(gain);
        shimmer.connect(shimmerGain);
        shimmerGain.connect(gain);
        gain.connect(panner);
        panner.connect(musicBus._padTarget);
        panner.connect(musicBus._delayTarget);

        osc.start(now);
        shimmer.start(now);
        osc.stop(now + 2.5);
        shimmer.stop(now + 0.9);

        scheduleNextHarpSparkle();
      }, delayMs);
    }

    function startMusicLoop() {
      const audio = ensureContext();
      if (!audio || !musicEnabled) return;

      musicStartedOnce = true;
      if (musicPlaying) return;

      musicPlaying = true;
      const now = audio.currentTime;
      musicBus.gain.cancelScheduledValues(now);
      musicBus.gain.setValueAtTime(Math.max(0.0001, musicBus.gain.value), now);
      musicBus.gain.linearRampToValueAtTime(0.11, now + 2.0);

      playPadChord(PAD_CHORDS[chordIndex % PAD_CHORDS.length]);
      clearInterval(chordTimer);
      chordTimer = setInterval(() => {
        chordIndex = (chordIndex + 1) % PAD_CHORDS.length;
        playPadChord(PAD_CHORDS[chordIndex]);
      }, 5600);

      scheduleNextHarpSparkle();
      notify();
    }

    function stopMusicLoop(immediate = false) {
      musicPlaying = false;
      clearInterval(chordTimer);
      clearTimeout(harpTimer);
      if (ctx && musicBus) {
        const now = ctx.currentTime;
        musicBus.gain.cancelScheduledValues(now);
        musicBus.gain.setValueAtTime(Math.max(0.0001, musicBus.gain.value), now);
        musicBus.gain.exponentialRampToValueAtTime(0.0001, now + (immediate ? 0.08 : 0.5));
      }
      notify();
    }

    function ensureMusicStarted() {
      if (musicEnabled && !musicPlaying) {
        startMusicLoop();
      }
    }

    function toggleMusic() {
      musicEnabled = !musicEnabled;
      if (musicEnabled) {
        startMusicLoop();
      } else {
        stopMusicLoop(false);
      }
      notify();
      return musicEnabled;
    }

    function toggleSfx() {
      sfxEnabled = !sfxEnabled;
      if (sfxEnabled) tap();
      notify();
      return sfxEnabled;
    }

    // Efeitos Sonoros Acústicos e Cristalinos Refinados
    function playAcousticTone({
      type = 'sine',
      freq,
      endFreq = null,
      rampDuration = 0.03,
      startTime,
      attack = 0.012,
      decay = 0.3,
      peak = 0.045,
      overtoneType = 'sine',
      overtoneRatio = 2,
      overtoneGain = 0,
      overtoneDecay = 0.12,
      pan = 0
    }) {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      const panner = createPanner(pan, null, startTime, 0);

      osc.type = type;
      osc.frequency.setValueAtTime(freq, startTime);
      if (endFreq !== null) {
        osc.frequency.exponentialRampToValueAtTime(endFreq, startTime + rampDuration);
      }

      gain.gain.setValueAtTime(0.0001, startTime);
      gain.gain.linearRampToValueAtTime(peak, startTime + attack);
      gain.gain.exponentialRampToValueAtTime(0.0001, startTime + decay);

      osc.connect(gain);

      if (overtoneGain > 0) {
        const over = ctx.createOscillator();
        const overGain = ctx.createGain();
        over.type = overtoneType;
        over.frequency.setValueAtTime(freq * overtoneRatio, startTime);
        overGain.gain.setValueAtTime(overtoneGain, startTime);
        overGain.gain.exponentialRampToValueAtTime(0.0001, startTime + overtoneDecay);
        over.connect(overGain);
        overGain.connect(gain);
        over.start(startTime);
        over.stop(startTime + overtoneDecay + 0.02);
      }

      gain.connect(panner);
      panner.connect(sfxBus);

      osc.start(startTime);
      osc.stop(startTime + decay + 0.03);
    }

    function tap() {
      if (!sfxEnabled) return;
      const audio = ensureContext();
      if (!audio) return;
      playAcousticTone({
        type: 'sine',
        freq: 720,
        endFreq: 960,
        rampDuration: 0.028,
        startTime: audio.currentTime,
        attack: 0.006,
        decay: 0.068,
        peak: 0.038,
        overtoneRatio: 2.5,
        overtoneGain: 0.14,
        overtoneDecay: 0.032
      });
    }

    function unlock() {
      if (!sfxEnabled) return;
      const audio = ensureContext();
      if (!audio) return;
      const now = audio.currentTime;
      [587.33, 880.0].forEach((freq, idx) => {
        playAcousticTone({
          type: 'sine',
          freq,
          startTime: now + idx * 0.065,
          attack: 0.012,
          decay: 0.42,
          peak: 0.048,
          overtoneRatio: 2,
          overtoneGain: 0.16,
          overtoneDecay: 0.16,
          pan: idx === 0 ? -0.18 : 0.18
        });
      });
    }

    function triumph() {
      if (!sfxEnabled) return;
      const audio = ensureContext();
      if (!audio) return;
      const notes = [523.25, 659.25, 783.99, 987.77, 1174.66, 1567.98];
      const now = audio.currentTime;
      notes.forEach((freq, idx) => {
        const pan = -0.26 + (idx / (notes.length - 1)) * 0.52;
        playAcousticTone({
          type: 'triangle',
          freq,
          startTime: now + idx * 0.075,
          attack: 0.018,
          decay: 1.32,
          peak: 0.056,
          overtoneRatio: 2,
          overtoneGain: 0.14,
          overtoneDecay: 0.48,
          pan
        });
      });
    }

    function neutral() {
      if (!sfxEnabled) return;
      const audio = ensureContext();
      if (!audio) return;
      const now = audio.currentTime;
      [440.0, 523.25].forEach((freq, idx) => {
        playAcousticTone({
          type: 'sine',
          freq,
          startTime: now + idx * 0.12,
          attack: 0.02,
          decay: 0.62,
          peak: 0.042,
          overtoneType: 'triangle',
          overtoneRatio: 1,
          overtoneGain: 0.14,
          overtoneDecay: 0.45,
          pan: idx === 0 ? -0.12 : 0.12
        });
      });
    }

    function error() {
      if (!sfxEnabled) return;
      const audio = ensureContext();
      if (!audio) return;
      const now = audio.currentTime;
      [293.66, 220.0].forEach((freq, idx) => {
        playAcousticTone({
          type: 'sine',
          freq,
          startTime: now + idx * 0.105,
          attack: 0.012,
          decay: 0.18,
          peak: 0.048,
          overtoneType: 'triangle',
          overtoneRatio: 1,
          overtoneGain: 0.16,
          overtoneDecay: 0.12
        });
      });
    }

    document.addEventListener('visibilitychange', () => {
      if (document.hidden) {
        if (musicPlaying) {
          suspendedByVisibility = true;
          stopMusicLoop(true);
        }
        if (ctx && ctx.state === 'running') {
          ctx.suspend().catch(() => {});
        }
      } else {
        if (ctx && ctx.state === 'suspended') {
          ctx.resume().catch(() => {});
        }
        if (suspendedByVisibility) {
          suspendedByVisibility = false;
          if (musicEnabled && musicStartedOnce) {
            startMusicLoop();
          }
        }
      }
      notify();
    });

    return {
      tap,
      unlock,
      triumph,
      neutral,
      error,
      toggleMusic,
      toggleSfx,
      ensureMusicStarted,
      isMusicEnabled: () => musicEnabled,
      isSfxEnabled: () => sfxEnabled,
      onChange: fn => {
        listeners.add(fn);
        return () => listeners.delete(fn);
      }
    };
  })();

  globalNS.AudioEngine = AudioEngine;
})();
