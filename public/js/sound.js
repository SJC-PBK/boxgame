const BGM_TRACKS = [
  { title: '평화로운 피아노 1', url: 'audio/bgm-piano-1.mp3' },
  { title: '아늑한 마을 테마', url: 'audio/bgm-town.mp3' },
  { title: '잔잔한 피아노 2', url: 'audio/bgm-piano-2.mp3' }
];

// Procedural Web Audio API 3D Spatial Sound Engine + CC0 BGM Playlist Player
export class SoundEngine {
  constructor() {
    this.ctx = null;
    this.muted = false;
    this.volume = 1.0;
    this.listenerPos = { x: 0, y: 17, z: 0 };

    // Background Music (CC0 Public Domain playlist)
    this.bgmEnabled = localStorage.getItem('boxworld_bgm') !== 'off';
    this.bgmBaseVolume = 0.28;
    this.bgmIndex = 0;
    this.bgmAudio = null;
    this.bgmStarted = false;
    this._bgmNextTimer = null;
    this._bgmUnlockBound = false;
  }

  _syncBgmVolume() {
    if (!this.bgmAudio) return;
    if (this.muted || !this.bgmEnabled) {
      this.bgmAudio.volume = 0;
      if (!this.bgmAudio.paused) this.bgmAudio.pause();
    } else {
      this.bgmAudio.volume = Math.max(0, Math.min(1, this.bgmBaseVolume * this.volume));
      if (this.bgmStarted && this.bgmAudio.paused && !this._bgmNextTimer) {
        this.bgmAudio.play().catch(() => {});
      }
    }
  }

  setVolume(v) {
    this.volume = Math.max(0, Math.min(1, Number(v)));
    this._syncBgmVolume();
  }

  _ensureCtx() {
    if (this.muted) return null;
    if (!this.ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      this.ctx = new AC();
    }
    if (this.ctx.state === 'suspended') this.ctx.resume().catch(() => {});
    return this.ctx;
  }

  setMuted(m) {
    this.muted = !!m;
    this._syncBgmVolume();
  }

  _playCurrentTrack() {
    if (!this.bgmAudio) {
      this.bgmAudio = new Audio();
      this.bgmAudio.preload = 'auto';
      this.bgmAudio.addEventListener('ended', () => {
        if (this._bgmNextTimer) clearTimeout(this._bgmNextTimer);
        this._bgmNextTimer = setTimeout(() => {
          this._bgmNextTimer = null;
          this.bgmIndex = (this.bgmIndex + 1) % BGM_TRACKS.length;
          if (this.bgmEnabled && !this.muted) this._playCurrentTrack();
        }, 2200);
      });
      this.bgmAudio.addEventListener('error', () => {
        if (this._bgmNextTimer) clearTimeout(this._bgmNextTimer);
        this._bgmNextTimer = setTimeout(() => {
          this._bgmNextTimer = null;
          this.bgmIndex = (this.bgmIndex + 1) % BGM_TRACKS.length;
          if (this.bgmEnabled && !this.muted) this._playCurrentTrack();
        }, 3000);
      });
    }
    const track = BGM_TRACKS[this.bgmIndex % BGM_TRACKS.length];
    this.bgmAudio.src = track.url;
    this.bgmAudio.volume = (this.muted || !this.bgmEnabled) ? 0 : Math.max(0, Math.min(1, this.bgmBaseVolume * this.volume));
    if (this.bgmEnabled && !this.muted) {
      this.bgmAudio.play().catch(() => {
        // Browser autoplay policy: retry once on next user gesture
        if (!this._bgmUnlockBound) {
          this._bgmUnlockBound = true;
          const unlock = () => {
            this._bgmUnlockBound = false;
            window.removeEventListener('pointerdown', unlock);
            window.removeEventListener('keydown', unlock);
            if (this.bgmEnabled && !this.muted && this.bgmAudio && this.bgmAudio.paused) {
              this.bgmAudio.play().catch(() => {});
            }
          };
          window.addEventListener('pointerdown', unlock, { once: true });
          window.addEventListener('keydown', unlock, { once: true });
        }
      });
    }
  }

  startBgm() {
    this.bgmStarted = true;
    if (!this.bgmAudio) {
      this._playCurrentTrack();
    } else {
      this._syncBgmVolume();
    }
  }

  toggleBgm() {
    this.bgmEnabled = !this.bgmEnabled;
    localStorage.setItem('boxworld_bgm', this.bgmEnabled ? 'on' : 'off');
    if (this.bgmEnabled) {
      this.bgmStarted = true;
      if (!this.bgmAudio) this._playCurrentTrack();
      else this._syncBgmVolume();
    } else {
      if (this._bgmNextTimer) { clearTimeout(this._bgmNextTimer); this._bgmNextTimer = null; }
      this._syncBgmVolume();
    }
    return this.bgmEnabled;
  }

  nextBgmTrack() {
    if (this._bgmNextTimer) { clearTimeout(this._bgmNextTimer); this._bgmNextTimer = null; }
    this.bgmIndex = (this.bgmIndex + 1) % BGM_TRACKS.length;
    this.bgmEnabled = true;
    this.bgmStarted = true;
    localStorage.setItem('boxworld_bgm', 'on');
    this._playCurrentTrack();
    return BGM_TRACKS[this.bgmIndex];
  }

  getBgmTrackTitle() {
    return BGM_TRACKS[this.bgmIndex % BGM_TRACKS.length]?.title || 'BGM';
  }

  updateListener(pos, yaw) {
    this.listenerPos = { x: pos.x, y: pos.y, z: pos.z };
    if (!this.ctx || !this.ctx.listener) return;
    const L = this.ctx.listener;
    if (L.positionX) {
      L.positionX.value = pos.x;
      L.positionY.value = pos.y;
      L.positionZ.value = pos.z;
      L.forwardX.value = -Math.sin(yaw);
      L.forwardY.value = 0;
      L.forwardZ.value = -Math.cos(yaw);
      L.upX.value = 0;
      L.upY.value = 1;
      L.upZ.value = 0;
    }
  }

  _connectOutput(ctx, node, worldPos) {
    if (worldPos && ctx.createPanner) {
      const panner = ctx.createPanner();
      panner.panningModel = 'HRTF';
      panner.distanceModel = 'inverse';
      panner.refDistance = 3;
      panner.maxDistance = 32;
      panner.rolloffFactor = 1.4;
      panner.positionX.value = worldPos.x;
      panner.positionY.value = worldPos.y;
      panner.positionZ.value = worldPos.z;
      node.connect(panner);
      panner.connect(ctx.destination);
    } else {
      node.connect(ctx.destination);
    }
  }

  _noiseBurst(duration, freq, q, gainAmt, worldPos = null) {
    const ctx = this._ensureCtx();
    if (!ctx) return;
    const len = Math.max(1, Math.floor(ctx.sampleRate * duration));
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);

    const src = ctx.createBufferSource();
    src.buffer = buf;

    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = freq;
    filter.Q.value = q;

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(Math.max(0.001, gainAmt * this.volume), ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + duration);

    src.connect(filter);
    filter.connect(gain);
    this._connectOutput(ctx, gain, worldPos);
    src.start();
  }

  _tone(type, freqStart, freqEnd, duration, gainAmt, worldPos = null) {
    const ctx = this._ensureCtx();
    if (!ctx) return;
    const osc = ctx.createOscillator();
    osc.type = type;
    osc.frequency.setValueAtTime(freqStart, ctx.currentTime);
    osc.frequency.exponentialRampToValueAtTime(Math.max(20, freqEnd), ctx.currentTime + duration);

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(Math.max(0.001, gainAmt * this.volume), ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + duration);

    osc.connect(gain);
    this._connectOutput(ctx, gain, worldPos);
    osc.start();
    osc.stop(ctx.currentTime + duration);
  }

  playHit(material = 'stone', worldPos = null) {
    if (material === 'wood') {
      this._tone('triangle', 220, 110, 0.07, 0.14, worldPos);
      this._noiseBurst(0.05, 700, 1.5, 0.08, worldPos);
    } else if (material === 'dirt') {
      this._noiseBurst(0.07, 450, 1.0, 0.12, worldPos);
    } else if (material === 'glass') {
      this._tone('sine', 1600, 900, 0.08, 0.1, worldPos);
    } else {
      this._tone('square', 320, 150, 0.06, 0.08, worldPos);
      this._noiseBurst(0.05, 1100, 2.0, 0.09, worldPos);
    }
  }

  playBreak(material = 'stone', worldPos = null) {
    if (material === 'wood') {
      this._tone('triangle', 190, 75, 0.14, 0.22, worldPos);
      this._noiseBurst(0.14, 600, 1.2, 0.18, worldPos);
    } else if (material === 'dirt') {
      this._noiseBurst(0.15, 380, 0.9, 0.22, worldPos);
    } else if (material === 'glass') {
      this._tone('sine', 2200, 1100, 0.14, 0.16, worldPos);
      this._noiseBurst(0.14, 3200, 2.5, 0.16, worldPos);
    } else {
      this._tone('sawtooth', 260, 90, 0.13, 0.14, worldPos);
      this._noiseBurst(0.15, 950, 1.6, 0.2, worldPos);
    }
  }

  playPlace(material = 'wood', worldPos = null) {
    const f = material === 'stone' ? 280 : material === 'dirt' ? 160 : 210;
    this._tone('triangle', f, f * 0.65, 0.08, 0.18, worldPos);
    this._noiseBurst(0.05, f * 2.5, 1.5, 0.08, worldPos);
  }

  playTreeFell(worldPos = null) {
    this._tone('triangle', 140, 55, 0.35, 0.25, worldPos);
    this._noiseBurst(0.38, 420, 0.8, 0.22, worldPos);
  }

  playStep() {
    this._noiseBurst(0.045, 340, 1.2, 0.055, null);
  }

  playEat() {
    this._noiseBurst(0.08, 1200, 1.8, 0.15, null);
    setTimeout(() => this._noiseBurst(0.08, 1400, 1.8, 0.14, null), 100);
  }

  playCraft() {
    this._tone('sine', 520, 780, 0.12, 0.14, null);
    setTimeout(() => this._tone('sine', 780, 1040, 0.15, 0.12, null), 90);
  }

  playOpen() {
    this._tone('triangle', 180, 260, 0.12, 0.14, null);
  }

  playAnimal(type, worldPos = null) {
    if (type === 'pig') this._tone('sawtooth', 160, 110, 0.14, 0.12, worldPos);
    else if (type === 'sheep') this._tone('triangle', 340, 260, 0.22, 0.12, worldPos);
    else if (type === 'cow') this._tone('sawtooth', 110, 85, 0.3, 0.14, worldPos);
    else this._tone('sine', 720, 520, 0.1, 0.1, worldPos);
  }

  playExplosion(worldPos = null) {
    this._tone('sawtooth', 110, 28, 0.55, 0.35, worldPos);
    this._noiseBurst(0.65, 220, 0.6, 0.4, worldPos);
  }

  playJumpPad() {
    this._tone('sine', 240, 880, 0.24, 0.2, null);
  }

  playWarp() {
    this._tone('sine', 300, 1200, 0.28, 0.18, null);
    setTimeout(() => this._tone('triangle', 900, 420, 0.2, 0.14, null), 100);
  }

  playDoor() {
    this._tone('triangle', 260, 180, 0.1, 0.16, null);
  }

  playEmote() {
    this._tone('sine', 600, 920, 0.12, 0.12, null);
  }

  playElevatorChime() {
    this._tone('sine', 659.25, 659.25, 0.22, 0.16, null);
    setTimeout(() => this._tone('sine', 523.25, 523.25, 0.35, 0.16, null), 180);
  }

  // Classic warm dual-tone steam train whistle ("뿌~ 뿌~")!
  playTrainWhistle(worldPos = null) {
    const blow = (delayMs, dur) => {
      setTimeout(() => {
        this._tone('triangle', 587.33, 580, dur, 0.22, worldPos); // D5
        this._tone('sine', 739.99, 732, dur, 0.16, worldPos);     // F#5
        this._noiseBurst(dur * 0.7, 2200, 3.0, 0.05, worldPos);   // gentle steam hiss
      }, delayMs);
    };
    blow(0, 0.32);
    blow(380, 0.52);
  }

  playTrainBrake(worldPos = null) {
    this._noiseBurst(0.28, 1800, 1.4, 0.16, worldPos);
    this._tone('sawtooth', 190, 95, 0.22, 0.08, worldPos);
  }

  // Seoul Metro T-money NFC card tap beep ("삑!")
  playCardBeep() {
    this._tone('sine', 1760, 1760, 0.11, 0.22, null);
    setTimeout(() => this._tone('sine', 2349, 2349, 0.13, 0.18, null), 90);
  }

  // Mock Fire Drill Audio Sequence:
  // 1) Plays ./audio/불이야.wav across the whole building
  // 2) Then plays ./audio/화재안내음.wav (looping during drill)
  // 3) Automatically falls back to Web Audio fire-alarm siren + Korean TTS if .wav files are not uploaded yet!
  playFireDrillAudio() {
    this.stopFireDrillAudio();
    if (this.muted) return;
    const baseDir = (() => {
      const clean = window.location.pathname.replace(/\/+$/, '');
      const seg = clean.split('/').pop() || '';
      if (['world', 'hplus', 'job'].includes(seg)) {
        const parent = clean.slice(0, clean.length - seg.length);
        return parent.endsWith('/') ? parent : `${parent}/`;
      }
      return window.location.pathname.endsWith('/')
        ? window.location.pathname
        : window.location.pathname.replace(/\/[^/]*$/, '/');
    })();

    const startFallbackAlarm = () => {
      const pulse = () => {
        if (!this._fireDrillPlaying || this.muted) return;
        this._tone('sawtooth', 880, 1320, 0.38, 0.14, null);
        setTimeout(() => {
          if (this._fireDrillPlaying && !this.muted) this._tone('sawtooth', 1320, 740, 0.38, 0.14, null);
        }, 400);
      };
      pulse();
      this._fireSirenTimer = setInterval(pulse, 1100);
      try {
        if ('speechSynthesis' in window) {
          window.speechSynthesis.cancel();
          const u = new SpeechSynthesisUtterance('불이야! 화재가 발생했습니다! 엘리베이터를 이용하지 마시고 계단을 통해 안전하게 대피해 주세요!');
          u.lang = 'ko-KR';
          u.rate = 1.08;
          window.speechSynthesis.speak(u);
        }
      } catch {}
    };

    const safeVol = (scale) => {
      const base = Number.isFinite(this.volume) ? this.volume : 1.0;
      return Math.max(0, Math.min(1, scale * base));
    };

    const playGuideAudio = () => {
      if (!this._fireDrillPlaying) return;
      const guide = new Audio(`${baseDir}audio/${encodeURIComponent('화재안내음.wav')}`);
      guide.volume = safeVol(0.85);
      guide.loop = true;
      this._fireAudio2 = guide;
      guide.addEventListener('error', () => {
        if (this._fireDrillPlaying && !this._fireSirenTimer) startFallbackAlarm();
      });
      guide.play().catch(() => {
        if (this._fireDrillPlaying && !this._fireSirenTimer) startFallbackAlarm();
      });
    };

    this._fireDrillPlaying = true;
    const shout = new Audio(`${baseDir}audio/${encodeURIComponent('불이야.wav')}`);
    shout.volume = safeVol(0.95);
    this._fireAudio1 = shout;
    let nextTriggered = false;
    const triggerNext = () => {
      if (nextTriggered) return;
      nextTriggered = true;
      playGuideAudio();
    };
    shout.addEventListener('ended', triggerNext);
    shout.addEventListener('error', triggerNext);
    shout.play().catch(triggerNext);
  }

  stopFireDrillAudio() {
    this._fireDrillPlaying = false;
    if (this._fireAudio1) { try { this._fireAudio1.pause(); this._fireAudio1.src = ''; } catch {} this._fireAudio1 = null; }
    if (this._fireAudio2) { try { this._fireAudio2.pause(); this._fireAudio2.src = ''; } catch {} this._fireAudio2 = null; }
    if (this._fireSirenTimer) { clearInterval(this._fireSirenTimer); this._fireSirenTimer = null; }
    try { if ('speechSynthesis' in window) window.speechSynthesis.cancel(); } catch {}
  }
}
