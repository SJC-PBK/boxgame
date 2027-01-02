// Interactive Arcade Mini-Game Engine (4 Games, Desktop Keyboard + Kid-Friendly Big Touch Controls!)
// 1. runner  : 🏃 코인 러너 (3-lane left/right + jump(up) + slide(down) + coins + survival time)
// 2. balloon : 🎈 풍선 팡팡 (6-year-old friendly: tap/click floating colorful balloons!)
// 3. mole    : 🐹 두더지 뿅망치 (6-year-old friendly: gentle 3x3 whack-a-mole!)
// 4. fruit   : 🍎 하늘 과일 받기 (6-year-old friendly: move basket left/right to catch fruits!)

const GAME_META = {
  runner:  { title: '🏃 코인 러너 (점프 · 슬라이딩)', help: '←/→ 좌우 이동 · ↑/Space 점프 · ↓ 슬라이딩으로 장애물을 피하고 코인을 모으세요!' },
  balloon: { title: '🎈 알록달록 풍선 팡팡! (6세 추천)', help: '둥실둥실 올라오는 풍선을 클릭하거나 손가락으로 톡톡 터뜨려 보세요! (30초)' },
  mole:    { title: '🐹 두더지 뿅망치! (6세 추천)', help: '구멍에서 쏙 나오는 귀여운 두더지를 클릭하거나 터치해 보세요! (황금 두더지 2배 · 30초)' },
  fruit:   { title: '🍎 하늘에서 과일 받기! (6세 추천)', help: '바구니를 좌우(←/→ 또는 화면 터치·드래그)로 움직여 사과·딸기·별사탕을 받아보세요! (35초)' }
};

export class MiniGameArcade {
  constructor(onFinish) {
    this.onFinish = onFinish; // (gameId, score, coins, durationSec) => void
    this.modal = document.getElementById('modal-minigame');
    this.canvas = document.getElementById('mg-canvas');
    this.ctx = this.canvas ? this.canvas.getContext('2d') : null;
    this.titleEl = document.getElementById('mg-title');
    this.helpEl = document.getElementById('mg-help');
    this.hudEl = document.getElementById('mg-hud');
    this.boardEl = document.getElementById('mg-leaderboard');
    this.ctrlRow = document.getElementById('mg-touch-controls');
    this.startBtn = document.getElementById('btn-mg-start');

    this.gameId = null;
    this.running = false;
    this.rafId = null;
    this.lastMs = 0;
    this.state = null;
    this._bindEvents();
  }

  _bindEvents() {
    this.startBtn?.addEventListener('click', () => {
      if (this.gameId) this.startGame(this.gameId);
    });
    document.getElementById('btn-mg-close')?.addEventListener('click', () => this.close());
    document.getElementById('mg-btn-left')?.addEventListener('pointerdown', (e) => { e.preventDefault(); this._inputAction('left'); });
    document.getElementById('mg-btn-right')?.addEventListener('pointerdown', (e) => { e.preventDefault(); this._inputAction('right'); });
    document.getElementById('mg-btn-up')?.addEventListener('pointerdown', (e) => { e.preventDefault(); this._inputAction('up'); });
    document.getElementById('mg-btn-down')?.addEventListener('pointerdown', (e) => { e.preventDefault(); this._inputAction('down'); });

    window.addEventListener('keydown', (e) => {
      if (!this.running || !this.gameId) return;
      if (e.code === 'Escape') { this.close(); return; }
      if (e.code === 'ArrowLeft' || e.code === 'KeyA') { e.preventDefault(); this._inputAction('left'); }
      else if (e.code === 'ArrowRight' || e.code === 'KeyD') { e.preventDefault(); this._inputAction('right'); }
      else if (e.code === 'ArrowUp' || e.code === 'KeyW' || e.code === 'Space') { e.preventDefault(); this._inputAction('up'); }
      else if (e.code === 'ArrowDown' || e.code === 'KeyS') { e.preventDefault(); this._inputAction('down'); }
    });

    const pointerOnCanvas = (e) => {
      if (!this.running || !this.canvas) return;
      const rect = this.canvas.getBoundingClientRect();
      const x = ((e.clientX - rect.left) / rect.width) * this.canvas.width;
      const y = ((e.clientY - rect.top) / rect.height) * this.canvas.height;
      this._handleCanvasTap(x, y, e.type === 'pointermove');
    };
    this.canvas?.addEventListener('pointerdown', (e) => { e.preventDefault(); pointerOnCanvas(e); });
    this.canvas?.addEventListener('pointermove', (e) => {
      if (this.gameId === 'fruit' && this.running && (e.buttons > 0 || e.pointerType === 'touch')) pointerOnCanvas(e);
    });
  }

  open(gameId, leaderboard = []) {
    if (!GAME_META[gameId] || !this.modal) return;
    this.gameId = gameId;
    this.running = false;
    if (this.rafId) cancelAnimationFrame(this.rafId);
    if (document.pointerLockElement) document.exitPointerLock();

    const meta = GAME_META[gameId];
    if (this.titleEl) this.titleEl.textContent = meta.title;
    if (this.helpEl) this.helpEl.textContent = meta.help;
    this.renderLeaderboard(leaderboard);
    if (this.ctrlRow) {
      this.ctrlRow.classList.toggle('hidden', gameId !== 'runner' && gameId !== 'fruit');
      document.getElementById('mg-btn-up')?.classList.toggle('hidden', gameId !== 'runner');
      document.getElementById('mg-btn-down')?.classList.toggle('hidden', gameId !== 'runner');
    }
    this.modal.classList.remove('hidden');
    this.startGame(gameId);
  }

  close() {
    this.running = false;
    if (this.rafId) { cancelAnimationFrame(this.rafId); this.rafId = null; }
    this.modal?.classList.add('hidden');
  }

  isOpen() {
    return !!this.modal && !this.modal.classList.contains('hidden');
  }

  renderLeaderboard(list = []) {
    if (!this.boardEl) return;
    if (!list || list.length === 0) {
      this.boardEl.innerHTML = '<div class="small-note" style="margin:0;">아직 기록이 없어요! 첫 번째 1등에 도전해 보세요! 🏆</div>';
      return;
    }
    this.boardEl.innerHTML = list.map((r, i) => {
      const medal = i === 0 ? '🥇' : (i === 1 ? '🥈' : (i === 2 ? '🥉' : `${i + 1}.`));
      const extra = this.gameId === 'runner' ? ` (🪙${r.coins} · ${r.durationSec}초)` : '';
      return `<div style="display:flex;justify-content:space-between;font-size:12px;padding:2px 6px;"><span>${medal} <b>${r.nickname}</b></span><span>${r.score}점${extra}</span></div>`;
    }).join('');
  }

  startGame(gameId) {
    this.gameId = gameId;
    this.running = true;
    this.lastMs = performance.now();
    if (this.startBtn) this.startBtn.textContent = '🔄 다시 시작';

    if (gameId === 'runner') {
      this.state = {
        lane: 1, // 0=left, 1=center, 2=right
        laneX: 240,
        jumpT: 0,
        slideT: 0,
        invulnT: 0,
        elapsed: 0,
        coins: 0,
        speed: 230,
        spawnT: 0.7,
        items: [], // { lane, y, kind: 'low'|'high'|'pillar'|'coin'|'star' }
        gameOver: false
      };
    } else if (gameId === 'balloon') {
      this.state = {
        timeLeft: 30,
        score: 0,
        spawnT: 0.2,
        balloons: [], // { x, y, r, vy, col, pts }
        pops: []
      };
    } else if (gameId === 'mole') {
      this.state = {
        timeLeft: 30,
        score: 0,
        spawnT: 0.4,
        holes: Array.from({ length: 9 }, () => ({ up: 0, gold: false, hitFx: 0 }))
      };
    } else if (gameId === 'fruit') {
      this.state = {
        timeLeft: 35,
        score: 0,
        basketX: 240,
        spawnT: 0.35,
        fruits: [] // { x, y, vy, emoji, pts }
      };
    }
    if (this.rafId) cancelAnimationFrame(this.rafId);
    const loop = (now) => {
      if (!this.running) return;
      const dt = Math.min(0.05, (now - this.lastMs) / 1000);
      this.lastMs = now;
      this._update(dt);
      this._draw();
      if (this.running) this.rafId = requestAnimationFrame(loop);
    };
    this.rafId = requestAnimationFrame(loop);
  }

  _inputAction(dir) {
    if (!this.running || !this.state) return;
    if (this.gameId === 'runner') {
      if (dir === 'left') this.state.lane = Math.max(0, this.state.lane - 1);
      else if (dir === 'right') this.state.lane = Math.min(2, this.state.lane + 1);
      else if (dir === 'up' && this.state.jumpT <= 0) { this.state.jumpT = 0.62; this.state.slideT = 0; }
      else if (dir === 'down' && this.state.slideT <= 0) { this.state.slideT = 0.62; this.state.jumpT = 0; }
    } else if (this.gameId === 'fruit') {
      if (dir === 'left') this.state.basketX = Math.max(46, this.state.basketX - 48);
      else if (dir === 'right') this.state.basketX = Math.min(434, this.state.basketX + 48);
    }
  }

  _handleCanvasTap(x, y, isMove) {
    const s = this.state;
    if (!s) return;
    if (this.gameId === 'fruit') {
      s.basketX = Math.max(44, Math.min(436, x));
      return;
    }
    if (isMove) return;
    if (this.gameId === 'balloon') {
      for (let i = s.balloons.length - 1; i >= 0; i--) {
        const b = s.balloons[i];
        if (Math.hypot(x - b.x, y - b.y) <= b.r + 12) {
          s.score += b.pts;
          s.pops.push({ x: b.x, y: b.y, text: `+${b.pts}`, life: 0.55 });
          s.balloons.splice(i, 1);
          break;
        }
      }
    } else if (this.gameId === 'mole') {
      for (let i = 0; i < 9; i++) {
        const col = i % 3, row = Math.floor(i / 3);
        const hx = 100 + col * 140, hy = 86 + row * 92;
        if (s.holes[i].up > 0 && Math.hypot(x - hx, y - hy) <= 50) {
          s.score += s.holes[i].gold ? 20 : 10;
          s.holes[i].up = 0;
          s.holes[i].hitFx = 0.45;
          break;
        }
      }
    }
  }

  _finish(score, coins = 0, durationSec = 0) {
    this.running = false;
    if (this.rafId) { cancelAnimationFrame(this.rafId); this.rafId = null; }
    this._draw(true, score, coins, durationSec);
    this.onFinish?.(this.gameId, score, coins, durationSec);
  }

  _update(dt) {
    const s = this.state;
    if (this.gameId === 'runner') {
      s.elapsed += dt;
      s.speed = Math.min(430, 230 + s.elapsed * 4.2);
      const targetX = 110 + s.lane * 130;
      s.laneX += (targetX - s.laneX) * Math.min(1, dt * 16);
      if (s.jumpT > 0) s.jumpT = Math.max(0, s.jumpT - dt);
      if (s.slideT > 0) s.slideT = Math.max(0, s.slideT - dt);
      if (s.invulnT > 0) s.invulnT = Math.max(0, s.invulnT - dt);

      s.spawnT -= dt;
      if (s.spawnT <= 0) {
        s.spawnT = Math.max(0.45, 1.02 - s.elapsed * 0.01);
        const lane = Math.floor(Math.random() * 3);
        const r = Math.random();
        const kind = r < 0.36 ? 'coin' : (r < 0.58 ? 'low' : (r < 0.78 ? 'high' : (r < 0.94 ? 'pillar' : 'star')));
        s.items.push({ lane, y: -30, kind });
        if (kind !== 'coin' && Math.random() < 0.65) {
          const coinLane = (lane + 1 + Math.floor(Math.random() * 2)) % 3;
          s.items.push({ lane: coinLane, y: -30, kind: 'coin' });
        }
      }

      const py = 274;
      for (let i = s.items.length - 1; i >= 0; i--) {
        const it = s.items[i];
        it.y += s.speed * dt;
        if (it.y > 370) { s.items.splice(i, 1); continue; }
        const ix = 110 + it.lane * 130;
        if (Math.abs(ix - s.laneX) < 38 && Math.abs(it.y - py) < 26) {
          if (it.kind === 'coin') {
            s.coins += 1;
            s.items.splice(i, 1);
          } else if (it.kind === 'star') {
            s.coins += 3;
            s.invulnT = 4.0;
            s.items.splice(i, 1);
          } else {
            const dodged = (it.kind === 'low' && s.jumpT > 0) || (it.kind === 'high' && s.slideT > 0) || s.invulnT > 0;
            if (!dodged) {
              const totalScore = Math.floor(s.elapsed * 10 + s.coins * 15);
              this._finish(totalScore, s.coins, Math.floor(s.elapsed));
              return;
            }
          }
        }
      }
      if (this.hudEl) {
        const score = Math.floor(s.elapsed * 10 + s.coins * 15);
        this.hudEl.textContent = `⏱️ ${Math.floor(s.elapsed)}초 · 🪙 ${s.coins}코인 · 점수 ${score}${s.invulnT > 0 ? ' · ⭐무적!' : ''}`;
      }
    } else if (this.gameId === 'balloon') {
      s.timeLeft = Math.max(0, s.timeLeft - dt);
      s.spawnT -= dt;
      if (s.spawnT <= 0) {
        s.spawnT = 0.55;
        const cols = ['#f43f5e', '#facc15', '#38bdf8', '#4ade80', '#c084fc'];
        const isRainbow = Math.random() < 0.18;
        s.balloons.push({
          x: 52 + Math.random() * 376,
          y: 365,
          r: isRainbow ? 34 : 30,
          vy: 62 + Math.random() * 35,
          col: isRainbow ? '#f59e0b' : cols[Math.floor(Math.random() * cols.length)],
          pts: isRainbow ? 25 : 10,
          rainbow: isRainbow
        });
      }
      for (let i = s.balloons.length - 1; i >= 0; i--) {
        s.balloons[i].y -= s.balloons[i].vy * dt;
        if (s.balloons[i].y < -45) s.balloons.splice(i, 1);
      }
      for (let i = s.pops.length - 1; i >= 0; i--) {
        s.pops[i].life -= dt;
        s.pops[i].y -= 35 * dt;
        if (s.pops[i].life <= 0) s.pops.splice(i, 1);
      }
      if (this.hudEl) this.hudEl.textContent = `⏱️ 남은 시간 ${Math.ceil(s.timeLeft)}초 · 🎈 점수 ${s.score}`;
      if (s.timeLeft <= 0) this._finish(s.score, 0, 30);
    } else if (this.gameId === 'mole') {
      s.timeLeft = Math.max(0, s.timeLeft - dt);
      s.spawnT -= dt;
      if (s.spawnT <= 0) {
        s.spawnT = 0.85;
        const idx = Math.floor(Math.random() * 9);
        if (s.holes[idx].up <= 0) {
          s.holes[idx].up = 1.65; // Gentle 1.65s window for 6-year-olds!
          s.holes[idx].gold = Math.random() < 0.22;
        }
      }
      for (const h of s.holes) {
        if (h.up > 0) h.up = Math.max(0, h.up - dt);
        if (h.hitFx > 0) h.hitFx = Math.max(0, h.hitFx - dt);
      }
      if (this.hudEl) this.hudEl.textContent = `⏱️ 남은 시간 ${Math.ceil(s.timeLeft)}초 · 🐹 점수 ${s.score}`;
      if (s.timeLeft <= 0) this._finish(s.score, 0, 30);
    } else if (this.gameId === 'fruit') {
      s.timeLeft = Math.max(0, s.timeLeft - dt);
      s.spawnT -= dt;
      if (s.spawnT <= 0) {
        s.spawnT = 0.65;
        const pool = [
          { emoji: '🍎', pts: 10 }, { emoji: '🍓', pts: 10 },
          { emoji: '🍌', pts: 10 }, { emoji: '⭐', pts: 25 }
        ];
        const f = pool[Math.floor(Math.random() * pool.length)];
        s.fruits.push({ x: 36 + Math.random() * 408, y: -20, vy: 115 + Math.random() * 45, emoji: f.emoji, pts: f.pts });
      }
      for (let i = s.fruits.length - 1; i >= 0; i--) {
        const f = s.fruits[i];
        f.y += f.vy * dt;
        if (f.y >= 275 && f.y <= 320 && Math.abs(f.x - s.basketX) <= 48) {
          s.score += f.pts;
          s.fruits.splice(i, 1);
        } else if (f.y > 360) {
          s.fruits.splice(i, 1);
        }
      }
      if (this.hudEl) this.hudEl.textContent = `⏱️ 남은 시간 ${Math.ceil(s.timeLeft)}초 · 🍎 점수 ${s.score}`;
      if (s.timeLeft <= 0) this._finish(s.score, 0, 35);
    }
  }

  _draw(isDone = false, finalScore = 0, finalCoins = 0, finalSec = 0) {
    const ctx = this.ctx;
    if (!ctx || !this.state) return;
    const W = this.canvas.width, H = this.canvas.height;
    ctx.clearRect(0, 0, W, H);

    if (this.gameId === 'runner') {
      const s = this.state;
      ctx.fillStyle = '#0f172a';
      ctx.fillRect(0, 0, W, H);
      // 3 Lanes
      for (let l = 0; l < 3; l++) {
        ctx.fillStyle = l === 1 ? '#1e293b' : '#172033';
        ctx.fillRect(45 + l * 130, 0, 130, H);
        ctx.strokeStyle = 'rgba(148,163,184,0.28)';
        ctx.strokeRect(45 + l * 130, 0, 130, H);
      }
      // Obstacles & Coins
      for (const it of s.items) {
        const ix = 110 + it.lane * 130;
        if (it.kind === 'coin') {
          ctx.fillStyle = '#facc15';
          ctx.beginPath(); ctx.arc(ix, it.y, 14, 0, Math.PI * 2); ctx.fill();
          ctx.fillStyle = '#fef08a'; ctx.font = 'bold 14px sans-serif'; ctx.textAlign = 'center';
          ctx.fillText('🪙', ix, it.y + 5);
        } else if (it.kind === 'star') {
          ctx.font = '26px sans-serif'; ctx.textAlign = 'center';
          ctx.fillText('⭐', ix, it.y + 9);
        } else if (it.kind === 'low') {
          ctx.fillStyle = '#f97316';
          ctx.fillRect(ix - 42, it.y - 12, 84, 24);
          ctx.fillStyle = '#fff'; ctx.font = 'bold 12px sans-serif'; ctx.textAlign = 'center';
          ctx.fillText('⬆ 점프!', ix, it.y + 4);
        } else if (it.kind === 'high') {
          ctx.fillStyle = '#38bdf8';
          ctx.fillRect(ix - 44, it.y - 14, 88, 28);
          ctx.fillStyle = '#0f172a'; ctx.font = 'bold 12px sans-serif'; ctx.textAlign = 'center';
          ctx.fillText('⬇ 슬라이딩!', ix, it.y + 4);
        } else {
          ctx.fillStyle = '#ef4444';
          ctx.fillRect(ix - 34, it.y - 18, 68, 36);
          ctx.fillStyle = '#fff'; ctx.font = 'bold 12px sans-serif'; ctx.textAlign = 'center';
          ctx.fillText('🚧 피하기', ix, it.y + 4);
        }
      }
      // Player Character
      const py = 274 - (s.jumpT > 0 ? Math.sin((s.jumpT / 0.62) * Math.PI) * 34 : 0);
      const ph = s.slideT > 0 ? 20 : 42;
      ctx.fillStyle = s.invulnT > 0 ? '#fde047' : '#4ade80';
      ctx.fillRect(s.laneX - 20, py - ph / 2, 40, ph);
      ctx.fillStyle = '#0f172a'; ctx.font = 'bold 13px sans-serif'; ctx.textAlign = 'center';
      ctx.fillText(s.slideT > 0 ? '슬라이드' : (s.jumpT > 0 ? '점프!' : '😀'), s.laneX, py + 5);
    } else if (this.gameId === 'balloon') {
      const s = this.state;
      ctx.fillStyle = '#bae6fd'; ctx.fillRect(0, 0, W, H);
      for (const b of s.balloons) {
        ctx.fillStyle = b.col;
        ctx.beginPath(); ctx.arc(b.x, b.y, b.r, 0, Math.PI * 2); ctx.fill();
        ctx.strokeStyle = '#475569'; ctx.beginPath(); ctx.moveTo(b.x, b.y + b.r); ctx.lineTo(b.x, b.y + b.r + 18); ctx.stroke();
        ctx.fillStyle = '#fff'; ctx.font = 'bold 16px sans-serif'; ctx.textAlign = 'center';
        ctx.fillText(b.rainbow ? '🌟' : '🎈', b.x, b.y + 6);
      }
      for (const p of s.pops) {
        ctx.fillStyle = '#be123c'; ctx.font = 'bold 20px sans-serif'; ctx.textAlign = 'center';
        ctx.fillText(p.text, p.x, p.y);
      }
    } else if (this.gameId === 'mole') {
      const s = this.state;
      ctx.fillStyle = '#86efac'; ctx.fillRect(0, 0, W, H);
      for (let i = 0; i < 9; i++) {
        const col = i % 3, row = Math.floor(i / 3);
        const hx = 100 + col * 140, hy = 86 + row * 92;
        ctx.fillStyle = '#713f12';
        ctx.beginPath(); ctx.ellipse(hx, hy + 18, 46, 18, 0, 0, Math.PI * 2); ctx.fill();
        if (s.holes[i].up > 0) {
          ctx.fillStyle = s.holes[i].gold ? '#facc15' : '#a16207';
          ctx.beginPath(); ctx.arc(hx, hy, 32, 0, Math.PI * 2); ctx.fill();
          ctx.font = '28px sans-serif'; ctx.textAlign = 'center';
          ctx.fillText(s.holes[i].gold ? '👑' : '🐹', hx, hy + 10);
        } else if (s.holes[i].hitFx > 0) {
          ctx.fillStyle = '#ef4444'; ctx.font = 'bold 22px sans-serif'; ctx.textAlign = 'center';
          ctx.fillText('💥 뿅!', hx, hy + 6);
        }
      }
    } else if (this.gameId === 'fruit') {
      const s = this.state;
      ctx.fillStyle = '#e0f2fe'; ctx.fillRect(0, 0, W, H);
      ctx.fillStyle = '#4ade80'; ctx.fillRect(0, 315, W, 35);
      for (const f of s.fruits) {
        ctx.font = '30px sans-serif'; ctx.textAlign = 'center';
        ctx.fillText(f.emoji, f.x, f.y);
      }
      ctx.fillStyle = '#b45309';
      ctx.fillRect(s.basketX - 44, 286, 88, 30);
      ctx.fillStyle = '#fef08a'; ctx.font = 'bold 14px sans-serif'; ctx.textAlign = 'center';
      ctx.fillText('🧺 바구니', s.basketX, 306);
    }

    if (isDone) {
      ctx.fillStyle = 'rgba(15, 23, 42, 0.82)';
      ctx.fillRect(0, 0, W, H);
      ctx.fillStyle = '#fde047'; ctx.font = 'bold 26px sans-serif'; ctx.textAlign = 'center';
      ctx.fillText('🎉 정말 잘했어요!!', W / 2, 130);
      ctx.fillStyle = '#ffffff'; ctx.font = 'bold 22px sans-serif';
      ctx.fillText(`최종 점수: ${finalScore}점`, W / 2, 174);
      if (this.gameId === 'runner') {
        ctx.fillStyle = '#7dd3fc'; ctx.font = '16px sans-serif';
        ctx.fillText(`🪙 코인 ${finalCoins}개 · ⏱️ ${finalSec}초 생존!`, W / 2, 206);
      }
      ctx.fillStyle = '#4ade80'; ctx.font = '15px sans-serif';
      ctx.fillText('⭐ 별사탕 보상이 지급되었습니다! (다시 시작 버튼으로 재도전)', W / 2, 248);
    }
  }
}
