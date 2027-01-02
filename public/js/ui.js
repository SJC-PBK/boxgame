import { PixelSkinEditor } from './skinEditor.js';
import { ImageAutoBuilder } from './imageBuilder.js';
import { UPDATE_TIMELINE } from './updateTimeline.js?v=20261228a';
import { getSurfaceHeight, getBiomeAt, SEA_LEVEL } from '../shared/terrainGen.js';

const SMELT_INPUTS = new Set(['raw_iron', 'raw_gold', 'sand', 'cobble', 'raw_meat']);
const FUEL_ITEMS = new Set(['coal', 'wood', 'planks', 'stick']);
const TOOL_ORDER = ['pickaxe', 'axe', 'shovel', 'hoe', 'sword', 'bow', 'gun'];

export class GameUI {
  constructor(callbacks) {
    this.cb = callbacks;
    this.catalog = {};
    this.recipes = [];
    this.textures = null;
    this.bag = [];
    this.tools = null;
    this.activeSlot = 0;
    this.usingTool = false;
    this.lastToolType = 'pickaxe';
    this.cutSlot = null;
    this.usingCut = false;
    this.moveSourceIdx = null;
    this.currentChest = null;
    this.currentFurnace = null;
    this.pixelEditor = null;
    this.editingSkin = null;      // { id, name } when editing an existing gallery skin
    this._pendingSkinSave = null; // { skin, suggestedName }
    this.worldMode = 'sandbox';
    this.cafeRecipes = [];
    this.cafeFridgeItems = [];
    this.jobOrder = null;
    this.jobScore = 0;
    this.jobCompleted = 0;
    this.isAdmin = false;
    this.serverConfig = { supplyEnabled: false, unlimitedBlocks: false, saboSwordEnabled: false };
    this.selfNick = '';
    this.blueprints = [];
    this.regions = [];
    this.skins = [];
    this.craftCat = '전체';
    this.supplyCat = '전체';
    this.bpPos1 = null;
    this.bpPos2 = null;
    this.regPos1 = null;
    this.regPos2 = null;
    this.openModalId = null;
    this.chatOpen = false;
    this.hp = 20;
    this.hunger = 20;

    this._bindEvents();
  }

  init(catalog, recipes, textures, self) {
    this.catalog = catalog;
    this.recipes = recipes || [];
    this.textures = textures;
    this.selfNick = self.nickname;
    this.isAdmin = !!self.isAdmin;
    this._renderSupplyCatalog();
    this._updateAdminUI();
    this._loadSkinIntoInputs(self.skin);
    this.updateVitals(20, 20);
  }

  _bindEvents() {
    document.querySelectorAll('.modal-close').forEach((btn) => {
      btn.addEventListener('click', () => {
        const target = btn.dataset.close;
        if (target === 'modal-map') this.closeMapPopup();
        else if (target === 'modal-emote') this.closeEmotePopup();
        else this.closeModal();
      });
    });
    document.querySelectorAll('.floating-popup').forEach((el) => {
      el.addEventListener('mousedown', (e) => e.stopPropagation());
      el.addEventListener('touchstart', (e) => e.stopPropagation(), { passive: true });
    });
    document.querySelectorAll('.modal').forEach((m) => {
      let downOnBackdrop = false;
      m.addEventListener('mousedown', (e) => { downOnBackdrop = (e.target === m); });
      m.addEventListener('click', (e) => {
        if (downOnBackdrop && e.target === m) this.closeModal();
        downOnBackdrop = false;
      });
    });

    const mobileMenuBtn = document.getElementById('btn-mobile-menu');
    const topRightMenu = document.getElementById('top-right-menu');
    if (mobileMenuBtn && topRightMenu) {
      mobileMenuBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        topRightMenu.classList.toggle('mobile-open');
      });
      topRightMenu.addEventListener('click', () => {
        topRightMenu.classList.remove('mobile-open');
      });
    }
    const fsBtn = document.getElementById('btn-fullscreen');
    if (fsBtn) {
      const updateFsIcon = () => {
        const isFs = !!(document.fullscreenElement || document.webkitFullscreenElement);
        fsBtn.textContent = isFs ? '✕' : '⛶';
        fsBtn.title = isFs ? '전체화면 종료' : '전체화면 전환 (브라우저 표시줄 숨기기)';
      };
      document.addEventListener('fullscreenchange', updateFsIcon);
      document.addEventListener('webkitfullscreenchange', updateFsIcon);
      fsBtn.addEventListener('click', async () => {
        fsBtn.blur();
        const isFs = !!(document.fullscreenElement || document.webkitFullscreenElement);
        try {
          if (!isFs) {
            const el = document.documentElement;
            if (el.requestFullscreen) await el.requestFullscreen({ navigationUI: 'hide' });
            else if (el.webkitRequestFullscreen) el.webkitRequestFullscreen();
            else this.toast('📱 아이폰 Safari는 공유 → "홈 화면에 추가"로 전체화면 실행이 가능합니다.', 'info');
          } else {
            if (document.exitFullscreen) await document.exitFullscreen();
            else if (document.webkitExitFullscreen) document.webkitExitFullscreen();
          }
        } catch {
          this.toast('전체화면 전환이 이 브라우저에서 제한되었습니다.', 'warn');
        }
        fsBtn.blur();
      });
    }
    // Prevent HUD buttons from keeping focus so Bluetooth keyboard Space/Enter never clicks them!
    document.addEventListener('click', (e) => {
      const btn = e.target?.closest?.('.hud-btn, .tab-btn, .elev-btn, .btn-sm');
      if (btn && typeof btn.blur === 'function') setTimeout(() => btn.blur(), 0);
    }, true);

    document.getElementById('chat-hint')?.addEventListener('click', () => this.openChat());
    document.getElementById('btn-job-clear')?.addEventListener('click', () => this.cb.send({ type: 'job_clear_bag' }));

    // Draggable Chat / System Message Panel (Mouse + Touch PointerEvents, persisted)
    this._initDraggableChat();
    // Draggable Floating Popups, Modals & HUD Cards (Mouse + Touch PointerEvents for mobile!)
    this._initDraggablePopups();

    // Skin editing banner & Save-As / Overwrite dialog
    document.getElementById('btn-sk-edit-clear')?.addEventListener('click', () => this._setEditingSkin(null));
    const closeSkinSaveModal = () => {
      document.getElementById('modal-skin-save').classList.add('hidden');
      this._pendingSkinSave = null;
    };
    document.getElementById('btn-sk-save-cancel-x')?.addEventListener('click', closeSkinSaveModal);
    document.getElementById('btn-sk-save-overwrite')?.addEventListener('click', () => {
      if (!this._pendingSkinSave || !this.editingSkin) return;
      const newName = document.getElementById('sk-save-new-name').value.trim() || this.editingSkin.name;
      this.cb.onApplySkin(this._pendingSkinSave.skin);
      this.cb.send({ type: 'skin_update', id: this.editingSkin.id, name: newName, skin: this._pendingSkinSave.skin });
      this._setEditingSkin({ id: this.editingSkin.id, name: newName });
      closeSkinSaveModal();
    });
    document.getElementById('btn-sk-save-as')?.addEventListener('click', () => {
      if (!this._pendingSkinSave) return;
      const newName = document.getElementById('sk-save-new-name').value.trim() || `${this.selfNick}의 스킨`;
      this.cb.onApplySkin(this._pendingSkinSave.skin);
      this.cb.send({ type: 'skin_publish', name: newName, skin: this._pendingSkinSave.skin });
      closeSkinSaveModal();
    });

    document.getElementById('btn-sound').addEventListener('click', (e) => {
      const muted = this.cb.onToggleSound();
      e.currentTarget.textContent = muted ? '🔇' : '🔊';
    });
    const bgmBtn = document.getElementById('btn-bgm');
    if (bgmBtn) {
      const syncBgmBtn = (on) => { bgmBtn.textContent = on ? '🎵 BGM' : '🔇 BGM'; };
      syncBgmBtn(localStorage.getItem('boxworld_bgm') !== 'off');
      bgmBtn.addEventListener('click', (e) => {
        if (e.shiftKey && this.cb.onNextBgm) {
          const title = this.cb.onNextBgm();
          syncBgmBtn(true);
          this.toast(`🎵 다음 곡 재생: ${title}`, 'info');
        } else if (this.cb.onToggleBgm) {
          const on = this.cb.onToggleBgm();
          syncBgmBtn(on);
          this.toast(on ? '🎵 배경음악이 켜졌습니다.' : '🔇 배경음악을 껐습니다.', 'info');
        }
      });
    }
    document.getElementById('btn-brush').addEventListener('click', () => this.cb.onToggleBrush());
    document.getElementById('btn-map').addEventListener('click', () => this.toggleModal('modal-map'));
    document.getElementById('btn-emote').addEventListener('click', () => this.toggleModal('modal-emote'));
    document.getElementById('btn-bag').addEventListener('click', () => this.toggleModal('modal-bag'));
    document.getElementById('btn-craft').addEventListener('click', () => this.toggleModal('modal-craft'));
    document.getElementById('btn-skin').addEventListener('click', () => this.toggleModal('modal-skin'));
    document.getElementById('btn-blueprint').addEventListener('click', () => this.toggleModal('modal-blueprint'));
    document.getElementById('btn-settings').addEventListener('click', () => this.toggleModal('modal-settings'));
    document.getElementById('btn-admin').addEventListener('click', () => this.toggleModal('modal-admin'));
    document.getElementById('btn-logout').addEventListener('click', () => {
      if (confirm('로그아웃하시겠습니까?\n개인 가방의 아이템은 자동 삭제되며, 상자에 넣은 아이템은 보존됩니다.')) {
        this.cb.onLogout();
      }
    });

    // Quick warp buttons in Minimap popup
    document.querySelectorAll('[data-warp]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const [x, y, z] = btn.dataset.warp.split(',').map(Number);
        this.cb.onWarp(x, y, z, btn.textContent);
      });
    });

    // Emote buttons (non-blocking popup — keeps character moving!)
    document.querySelectorAll('#emote-btns [data-em]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const [emoji, label] = btn.dataset.em.split('|');
        this.cb.send({ type: 'emote', emoji, label });
      });
    });

    // Admin server feature toggles
    document.getElementById('adm-toggle-supply')?.addEventListener('change', (e) => {
      this.cb.send({ type: 'admin_set_config', supplyEnabled: e.target.checked });
    });
    document.getElementById('adm-toggle-unlimited')?.addEventListener('change', (e) => {
      this.cb.send({ type: 'admin_set_config', unlimitedBlocks: e.target.checked });
    });
    document.getElementById('adm-toggle-sabo')?.addEventListener('change', (e) => {
      this.cb.send({ type: 'admin_set_config', saboSwordEnabled: e.target.checked });
    });
    document.getElementById('adm-monster-skin')?.addEventListener('change', (e) => {
      this.cb.send({ type: 'admin_set_config', monsterSkin: e.target.value });
    });
    document.getElementById('adm-zombie-color')?.addEventListener('change', (e) => {
      this.cb.send({ type: 'admin_set_config', monsterZombieColor: e.target.value });
    });

    // Admin time / weather / announce controls
    document.getElementById('adm-time-day').addEventListener('click', () => this.cb.send({ type: 'admin_time', time: 0.25 }));
    document.getElementById('adm-time-sunset').addEventListener('click', () => this.cb.send({ type: 'admin_time', time: 0.49 }));
    document.getElementById('adm-time-night').addEventListener('click', () => this.cb.send({ type: 'admin_time', time: 0.75 }));
    document.getElementById('adm-w-clear').addEventListener('click', () => this.cb.send({ type: 'admin_weather', weather: 'clear' }));
    document.getElementById('adm-w-rain').addEventListener('click', () => this.cb.send({ type: 'admin_weather', weather: 'rain' }));
    document.getElementById('adm-w-snow').addEventListener('click', () => this.cb.send({ type: 'admin_weather', weather: 'snow' }));
    document.getElementById('btn-adm-announce').addEventListener('click', () => {
      const inp = document.getElementById('adm-announce-input');
      const txt = inp.value.trim();
      if (!txt) return;
      this.cb.send({ type: 'admin_announce', text: txt });
      inp.value = '';
    });
    document.getElementById('btn-adm-evt-treasure')?.addEventListener('click', () => {
      this.cb.send({ type: 'admin_event_action', action: 'treasure_wave' });
    });
    document.getElementById('btn-adm-evt-boss')?.addEventListener('click', () => {
      this.cb.send({ type: 'admin_event_action', action: 'spawn_boss' });
    });
    document.getElementById('btn-adm-chal-start')?.addEventListener('click', () => {
      const topic = document.getElementById('adm-chal-topic')?.value || '가장 멋진 우리 집 꾸미기';
      this.cb.send({ type: 'admin_event_action', action: 'challenge_start', topic });
    });
    document.getElementById('btn-adm-chal-stop')?.addEventListener('click', () => {
      this.cb.send({ type: 'admin_event_action', action: 'challenge_stop' });
    });
    document.getElementById('btn-adm-chal-winner')?.addEventListener('click', () => {
      const inp = document.getElementById('adm-chal-winner');
      const winner = inp?.value.trim() || '';
      if (!winner) return;
      this.cb.send({ type: 'admin_event_action', action: 'challenge_winner', winner });
      inp.value = '';
    });

    // Admin Photo / Map Auto-Builder
    this._imgBuilder = new ImageAutoBuilder(document.getElementById('adm-img-preview'));
    this._pendingAutoBlocks = [];
    const refreshImgPreview = () => {
      const mode = document.getElementById('adm-img-mode').value;
      const w = Number(document.getElementById('adm-img-w').value);
      const h = Number(document.getElementById('adm-img-h').value);
      document.getElementById('adm-img-w-val').textContent = w;
      document.getElementById('adm-img-h-val').textContent = h;
      this._pendingAutoBlocks = this._imgBuilder.generate({ mode, width: w, height: h });
      document.getElementById('adm-img-count').textContent = this._pendingAutoBlocks.length > 0
        ? `변환 완료! 예상 블록 수: ${this._pendingAutoBlocks.length}개`
        : '이미지를 선택하면 변환 미리보기가 표시됩니다.';
      document.getElementById('btn-adm-img-build').disabled = this._pendingAutoBlocks.length === 0;
    };

    document.getElementById('adm-img-file').addEventListener('change', (e) => {
      const file = e.target.files?.[0];
      if (!file) return;
      this._imgBuilder.loadFile(file, refreshImgPreview);
    });
    document.getElementById('adm-img-mode').addEventListener('change', refreshImgPreview);
    document.getElementById('adm-img-w').addEventListener('input', refreshImgPreview);
    document.getElementById('adm-img-h').addEventListener('input', refreshImgPreview);
    document.getElementById('btn-adm-img-build').addEventListener('click', () => {
      if (this._pendingAutoBlocks.length === 0) return;
      const origin = this.cb.getFrontPos();
      const worldBlocks = this._pendingAutoBlocks.map(b => ({
        x: origin.x + b.dx,
        y: origin.y + b.dy,
        z: origin.z + b.dz,
        block: b.block
      }));
      this.cb.send({ type: 'admin_batch_build', blocks: worldBlocks });
      this.closeModal();
    });
    document.getElementById('btn-adm-img-undo').addEventListener('click', () => {
      this.cb.send({ type: 'admin_batch_undo' });
    });

    // Game Settings modal (persisted in localStorage)
    const defaultTouch = ('ontouchstart' in window) || (navigator.maxTouchPoints > 0);
    const isLikelyLowSpec = defaultTouch || ((navigator.hardwareConcurrency || 8) <= 4) || ((navigator.deviceMemory || 8) <= 4);
    document.getElementById('set-touch-ui').checked = defaultTouch;
    const bindSetting = () => {
      const s = {
        fov: Number(document.getElementById('set-fov').value),
        viewDist: Number(document.getElementById('set-dist').value),
        sensitivity: Number(document.getElementById('set-sens').value),
        volume: Number(document.getElementById('set-vol').value) / 100,
        quality: Number(document.getElementById('set-quality').value),
        theme: document.getElementById('set-theme')?.value || 'default',
        lowSpec: document.getElementById('set-low-spec')?.checked || false,
        invertY: document.getElementById('set-invert-y').checked,
        particles: document.getElementById('set-particles').checked,
        showCoords: document.getElementById('set-show-coords').checked,
        touchUI: document.getElementById('set-touch-ui').checked,
        trackballFree: document.getElementById('set-trackball-free')?.checked || false,
        remoteLook: document.getElementById('set-remote-look')?.checked || false
      };
      document.getElementById('set-fov-val').textContent = `${s.fov}°`;
      document.getElementById('set-dist-val').textContent = String(s.viewDist);
      document.getElementById('set-sens-val').textContent = `${s.sensitivity.toFixed(1)}×`;
      document.getElementById('set-vol-val').textContent = `${Math.round(s.volume * 100)}%`;
      try { localStorage.setItem('boxworld_settings', JSON.stringify(s)); } catch {}
      this.cb.onApplySettings?.(s);
    };
    document.getElementById('set-low-spec')?.addEventListener('change', (e) => {
      if (e.target.checked) {
        document.getElementById('set-quality').value = 1;
        document.getElementById('set-dist').value = Math.min(Number(document.getElementById('set-dist').value) || 80, 80);
        document.getElementById('set-particles').checked = false;
      }
      bindSetting();
    });
    for (const id of ['set-fov', 'set-dist', 'set-sens', 'set-vol', 'set-quality', 'set-theme', 'set-invert-y', 'set-particles', 'set-show-coords', 'set-touch-ui', 'set-trackball-free', 'set-remote-look']) {
      document.getElementById(id)?.addEventListener('input', bindSetting);
      document.getElementById(id)?.addEventListener('change', bindSetting);
    }
    document.getElementById('btn-set-reset').addEventListener('click', () => {
      document.getElementById('set-fov').value = 75;
      document.getElementById('set-dist').value = isLikelyLowSpec ? 80 : 115;
      document.getElementById('set-sens').value = 1.0;
      document.getElementById('set-vol').value = 100;
      document.getElementById('set-quality').value = isLikelyLowSpec ? 1 : 1.5;
      if (document.getElementById('set-theme')) document.getElementById('set-theme').value = 'default';
      if (document.getElementById('set-low-spec')) document.getElementById('set-low-spec').checked = isLikelyLowSpec;
      document.getElementById('set-invert-y').checked = false;
      document.getElementById('set-particles').checked = !isLikelyLowSpec;
      document.getElementById('set-show-coords').checked = true;
      document.getElementById('set-touch-ui').checked = defaultTouch;
      if (document.getElementById('set-remote-look')) document.getElementById('set-remote-look').checked = false;
      bindSetting();
    });

    // Admin panel tabs (Control vs Update Timeline) + Top-Right Admin Timeline Shortcut
    const switchAdminTab = (tab) => {
      document.querySelectorAll('#admin-tabs .tab-btn').forEach((b) => {
        b.classList.toggle('active', b.dataset.atab === tab);
      });
      document.getElementById('admin-tab-control')?.classList.toggle('hidden', tab !== 'control');
      document.getElementById('admin-tab-timeline')?.classList.toggle('hidden', tab !== 'timeline');
      if (tab === 'timeline') this.renderUpdateTimeline();
    };
    document.querySelectorAll('#admin-tabs .tab-btn').forEach((btn) => {
      btn.addEventListener('click', () => switchAdminTab(btn.dataset.atab || 'control'));
    });
    document.getElementById('btn-timeline')?.addEventListener('click', () => {
      if (!this.isAdmin) return;
      this.openModal('modal-admin');
      switchAdminTab('timeline');
    });

    // Load saved settings immediately on boot
    try {
      const saved = JSON.parse(localStorage.getItem('boxworld_settings') || 'null');
      if (saved) {
        if (saved.fov) document.getElementById('set-fov').value = saved.fov;
        if (saved.viewDist) document.getElementById('set-dist').value = saved.viewDist;
        if (saved.sensitivity) document.getElementById('set-sens').value = saved.sensitivity;
        if (typeof saved.volume === 'number') document.getElementById('set-vol').value = Math.round(saved.volume * 100);
        if (saved.quality) document.getElementById('set-quality').value = saved.quality;
        if (saved.theme && document.getElementById('set-theme')) document.getElementById('set-theme').value = saved.theme;
        if (document.getElementById('set-low-spec')) document.getElementById('set-low-spec').checked = !!saved.lowSpec;
        document.getElementById('set-invert-y').checked = !!saved.invertY;
        document.getElementById('set-particles').checked = saved.particles !== false;
        document.getElementById('set-show-coords').checked = saved.showCoords !== false;
        document.getElementById('set-touch-ui').checked = typeof saved.touchUI === 'boolean' ? saved.touchUI : defaultTouch;
        if (document.getElementById('set-trackball-free')) document.getElementById('set-trackball-free').checked = !!saved.trackballFree;
        if (document.getElementById('set-remote-look')) document.getElementById('set-remote-look').checked = !!saved.remoteLook;
      } else {
        document.getElementById('set-dist').value = isLikelyLowSpec ? 80 : 115;
        document.getElementById('set-quality').value = isLikelyLowSpec ? 1 : 1.5;
        if (document.getElementById('set-low-spec')) document.getElementById('set-low-spec').checked = isLikelyLowSpec;
        document.getElementById('set-particles').checked = !isLikelyLowSpec;
      }
      bindSetting();
    } catch {}

    // Skin tabs (Quick / 64x64 Pixel Editor / Gallery)
    document.querySelectorAll('#skin-tabs .tab-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        document.querySelectorAll('#skin-tabs .tab-btn').forEach(b => b.classList.remove('active'));
        btn.classList.add('active');
        const tab = btn.dataset.sktab;
        document.getElementById('sk-tab-quick').classList.toggle('hidden', tab !== 'quick');
        document.getElementById('sk-tab-pixel').classList.toggle('hidden', tab !== 'pixel');
        document.getElementById('sk-tab-gallery').classList.toggle('hidden', tab !== 'gallery');
        if (tab === 'pixel' && !this.pixelEditor) {
          this.pixelEditor = new PixelSkinEditor(
            document.getElementById('pixel-skin-canvas'),
            document.getElementById('px-palette'),
            document.getElementById('px-preview-3d')
          );
        }
        if (tab === 'gallery') this.renderSkinGallery();
      });
    });

    // 64x64 Pixel Editor controls (Kids Paint Studio)
    const clearToolHighlight = () => {
      document.querySelectorAll('#px-tool-btns [data-pxtool], #px-stamp-btns [data-pxstamp]').forEach(b => b.classList.remove('accent'));
    };
    document.querySelectorAll('#px-tool-btns [data-pxtool]').forEach((btn) => {
      btn.addEventListener('click', () => {
        clearToolHighlight();
        btn.classList.add('accent');
        this.pixelEditor?.setTool(btn.dataset.pxtool);
      });
    });
    document.querySelectorAll('#px-stamp-btns [data-pxstamp]').forEach((btn) => {
      btn.addEventListener('click', () => {
        clearToolHighlight();
        btn.classList.add('accent');
        this.pixelEditor?.setStamp(btn.dataset.pxstamp);
      });
    });
    document.getElementById('btn-px-undo')?.addEventListener('click', () => this.pixelEditor?.undo());
    document.getElementById('btn-px-redo')?.addEventListener('click', () => this.pixelEditor?.redo());
    document.getElementById('btn-px-reset')?.addEventListener('click', () => this.pixelEditor?.resetTemplate());
    document.getElementById('px-mirror')?.addEventListener('change', (e) => this.pixelEditor?.setMirrorMode(e.target.checked));
    document.getElementById('px-brush-size')?.addEventListener('change', (e) => this.pixelEditor?.setBrushSize(e.target.value));
    document.getElementById('btn-px-sel-fill')?.addEventListener('click', () => this.pixelEditor?.fillSelection());
    document.getElementById('btn-px-sel-clear')?.addEventListener('click', () => this.pixelEditor?.clearSelectionPixels());
    document.getElementById('btn-px-sel-flip')?.addEventListener('click', () => this.pixelEditor?.flipSelectionH());
    document.getElementById('btn-px-sel-none')?.addEventListener('click', () => this.pixelEditor?.clearSelectionBox());
    document.getElementById('px-custom-color').addEventListener('input', (e) => this.pixelEditor?.setColor(e.target.value));
    document.getElementById('btn-px-download').addEventListener('click', () => this.pixelEditor?.downloadPng(`${this.selfNick || 'boxworld'}-skin.png`));
    document.getElementById('px-upload-input').addEventListener('change', (e) => {
      const file = e.target.files?.[0];
      if (!file) return;
      const reader = new FileReader();
      reader.onload = () => this.pixelEditor?.loadDataUrl(reader.result);
      reader.readAsDataURL(file);
    });
    document.getElementById('btn-px-apply').addEventListener('click', () => {
      if (!this.pixelEditor) return;
      const skin = { ...this._readSkinFromInputs(), pixelDataUrl: this.pixelEditor.exportDataUrl() };
      this.cb.onApplySkin(skin);
    });
    document.getElementById('btn-px-publish').addEventListener('click', () => {
      if (!this.pixelEditor) return;
      const name = document.getElementById('px-publish-name').value.trim() || (this.editingSkin?.name || `${this.selfNick}의 픽셀 스킨`);
      const skin = { ...this._readSkinFromInputs(), pixelDataUrl: this.pixelEditor.exportDataUrl() };
      this._requestSkinSave(skin, name, () => { document.getElementById('px-publish-name').value = ''; });
    });

    // Furnace take slots
    document.getElementById('furnace-input-slot').addEventListener('click', () => {
      if (this.currentFurnace?.input) {
        this.cb.send({ type: 'furnace_take', x: this.currentFurnace.x, y: this.currentFurnace.y, z: this.currentFurnace.z, slotName: 'input' });
      }
    });
    document.getElementById('furnace-fuel-slot').addEventListener('click', () => {
      if (this.currentFurnace?.fuel) {
        this.cb.send({ type: 'furnace_take', x: this.currentFurnace.x, y: this.currentFurnace.y, z: this.currentFurnace.z, slotName: 'fuel' });
      }
    });
    document.getElementById('furnace-output-slot').addEventListener('click', () => {
      if (this.currentFurnace?.output) {
        this.cb.send({ type: 'furnace_take', x: this.currentFurnace.x, y: this.currentFurnace.y, z: this.currentFurnace.z, slotName: 'output' });
      }
    });

    // Crafting tabs
    document.querySelectorAll('#supply-tabs .tab-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        document.querySelectorAll('#supply-tabs .tab-btn').forEach(b => b.classList.remove('active'));
        btn.classList.add('active');
        this.supplyCat = btn.dataset.scat || '전체';
        this._renderSupplyCatalog();
      });
    });

    document.querySelectorAll('#craft-tabs .tab-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        document.querySelectorAll('#craft-tabs .tab-btn').forEach(b => b.classList.remove('active'));
        btn.classList.add('active');
        this.craftCat = btn.dataset.cat;
        this.renderCraftModal();
      });
    });

    // Skin customizer
    document.getElementById('btn-skin-apply').addEventListener('click', () => {
      const skin = this._readSkinFromInputs();
      this.cb.onApplySkin(skin);
    });
    document.getElementById('btn-skin-random').addEventListener('click', () => {
      const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];
      const randSkin = {
        skinColor: pick(['#f5cfa0', '#ecc092', '#f7d5b0', '#d4a373', '#8d5524']),
        hairColor: pick(['#3b2416', '#1e293b', '#7c2d12', '#facc15', '#dc2626', '#6366f1']),
        shirtColor: pick(['#38bdf8', '#22c55e', '#ef4444', '#f59e0b', '#a855f7', '#ec4899', '#14b8a6']),
        pantsColor: pick(['#334155', '#1e3a8a', '#3f3f46', '#475569', '#14532d']),
        eyeColor: pick(['#0f172a', '#1d4ed8', '#15803d', '#7c2d12']),
        hatColor: Math.random() > 0.4 ? pick(['#facc15', '#ef4444', '#2563eb', '#22c55e', '#f472b6']) : '',
        blush: Math.random() > 0.4
      };
      this._loadSkinIntoInputs(randSkin);
      this.cb.onApplySkin(randSkin);
    });
    document.getElementById('btn-skin-publish').addEventListener('click', () => {
      const name = document.getElementById('sk-publish-name').value.trim() || (this.editingSkin?.name || `${this.selfNick}의 스킨`);
      const skin = { ...this._readSkinFromInputs(), pixelDataUrl: null };
      this._requestSkinSave(skin, name, () => { document.getElementById('sk-publish-name').value = ''; });
    });

    // Staff NPC editor modal actions
    document.getElementById('btn-npc-save')?.addEventListener('click', () => {
      if (!this.currentNpc) return;
      const payload = {
        name: document.getElementById('npc-name-input').value.trim(),
        pose: document.getElementById('npc-pose-select').value,
        facing: Number(document.getElementById('npc-facing-select').value) & 3,
        roundGlasses: !!document.getElementById('npc-glasses-check').checked,
        shirtColor: document.getElementById('npc-shirt-color').value,
        pantsColor: document.getElementById('npc-pants-color').value,
        hairColor: document.getElementById('npc-hair-color').value
      };
      if (this.currentNpc.isNew) {
        this.cb.send({
          type: 'npc_create',
          x: this.currentNpc.x,
          y: this.currentNpc.y,
          z: this.currentNpc.z,
          beaconX: this.currentNpc.beaconX,
          beaconY: this.currentNpc.beaconY,
          beaconZ: this.currentNpc.beaconZ,
          ...payload
        });
      } else {
        this.cb.send({
          type: 'npc_update',
          id: this.currentNpc.id,
          ...payload
        });
      }
      this.closeModal();
    });
    document.getElementById('btn-npc-delete')?.addEventListener('click', () => {
      if (!this.currentNpc || this.currentNpc.isNew) return;
      if (confirm(`"${this.currentNpc.name}" NPC를 삭제하시겠습니까?`)) {
        this.cb.send({ type: 'npc_remove', id: this.currentNpc.id });
        this.closeModal();
      }
    });

    // Chest rename
    document.getElementById('btn-chest-rename').addEventListener('click', () => {
      if (!this.currentChest) return;
      const val = document.getElementById('chest-rename-input').value.trim();
      if (!val) return;
      this.cb.send({
        type: 'chest_rename',
        x: this.currentChest.x, y: this.currentChest.y, z: this.currentChest.z,
        trainId: this.currentChest.trainId, unitIndex: this.currentChest.unitIndex,
        label: val
      });
    });

    // In-game Sign & Guestbook Board controls
    const signPostInput = document.getElementById('sign-post-input');
    const signPostCount = document.getElementById('sign-post-count');
    signPostInput?.addEventListener('input', () => {
      if (signPostCount) signPostCount.textContent = `${signPostInput.value.length}/200`;
    });
    document.getElementById('btn-sign-text-save')?.addEventListener('click', () => {
      if (!this.currentSignBoard) return;
      const text = document.getElementById('sign-text-input')?.value || '';
      const { x, y, z } = this.currentSignBoard;
      this.cb.send({ type: 'sign_update', x, y, z, text });
      document.getElementById('sign-board-title').textContent = `🪧 ${text.trim() || '표지판'}`;
    });
    document.getElementById('btn-sign-post-submit')?.addEventListener('click', () => {
      if (!this.currentSignBoard || !signPostInput) return;
      const text = signPostInput.value.trim();
      if (!text) return;
      const { x, y, z } = this.currentSignBoard;
      this.cb.send({ type: 'sign_post_add', x, y, z, text });
      signPostInput.value = '';
      if (signPostCount) signPostCount.textContent = '0/200';
    });

    // Blueprint controls
    document.getElementById('bp-move-xm').addEventListener('click', () => this.cb.projector.nudge(-1, 0, 0));
    document.getElementById('bp-move-xp').addEventListener('click', () => this.cb.projector.nudge(1, 0, 0));
    document.getElementById('bp-move-ym').addEventListener('click', () => this.cb.projector.nudge(0, -1, 0));
    document.getElementById('bp-move-yp').addEventListener('click', () => this.cb.projector.nudge(0, 1, 0));
    document.getElementById('bp-move-zm').addEventListener('click', () => this.cb.projector.nudge(0, 0, -1));
    document.getElementById('bp-move-zp').addEventListener('click', () => this.cb.projector.nudge(0, 0, 1));
    document.getElementById('bp-rotate').addEventListener('click', () => this.cb.projector.rotate());
    document.getElementById('bp-clear').addEventListener('click', () => this.cb.projector.clear());

    document.getElementById('bp-set-pos1').addEventListener('click', () => {
      this.bpPos1 = this.cb.getPlayerBlockPos();
      document.getElementById('bp-pos1-label').textContent = `(${this.bpPos1.x}, ${this.bpPos1.y}, ${this.bpPos1.z})`;
    });
    document.getElementById('bp-set-pos2').addEventListener('click', () => {
      this.bpPos2 = this.cb.getPlayerBlockPos();
      document.getElementById('bp-pos2-label').textContent = `(${this.bpPos2.x}, ${this.bpPos2.y}, ${this.bpPos2.z})`;
    });
    document.getElementById('bp-capture-btn').addEventListener('click', () => {
      if (!this.bpPos1 || !this.bpPos2) return this.toast('Pos1과 Pos2를 먼저 지정해주세요.', 'warn');
      const name = document.getElementById('bp-new-name').value.trim() || '새 설계도';
      this.cb.send({ type: 'blueprint_capture', name, pos1: this.bpPos1, pos2: this.bpPos2 });
      document.getElementById('bp-new-name').value = '';
    });

    // Admin controls
    document.getElementById('reg-set-pos1').addEventListener('click', () => {
      this.regPos1 = this.cb.getPlayerBlockPos();
      document.getElementById('reg-pos1-label').textContent = `(${this.regPos1.x}, ${this.regPos1.y}, ${this.regPos1.z})`;
    });
    document.getElementById('reg-set-pos2').addEventListener('click', () => {
      this.regPos2 = this.cb.getPlayerBlockPos();
      document.getElementById('reg-pos2-label').textContent = `(${this.regPos2.x}, ${this.regPos2.y}, ${this.regPos2.z})`;
    });
    document.getElementById('btn-reg-add').addEventListener('click', () => {
      if (!this.regPos1 || !this.regPos2) return this.toast('Pos1과 Pos2를 먼저 지정해주세요.', 'warn');
      const name = document.getElementById('reg-name-input').value.trim() || '보호 구역';
      this.cb.send({ type: 'region_add', name, pos1: this.regPos1, pos2: this.regPos2 });
      document.getElementById('reg-name-input').value = '';
    });
    document.getElementById('toggle-region-boxes').addEventListener('change', (e) => {
      this.cb.regionVis.setVisible(e.target.checked);
    });

    // Chat
    const chatForm = document.getElementById('chat-form');
    const chatInput = document.getElementById('chat-input');
    chatForm.addEventListener('submit', (e) => {
      e.preventDefault();
      const text = chatInput.value.trim();
      chatInput.value = '';
      this.closeChat();
      if (text === '/관리자' || text === '/관리자모드') {
        this.cb.send({ type: 'chat', text });
        return;
      }
      if (text) this.cb.send({ type: 'chat', text });
    });
  }

  _initDraggablePopups() {
    let topZ = 80;
    const makeDraggable = (panel, handle) => {
      if (!panel || !handle || handle.dataset.dragBound) return;
      handle.dataset.dragBound = '1';
      handle.classList.add('draggable-handle');

      let dragging = false;
      let startX = 0, startY = 0;
      let origLeft = 0, origTop = 0;

      handle.addEventListener('pointerdown', (e) => {
        if (e.button !== undefined && e.button !== 0) return;
        if (e.target.closest('button, input, select, textarea, a')) return;
        dragging = true;
        e.preventDefault();
        e.stopPropagation();

        const rect = panel.getBoundingClientRect();
        origLeft = rect.left;
        origTop = rect.top;
        startX = e.clientX;
        startY = e.clientY;

        panel.style.position = 'fixed';
        panel.style.left = `${origLeft}px`;
        panel.style.top = `${origTop}px`;
        panel.style.right = 'auto';
        panel.style.bottom = 'auto';
        panel.style.margin = '0';
        panel.style.transform = 'none';
        if (panel.classList.contains('floating-popup') || panel.id === 'elevator-hud' || panel.id === 'train-hud') {
          panel.style.zIndex = String(++topZ);
        }
        handle.classList.add('dragging');
        try { handle.setPointerCapture(e.pointerId); } catch {}
      });

      handle.addEventListener('pointermove', (e) => {
        if (!dragging) return;
        e.preventDefault();
        const dx = e.clientX - startX;
        const dy = e.clientY - startY;
        const rect = panel.getBoundingClientRect();
        const maxLeft = Math.max(4, window.innerWidth - Math.min(rect.width, 120));
        const maxTop = Math.max(4, window.innerHeight - 44);
        const nextLeft = Math.max(-rect.width + 80, Math.min(maxLeft, origLeft + dx));
        const nextTop = Math.max(4, Math.min(maxTop, origTop + dy));
        panel.style.left = `${Math.round(nextLeft)}px`;
        panel.style.top = `${Math.round(nextTop)}px`;
      });

      const endDrag = (e) => {
        if (!dragging) return;
        dragging = false;
        handle.classList.remove('dragging');
        try { handle.releasePointerCapture(e.pointerId); } catch {}
      };
      handle.addEventListener('pointerup', endDrag);
      handle.addEventListener('pointercancel', endDrag);
    };

    // 1. All non-blocking floating popups (Map [M], Emote [E], Brush [H])
    document.querySelectorAll('.floating-popup').forEach((pop) => {
      const hdr = pop.querySelector('.modal-header') || pop;
      makeDraggable(pop, hdr);
    });
    // 2. All full modals' inner dialog boxes (Bag, Craft, Skin, Blueprint, Settings, Admin, Chest, Furnace, Sign Board, NPC)
    document.querySelectorAll('.modal > .modal-box').forEach((box) => {
      const hdr = box.querySelector('.modal-header');
      if (hdr) makeDraggable(box, hdr);
    });
    // 3. Floating HUD control cards (Elevator / Helicopter HUD, Train HUD)
    const elevHud = document.getElementById('elevator-hud');
    if (elevHud) makeDraggable(elevHud, elevHud.querySelector('.elev-hud-header') || elevHud.firstElementChild || elevHud);
    const trainHud = document.getElementById('train-hud');
    if (trainHud) makeDraggable(trainHud, trainHud.querySelector('.elev-hud-header') || trainHud.firstElementChild || trainHud);
  }

  _loadSkinIntoInputs(skin) {
    if (!skin) return;
    document.getElementById('sk-skin').value = skin.skinColor || '#f5cfa0';
    document.getElementById('sk-hair').value = skin.hairColor || '#3b2416';
    document.getElementById('sk-shirt').value = skin.shirtColor || '#38bdf8';
    document.getElementById('sk-pants').value = skin.pantsColor || '#334155';
    document.getElementById('sk-eye').value = skin.eyeColor || '#0f172a';
    document.getElementById('sk-hat').value = skin.hatColor || '#facc15';
    document.getElementById('sk-hat-on').checked = !!skin.hatColor;
    document.getElementById('sk-blush').checked = !!skin.blush;
  }

  _readSkinFromInputs() {
    return {
      skinColor: document.getElementById('sk-skin').value,
      hairColor: document.getElementById('sk-hair').value,
      shirtColor: document.getElementById('sk-shirt').value,
      pantsColor: document.getElementById('sk-pants').value,
      eyeColor: document.getElementById('sk-eye').value,
      hatColor: document.getElementById('sk-hat-on').checked ? document.getElementById('sk-hat').value : '',
      blush: document.getElementById('sk-blush').checked
    };
  }

  updateVitals(hp, hunger) {
    this.hp = Math.max(0, Math.min(20, hp));
    this.hunger = Math.max(0, Math.min(20, hunger));
    document.getElementById('hud-hp').textContent = `❤️ ${this.hp} / 20`;
    document.getElementById('hud-hunger').textContent = `🍎 ${this.hunger} / 20`;
  }

  setMiningProgress() {
    // Replaced by 3D crack-stage texture & break particle animation on the block itself!
  }

  openChat() {
    if (this.openModalId) return;
    this.chatOpen = true;
    if (document.pointerLockElement) document.exitPointerLock();
    document.getElementById('chat-form').classList.remove('hidden');
    document.getElementById('chat-hint').classList.add('hidden');
    document.getElementById('chat-input').focus();
  }

  closeChat() {
    this.chatOpen = false;
    document.getElementById('chat-form').classList.add('hidden');
    document.getElementById('chat-hint').classList.remove('hidden');
    document.getElementById('chat-input').blur();
  }

  toggleModal(id) {
    if (id === 'modal-map') { this.toggleMapPopup(); return; }
    if (id === 'modal-emote') { this.toggleEmotePopup(); return; }
    if (this.openModalId === id) this.closeModal();
    else this.openModal(id);
  }

  toggleMapPopup() {
    if (this.mapPopupOpen) this.closeMapPopup();
    else this.openMapPopup();
  }

  openMapPopup() {
    this.mapPopupOpen = true;
    if (document.pointerLockElement) document.exitPointerLock();
    document.getElementById('modal-map')?.classList.remove('hidden');
    this.renderMinimap();
    if (this._mapTimer) clearInterval(this._mapTimer);
    this._mapTimer = setInterval(() => {
      if (this.mapPopupOpen) this.renderMinimap();
    }, 350);
  }

  closeMapPopup() {
    this.mapPopupOpen = false;
    document.getElementById('modal-map')?.classList.add('hidden');
    if (this._mapTimer) { clearInterval(this._mapTimer); this._mapTimer = null; }
  }

  toggleEmotePopup() {
    if (this.emotePopupOpen) this.closeEmotePopup();
    else this.openEmotePopup();
  }

  openEmotePopup() {
    this.emotePopupOpen = true;
    if (document.pointerLockElement) document.exitPointerLock();
    document.getElementById('modal-emote')?.classList.remove('hidden');
  }

  closeEmotePopup() {
    this.emotePopupOpen = false;
    document.getElementById('modal-emote')?.classList.add('hidden');
  }

  openModal(id) {
    this.closeChat();
    if (this.openModalId && this.openModalId !== id) {
      document.getElementById(this.openModalId).classList.add('hidden');
      if (this.openModalId === 'modal-chest') {
        this.cb.send({ type: 'chest_close' });
        this.currentChest = null;
      }
      if (this.openModalId === 'modal-furnace') {
        this.cb.send({ type: 'furnace_close' });
        this.currentFurnace = null;
      }
    }
    this.openModalId = id;
    this.moveSourceIdx = null;
    if (document.pointerLockElement) document.exitPointerLock();
    document.getElementById(id).classList.remove('hidden');
    if (id === 'modal-bag') this.renderBagModal();
    if (id === 'modal-craft') this.renderCraftModal();
    if (id === 'modal-skin') this.renderSkinGallery();
    if (id === 'modal-blueprint') this.renderBlueprints();
    if (id === 'modal-admin') { this.renderRegions(); this.renderAdminPlayers(); }
    if (id === 'modal-map') this.renderMinimap();
    if (id === 'modal-job-fridge') this.renderJobFridge();
    if (id === 'modal-job-mixer') this.renderJobMixer();
    this.cb.onModalChange(true);
  }

  closeModal() {
    if (!this.openModalId) return;
    const prev = this.openModalId;
    document.getElementById(prev).classList.add('hidden');
    this.openModalId = null;
    this.moveSourceIdx = null;
    if (prev === 'modal-chest') {
      this.cb.send({ type: 'chest_close' });
      this.currentChest = null;
    }
    if (prev === 'modal-furnace') {
      this.cb.send({ type: 'furnace_close' });
      this.currentFurnace = null;
    }
    this.cb.onModalChange(false);
  }

  updateTools(tools) {
    this.tools = tools || null;
    if (!this.tools) this.usingTool = false;
    this.renderHotbar();
    this.cb.onActiveSlotChange(this.getActiveItemId());
    if (this.openModalId === 'modal-bag') this.renderBagModal();
  }

  findBestToolSlot(toolType) {
    if (this.tools && this.tools[toolType]) {
      const id = this.tools[toolType];
      const def = this.catalog[id];
      return { index: -1, block: id, tier: def?.tier || 0, slot: { block: id, count: 1 }, fromToolbelt: true };
    }
    let best = null;
    for (let i = 0; i < this.bag.length; i++) {
      const s = this.bag[i];
      if (!s || !s.block) continue;
      const def = this.catalog[s.block];
      if (def && def.kind === 'tool' && def.toolType === toolType) {
        if (!best || (def.tier || 0) > best.tier) {
          best = { index: i, block: s.block, tier: def.tier || 0, slot: s };
        }
      }
    }
    return best;
  }

  pressToolSwitchQ() {
    if (this.worldMode === 'job') return;
    this.usingCut = false;
    if (!this.usingTool) {
      // Switch from block/empty -> last-used tool (or first owned tool in order)
      let found = this.findBestToolSlot(this.lastToolType);
      if (!found) {
        for (const t of TOOL_ORDER) {
          found = this.findBestToolSlot(t);
          if (found) { this.lastToolType = t; break; }
        }
      }
      if (!found) {
        this.toast('보유한 도구가 없습니다. (R키로 제작)', 'warn');
        return;
      }
      this.usingTool = true;
      this.renderHotbar();
      this.cb.onActiveSlotChange(this.getActiveItemId());
      return;
    }

    // Already holding a tool -> cycle pickaxe -> axe -> shovel -> hoe
    const curIdx = TOOL_ORDER.indexOf(this.lastToolType);
    for (let step = 1; step <= TOOL_ORDER.length; step++) {
      const nextType = TOOL_ORDER[(curIdx + step) % TOOL_ORDER.length];
      const found = this.findBestToolSlot(nextType);
      if (found) {
        this.lastToolType = nextType;
        this.renderHotbar();
        this.cb.onActiveSlotChange(this.getActiveItemId());
        return;
      }
    }
  }

  setActiveSlot(idx) {
    this.usingTool = false;
    this.usingCut = false;
    this.activeSlot = ((idx % 9) + 9) % 9;
    this.renderHotbar();
    this.cb.onActiveSlotChange(this.getActiveItemId());
  }

  updateCutSlot(cutSlot, autoEquip = false) {
    this.cutSlot = cutSlot || null;
    if (!this.cutSlot) this.usingCut = false;
    else if (autoEquip) {
      this.usingTool = false;
      this.usingCut = true;
    }
    this.renderHotbar();
    this.cb.onActiveSlotChange(this.getActiveItemId());
  }

  isUsingCutSlot() {
    return !!(this.usingCut && this.cutSlot && this.cutSlot.block);
  }

  pressCutSlotC() {
    if (this.worldMode === 'job') return 'blocked';
    if (!this.cutSlot || !this.cutSlot.block) return 'empty';
    this.usingTool = false;
    this.usingCut = !this.usingCut;
    this.renderHotbar();
    this.cb.onActiveSlotChange(this.getActiveItemId());
    return this.usingCut ? 'equipped' : 'unequipped';
  }

  getActiveToolType() {
    if (!this.usingTool) return null;
    if (this.tools && this.tools[this.lastToolType]) return this.lastToolType;
    return null;
  }

  getActiveBagIndex() {
    if (this.usingTool) {
      const found = this.findBestToolSlot(this.lastToolType);
      if (found) return found.fromToolbelt ? this.activeSlot : found.index;
      this.usingTool = false;
    }
    return this.activeSlot;
  }

  getActiveItemId() {
    if (this.usingCut && this.cutSlot?.block) return this.cutSlot.block;
    if (this.usingTool) {
      const found = this.findBestToolSlot(this.lastToolType);
      if (found) return found.block;
      this.usingTool = false;
    }
    return this.bag[this.activeSlot]?.block || null;
  }

  updateBag(bag) {
    this.bag = bag || [];
    this.renderHotbar();
    this.cb.onActiveSlotChange(this.getActiveItemId());
    if (this.openModalId === 'modal-bag') this.renderBagModal();
    if (this.openModalId === 'modal-craft') this.renderCraftModal();
    if (this.openModalId === 'modal-chest') this.renderChestModal();
    if (this.openModalId === 'modal-furnace') this.renderFurnaceModal();
    if (this.openModalId === 'modal-job-mixer') this.renderJobMixer();
    if (this.worldMode === 'job') this.renderJobHUD();
  }

  _countInBag(itemId) {
    let total = 0;
    for (const s of this.bag) if (s && s.block === itemId) total += s.count;
    return total;
  }

  _makeSlotEl(slotData, opts = {}) {
    const el = document.createElement('div');
    el.className = 'slot';
    if (opts.active) el.classList.add('active');
    if (opts.selectedMove) el.classList.add('selected-move');

    if (opts.keyLabel !== undefined) {
      const k = document.createElement('span');
      k.className = 'slot-key';
      k.textContent = opts.keyLabel;
      el.appendChild(k);
    }

    if (slotData && slotData.block && slotData.count > 0) {
      const img = document.createElement('img');
      img.src = this.textures.getIcon(slotData.block);
      img.alt = slotData.block;
      el.appendChild(img);

      if (slotData.count > 1) {
        const cnt = document.createElement('span');
        cnt.className = 'slot-count';
        cnt.textContent = slotData.count;
        el.appendChild(cnt);
      }
      el.title = `${this.catalog[slotData.block]?.name || slotData.block} (${slotData.count})`;
    }
    return el;
  }

  renderHotbar() {
    const container = document.getElementById('hotbar');
    container.innerHTML = '';

    // Dedicated [Q] Tool Quick-Switch slot (left of hotbar 1..9; shown in center for admins with Sabo Sword!)
    if (this.worldMode !== 'job' && (this.worldMode !== 'center' || this.isAdmin)) {
      const bestTool = this.findBestToolSlot(this.lastToolType)
        || TOOL_ORDER.map(t => this.findBestToolSlot(t)).find(Boolean);
      const qEl = this._makeSlotEl(bestTool?.slot || null, {
        active: this.usingTool && !!bestTool,
        keyLabel: 'Q'
      });
      qEl.classList.add('tool-q-slot');
      qEl.title = 'Q키: 도구·무기 꺼내기 / 순환 (곡괭이→도끼→삽→괭이→칼→활→총)';
      qEl.addEventListener('click', () => this.pressToolSwitchQ());
      container.appendChild(qEl);
    }

    // Dedicated [X] Cut-and-Move Clipboard slot (right next to [Q]!)
    if (this.worldMode !== 'job') {
      const cSlotData = this.cutSlot?.block ? { block: this.cutSlot.block, count: 1 } : null;
      const cEl = this._makeSlotEl(cSlotData, {
        active: this.usingCut && !!cSlotData,
        keyLabel: 'X'
      });
      cEl.classList.add('tool-q-slot');
      cEl.title = this.cutSlot?.block
        ? `X키: 잘라낸 [${this.catalog[this.cutSlot.block]?.name || this.cutSlot.block}] 꺼내기/넣기 (3초 길게 누르면 삭제)`
        : 'X키: 잘라내기/이동 슬롯 (비어 있음)';
      let holdTimer = null;
      let hintTimer = null;
      let holdCleared = false;
      const cancelHold = () => {
        if (holdTimer) { clearTimeout(holdTimer); holdTimer = null; }
        if (hintTimer) { clearTimeout(hintTimer); hintTimer = null; }
      };
      cEl.addEventListener('pointerdown', (e) => {
        if (e.button !== undefined && e.button !== 0) return;
        holdCleared = false;
        cancelHold();
        if (this.cutSlot?.block) {
          hintTimer = setTimeout(() => {
            this.toast('⏳ 3초간 길게 누르면 [X] 슬롯 블록이 삭제됩니다...', 'info');
          }, 600);
          holdTimer = setTimeout(() => {
            holdCleared = true;
            cancelHold();
            if (this.cb.onCutClear) this.cb.onCutClear();
          }, 3000);
        }
      });
      cEl.addEventListener('pointerup', () => cancelHold());
      cEl.addEventListener('pointerleave', () => cancelHold());
      cEl.addEventListener('pointercancel', () => cancelHold());
      cEl.addEventListener('click', () => {
        if (holdCleared) { holdCleared = false; return; }
        if (this.cb.onCutKey) this.cb.onCutKey();
      });
      container.appendChild(cEl);
    }

    for (let i = 0; i < 9; i++) {
      const el = this._makeSlotEl(this.bag[i], {
        active: !this.usingTool && !this.usingCut && i === this.activeSlot,
        keyLabel: i + 1
      });
      el.addEventListener('click', () => this.setActiveSlot(i));
      container.appendChild(el);
    }

    const heldId = this.getActiveItemId();
    const cur = this.usingCut
      ? (heldId ? { block: heldId, count: 1 } : null)
      : this.usingTool
        ? (heldId ? { block: heldId, count: 1 } : null)
        : this.bag[this.activeSlot];
    const def = cur ? this.catalog[cur.block] : null;
    document.getElementById('hotbar-label').textContent = def
      ? `${this.usingCut ? '[X 이동] ' : (this.usingTool ? '[Q 도구] ' : '')}${def.name}${cur.count > 1 ? ` (${cur.count}개)` : ''}`
      : '맨손 (Q 도구 · X 잘라내기 · E 가방)';
  }

  renderBagModal() {
    const toolsGrid = document.getElementById('bag-tools-grid');
    if (toolsGrid) {
      toolsGrid.innerHTML = '';
      const activeTypes = TOOL_ORDER.filter(t => (t !== 'sword' || this.tools?.sword) && (t !== 'bow' || this.tools?.bow) && (t !== 'gun' || this.tools?.gun));
      toolsGrid.style.gridTemplateColumns = `repeat(${activeTypes.length}, 48px)`;
      for (const t of activeTypes) {
        const found = this.findBestToolSlot(t);
        const el = this._makeSlotEl(found?.slot || null, {
          active: this.usingTool && this.lastToolType === t,
          keyLabel: 'Q'
        });
        el.classList.add('tool-q-slot');
        el.addEventListener('click', () => {
          if (!found) return;
          this.lastToolType = t;
          this.usingTool = true;
          this.renderHotbar();
          this.renderBagModal();
          this.cb.onActiveSlotChange(this.getActiveItemId());
        });
        toolsGrid.appendChild(el);
      }
    }

    const mainGrid = document.getElementById('bag-grid');
    const hotGrid = document.getElementById('bag-hotbar-grid');
    mainGrid.innerHTML = '';
    hotGrid.innerHTML = '';

    const bindBagSlot = (el, idx) => {
      el.addEventListener('click', () => {
        if (this.moveSourceIdx === null) {
          if (this.bag[idx]) { this.moveSourceIdx = idx; this.renderBagModal(); }
        } else {
          if (this.moveSourceIdx !== idx) {
            this.cb.send({ type: 'bag_move', fromIndex: this.moveSourceIdx, toIndex: idx });
          }
          this.moveSourceIdx = null;
          this.renderBagModal();
        }
      });
      el.addEventListener('contextmenu', (e) => {
        e.preventDefault();
        if (this.bag[idx]) this.cb.send({ type: 'bag_clear_slot', index: idx });
      });
    };

    for (let i = 9; i < 36; i++) {
      const el = this._makeSlotEl(this.bag[i], { selectedMove: this.moveSourceIdx === i });
      bindBagSlot(el, i);
      mainGrid.appendChild(el);
    }
    for (let i = 0; i < 9; i++) {
      const el = this._makeSlotEl(this.bag[i], { keyLabel: i + 1, selectedMove: this.moveSourceIdx === i });
      bindBagSlot(el, i);
      hotGrid.appendChild(el);
    }
  }

  setServerConfig(cfg) {
    if (cfg && typeof cfg === 'object') {
      this.serverConfig = {
        supplyEnabled: !!cfg.supplyEnabled,
        unlimitedBlocks: !!cfg.unlimitedBlocks,
        saboSwordEnabled: !!cfg.saboSwordEnabled
      };
    }
    const elSup = document.getElementById('adm-toggle-supply');
    const elUnl = document.getElementById('adm-toggle-unlimited');
    const elSabo = document.getElementById('adm-toggle-sabo');
    if (elSup) elSup.checked = this.serverConfig.supplyEnabled;
    if (elUnl) elUnl.checked = this.serverConfig.unlimitedBlocks;
    if (elSabo) elSabo.checked = this.serverConfig.saboSwordEnabled;
    const selSkin = document.getElementById('adm-monster-skin');
    if (selSkin && this.serverConfig.monsterSkin) selSkin.value = this.serverConfig.monsterSkin;
    const selZCol = document.getElementById('adm-zombie-color');
    if (selZCol && this.serverConfig.monsterZombieColor) selZCol.value = this.serverConfig.monsterZombieColor;
    if (this.textures) this._renderSupplyCatalog();
  }

  _renderSupplyCatalog() {
    const sec = document.getElementById('bag-supply-section');
    const titleEl = document.getElementById('supply-section-title');
    const grid = document.getElementById('supply-grid');
    if (!grid) return;
    grid.innerHTML = '';

    const showFull = !!this.serverConfig.supplyEnabled;
    const showAdminOnly = !showFull && this.isAdmin;
    if (sec) sec.classList.toggle('hidden', !showFull && !showAdminOnly);
    if (!showFull && !showAdminOnly) return;

    if (titleEl) {
      titleEl.textContent = showFull
        ? '🧱 건축 보급함 (모든 아이템 보급 ON)'
        : '🛡️ 관리자 전용 비콘 보급함';
    }

    const tabsEl = document.getElementById('supply-tabs');
    if (tabsEl) tabsEl.classList.toggle('hidden', !showFull);

    const supplyGroups = {
      건축: [
        'stone', 'cobble', 'planks', 'brick', 'glass', 'invisible_block', 'wood', 'grass', 'dirt', 'sand',
        'slab_metal', 'slab_wood', 'slab_stone', 'slab_white', 'slab_carpet',
        'wool_white', 'wool_red', 'wool_blue', 'wool_yellow'
      ],
      문계단: [
        'door_closed', 'door_stone_closed', 'door_iron_closed', 'door_glass_closed',
        'stairs_wood', 'stairs_cobble', 'stairs_brick', 'stairs_stone',
        'ladder', 'lamp', 'torch', 'sign', 'sign_fixed'
      ],
      가구: [
        'furn_aquarium', 'furn_broom', 'furn_bookshelf', 'furn_wall_clock',
        'furn_floor_lamp', 'furn_cushion', 'furn_flower_vase', 'furn_home_fridge',
        'furn_office_desk', 'furn_office_chair', 'furn_white_table', 'furn_partition', 'furn_cabinet',
        'furn_potted_plant', 'furn_cafe_table', 'furn_sofa', 'furn_tv_screen', 'furn_ceiling_ac',
        'furn_toilet_closed', 'furn_urinal', 'fire_hydrant', 'bed', 'chest', 'furnace'
      ],
      버튼: [
        'btn_white', 'btn_red', 'btn_blue', 'btn_yellow', 'btn_green', 'btn_metal',
        'redstone_wire', 'lever_off', 'pressure_plate', 'redstone_lamp_off'
      ],
      기차: [
        'rail_straight', 'rail_curve', 'rail_cross', 'rail_branch', 'rail_xbranch',
        'rail_up', 'rail_down',
        'rail_card_red', 'rail_card_yellow', 'rail_card_green',
        'rail_signal', 'rail_gate_open', 'invisible_block',
        'train_engine', 'train_car'
      ],
      지하철: [
        'subway_gate_closed', 'psd_closed', 'escalator_up', 'escalator_down',
        'sign_fixed', 'stairs_stone', 'lamp', 'glass',
        'wool_yellow', 'wool_white', 'stone', 'cobble'
      ],
      특수: [
        ...(this.isAdmin ? ['protect_beacon', 'stealth_beacon', 'npc_beacon', 'warp_beacon'] : []),
        'arrow_basic', 'arrow_iron', 'arrow_gold', 'arrow_diamond',
        'seaweed', 'coral_pink', 'coral_blue',
        'tnt', 'flatten_bomb', 'fill_bomb', 'water_bomb', 'fuse', 'detonator',
        'portal', 'jumppad', 'sapling', 'wheat_seeds'
      ]
    };

    const supplyAllow = showFull
      ? (this.supplyCat && this.supplyCat !== '전체' && supplyGroups[this.supplyCat]
          ? supplyGroups[this.supplyCat]
          : Array.from(new Set([
              ...(this.isAdmin ? ['protect_beacon', 'stealth_beacon', 'npc_beacon', 'warp_beacon'] : []),
              ...supplyGroups.건축,
              ...supplyGroups.문계단,
              ...supplyGroups.가구,
              ...supplyGroups.버튼,
              ...supplyGroups.기차,
              ...supplyGroups.지하철,
              ...supplyGroups.특수.filter(id => id !== 'protect_beacon' && id !== 'stealth_beacon' && id !== 'npc_beacon')
            ])))
      : ['protect_beacon', 'stealth_beacon', 'npc_beacon'];
    for (const id of supplyAllow) {
      const def = this.catalog[id];
      if (!def) continue;
      const btn = document.createElement('div');
      btn.className = 'supply-item';
      const img = document.createElement('img');
      img.src = this.textures.getIcon(def.id);
      const span = document.createElement('span');
      span.textContent = def.name;
      btn.append(img, span);
      btn.addEventListener('click', () => {
        const amt = def.id === 'detonator' ? 1 : (def.id === 'chest' ? 2 : 32);
        this.cb.send({ type: 'bag_supply', block: def.id, count: amt });
      });
      grid.appendChild(btn);
    }
  }

  renderCraftModal() {
    const list = document.getElementById('craft-list');
    list.innerHTML = '';
    const filtered = this.craftCat === '전체'
      ? this.recipes
      : this.recipes.filter(r => r.category === this.craftCat);

    for (const r of filtered) {
      const outDef = this.catalog[r.out.item];
      if (!outDef) continue;
      let maxTimes = 64;
      const reqTexts = r.in.map((req) => {
        const have = this._countInBag(req.item);
        maxTimes = Math.min(maxTimes, Math.floor(have / req.count));
        const name = this.catalog[req.item]?.name || req.item;
        return `${name} ${req.count} / ${have}`;
      });
      const canCraft = maxTimes >= 1;
      const isBatchable = outDef.stackable !== 1 && maxTimes > 1;

      const card = document.createElement('div');
      card.className = `craft-card${canCraft ? ' can-craft' : ''}${isBatchable ? ' batch-card' : ''}`;

      const info = document.createElement('div');
      info.className = 'craft-info';
      const img = document.createElement('img');
      img.src = this.textures.getIcon(r.out.item);
      const txt = document.createElement('div');
      txt.innerHTML = `<div class="craft-name">${this._esc(outDef.name)} <span class="craft-mult">×${r.out.count}</span></div><div class="craft-reqs">${reqTexts.join(' · ')}</div>`;
      info.append(img, txt);

      if (isBatchable) {
        let qty = 1;
        const ctrl = document.createElement('div');
        ctrl.className = 'craft-batch-row';

        const btnMinus = document.createElement('button');
        btnMinus.className = 'btn-sm craft-qty-btn';
        btnMinus.textContent = '−';

        const qtySpan = document.createElement('span');
        qtySpan.className = 'craft-qty-val';
        qtySpan.textContent = String(qty);

        const btnPlus = document.createElement('button');
        btnPlus.className = 'btn-sm craft-qty-btn';
        btnPlus.textContent = '+';

        const btnMax = document.createElement('button');
        btnMax.className = 'btn-sm';
        btnMax.textContent = `최대 ${maxTimes}`;

        const btnMake = document.createElement('button');
        btnMake.className = 'btn-sm accent craft-make-btn';
        btnMake.textContent = `${qty * r.out.count}개 만들기`;

        const syncQty = () => {
          qty = Math.max(1, Math.min(maxTimes, qty));
          qtySpan.textContent = String(qty);
          btnMake.textContent = `${qty * r.out.count}개 만들기`;
        };
        btnMinus.addEventListener('click', () => { qty--; syncQty(); });
        btnPlus.addEventListener('click', () => { qty++; syncQty(); });
        btnMax.addEventListener('click', () => { qty = maxTimes; syncQty(); });
        btnMake.addEventListener('click', () => {
          this.cb.send({ type: 'craft', recipeId: r.id, times: qty });
        });

        ctrl.append(btnMinus, qtySpan, btnPlus, btnMax, btnMake);
        card.append(info, ctrl);
      } else {
        const btn = document.createElement('button');
        btn.className = `btn-sm${canCraft ? ' accent' : ''}`;
        btn.textContent = canCraft ? `${r.out.count}개 만들기` : '제작';
        btn.disabled = !canCraft;
        btn.addEventListener('click', () => {
          this.cb.send({ type: 'craft', recipeId: r.id, times: 1 });
        });
        card.append(info, btn);
      }

      list.appendChild(card);
    }
  }

  setSkins(list) {
    this.skins = list || [];
    if (this.openModalId === 'modal-skin') this.renderSkinGallery();
  }

  renderSkinGallery() {
    const grid = document.getElementById('skin-gallery');
    grid.innerHTML = '';
    for (const entry of this.skins) {
      const s = entry.skin || {};
      const card = document.createElement('div');
      card.className = 'skin-card';
      const previewHtml = s.pixelDataUrl
        ? `<img src="${s.pixelDataUrl}" class="skin-pixel-thumb" alt="pixel skin" />`
        : `<div class="skin-avatar-mini">
            ${s.hatColor ? `<div class="sk-m-hat" style="background:${this._esc(s.hatColor)}"></div>` : ''}
            <div class="sk-m-head" style="background:${this._esc(s.skinColor || '#f5cfa0')};border-top:5px solid ${this._esc(s.hairColor || '#3b2416')}"></div>
            <div class="sk-m-body" style="background:${this._esc(s.shirtColor || '#38bdf8')}"></div>
            <div class="sk-m-legs" style="background:${this._esc(s.pantsColor || '#334155')}"></div>
          </div>`;
      card.innerHTML = `
        ${previewHtml}
        <div class="skin-card-name">${this._esc(entry.name)}</div>
        <div class="skin-card-author">${this._esc(entry.author)} · ❤️ ${entry.likes || 0}</div>
      `;
      const row = document.createElement('div');
      row.className = 'btn-row';
      const wearBtn = document.createElement('button');
      wearBtn.className = 'btn-sm accent';
      wearBtn.textContent = '입기';
      wearBtn.addEventListener('click', () => {
        this._loadSkinIntoInputs(s);
        if (s.pixelDataUrl && this.pixelEditor) this.pixelEditor.loadDataUrl(s.pixelDataUrl);
        this.cb.onApplySkin(s);
      });
      const editBtn = document.createElement('button');
      editBtn.className = 'btn-sm';
      editBtn.textContent = '✏️ 편집';
      editBtn.addEventListener('click', () => {
        this._loadSkinForEdit(entry);
      });
      const likeBtn = document.createElement('button');
      likeBtn.className = 'btn-sm';
      likeBtn.textContent = '♥';
      likeBtn.addEventListener('click', () => this.cb.send({ type: 'skin_like', id: entry.id }));
      row.append(wearBtn, editBtn, likeBtn);
      card.appendChild(row);
      grid.appendChild(card);
    }
  }

  openFurnaceData(furnace) {
    this.currentFurnace = furnace;
    if (this.openModalId !== 'modal-furnace') this.openModal('modal-furnace');
    this.renderFurnaceModal();
  }

  _fillSingleSlot(el, slotData) {
    el.innerHTML = '';
    if (slotData && slotData.block && slotData.count > 0) {
      const img = document.createElement('img');
      img.src = this.textures.getIcon(slotData.block);
      el.appendChild(img);
      const cnt = document.createElement('span');
      cnt.className = 'slot-count';
      cnt.textContent = slotData.count;
      el.appendChild(cnt);
      el.title = `${this.catalog[slotData.block]?.name || slotData.block} (${slotData.count})`;
    } else {
      el.title = '';
    }
  }

  renderFurnaceModal() {
    if (!this.currentFurnace) return;
    const f = this.currentFurnace;
    this._fillSingleSlot(document.getElementById('furnace-input-slot'), f.input);
    this._fillSingleSlot(document.getElementById('furnace-fuel-slot'), f.fuel);
    this._fillSingleSlot(document.getElementById('furnace-output-slot'), f.output);

    const flame = document.getElementById('furnace-flame');
    flame.classList.toggle('burning', (f.burnLeft || 0) > 0);
    document.getElementById('furnace-status').textContent = (f.burnLeft || 0) > 0
      ? `제련 중... (${Math.round(((f.progress || 0) / 3) * 100)}%)`
      : '재료와 연료를 넣으세요';

    const bagGrid = document.getElementById('furnace-bag-grid');
    bagGrid.innerHTML = '';
    for (let i = 0; i < 36; i++) {
      const slot = this.bag[i];
      const el = this._makeSlotEl(slot, i < 9 ? { keyLabel: i + 1 } : {});
      el.addEventListener('click', () => {
        if (!slot) return;
        const target = SMELT_INPUTS.has(slot.block) ? 'input' : FUEL_ITEMS.has(slot.block) ? 'fuel' : null;
        if (!target) {
          this.toast('🔥 화로에는 원석·모래·조약돌·생고기 또는 연료(석탄/나무)만 넣을 수 있습니다.', 'warn');
          return;
        }
        this.cb.send({ type: 'furnace_put', x: f.x, y: f.y, z: f.z, target, bagIndex: i });
      });
      bagGrid.appendChild(el);
    }
  }

  openNpcEditor(npc) {
    if (!npc) return;
    this.currentNpc = npc;
    const titleEl = document.querySelector('#modal-npc h2');
    if (titleEl) titleEl.textContent = npc.isNew ? '🧑‍💼 새 직원 NPC 배치 (비컨)' : '🧑‍💼 직원 NPC 설정';
    const delBtn = document.getElementById('btn-npc-delete');
    if (delBtn) delBtn.style.visibility = npc.isNew ? 'hidden' : 'visible';
    const nameInp = document.getElementById('npc-name-input');
    nameInp.value = npc.name || '';
    document.getElementById('npc-pose-select').value = npc.pose === 'standing' ? 'standing' : 'seated';
    document.getElementById('npc-facing-select').value = String((npc.facing ?? 0) & 3);
    document.getElementById('npc-glasses-check').checked = !!npc.roundGlasses;
    document.getElementById('npc-shirt-color').value = npc.shirtColor || '#1f2937';
    document.getElementById('npc-pants-color').value = npc.pantsColor || '#111827';
    document.getElementById('npc-hair-color').value = npc.hairColor || '#18181b';
    this.openModal('modal-npc');
    setTimeout(() => nameInp?.focus(), 30);
  }

  openChestData(chest) {
    this.currentChest = chest;
    if (this.openModalId !== 'modal-chest') this.openModal('modal-chest');
    this.renderChestModal();
  }

  renderChestModal() {
    if (!this.currentChest) return;
    const c = this.currentChest;
    document.getElementById('chest-title').textContent = c.label || '보관 상자';
    document.getElementById('chest-info').textContent = c.trainId
      ? `🚃 기차 화물칸 (${c.unitIndex}번 객차) · 소유자: ${c.owner}`
      : `위치: (${c.x}, ${c.y}, ${c.z}) · 설치자: ${c.owner}`;
    document.getElementById('chest-rename-input').value = c.label || '';

    const chestGrid = document.getElementById('chest-grid');
    const bagGrid = document.getElementById('chest-bag-grid');
    chestGrid.innerHTML = '';
    bagGrid.innerHTML = '';

    for (let i = 0; i < 27; i++) {
      const slot = c.slots[i];
      const el = this._makeSlotEl(slot);
      el.addEventListener('click', (e) => {
        if (!slot) return;
        const amt = e.shiftKey ? Math.max(1, Math.ceil(slot.count / 2)) : slot.count;
        this.cb.send({ type: 'chest_transfer', x: c.x, y: c.y, z: c.z, trainId: c.trainId, unitIndex: c.unitIndex, direction: 'to_bag', fromIndex: i, amount: amt });
      });
      chestGrid.appendChild(el);
    }

    for (let i = 0; i < 36; i++) {
      const slot = this.bag[i];
      const el = this._makeSlotEl(slot, i < 9 ? { keyLabel: i + 1 } : {});
      el.addEventListener('click', (e) => {
        if (!slot) return;
        const amt = e.shiftKey ? Math.max(1, Math.ceil(slot.count / 2)) : slot.count;
        this.cb.send({ type: 'chest_transfer', x: c.x, y: c.y, z: c.z, trainId: c.trainId, unitIndex: c.unitIndex, direction: 'to_chest', fromIndex: i, amount: amt });
      });
      bagGrid.appendChild(el);
    }
  }

  setBlueprints(list) {
    this.blueprints = list || [];
    if (this.openModalId === 'modal-blueprint') this.renderBlueprints();
  }

  renderBlueprints() {
    const container = document.getElementById('bp-list');
    container.innerHTML = '';
    for (const bp of this.blueprints) {
      const row = document.createElement('div');
      row.className = 'list-row';
      const info = document.createElement('div');
      info.innerHTML = `<strong>${this._esc(bp.name)}</strong><div class="list-meta">작성자: ${this._esc(bp.author)} · ${bp.blocks.length}블록</div>`;
      const actions = document.createElement('div');
      actions.className = 'btn-row';
      const projBtn = document.createElement('button');
      projBtn.className = 'btn-sm accent';
      projBtn.textContent = '앞에 투영';
      projBtn.addEventListener('click', () => {
        this.cb.projector.project(bp, this.cb.getFrontPos());
        this.toast(`📐 "${bp.name}" 설계도를 투영했습니다!`, 'success');
      });
      actions.appendChild(projBtn);
      if (this.isAdmin || bp.author === this.selfNick) {
        const delBtn = document.createElement('button');
        delBtn.className = 'btn-sm danger';
        delBtn.textContent = '삭제';
        delBtn.addEventListener('click', () => this.cb.send({ type: 'blueprint_remove', id: bp.id }));
        actions.appendChild(delBtn);
      }
      row.append(info, actions);
      container.appendChild(row);
    }
  }

  updateBlueprintHUD(progress) {
    const hud = document.getElementById('bp-hud');
    const controls = document.getElementById('bp-controls');
    if (!progress) {
      hud.classList.add('hidden');
      controls.classList.add('hidden');
      return;
    }
    hud.classList.remove('hidden');
    controls.classList.remove('hidden');
    document.getElementById('bp-hud-name').textContent = progress.name;
    document.getElementById('bp-hud-fill').style.width = `${progress.percent}%`;
    document.getElementById('bp-hud-stats').textContent = `${progress.done} / ${progress.total} 블록 (${progress.percent}%)`;
    document.getElementById('bp-origin-info').textContent =
      `기준점: (${progress.origin.x}, ${progress.origin.y}, ${progress.origin.z}) · 회전: ${progress.rotation}°`;
  }

  setAdminStatus(isAdmin) {
    this.isAdmin = !!isAdmin;
    this._updateAdminUI();
    if (this.openModalId === 'modal-admin') this.renderRegions();
  }

  _updateAdminUI() {
    document.getElementById('hud-admin-badge').classList.toggle('hidden', !this.isAdmin);
    document.getElementById('btn-timeline')?.classList.toggle('hidden', !this.isAdmin);
    document.getElementById('admin-auth-box').classList.toggle('hidden', this.isAdmin);
    document.getElementById('admin-panel-box').classList.toggle('hidden', !this.isAdmin);
    if (this.isAdmin) this.renderUpdateTimeline();
    if (this.textures) this._renderSupplyCatalog();
  }

  renderUpdateTimeline() {
    const list = document.getElementById('admin-timeline-list');
    if (!list) return;
    list.innerHTML = '';
    for (const entry of UPDATE_TIMELINE) {
      const card = document.createElement('div');
      card.className = 'timeline-item';
      const head = document.createElement('div');
      head.className = 'timeline-head';
      const dateEl = document.createElement('span');
      dateEl.className = 'timeline-date';
      dateEl.textContent = `📅 ${entry.date}`;
      const tagEl = document.createElement('span');
      tagEl.className = 'timeline-tag';
      tagEl.textContent = entry.tag;
      head.append(dateEl, tagEl);

      const titleEl = document.createElement('div');
      titleEl.className = 'timeline-title';
      titleEl.textContent = entry.title;

      const ul = document.createElement('ul');
      ul.className = 'timeline-bullets';
      for (const text of entry.items) {
        const li = document.createElement('li');
        li.textContent = text;
        ul.appendChild(li);
      }
      card.append(head, titleEl, ul);
      list.appendChild(card);
    }
  }

  setRegions(list) {
    this.regions = list || [];
    this.cb.regionVis.setRegions(this.regions);
    if (this.openModalId === 'modal-admin') this.renderRegions();
  }

  renderRegions() {
    const container = document.getElementById('region-list');
    container.innerHTML = '';
    if (this.regions.length === 0) {
      container.innerHTML = '<div class="small-note">지정된 보호 구역이 없습니다.</div>';
      return;
    }
    for (const r of this.regions) {
      const row = document.createElement('div');
      row.className = 'list-row';
      const info = document.createElement('div');
      info.innerHTML = `<strong>🔒 ${this._esc(r.name)}</strong><div class="list-meta">(${r.minX},${r.minY},${r.minZ}) ~ (${r.maxX},${r.maxY},${r.maxZ}) · ${this._esc(r.createdBy)}</div>`;
      row.appendChild(info);
      if (this.isAdmin) {
        const delBtn = document.createElement('button');
        delBtn.className = 'btn-sm danger';
        delBtn.textContent = '해제';
        delBtn.addEventListener('click', () => this.cb.send({ type: 'region_remove', id: r.id }));
        row.appendChild(delBtn);
      }
      container.appendChild(row);
    }
  }

  updatePlayersList(self, remotePlayers, maxPlayers) {
    this._lastSelf = self;
    this._lastRemotes = remotePlayers || [];
    const all = [self, ...this._lastRemotes];
    document.getElementById('hud-players').textContent = `👥 ${all.length}/${maxPlayers}`;
    const list = document.getElementById('player-list');
    list.innerHTML = '';
    for (const p of all) {
      const chip = document.createElement('div');
      const isOther = p.id !== self.id;
      chip.className = 'player-chip' + (isOther ? ' warpable' : '');
      const dot = document.createElement('span');
      dot.className = 'player-dot';
      dot.style.background = p.skin?.shirtColor || p.color || '#38bdf8';
      const name = document.createElement('span');
      name.textContent = `${p.isAdmin ? '🛡️ ' : ''}${p.nickname}${isOther ? '' : ' (나)'}`;
      chip.append(dot, name);
      if (isOther) {
        chip.title = '더블클릭하면 이 친구 옆으로 워프!';
        chip.addEventListener('dblclick', (e) => {
          e.stopPropagation();
          this.cb.send({ type: 'warp_to_player', targetId: p.id });
        });
      }
      list.appendChild(chip);
    }
    if (this.openModalId === 'modal-admin') this.renderAdminPlayers();
    if (this.mapPopupOpen) this.renderMinimap();
  }

  renderAdminPlayers() {
    const container = document.getElementById('adm-player-list');
    if (!container) return;
    container.innerHTML = '';
    const remotes = this._lastRemotes || [];
    if (remotes.length === 0) {
      container.innerHTML = '<div class="small-note">현재 다른 접속자가 없습니다.</div>';
      return;
    }
    for (const p of remotes) {
      const row = document.createElement('div');
      row.className = 'list-row';
      row.innerHTML = `<span>${p.isAdmin ? '🛡️ ' : ''}${this._esc(p.nickname)}</span>`;
      const btn = document.createElement('button');
      btn.className = 'btn-sm danger';
      btn.textContent = '강퇴';
      btn.addEventListener('click', () => this.cb.send({ type: 'admin_kick', targetId: p.id }));
      row.appendChild(btn);
      container.appendChild(row);
    }
  }

  renderMinimap() {
    const canvas = document.getElementById('minimap-canvas');
    if (!canvas || !this.cb.getMinimapData) return;
    const ctx = canvas.getContext('2d');
    const { worldRenderer, playerPos, playerYaw = 0, remotes, portals, warpBeacons = {} } = this.cb.getMinimapData();
    if (!worldRenderer) return;

    const W = 128, H = 128;
    const minX = worldRenderer.streaming ? Math.floor(playerPos.x) - 64 : worldRenderer.bounds.minX;
    const minZ = worldRenderer.streaming ? Math.floor(playerPos.z) - 64 : worldRenderer.bounds.minZ;
    const spanX = worldRenderer.streaming ? 128 : (worldRenderer.bounds.maxX - worldRenderer.bounds.minX + 1);
    const spanZ = worldRenderer.streaming ? 128 : (worldRenderer.bounds.maxZ - worldRenderer.bounds.minZ + 1);

    const img = ctx.createImageData(spanX, spanZ);
    const COLORS = {
      grass: [94, 168, 50], dirt: [134, 96, 67], stone: [127, 132, 138], cobble: [118, 122, 128],
      wood: [110, 76, 44], planks: [184, 141, 86], leaves: [45, 135, 50], sand: [226, 211, 156],
      water: [37, 99, 235], gold: [250, 204, 21], brick: [169, 72, 59], farmland: [92, 61, 40],
      wheat_3: [234, 179, 8], portal: [168, 85, 247], jumppad: [34, 211, 238], wool_white: [236, 242, 248]
    };

    for (let iz = 0; iz < spanZ; iz++) {
      for (let ix = 0; ix < spanX; ix++) {
        const wx = minX + ix;
        const wz = minZ + iz;
        let col = [30, 41, 59];
        if (worldRenderer.streaming) {
          if (Math.abs(wx) <= 5 && Math.abs(wz) <= 5) {
            col = [250, 204, 21];
          } else {
            const surf = getSurfaceHeight(wx, wz);
            const biome = getBiomeAt(wx, wz);
            if (surf <= SEA_LEVEL) col = [37, 99, 235];
            else if (surf === SEA_LEVEL + 1 || biome === 'desert') col = [226, 211, 156];
            else if (biome === 'snow' && surf >= 40) col = [236, 242, 248];
            else if (biome === 'forest') col = [52, 130, 56];
            else col = [94, 168, 50];
          }
        } else {
          for (let wy = worldRenderer.bounds.maxY; wy >= 2; wy--) {
            const blk = worldRenderer.getBlock(wx, wy, wz);
            if (blk) { col = COLORS[blk] || [148, 163, 184]; break; }
          }
        }
        const idx = (iz * spanX + ix) * 4;
        img.data[idx] = col[0]; img.data[idx + 1] = col[1]; img.data[idx + 2] = col[2]; img.data[idx + 3] = 255;
      }
    }

    const tmp = document.createElement('canvas');
    tmp.width = spanX; tmp.height = spanZ;
    tmp.getContext('2d').putImageData(img, 0, 0);
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(tmp, 0, 0, canvas.width, canvas.height);

    const sx = canvas.width / spanX;
    const sz = canvas.height / spanZ;
    void W; void H;

    const warpRow = document.getElementById('map-portal-warps');
    warpRow.innerHTML = '';
    for (const p of Object.values(portals || {})) {
      const px = (p.x - minX) * sx, pz = (p.z - minZ) * sz;
      if (px >= 0 && px <= canvas.width && pz >= 0 && pz <= canvas.height) {
        ctx.fillStyle = '#c084fc';
        ctx.fillRect(px - 3, pz - 3, 6, 6);
      }
      const btn = document.createElement('button');
      btn.className = 'btn-sm';
      btn.textContent = `🌀 ${p.channel} (${p.x},${p.y},${p.z})`;
      btn.addEventListener('click', () => {
        this.cb.onWarp(p.x + 0.5, p.y + 1.1, p.z + 0.5, p.channel);
        this.closeModal();
      });
      warpRow.appendChild(btn);
    }

    // Draw Warp Beacons as cyan-gold diamond pins on minimap
    for (const wb of Object.values(warpBeacons || {})) {
      const bx = (wb.x - minX) * sx, bz = (wb.z - minZ) * sz;
      if (bx >= 4 && bx <= canvas.width - 4 && bz >= 4 && bz <= canvas.height - 4) {
        ctx.fillStyle = '#38bdf8';
        ctx.strokeStyle = '#fde047';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.moveTo(bx, bz - 5);
        ctx.lineTo(bx + 5, bz);
        ctx.lineTo(bx, bz + 5);
        ctx.lineTo(bx - 5, bz);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
      }
    }

    // Populate world-specific Quick Warp buttons (rebuilds whenever worldMode or warpBeacons change!)
    const quickRow = document.getElementById('map-quick-warps');
    const wbList = Object.values(warpBeacons || {});
    const wbSig = this.worldMode === 'sandbox'
      ? wbList.map(b => `${b.x},${b.y},${b.z}:${b.name}`).sort().join('|')
      : '';
    const warpKey = `${this.worldMode}::${wbSig}`;
    if (quickRow && this._lastWarpWorldMode !== warpKey) {
      this._lastWarpWorldMode = warpKey;
      quickRow.innerHTML = '';
      let warps;
      if (this.worldMode === 'center') {
        // Happiness Plus Center: 1F..7F right in front of each floor's elevator!
        warps = [
          { label: '🛗 1층', x: -14.0, y: 5.1,  z: -4.5, accent: true },
          { label: '🛗 2층', x: -14.0, y: 11.1, z: -4.5, accent: true },
          { label: '🛗 3층', x: -14.0, y: 17.1, z: -4.5, accent: true },
          { label: '🛗 4층', x: -14.0, y: 23.1, z: -4.5, accent: true },
          { label: '🛗 5층', x: -14.0, y: 29.1, z: -4.5, accent: true },
          { label: '🛗 6층', x: -14.0, y: 35.1, z: -4.5, accent: true },
          { label: '🌿 7층 옥상', x: -14.0, y: 41.1, z: -4.5, accent: true }
        ];
      } else if (this.worldMode === 'job') {
        warps = [
          { label: '☕ 카페 입구', x: 0.5, y: 5.2, z: 12.5, accent: true }
        ];
      } else if (wbList.length > 0) {
        warps = wbList.map((b) => ({
          label: b.name || `🧭 (${b.x},${b.z})`,
          x: b.x + 0.5,
          y: b.y + 0.2,
          z: b.z + 0.5,
          yaw: typeof b.yaw === 'number' ? b.yaw : null,
          accent: true
        }));
      } else {
        warps = [
          { label: '🏛️ 광장',       x: 0.5,   y: 37.2, z: 0.5,   accent: true },
          { label: '🚇 1역 초원중앙', x: 110.5, y: 37.2, z: -61.5, accent: true },
          { label: '🚇 2역 설원파크', x: 195.5, y: 37.2, z: -61.5, accent: true },
          { label: '🚓 경찰서',      x: 121.5, y: 39.2, z: 115.5, accent: true },
          { label: '🚒 소방서',      x: 188.5, y: 39.2, z: 115.5, accent: true },
          { label: '🏢 셀레스빌',    x: 57.5,  y: 37.2, z: 23.5,  accent: false }
        ];
      }
      for (const w of warps) {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'btn-sm' + (w.accent ? ' accent' : '');
        btn.textContent = w.label;
        btn.addEventListener('click', () => {
          this.cb.onWarp(w.x, w.y, w.z, w.label, w.yaw);
        });
        quickRow.appendChild(btn);
      }
    }

    // Populate clickable Friend Warp list inside Map Popup!
    const friendRow = document.getElementById('map-friend-warps');
    if (friendRow) {
      friendRow.innerHTML = '';
      if (!remotes || remotes.length === 0) {
        friendRow.innerHTML = '<div class="small-note" style="margin:0;">현재 같은 구역에 접속 중인 친구가 없습니다.</div>';
      } else {
        for (const r of remotes) {
          const btn = document.createElement('button');
          btn.type = 'button';
          btn.className = 'btn-sm accent';
          btn.style.display = 'inline-flex';
          btn.style.alignItems = 'center';
          btn.style.gap = '5px';
          const rx = Math.round(r.x || 0), ry = Math.round(r.y || 0), rz = Math.round(r.z || 0);
          btn.innerHTML = `<span class="player-dot" style="background:${this._esc(r.skin?.shirtColor || r.color || '#22c55e')}"></span>${this._esc(r.nickname)} (${rx},${rz})`;
          btn.title = `${r.nickname}님 위치 (${rx}, ${ry}, ${rz}) 옆으로 워프!`;
          btn.addEventListener('click', () => {
            this.cb.send({ type: 'warp_to_player', targetId: r.id });
          });
          friendRow.appendChild(btn);
        }
      }
    }

    // Draw all remote friends on minimap (with nickname labels; clamp off-screen friends to map edge!)
    ctx.font = 'bold 10px Pretendard, Malgun Gothic, sans-serif';
    ctx.textAlign = 'center';
    for (const r of (remotes || [])) {
      const rawX = (r.x - minX) * sx;
      const rawZ = (r.z - minZ) * sz;
      const offMap = rawX < 6 || rawX > canvas.width - 6 || rawZ < 6 || rawZ > canvas.height - 6;
      const rx = Math.max(8, Math.min(canvas.width - 8, rawX));
      const rz = Math.max(14, Math.min(canvas.height - 8, rawZ));
      ctx.fillStyle = offMap ? '#facc15' : '#22c55e';
      ctx.strokeStyle = '#0f172a';
      ctx.lineWidth = 2;
      ctx.beginPath(); ctx.arc(rx, rz, offMap ? 4.5 : 5, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      const tag = String(r.nickname || '친구').slice(0, 8);
      ctx.fillStyle = 'rgba(15, 23, 42, 0.78)';
      const tw = ctx.measureText(tag).width + 6;
      ctx.fillRect(rx - tw / 2, rz - 18, tw, 12);
      ctx.fillStyle = '#ffffff';
      ctx.fillText(tag, rx, rz - 9);
    }

    // Draw Self Position + Facing Direction Arrow & Field-of-View Cone!
    const pxSelf = (playerPos.x - minX) * sx;
    const pzSelf = (playerPos.z - minZ) * sz;
    const lookAngle = Math.atan2(-Math.cos(playerYaw), -Math.sin(playerYaw));

    // Translucent FOV cone
    ctx.save();
    ctx.fillStyle = 'rgba(56, 189, 248, 0.28)';
    ctx.beginPath();
    ctx.moveTo(pxSelf, pzSelf);
    ctx.arc(pxSelf, pzSelf, 26, lookAngle - 0.42, lookAngle + 0.42);
    ctx.closePath();
    ctx.fill();

    // Crisp directional arrow pointer
    ctx.translate(pxSelf, pzSelf);
    ctx.rotate(lookAngle);
    ctx.fillStyle = '#38bdf8';
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.moveTo(11, 0);     // sharp front tip
    ctx.lineTo(-6, -6);    // left wing
    ctx.lineTo(-3, 0);     // inner tail notch
    ctx.lineTo(-6, 6);     // right wing
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();

    // Compass 'N' badge in top-left corner of minimap
    ctx.fillStyle = 'rgba(15, 23, 42, 0.78)';
    ctx.fillRect(6, 6, 18, 16);
    ctx.fillStyle = '#f87171';
    ctx.font = 'bold 11px Pretendard, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('N', 15, 18);
  }

  addChatMessage(msg) {
    const box = document.getElementById('chat-messages');
    const div = document.createElement('div');
    div.className = msg.system ? 'chat-msg system' : 'chat-msg';
    if (msg.system) {
      div.textContent = msg.text;
    } else {
      const badge = msg.isAdmin ? '🛡️ ' : '';
      div.innerHTML = `<strong style="color:${msg.color || '#38bdf8'}">${badge}${this._esc(msg.from)}</strong>: ${this._esc(msg.text)}`;
    }
    box.appendChild(div);
    while (box.children.length > 50) box.removeChild(box.firstChild);
    box.scrollTop = box.scrollHeight;
  }

  toast(text, level = 'info') {
    const container = document.getElementById('toast-container');
    const el = document.createElement('div');
    el.className = `toast ${level}`;
    el.textContent = text;
    container.appendChild(el);
    setTimeout(() => el.remove(), 3200);
  }

  setWorldMode(mode, cafeRecipes, cafeFridgeItems, jobOrder, jobScore, jobCompleted) {
    this.worldMode = mode || 'sandbox';
    this.cafeRecipes = cafeRecipes || [];
    this.cafeFridgeItems = cafeFridgeItems || [];
    this.jobOrder = jobOrder || null;
    this.jobScore = jobScore || 0;
    this.jobCompleted = jobCompleted || 0;

    const isJob = this.worldMode === 'job';
    const isCenter = this.worldMode === 'center';
    document.getElementById('job-order-hud').classList.toggle('hidden', !isJob);
    for (const id of ['btn-brush', 'btn-craft', 'btn-blueprint']) {
      document.getElementById(id)?.classList.toggle('hidden', isJob || isCenter);
    }
    document.getElementById('btn-bag')?.classList.toggle('hidden', isJob);
    if (isJob) this.renderJobHUD();
  }

  updateJobState(jobOrder, jobScore, jobCompleted) {
    this.jobOrder = jobOrder;
    this.jobScore = jobScore;
    this.jobCompleted = jobCompleted;
    this.renderJobHUD();
    if (this.openModalId === 'modal-job-mixer') this.renderJobMixer();
  }

  renderJobHUD() {
    document.getElementById('job-hud-score').textContent = `⭐ ${this.jobScore}점 (${this.jobCompleted}잔)`;
    const nameEl = document.getElementById('job-order-name');
    const reqsEl = document.getElementById('job-order-reqs');
    if (!this.jobOrder) {
      nameEl.textContent = '① 주문 카운터를 클릭해 주문을 받으세요!';
      reqsEl.innerHTML = '';
      return;
    }
    const readyDrink = this._countInBag(this.jobOrder.id) > 0;
    nameEl.textContent = readyDrink
      ? `✅ ${this.jobOrder.name} 완성! (⑤ 픽업대로 서빙)`
      : `🧾 주문: ${this.jobOrder.name}`;
    reqsEl.innerHTML = '';
    for (const ing of this.jobOrder.ingredients) {
      const have = this._countInBag(ing) > 0 || readyDrink;
      const chip = document.createElement('span');
      chip.className = `req-chip${have ? ' have' : ''}`;
      chip.textContent = `${have ? '✅ ' : ''}${this.catalog[ing]?.name || ing}`;
      reqsEl.appendChild(chip);
    }
  }

  renderJobFridge() {
    const grid = document.getElementById('job-fridge-grid');
    grid.innerHTML = '';
    if (this.jobOrder) {
      document.getElementById('fridge-order-hint').textContent =
        `현재 주문: "${this.jobOrder.name}" — 필요 재료: ${this.jobOrder.tip}`;
    }
    for (const id of this.cafeFridgeItems) {
      const def = this.catalog[id];
      if (!def) continue;
      const btn = document.createElement('div');
      btn.className = 'supply-item';
      const img = document.createElement('img');
      img.src = this.textures.getIcon(id);
      const span = document.createElement('span');
      span.textContent = `${def.name} (보유: ${this._countInBag(id)})`;
      btn.append(img, span);
      btn.addEventListener('click', () => {
        this.cb.send({ type: 'job_fridge_take', item: id });
        setTimeout(() => { if (this.openModalId === 'modal-job-fridge') this.renderJobFridge(); }, 80);
      });
      grid.appendChild(btn);
    }
  }

  renderJobMixer() {
    const list = document.getElementById('job-mixer-list');
    list.innerHTML = '';
    if (this.jobOrder) {
      document.getElementById('mixer-order-hint').textContent =
        `🧾 현재 손님 주문: "${this.jobOrder.name}" (${this.jobOrder.tip})`;
    }
    // Sort current ordered drink first!
    const sorted = [...this.cafeRecipes].sort((a, b) =>
      (a.id === this.jobOrder?.id ? -1 : b.id === this.jobOrder?.id ? 1 : 0)
    );
    for (const r of sorted) {
      const isTarget = r.id === this.jobOrder?.id;
      let canMix = true;
      const reqTexts = r.ingredients.map((ing) => {
        const have = this._countInBag(ing);
        if (have < 1) canMix = false;
        return `${have >= 1 ? '✅' : '⬜'}${this.catalog[ing]?.name || ing}`;
      });

      const card = document.createElement('div');
      card.className = `craft-card${canMix ? ' can-craft' : ''}`;
      if (isTarget) card.style.boxShadow = '0 0 0 2px rgba(250, 204, 21, 0.7)';

      const info = document.createElement('div');
      info.className = 'craft-info';
      const img = document.createElement('img');
      img.src = this.textures.getIcon(r.id);
      const txt = document.createElement('div');
      txt.innerHTML = `<div class="craft-name">${isTarget ? '⭐ ' : ''}${this._esc(r.name)}</div><div class="craft-reqs">${reqTexts.join(' ')}</div>`;
      info.append(img, txt);

      const btn = document.createElement('button');
      btn.className = `btn-sm${canMix ? ' accent' : ''}`;
      btn.textContent = '섞기';
      btn.disabled = !canMix;
      btn.addEventListener('click', () => {
        this.cb.send({ type: 'job_mix', recipeId: r.id });
      });

      card.append(info, btn);
      list.appendChild(card);
    }
  }

  _initDraggableChat() {
    const panel = document.getElementById('chat-panel');
    const handle = document.getElementById('chat-drag-handle');
    const collapseBtn = document.getElementById('btn-chat-collapse');
    const body = document.getElementById('chat-body');
    if (!panel || !handle) return;

    collapseBtn?.addEventListener('click', (e) => {
      e.stopPropagation();
      const collapsed = body.classList.toggle('hidden');
      collapseBtn.textContent = collapsed ? '+' : '−';
    });

    // Restore saved position if valid
    try {
      const saved = JSON.parse(localStorage.getItem('boxworld_chat_pos') || 'null');
      if (saved && Number.isFinite(saved.left) && Number.isFinite(saved.top)) {
        const clampedL = Math.max(4, Math.min(window.innerWidth - 140, saved.left));
        const clampedT = Math.max(4, Math.min(window.innerHeight - 60, saved.top));
        panel.style.left = `${clampedL}px`;
        panel.style.top = `${clampedT}px`;
        panel.style.right = 'auto';
        panel.style.bottom = 'auto';
      }
    } catch {}

    let dragging = false;
    let startX = 0, startY = 0, origL = 0, origT = 0;

    handle.addEventListener('pointerdown', (e) => {
      if (e.target === collapseBtn) return;
      e.preventDefault();
      handle.setPointerCapture?.(e.pointerId);
      const rect = panel.getBoundingClientRect();
      dragging = true;
      startX = e.clientX;
      startY = e.clientY;
      origL = rect.left;
      origT = rect.top;
      panel.style.left = `${origL}px`;
      panel.style.top = `${origT}px`;
      panel.style.right = 'auto';
      panel.style.bottom = 'auto';
    });

    handle.addEventListener('pointermove', (e) => {
      if (!dragging) return;
      e.preventDefault();
      const nx = Math.max(4, Math.min(window.innerWidth - panel.offsetWidth - 4, origL + (e.clientX - startX)));
      const ny = Math.max(4, Math.min(window.innerHeight - 40, origT + (e.clientY - startY)));
      panel.style.left = `${nx}px`;
      panel.style.top = `${ny}px`;
    });

    const endDrag = () => {
      if (!dragging) return;
      dragging = false;
      try {
        const r = panel.getBoundingClientRect();
        localStorage.setItem('boxworld_chat_pos', JSON.stringify({ left: Math.round(r.left), top: Math.round(r.top) }));
      } catch {}
    };
    handle.addEventListener('pointerup', endDrag);
    handle.addEventListener('pointercancel', endDrag);
  }

  _setEditingSkin(info) {
    this.editingSkin = info;
    const banner = document.getElementById('sk-editing-banner');
    if (info) {
      document.getElementById('sk-editing-name').textContent = info.name;
      banner.classList.remove('hidden');
    } else {
      banner.classList.add('hidden');
    }
  }

  _loadSkinForEdit(entry) {
    const s = entry.skin || {};
    this._setEditingSkin({ id: entry.id, name: entry.name });
    this._loadSkinIntoInputs(s);
    document.getElementById('sk-publish-name').value = entry.name;
    document.getElementById('px-publish-name').value = entry.name;

    // Switch to Pixel Editor if pixelDataUrl exists, or load color skin into both!
    const targetTab = s.pixelDataUrl ? 'pixel' : 'quick';
    document.querySelectorAll('#skin-tabs .tab-btn').forEach(b => b.classList.toggle('active', b.dataset.sktab === targetTab));
    document.getElementById('sk-tab-quick').classList.toggle('hidden', targetTab !== 'quick');
    document.getElementById('sk-tab-pixel').classList.toggle('hidden', targetTab !== 'pixel');
    document.getElementById('sk-tab-gallery').classList.toggle('hidden', true);

    if (!this.pixelEditor) {
      this.pixelEditor = new PixelSkinEditor(
        document.getElementById('pixel-skin-canvas'),
        document.getElementById('px-palette'),
        document.getElementById('px-preview-3d')
      );
    }
    if (s.pixelDataUrl) this.pixelEditor.loadDataUrl(s.pixelDataUrl);
    else this.pixelEditor.loadFromColorSkin(s);

    this.toast(`✏️ "${entry.name}" 스킨을 불러왔습니다. 수정 후 저장하면 덮어씌우기/다른 이름 저장을 선택할 수 있습니다.`, 'info');
  }

  _requestSkinSave(skin, suggestedName, afterClear) {
    if (this.editingSkin) {
      this._pendingSkinSave = { skin, suggestedName };
      document.getElementById('sk-save-desc').textContent =
        `불러온 스킨 "${this.editingSkin.name}"에 덮어씌울까요, 아니면 다른 이름으로 새로 저장할까요?`;
      document.getElementById('sk-save-new-name').value = suggestedName;
      document.getElementById('modal-skin-save').classList.remove('hidden');
      return;
    }
    this.cb.onApplySkin(skin);
    this.cb.send({ type: 'skin_publish', name: suggestedName, skin });
    if (afterClear) afterClear();
  }

  openSignBoard(data) {
    this.currentSignBoard = {
      x: data.x, y: data.y, z: data.z,
      text: data.text || '표지판',
      canEdit: !!data.canEdit,
      posts: Array.isArray(data.posts) ? data.posts : [],
      page: 1
    };
    document.getElementById('sign-board-title').textContent = `🪧 ${this.currentSignBoard.text}`;
    document.getElementById('sign-board-subtitle').textContent =
      `위치 (${data.x}, ${data.y}, ${data.z}) · 누구나 방명록과 메모를 남길 수 있어요`;
    const editSec = document.getElementById('sign-edit-section');
    const textInp = document.getElementById('sign-text-input');
    if (editSec) editSec.classList.toggle('hidden', !this.currentSignBoard.canEdit);
    if (textInp) textInp.value = this.currentSignBoard.text;
    const postInp = document.getElementById('sign-post-input');
    const postCnt = document.getElementById('sign-post-count');
    if (postInp) postInp.value = '';
    if (postCnt) postCnt.textContent = '0/200';
    this._renderSignBoardPosts();
    this.openModal('modal-sign');
  }

  updateSignBoardPosts(x, y, z, posts) {
    if (!this.currentSignBoard) return;
    if (this.currentSignBoard.x !== x || this.currentSignBoard.y !== y || this.currentSignBoard.z !== z) return;
    this.currentSignBoard.posts = Array.isArray(posts) ? posts : [];
    const perPage = 4;
    const totalPages = Math.max(1, Math.ceil(this.currentSignBoard.posts.length / perPage));
    if (this.currentSignBoard.page > totalPages) this.currentSignBoard.page = totalPages;
    this._renderSignBoardPosts();
  }

  _renderSignBoardPosts() {
    const listEl = document.getElementById('sign-post-list');
    const pagerEl = document.getElementById('sign-post-pager');
    if (!listEl || !pagerEl || !this.currentSignBoard) return;
    const posts = this.currentSignBoard.posts;
    const perPage = 4;
    const totalPages = Math.max(1, Math.ceil(posts.length / perPage));
    const page = Math.max(1, Math.min(totalPages, this.currentSignBoard.page));
    this.currentSignBoard.page = page;

    if (posts.length === 0) {
      listEl.innerHTML = '<div class="sign-empty">아직 남겨진 글이 없어요. 첫 번째 방명록을 남겨 보세요! ✨</div>';
    } else {
      const slice = posts.slice((page - 1) * perPage, page * perPage);
      listEl.innerHTML = slice.map((p) => {
        const dt = p.createdAt ? new Date(p.createdAt).toLocaleString('ko-KR') : '';
        const canDel = this.isAdmin || p.author === this.selfNick;
        return `
          <div class="sign-post-card">
            <div class="sign-post-meta">
              <span class="sign-post-author">${this._esc(p.author)}</span>
              <div class="sign-post-right">
                <span class="sign-post-date">${this._esc(dt)}</span>
                ${canDel ? `<button type="button" class="sign-post-del" data-delpost="${this._esc(p.id)}">삭제</button>` : ''}
              </div>
            </div>
            <div class="sign-post-text">${this._esc(p.text)}</div>
          </div>
        `;
      }).join('');
      listEl.querySelectorAll('[data-delpost]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const { x, y, z } = this.currentSignBoard;
          this.cb.send({ type: 'sign_post_delete', x, y, z, postId: btn.dataset.delpost });
        });
      });
    }

    // Pagination (< 1 2 3 >)
    pagerEl.innerHTML = '';
    if (totalPages > 1) {
      const addBtn = (label, targetPage, active = false, disabled = false) => {
        const b = document.createElement('button');
        b.type = 'button';
        b.className = 'sign-page-btn' + (active ? ' active' : '');
        b.textContent = label;
        b.disabled = disabled;
        b.addEventListener('click', () => {
          this.currentSignBoard.page = targetPage;
          this._renderSignBoardPosts();
        });
        pagerEl.appendChild(b);
      };
      addBtn('‹', page - 1, false, page <= 1);
      for (let i = 1; i <= totalPages; i++) addBtn(String(i), i, i === page, false);
      addBtn('›', page + 1, false, page >= totalPages);
    }
  }

  _esc(s) {
    return String(s || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  }
}
