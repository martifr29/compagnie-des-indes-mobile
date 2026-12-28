// ============================================================================
// BOUCLE PRINCIPALE — CANONS CLIC DROIT, TEMPÊTES, LIGNES, COLONIES & 3 NATIONS
// ============================================================================

import { CREATOR_EMAIL, NATIONS_BY_ID, PORTS_BY_ID, geoToWorld, getPortOwner, loadAssets } from './config.js';
import {
  addLog,
  advanceDay,
  advanceTutorialAction,
  canShipDockAtPort,
  claimCargoInsurance,
  createInitialState,
  dismissTutorial,
  ensureAllMarkets,
  ensurePortDefense,
  getCargoDraftRatio,
  getCurrentTutorialStep,
  getEffectiveMaxKnots,
  getFreeCargoSpace,
  rollSeaEvent,
  skipTutorialStep,
} from './economy.js';
import {
  createPortScene,
  getPortViewportTransform,
  handlePortClick,
  renderPortScene,
  resetPlayerAtQuay,
  updatePortScene,
} from './player.js';
import {
  DEFAULT_SEA_ZOOM,
  MAX_SEA_ZOOM,
  MIN_SEA_ZOOM,
  adjustSeaZoom,
  createSeaScene,
  findEngageableShip,
  findNearbyActiveBattle,
  getBattleEnvironment,
  launchFromPort,
  renderCompass,
  renderMinimap,
  renderSeaScene,
  setSailState,
  updateSeaMousePos,
  updateSeaScene,
} from './ship.js';
import {
  addBattleParticipant,
  adjustBattleZoom,
  applyRemoteBattleFire,
  applyRemoteBattleHit,
  applyRemoteBattleState,
  applyRemoteFortHit,
  createBattle,
  handleRemoteBattleEnd,
  playerFire,
  removeBattleParticipant,
  renderBattle,
  requestBoarding,
  setBattleAmmo,
  setBattleMouse,
  setBattleSail,
  toggleFightFire,
  togglePump,
  updateBattle,
} from './battle.js';
import { MultiplayerClient } from './multiplayer.js';
import { UIManager } from './ui.js';
import { AudioManager } from './audio.js';
import { initMobileControls } from './mobile.js';

const SAVE_KEY = 'compagnie_des_indes_xvi_broadside_v6';
const PREFS_KEY = 'compagnie_des_indes_prefs_v1';
const OFFLINE_ACCOUNTS_KEY = 'compagnie_des_indes_offline_accounts_v1';
const AUTH_TOKEN_KEY = 'compagnie_des_indes_auth_token_v1';

const canvas = document.getElementById('game-canvas');
const ctx = canvas.getContext('2d');
const compassCanvas = document.getElementById('compass-canvas');
const minimapCanvas = document.getElementById('minimap-canvas');
const titleScreen = document.getElementById('title-screen');
const menuAuth = document.getElementById('menu-auth');
const menuHome = document.getElementById('menu-home');
const menuNewGame = document.getElementById('menu-new-game');
const menuSettings = document.getElementById('menu-settings');
const authTabRegister = document.getElementById('auth-tab-register');
const authTabLogin = document.getElementById('auth-tab-login');
const authForm = document.getElementById('auth-form');
const inputAuthUser = document.getElementById('input-auth-user');
const inputAuthPass = document.getElementById('input-auth-pass');
const authStatus = document.getElementById('auth-status');
const btnAuthSubmit = document.getElementById('btn-auth-submit');
const btnGuestPlay = document.getElementById('btn-guest-play');
const btnAuthLogout = document.getElementById('btn-auth-logout');
const homeAccountLabel = document.getElementById('home-account-label');
const renderWakeOverlay = document.getElementById('render-wake-overlay');
const wakeStatusText = document.getElementById('wake-status-text');
const wakeElapsedEl = document.getElementById('wake-elapsed');
const btnWakeSolo = document.getElementById('btn-wake-solo');
const tutorialCard = document.getElementById('tutorial-card');
const tutorialStepBadge = document.getElementById('tutorial-step-badge');
const tutorialTitleEl = document.getElementById('tutorial-title');
const tutorialDescEl = document.getElementById('tutorial-desc');
const tutorialDotsEl = document.getElementById('tutorial-dots');
const btnTutorialAction = document.getElementById('btn-tutorial-action');
const btnTutorialSkip = document.getElementById('btn-tutorial-skip');
const btnTutorialClose = document.getElementById('btn-tutorial-close');
const siegeAlertBanner = document.getElementById('siege-alert-banner');
const siegeAlertTitle = document.getElementById('siege-alert-title');
const siegeAlertDesc = document.getElementById('siege-alert-desc');
const btnSiegeAlertJoin = document.getElementById('btn-siege-alert-join');
const btnSiegeAlertClose = document.getElementById('btn-siege-alert-close');
const captainInput = document.getElementById('input-captain-name');
const nationCards = Array.from(document.querySelectorAll('.nation-card[data-nation]'));
const btnHudMute = document.getElementById('btn-mute');
const btnSettingsMute = document.getElementById('btn-settings-mute');
const inputSeaZoom = document.getElementById('input-sea-zoom');
const valSeaZoom = document.getElementById('val-sea-zoom');
const inputCreatorEmail = document.getElementById('input-creator-email');
const inputMsgSubject = document.getElementById('input-msg-subject');
const inputPlayerMsg = document.getElementById('input-player-msg');
const msgSendStatus = document.getElementById('msg-send-status');
const hudMpStatus = document.getElementById('hud-mp-status');
const mpBtnLabel = document.getElementById('mp-btn-label');
const btnMultiplayer = document.getElementById('btn-multiplayer');
const mpChatBox = document.getElementById('mp-chat-box');
const btnChatToggle = document.getElementById('btn-chat-toggle');
const mpChatLog = document.getElementById('mp-chat-log');
const mpChatForm = document.getElementById('mp-chat-form');
const mpChatInput = document.getElementById('mp-chat-input');
const inputMpRoom = document.getElementById('input-mp-room');
const inputMpServer = document.getElementById('input-mp-server');
const btnCloseHauled = document.getElementById('btn-close-hauled');
const btnFalseFlag = document.getElementById('btn-false-flag');

let authMode = 'register';
let authToken = null;
let authUser = null;
let wakeDismissedByUser = false;
try { authToken = localStorage.getItem(AUTH_TOKEN_KEY) || null; } catch {}

const audio = new AudioManager();
let selectedNationId = 'france';
let state = createInitialState('Jean-Baptiste', 'france');
const portScene = createPortScene();
const seaScene = createSeaScene('la_rochelle');

const prefs = loadPrefs();
if (inputMpRoom) inputMpRoom.value = prefs.mpRoom || 'atlantique';
if (inputMpServer) inputMpServer.value = prefs.mpServer || '';
if (typeof prefs.cameraZoom === 'number') {
  seaScene.cameraZoom = Math.max(MIN_SEA_ZOOM, Math.min(MAX_SEA_ZOOM, prefs.cameraZoom));
}
const VALID_MAP_STYLES = ['satellite', 'ocean', 'carto', 'offline'];
if (typeof prefs.mapStyle === 'string' && VALID_MAP_STYLES.includes(prefs.mapStyle)) {
  seaScene.mapStyle = prefs.mapStyle;
}

const hudEl = document.getElementById('hud');
const keys = new Set();
let started = false;
let battle = null;
let portDayTimer = 0;
let lastFrameTime = performance.now();
let lastBattleNetSend = 0;

function loadPrefs() {
  try {
    const raw = localStorage.getItem(PREFS_KEY);
    return raw ? JSON.parse(raw) : {};
  } catch {
    return {};
  }
}

function savePrefs() {
  try {
    localStorage.setItem(PREFS_KEY, JSON.stringify(prefs));
  } catch {}
}

function getCreatorEmail() {
  return (prefs.creatorEmail || CREATOR_EMAIL || '').trim();
}

function setCreatorEmail(email) {
  prefs.creatorEmail = (email || '').trim();
  savePrefs();
  if (inputCreatorEmail && inputCreatorEmail.value !== prefs.creatorEmail) {
    inputCreatorEmail.value = prefs.creatorEmail;
  }
}

function syncAudioButtons() {
  const muted = Boolean(audio.muted);
  if (btnHudMute) btnHudMute.textContent = muted ? '🔇' : '🔊';
  if (btnSettingsMute) btnSettingsMute.textContent = muted ? '🔇 Son coupé' : '🔊 Son activé';
}

function applySeaZoom(val) {
  const clamped = Math.max(MIN_SEA_ZOOM, Math.min(MAX_SEA_ZOOM, Math.round(Number(val) * 10) / 10));
  seaScene.cameraZoom = Number.isFinite(clamped) ? clamped : DEFAULT_SEA_ZOOM;
  prefs.cameraZoom = seaScene.cameraZoom;
  savePrefs();
  if (inputSeaZoom) inputSeaZoom.value = seaScene.cameraZoom.toFixed(1);
  if (valSeaZoom) valSeaZoom.textContent = `×${seaScene.cameraZoom.toFixed(1)}`;
}

function syncMapStyleButtons() {
  const active = seaScene.mapStyle || 'satellite';
  document.querySelectorAll('[data-map-style]').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.mapStyle === active);
  });
}

function applyMapStyle(styleId) {
  const next = VALID_MAP_STYLES.includes(styleId) ? styleId : 'satellite';
  seaScene.mapStyle = next;
  prefs.mapStyle = next;
  savePrefs();
  syncMapStyleButtons();
}

function sendCreatorMessage(mode, toRaw, subjectRaw, bodyRaw) {
  const to = (toRaw || '').trim();
  const subject = (subjectRaw || '').trim() || 'Message joueur — Compagnie des Indes';
  const body = (bodyRaw || '').trim();
  if (!to || !to.includes('@')) {
    return { ok: false, msg: 'Indiquez d’abord une adresse Gmail valide du créateur.' };
  }
  if (!body) {
    return { ok: false, msg: 'Écrivez quelques mots avant d’envoyer votre message.' };
  }
  setCreatorEmail(to);
  const fullBody = `${body}\n\n— Envoyé depuis Compagnie des Indes (Capitaine ${state.captainName || 'Navigateur'})`;
  if (mode === 'mailto') {
    const url = `mailto:${encodeURIComponent(to)}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(fullBody)}`;
    window.location.href = url;
    return { ok: true, msg: `Application Mail ouverte vers ${to}.` };
  }
  const gmailUrl = `https://mail.google.com/mail/?view=cm&fs=1&to=${encodeURIComponent(to)}&su=${encodeURIComponent(subject)}&body=${encodeURIComponent(fullBody)}`;
  window.open(gmailUrl, '_blank', 'noopener,noreferrer');
  return { ok: true, msg: `Fenêtre Gmail ouverte pour écrire à ${to} !` };
}

function showMenuView(view) {
  if (menuAuth) menuAuth.classList.toggle('hidden', view !== 'auth');
  if (menuHome) menuHome.classList.toggle('hidden', view !== 'home');
  if (menuNewGame) menuNewGame.classList.toggle('hidden', view !== 'new');
  if (menuSettings) menuSettings.classList.toggle('hidden', view !== 'settings');
  if (view === 'home' && homeAccountLabel) {
    homeAccountLabel.textContent = authUser ? authUser.displayName || authUser.username : '—';
  }
  if (view === 'settings') {
    syncAudioButtons();
    if (inputSeaZoom) inputSeaZoom.value = seaScene.cameraZoom.toFixed(1);
    if (valSeaZoom) valSeaZoom.textContent = `×${seaScene.cameraZoom.toFixed(1)}`;
    if (inputCreatorEmail) inputCreatorEmail.value = getCreatorEmail();
    if (msgSendStatus) msgSendStatus.textContent = '';
  }
}

function getAuthHttpBase() {
  if (typeof window !== 'undefined' && (window.location.protocol === 'http:' || window.location.protocol === 'https:')) {
    return window.location.origin;
  }
  return '';
}

function setAuthMode(mode) {
  authMode = mode === 'login' ? 'login' : 'register';
  if (authTabRegister) authTabRegister.classList.toggle('active', authMode === 'register');
  if (authTabLogin) authTabLogin.classList.toggle('active', authMode === 'login');
  if (btnAuthSubmit) {
    btnAuthSubmit.textContent = authMode === 'register' ? '👑 Créer mon compte & Continuer' : '🔑 Se connecter & Continuer';
  }
  if (authStatus) authStatus.textContent = '';
}

if (authTabRegister) authTabRegister.addEventListener('click', () => setAuthMode('register'));
if (authTabLogin) authTabLogin.addEventListener('click', () => setAuthMode('login'));

async function handleAuthSubmit(e) {
  e.preventDefault();
  const username = (inputAuthUser?.value || '').trim().toLowerCase();
  const password = inputAuthPass?.value || '';
  if (username.length < 3 || password.length < 4) {
    if (authStatus) authStatus.textContent = 'Identifiant ≥ 3 car. et mot de passe ≥ 4 car.';
    return;
  }
  if (authStatus) {
    authStatus.style.color = '#6b5239';
    authStatus.textContent = 'Vérification en cours...';
  }

  const base = getAuthHttpBase();
  if (base) {
    try {
      const endpoint = authMode === 'register' ? '/api/auth/register' : '/api/auth/login';
      const res = await fetch(`${base}${endpoint}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username, password, displayName: inputAuthUser.value.trim(), nationId: selectedNationId }),
      });
      const data = await res.json();
      if (!res.ok || !data?.ok) {
        if (authStatus) {
          authStatus.style.color = '#9c2219';
          authStatus.textContent = data?.error || 'Erreur d’authentification.';
        }
        return;
      }
      authToken = data.token;
      authUser = data.user;
      try { localStorage.setItem(AUTH_TOKEN_KEY, authToken); } catch {}
      if (captainInput) captainInput.value = authUser.displayName || authUser.username;
      if (authUser.save?.state?.ship) {
        try { localStorage.setItem(SAVE_KEY, JSON.stringify(authUser.save)); } catch {}
        if (continueBtn) continueBtn.style.display = '';
      }
      showMenuView('home');
      return;
    } catch {
      // Bascule hors-ligne si serveur injoignable
    }
  }

  // Fallback localStorage en mode hors-ligne (file://)
  let store = {};
  try { store = JSON.parse(localStorage.getItem(OFFLINE_ACCOUNTS_KEY) || '{}'); } catch {}
  if (authMode === 'register') {
    if (store[username]) {
      if (authStatus) {
        authStatus.style.color = '#9c2219';
        authStatus.textContent = 'Ce nom de compte existe déjà (local).';
      }
      return;
    }
    store[username] = { username, displayName: inputAuthUser.value.trim(), password, nationId: selectedNationId };
    try { localStorage.setItem(OFFLINE_ACCOUNTS_KEY, JSON.stringify(store)); } catch {}
  } else {
    if (!store[username] || store[username].password !== password) {
      if (authStatus) {
        authStatus.style.color = '#9c2219';
        authStatus.textContent = 'Compte local introuvable ou mot de passe incorrect.';
      }
      return;
    }
  }
  authToken = `offline_${username}`;
  authUser = { username, displayName: store[username].displayName || username, nationId: store[username].nationId || 'france' };
  if (captainInput) captainInput.value = authUser.displayName;
  showMenuView('home');
}

if (authForm) authForm.addEventListener('submit', handleAuthSubmit);

if (btnGuestPlay) {
  btnGuestPlay.addEventListener('click', () => {
    audio.unlock();
    audio.playBell();
    authToken = `guest_${Date.now().toString(36)}`;
    authUser = { username: 'invite', displayName: 'Capitaine Invité', nationId: selectedNationId, isGuest: true };
    if (captainInput && !captainInput.value.trim()) captainInput.value = 'Capitaine Invité';
    showMenuView('new');
    ui.showToast('⚓ Mode invité actif ! Choisissez votre royaume puis suivez le tutoriel guidé.', 'good');
  });
}

if (btnAuthLogout) {
  btnAuthLogout.addEventListener('click', () => {
    const base = getAuthHttpBase();
    if (base && authToken && !authToken.startsWith('offline_') && !authToken.startsWith('guest_')) {
      fetch(`${base}/api/auth/logout`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ token: authToken }),
      }).catch(() => {});
    }
    authToken = null;
    authUser = null;
    try { localStorage.removeItem(AUTH_TOKEN_KEY); } catch {}
    showMenuView('auth');
  });
}

if (btnWakeSolo) {
  btnWakeSolo.addEventListener('click', () => {
    wakeDismissedByUser = true;
    renderWakeOverlay?.classList.add('hidden');
    ui.showToast('⛵ Mode solo prêt — vous pouvez jouer pendant le réveil du serveur.', 'good');
  });
}

function updateTutorialCard() {
  if (!tutorialCard) return;
  if (!started || battle) {
    tutorialCard.classList.add('hidden');
    return;
  }
  const step = getCurrentTutorialStep(state);
  if (!step) {
    tutorialCard.classList.add('hidden');
    return;
  }
  tutorialCard.classList.remove('hidden');
  if (tutorialStepBadge) tutorialStepBadge.textContent = `🎓 Tuto ${step.index + 1}/${step.total}`;
  if (tutorialTitleEl) tutorialTitleEl.textContent = step.title;
  if (tutorialDescEl) tutorialDescEl.textContent = step.desc;
  if (btnTutorialAction) btnTutorialAction.textContent = step.actionLabel || 'Ouvrir';
  if (tutorialDotsEl) {
    tutorialDotsEl.innerHTML = Array.from({ length: step.total }, (_, i) => {
      const cls = i < step.index ? 'done' : i === step.index ? 'current' : '';
      return `<span class="tutorial-dot ${cls}"></span>`;
    }).join('');
  }
}

function notifyTutorialAdvance(actionId) {
  const res = advanceTutorialAction(state, actionId);
  if (res) {
    audio.playBell();
    if (res.completed) {
      ui.showToast(`🎓 Tutoriel terminé ! Bravo Capitaine (+${res.rewardGold} Écus, +${res.rewardRep} rép.) !`, 'good');
    } else if (res.rewardGold > 0) {
      ui.showToast(`🎓 Étape validée (+${res.rewardGold} Écus) → ${res.next?.title || ''}`, 'good');
    }
    saveGame();
  }
  updateTutorialCard();
}

if (btnTutorialAction) {
  btnTutorialAction.addEventListener('click', () => {
    const step = getCurrentTutorialStep(state);
    if (!step) return;
    if (step.id === 'buy' || step.id === 'insure' || step.id === 'sell') {
      if (state.scene === 'port') ui.openModal('bourse', state, seaScene);
      else ui.showToast('Accostez d’abord au port pour ouvrir La Bourse.', 'warn');
    } else if (step.id === 'sail') {
      if (state.scene === 'port') enterSea();
      else notifyTutorialAdvance('sail');
    } else if (step.id === 'arrive') {
      ui.openModal('ledger', state, seaScene);
    }
  });
}
if (btnTutorialSkip) {
  btnTutorialSkip.addEventListener('click', () => {
    const res = skipTutorialStep(state);
    if (res?.completed) ui.showToast('🎓 Tutoriel terminé.', 'good');
    saveGame();
    updateTutorialCard();
  });
}
if (btnTutorialClose) {
  btnTutorialClose.addEventListener('click', () => {
    dismissTutorial(state);
    saveGame();
    updateTutorialCard();
    ui.showToast('Tutoriel masqué (relançable depuis Paramètres ⚙️).', 'warn');
  });
}

async function wakeRenderServerIfSlow() {
  const base = getAuthHttpBase();
  if (!base || wakeDismissedByUser || !renderWakeOverlay) return;
  const startTs = Date.now();
  let shown = false;
  let elapsedTimer = null;

  const showTimer = setTimeout(() => {
    if (wakeDismissedByUser) return;
    shown = true;
    renderWakeOverlay.classList.remove('hidden');
    elapsedTimer = setInterval(() => {
      if (wakeElapsedEl) wakeElapsedEl.textContent = `${Math.floor((Date.now() - startTs) / 1000)} s`;
    }, 1000);
  }, 1800);

  const deadline = startTs + 55000;
  while (!wakeDismissedByUser && Date.now() < deadline) {
    try {
      const ctrl = new AbortController();
      const t = setTimeout(() => ctrl.abort(), 5000);
      const res = await fetch(`${base}/api/status`, { signal: ctrl.signal });
      clearTimeout(t);
      if (res.ok) break;
    } catch {
      if (shown && wakeStatusText) {
        wakeStatusText.textContent = 'Les vents se lèvent… Le serveur Render démarre encore (nouvelle tentative).';
      }
    }
    if (Date.now() - startTs < 1700) break;
    await new Promise((r) => setTimeout(r, 3000));
  }
  clearTimeout(showTimer);
  if (elapsedTimer) clearInterval(elapsedTimer);
  renderWakeOverlay.classList.add('hidden');
}

function appendChatMessage(entry) {
  if (!mpChatLog || !entry) return;
  const row = document.createElement('div');
  row.className = entry.system ? 'mp-chat-msg system' : 'mp-chat-msg';
  if (entry.system) {
    row.textContent = String(entry.text || '');
  } else {
    const author = document.createElement('strong');
    const flag = NATIONS_BY_ID[entry.nationId]?.flag || '⚓';
    author.textContent = `${flag} ${entry.name || 'Capitaine'} : `;
    row.appendChild(author);
    row.appendChild(document.createTextNode(String(entry.text || '')));
  }
  mpChatLog.appendChild(row);
  while (mpChatLog.children.length > 40) mpChatLog.removeChild(mpChatLog.firstChild);
  mpChatLog.scrollTop = mpChatLog.scrollHeight;
}

function buildMpProfile() {
  return {
    name: state.captainName || authUser?.displayName || 'Capitaine',
    nationId: state.nationId || 'france',
    falseFlag: Boolean(state.falseFlag),
    letterOfMarque: state.letterOfMarque || null,
    bounty: Math.round(state.bounty || 0),
    scene: state.scene || 'port',
    portId: state.currentPortId || 'la_rochelle',
    nearPortId: state.scene === 'sea' && seaScene.nearbyPort ? seaScene.nearbyPort.id : null,
    x: seaScene.shipX,
    y: seaScene.shipY,
    lon: seaScene.lon,
    lat: seaScene.lat,
    angle: seaScene.angle,
    sailState: seaScene.sailState,
    speedKnots: seaScene.speedKnots,
    shipClassIndex: state.shipClassIndex || 0,
    shipName: state.ship?.name || 'Caravelle',
    hull: state.ship?.hull || 70,
    maxHull: state.ship?.maxHull || 70,
    cannons: state.ship?.cannons || 0,
    crew: state.ship?.crew || 10,
    maxCrew: state.ship?.maxCrew || 16,
    gold: state.gold || 0,
    reputation: state.reputation || 0,
  };
}

let mp;

function startPvPBattleFromServer(msg) {
  if (!msg || !msg.battleId) return;
  keys.clear();
  ui.closeModal();
  seaScene.timeScaleIndex = 0;
  if (hudEl) hudEl.style.display = 'none';
  const isSiege = msg.mode === 'siege';
  const callbacks = {
    onFire: (d) => mp.sendBattleFire(msg.battleId, d),
    onHit: (d) => mp.sendBattleHit(msg.battleId, d),
    onFortHit: (d) => mp.sendFortHit(msg.battleId, d),
    onEnd: (res) => mp.sendBattleEnd(msg.battleId, res),
  };
  battle = createBattle(state, isSiege ? null : msg.opponent, {
    isPvP: !isSiege,
    isSiege,
    battleId: msg.battleId,
    role: msg.role === 'guest' ? 'guest' : 'host',
    selfSide: msg.selfSide || (isSiege ? 'attacker' : msg.role === 'guest' ? 'defender' : 'attacker'),
    portId: msg.portId || null,
    portName: msg.portName || null,
    portOwner: msg.portOwner || null,
    defenseState: msg.defenseState || null,
    extraParticipants: Array.isArray(msg.participants) ? msg.participants : [],
    maxKnots: getEffectiveMaxKnots(state),
    draftRatio: getCargoDraftRatio(state),
    windAngle: msg.windAngle ?? seaScene.windAngle,
    windSpeed: msg.windSpeed ?? seaScene.windSpeed,
    env: { isOpenSea: !isSiege, biome: 'temperate', sectors: [] },
    pvpCallbacks: callbacks,
  });
  audio.unlock();
  audio.playBell();
  ui.showToast(
    isSiege
      ? `🏰 Siège de ${msg.portName || 'Port'} ! Détruisez les défenses côtières !`
      : `⚔️ Bataille PvP (Pleine Mer) !`,
    'warn'
  );
}

let siegeBannerTimer = null;
let currentSiegeBannerPortId = null;

function hideSiegeAlertBanner() {
  if (siegeBannerTimer) { clearTimeout(siegeBannerTimer); siegeBannerTimer = null; }
  currentSiegeBannerPortId = null;
  siegeAlertBanner?.classList.add('hidden');
}

function showSiegeAlertBanner({ battleId = null, portId = null, portName = 'Port', portOwner = '', attackerName = 'Un capitaine', attackerId = null } = {}) {
  if (!siegeAlertBanner) return;
  const ownerMeta = portOwner ? (NATIONS_BY_ID[portOwner]?.shortName || portOwner) : '';
  if (siegeAlertTitle) siegeAlertTitle.textContent = `⚔️ SIÈGE DE ${String(portName).toUpperCase()} !`;
  if (siegeAlertDesc) {
    siegeAlertDesc.textContent = `${attackerName} attaque ${portName}${ownerMeta ? ` (${ownerMeta})` : ''} — naviguez jusqu’au port pour rejoindre !`;
  }
  currentSiegeBannerPortId = portId || null;
  const canTrace = Boolean(portId && PORTS_BY_ID[portId] && !battle && attackerId !== mp.selfId);
  if (btnSiegeAlertJoin) {
    btnSiegeAlertJoin.classList.toggle('hidden', !canTrace);
  }
  siegeAlertBanner.classList.remove('hidden');
  audio.playBell?.();
  if (siegeBannerTimer) clearTimeout(siegeBannerTimer);
  siegeBannerTimer = setTimeout(hideSiegeAlertBanner, 16000);
}

if (btnSiegeAlertClose) btnSiegeAlertClose.addEventListener('click', hideSiegeAlertBanner);
if (btnSiegeAlertJoin) {
  btnSiegeAlertJoin.addEventListener('click', () => {
    const pid = currentSiegeBannerPortId;
    hideSiegeAlertBanner();
    if (!pid || !PORTS_BY_ID[pid]) return;
    state.targetPortId = pid;
    state.activeBeacon = null;
    saveGame();
    const pName = PORTS_BY_ID[pid].name;
    ui.showToast(`🧭 Cap tracé vers ${pName} ! Naviguez manuellement jusqu’à la zone de siège pour rejoindre.`, 'good');
  });
}

function startPortSiege(port) {
  if (!port || battle) return;
  const owner = getPortOwner(state, port.id);
  const def = ensurePortDefense(state, port.id);
  if (mp.connected) {
    ui.closeModal();
    mp.startSiege({
      portId: port.id,
      portName: port.name,
      portOwner: owner,
      windAngle: seaScene.windAngle,
      windSpeed: seaScene.windSpeed,
    });
    return;
  }
  keys.clear();
  ui.closeModal();
  seaScene.timeScaleIndex = 0;
  if (hudEl) hudEl.style.display = 'none';
  showSiegeAlertBanner({
    portName: port.name,
    portOwner: owner,
    attackerName: state.captainName || 'Votre flotte',
  });
  battle = createBattle(state, null, {
    isSiege: true,
    portId: port.id,
    portName: port.name,
    portOwner: owner,
    defenseState: def,
    maxKnots: getEffectiveMaxKnots(state),
    draftRatio: getCargoDraftRatio(state),
    windAngle: seaScene.windAngle,
    windSpeed: seaScene.windSpeed,
  });
  audio.unlock();
  audio.playBell();
  ui.showToast(`🏰 Siège de ${port.name} ! Détruisez les défenses côtières pour conquérir le port !`, 'warn');
}

function initiatePvPChallenge(targetId) {
  if (!mp.connected) {
    ui.showToast('Connectez-vous au serveur multijoueur pour défier un capitaine.', 'warn');
    return;
  }
  if (battle) return;
  if (state.scene !== 'sea') {
    ui.showToast('Prenez d’abord la mer pour engager un duel PvP.', 'warn');
    return;
  }
  ui.closeModal();
  mp.startPvPBattle(targetId, {
    windAngle: seaScene.windAngle,
    windSpeed: seaScene.windSpeed,
    env: getBattleEnvironment(seaScene),
  });
}

function connectMultiplayerFromInputs() {
  prefs.mpRoom = 'monde';
  prefs.mpServer = '';
  savePrefs();
  if (authToken && !authToken.startsWith('offline_') && !authToken.startsWith('guest_')) {
    mp.connect({ serverUrl: '', room: 'monde', authToken, profile: buildMpProfile() });
  }
}

mp = new MultiplayerClient({
  onStatus: ({ connected, count }) => {
    if (hudMpStatus) {
      hudMpStatus.textContent = connected ? '🟢 En ligne' : '⚪ Solo';
      hudMpStatus.classList.toggle('online', Boolean(connected));
      hudMpStatus.classList.toggle('offline', !connected);
    }
    if (mpBtnLabel) mpBtnLabel.textContent = `En ligne (${count || 1})`;
    if (ui.activeModal === 'multiplayer' && started) {
      ui.openModal('multiplayer', state, seaScene);
    }
  },
  onAuthRequired: (reason) => {
    ui.showToast(reason || 'Connexion au compte requise.', 'warn');
    started = false;
    showMenuView('auth');
    titleScreen.classList.remove('hidden');
  },
  onWelcome: (msg) => {
    if (msg.portOwners && typeof msg.portOwners === 'object') {
      state.portOwners = { ...(state.portOwners || {}), ...msg.portOwners };
    }
    if (msg.portDefenses && typeof msg.portDefenses === 'object') {
      state.portDefenses = { ...(state.portDefenses || {}), ...msg.portDefenses };
    }
    if (msg.marketShifts && typeof msg.marketShifts === 'object') {
      state.roomMarketShifts = { ...(state.roomMarketShifts || {}), ...msg.marketShifts };
    }
    if (mpChatLog) mpChatLog.textContent = '';
    for (const entry of msg.chat || []) appendChatMessage(entry);
  },
  onPortDefenseUpdate: (msg) => {
    if (msg.portId && msg.defense) {
      if (!state.portDefenses) state.portDefenses = {};
      state.portDefenses[msg.portId] = msg.defense;
      if (ui.activeModal === 'chantier' && state.currentPortId === msg.portId) {
        ui.renderModal(state, seaScene);
      }
    }
  },
  onMarketShift: (msg) => {
    if (!state.roomMarketShifts) state.roomMarketShifts = {};
    state.roomMarketShifts[`${msg.portId}:${msg.goodId}`] = msg.shift;
  },
  onWreckReward: (wreck) => {
    if (!wreck) return;
    state.gold += wreck.gold || 0;
    if (wreck.cargo) {
      for (const [gid, q] of Object.entries(wreck.cargo)) {
        if (getFreeCargoSpace(state) >= q) state.ship.cargo[gid] = (state.ship.cargo[gid] || 0) + q;
      }
    }
    audio.playCoins();
    ui.showToast(`💎 Épave récupérée : +${wreck.gold} Écus !`, 'good');
    saveGame();
  },
  onConvoyReward: (msg) => {
    state.gold += msg.share || 0;
    state.bounty = Math.min(2000, (state.bounty || 0) + 120);
    audio.playCoins();
    ui.showToast(`👑 Convoi royal pillé ! +${msg.share} Écus (Prime +120 Éc.)`, 'good');
    saveGame();
  },
  onDispatchClaimed: (msg) => {
    ui.showToast(`📨 Course de dépêche remportée par ${msg.by} (+${msg.reward} Éc.) !`, 'good');
  },
  onPvPReward: (msg) => {
    state.gold += msg.gold || 0;
    state.reputation += 28;
    audio.playCoins();
    ui.showToast(`🏆 Victoire ! +${msg.gold} Écus${msg.bounty ? ` (dont ${msg.bounty} de prime)` : ''} !`, 'good');
    saveGame();
  },
  onChat: (entry) => appendChatMessage(entry),
  onPortClaimed: (msg) => {
    if (msg.portId && msg.nationId) {
      if (!state.portOwners) state.portOwners = {};
      state.portOwners[msg.portId] = msg.nationId;
      const pName = PORTS_BY_ID[msg.portId]?.name || msg.portId;
      ui.showToast(`🏴 ${msg.by || 'Un capitaine'} a pris ${pName} !`, 'good');
    }
  },
  onToast: (text, tone) => ui.showToast(text, tone),
  onBattleInit: (msg) => startPvPBattleFromServer(msg),
  onSiegeAlert: (msg) => showSiegeAlertBanner(msg),
  onBattleParticipantJoined: (msg) => {
    if (battle && battle.battleId === msg.battleId && msg.participant) {
      addBattleParticipant(battle, msg.participant);
    }
  },
  onBattleState: (msg) => {
    if (battle && battle.battleId === msg.battleId) applyRemoteBattleState(battle, msg);
  },
  onBattleFire: (msg) => {
    if (battle && battle.battleId === msg.battleId) applyRemoteBattleFire(battle, msg, audio);
  },
  onBattleHit: (msg) => {
    if (battle && battle.battleId === msg.battleId) applyRemoteBattleHit(battle, msg, audio);
  },
  onFortHit: (msg) => {
    if (battle && battle.battleId === msg.battleId) applyRemoteFortHit(battle, msg, audio);
  },
  onBattleEnd: (msg) => {
    if (battle && battle.battleId === msg.battleId) handleRemoteBattleEnd(battle, msg.reason || msg.result, '');
  },
  onBattleOpponentLeft: (msg) => {
    if (!battle || battle.battleId !== msg.battleId) return;
    if (msg.id && battle.extraShips?.has(msg.id)) {
      removeBattleParticipant(battle, msg.id);
    } else if (battle.isPvP && !battle.isSiege && battle.extraShips?.size === 0) {
      handleRemoteBattleEnd(battle, 'fled', 'opponent_left');
    }
  },
});

const ui = new UIManager({
  audio,
  onSave: saveGame,
  onTutorialAction: (actionId) => notifyTutorialAdvance(actionId),
  onTutorialReset: () => updateTutorialCard(),
  getCreatorEmail,
  setCreatorEmail,
  getMultiplayerInfo: () => ({
    connected: mp.connected,
    room: mp.room,
    serverUrl: mp.serverUrl,
    players: mp.getRemotePlayersList(),
    battles: mp.activeBattles || [],
    dispatch: mp.dispatch,
    convoy: mp.convoy,
    wrecks: mp.wrecks,
  }),
  onPortClaimed: (portId, nationId) => mp.sendClaimPort(portId, nationId),
  onMarketTrade: (mode, portId, goodId, qty, unitPrice) => mp.sendMarketTrade(mode, portId, goodId, qty, unitPrice),
  onBuyLetterOfMarque: (targetNation) => mp.sendBuyLetterOfMarque(targetNation),
  onProposeEscort: (targetId, portId, reward) => mp.sendProposeEscort(targetId, portId, reward),
  onClaimDispatch: (dispatchId) => mp.sendClaimDispatch(dispatchId),
  onJoinBattle: (battleId, side) => {
    const bt = (mp.activeBattles || []).find((x) => x.id === battleId);
    if (state.scene !== 'sea') {
      if (bt?.portId) state.targetPortId = bt.portId;
      ui.closeModal();
      ui.showToast('Prenez la mer et naviguez manuellement jusqu’à la zone de combat pour rejoindre !', 'warn');
      return;
    }
    if (bt && Number.isFinite(bt.x) && Number.isFinite(bt.y)) {
      const dist = Math.hypot(seaScene.shipX - bt.x, seaScene.shipY - bt.y);
      if (dist > 240) {
        if (bt.portId) state.targetPortId = bt.portId;
        ui.closeModal();
        ui.showToast('Trop loin ! Naviguez manuellement jusqu’à la zone de combat pour rejoindre.', 'warn');
        return;
      }
    }
    ui.closeModal();
    mp.joinBattle(battleId, side);
  },
  onRepairPortDefenses: (portId) => mp.sendRepairPortDefenses(portId),
  onUpgradePortDefenses: (portId) => mp.sendUpgradePortDefenses(portId),
  onAttackConvoy: () => mp.sendAttackConvoy(32),
  onPvPChallenge: (targetId) => initiatePvPChallenge(targetId),
  onZoomChange: applySeaZoom,
  onMuteToggle: () => {
    audio.unlock();
    audio.toggleMute();
    syncAudioButtons();
  },
  onSendCreatorMessage: sendCreatorMessage,
  onOpenMainMenu: () => {
    if (battle?.isPvP) mp.sendBattleEnd(battle.battleId, 'fled');
    mp.disconnect();
    saveGame();
    started = false;
    battle = null;
    if (hudEl) hudEl.style.display = '';
    keys.clear();
    if (continueBtn) continueBtn.style.display = '';
    showMenuView(authUser ? 'home' : 'auth');
    titleScreen.classList.remove('hidden');
  },
  onReset: () => {
    if (battle?.isPvP) mp.sendBattleEnd(battle.battleId, 'fled');
    mp.disconnect();
    try { localStorage.removeItem(SAVE_KEY); } catch {}
    started = false;
    battle = null;
    if (hudEl) hudEl.style.display = '';
    keys.clear();
    if (continueBtn) continueBtn.style.display = 'none';
    showMenuView(authUser ? 'new' : 'auth');
    titleScreen.classList.remove('hidden');
    if (captainInput) captainInput.focus();
  },
});

loadAssets();

nationCards.forEach((card) => {
  card.addEventListener('click', () => {
    selectedNationId = card.dataset.nation || 'france';
    nationCards.forEach((c) => c.classList.toggle('selected', c === card));
  });
});

function saveGame() {
  try {
    const payload = {
      state,
      seaPos: {
        shipX: seaScene.shipX,
        shipY: seaScene.shipY,
        lon: seaScene.lon,
        lat: seaScene.lat,
        angle: seaScene.angle,
        sailState: seaScene.sailState,
      },
    };
    localStorage.setItem(SAVE_KEY, JSON.stringify(payload));
    const base = getAuthHttpBase();
    if (base && authToken && !authToken.startsWith('offline_') && !authToken.startsWith('guest_')) {
      fetch(`${base}/api/auth/save`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${authToken}` },
        body: JSON.stringify({ token: authToken, save: payload }),
      }).catch(() => {});
    }
  } catch {}
}

function loadSavedGame() {
  try {
    const raw = localStorage.getItem(SAVE_KEY);
    if (!raw) return false;
    const parsed = JSON.parse(raw);
    if (!parsed?.state?.ship) return false;
    state = parsed.state;
    if (!state.unlockedRegions) state.unlockedRegions = { europe: true };
    if (!state.activeExpeditions) state.activeExpeditions = {};
    if (!state.tradeRoutes) state.tradeRoutes = [];
    if (!state.portOwners) state.portOwners = {};
    if (!state.portDefenses) state.portDefenses = {};
    if (!state.homePortId) state.homePortId = 'la_rochelle';
    if (!state.captainName) state.captainName = 'Jean-Baptiste';
    if (!state.nationId) state.nationId = 'france';
    ensureAllMarkets(state);
    if (parsed.seaPos) {
      const migrated = { ...parsed.seaPos };
      if (migrated.lon != null && migrated.lat != null) {
        const [mx, my] = geoToWorld(migrated.lon, migrated.lat);
        migrated.shipX = mx;
        migrated.shipY = my;
      }
      Object.assign(seaScene, migrated, {
        cameraX: migrated.shipX,
        cameraY: migrated.shipY,
      });
    }
    return true;
  } catch {
    return false;
  }
}

function handleShipwreck(cause) {
  audio.playExplosion();
  const lostGold = Math.round(state.gold * 0.2);
  state.gold = Math.max(0, state.gold - lostGold);
  for (const gId of Object.keys(state.ship.cargo)) {
    state.ship.cargo[gId] = Math.floor(state.ship.cargo[gId] * 0.6);
    if (state.ship.cargo[gId] <= 0) delete state.ship.cargo[gId];
  }
  const ins = claimCargoInsurance(state);
  state.ship.hull = Math.max(20, Math.round(state.ship.maxHull * 0.45));
  state.ship.morale = Math.max(20, state.ship.morale - 20);
  const rescuePort = state.homePortId || state.currentPortId;
  dockAtPort(rescuePort);
  addLog(state, `💥 NAUFRAGE dans ${cause} ! Navire remorqué à ${PORTS_BY_ID[rescuePort]?.name} (-${lostGold} Écus, partie de la cale perdue).`);
  if (ins.ok && ins.payout > 0) {
    ui.showToast(`🛡️ Assurance versée : +${ins.payout} Écus remboursés suite au naufrage (${cause}) !`, 'good');
  } else {
    ui.showToast(`💥 NAUFRAGE (${cause}) ! Coque brisée : remorquage au port (-${lostGold} Écus).`, 'bad');
  }
}

function startBattle(ai) {
  if (battle || !ai) return;
  if (ai.isRemotePlayer) {
    initiatePvPChallenge(ai.id);
    return;
  }
  keys.clear();
  ui.closeModal();
  seaScene.timeScaleIndex = 0;
  if (hudEl) hudEl.style.display = 'none';
  battle = createBattle(state, ai, {
    maxKnots: getEffectiveMaxKnots(state),
    draftRatio: getCargoDraftRatio(state),
    windAngle: seaScene.windAngle,
    windSpeed: seaScene.windSpeed,
    inStorm: Boolean(seaScene.inStorm),
    env: getBattleEnvironment(seaScene),
  });
  audio.unlock();
  audio.playBell();
  ui.showToast(`⚔️ Combat naval engagé contre ${ai.name || 'un navire ennemi'} !`, 'warn');
}

function endBattle() {
  if (!battle) return;
  const b = battle;
  battle = null;
  if (hudEl) hudEl.style.display = '';
  keys.clear();

  state.ship.hull = Math.max(0, Math.round(b.player.hull));
  state.ship.crew = Math.max(1, Math.round(b.player.crew));
  if (b.player.ammoStock) {
    state.ship.ammo = {
      boulet: Math.max(0, Math.floor(b.player.ammoStock.boulet || 0)),
      chaine: Math.max(0, Math.floor(b.player.ammoStock.chaine || 0)),
      mitraille: Math.max(0, Math.floor(b.player.ammoStock.mitraille || 0)),
    };
  }
  if (b.falseFlagTriggered) {
    state.falseFlag = false;
    state.bounty = Math.min(2000, (state.bounty || 0) + 150);
    addLog(state, `☠️ Trahison sous faux pavillon ! Prime +150 Écus (total : ${state.bounty} Éc.) et taxes doublées.`);
    ui.showToast(`☠️ Statut RECHERCHÉ ! Prime +150 Écus, taxes portuaires doublées.`, 'bad');
  }

  if (b.battleId && !b.finished) {
    mp.sendBattleEnd(b.battleId, 'fled');
  }

  if (b.isSiege && b.portId) {
    if (b.result === 'port_captured') {
      if (!state.portOwners) state.portOwners = {};
      state.portOwners[b.portId] = state.nationId;
      if (!state.portDefenses) state.portDefenses = {};
      state.portDefenses[b.portId] = {
        level: 1,
        forts: [
          { id: 'fort_1', name: 'Bastion Ouest', hp: 35, maxHp: 100, cannons: 2 },
          { id: 'fort_2', name: 'Batterie Centrale', hp: 35, maxHp: 100, cannons: 2 },
        ],
      };
      if (!mp.connected) {
        state.gold += 350;
        state.reputation += 45;
      }
      state.stats.coloniesClaimed = (state.stats.coloniesClaimed || 0) + 1;
      addLog(state, `🏰 CONQUÊTE ! ${b.portName || b.portId} rejoint votre Royaume ! Pensez à réparer et améliorer ses défenses.`);
      ui.showToast(`🏰 ${b.portName || b.portId} CONQUIS ! (+350 Écus) — Réparez/améliorez les défenses au port !`, 'good');
      ui.checkAndNotifyMissions(state);
      saveGame();
      return;
    }
    if (b.result === 'defeat') {
      handleShipwreck(`Siège de ${b.portName || 'Port'}`);
      return;
    }
    // Sauvegarde les dégâts infligés aux fortifications même si on rompt le siège
    if (Array.isArray(b.forts) && b.forts.length > 0) {
      if (!state.portDefenses) state.portDefenses = {};
      state.portDefenses[b.portId] = {
        level: state.portDefenses[b.portId]?.level || 1,
        forts: b.forts.map((f) => ({ id: f.id, name: f.name, hp: Math.round(f.hp), maxHp: f.maxHp, cannons: f.cannons })),
      };
    }
    ui.showToast(`Vous avez rompu le siège de ${b.portName || 'Port'}.`, 'warn');
    saveGame();
    return;
  }

  const ai = b.aiRef;
  if (b.result === 'defeat') {
    handleShipwreck(b.enemy.name || 'combat naval');
    return;
  }

  if (b.result === 'sunk' || b.result === 'captured') {
    if (b.isPvP) {
      const lootGold = 240;
      const repGain = 28;
      if (!mp.connected) {
        state.gold += lootGold;
        state.reputation += repGain;
      }
      addLog(state, `⚔️ VICTOIRE PvP contre ${b.enemy.name} ! +${lootGold} Écus, +${repGain} rép.`);
      ui.showToast(`⚔️ VICTOIRE PvP contre ${b.enemy.name} !${mp.connected ? ' (prime confirmée par le serveur)' : ` +${lootGold} Écus, +${repGain} rép.`}`, 'good');
      ui.checkAndNotifyMissions(state);
      saveGame();
      return;
    }

    if (ai) {
      ai.respawnTimer = ai.type === 'merchant' ? 120 : 85;
      ai.chasing = false;
      ai.hp = ai.maxHp || 100;
    }
    if (ai?.type === 'pirate') {
      state.stats.piratesDefeated = (state.stats.piratesDefeated || 0) + 1;
    }
    if (b.result === 'captured' && b.captureInfo) {
      ui.openModal('boarding_choice', state, seaScene, {
        ...b.captureInfo,
        lootGood: ai?.type === 'merchant' ? 'epices' : ai?.type === 'warship' ? 'or' : 'soie',
      });
      saveGame();
      return;
    }

    const base = ai?.type === 'warship' ? 260 : ai?.type === 'merchant' ? 140 : 180;
    const mult = ai?.difficulty || 1;
    const lootGold = Math.round((base + Math.floor(Math.random() * 120)) * mult);
    state.gold += lootGold;
    const repGain = ai?.type === 'warship' ? 26 : ai?.type === 'merchant' ? 10 : 20;
    state.reputation += repGain;
    addLog(state, `⚔️ ${b.enemy.name} COULÉ en arène navale ! +${lootGold} Écus, +${repGain} rép.`);
    ui.showToast(`⚔️ ${b.enemy.name} COULÉ ! +${lootGold} Écus, +${repGain} rép.`, 'good');
    ui.checkAndNotifyMissions(state);
    saveGame();
  } else if (b.result === 'fled' || b.result === 'enemy_fled') {
    if (!b.isPvP && ai) {
      ai.cooldown = 35;
      ai.chasing = false;
      ai.hp = Math.max(10, Math.round((b.enemy.hull / Math.max(1, b.enemy.maxHull)) * (ai.maxHp || 100)));
    }
    ui.showToast(
      b.result === 'fled'
        ? 'Vous avez rompu le combat et rejoint la haute mer.'
        : 'Le navire adverse a quitté le combat !',
      'warn'
    );
    saveGame();
  }
}

function enterSea() {
  audio.unlock();
  audio.playBell();
  audio.setSceneVolume('sea');
  state.scene = 'sea';
  launchFromPort(seaScene, state.currentPortId);
  ui.closeModal();
  notifyTutorialAdvance('sail');
  saveGame();
  const portName = PORTS_BY_ID[state.currentPortId]?.name || 'Port';
  ui.showToast(`Appareillage de ${portName} ! Approchez un ennemi et cliquez dessus (ou [Espace]) pour engager le combat ⚔️`, 'good');
}

function dockAtPort(portId) {
  const dockCheck = canShipDockAtPort(state, portId);
  if (!dockCheck.allowed) {
    const targetPort = PORTS_BY_ID[portId];
    if (targetPort && state.scene === 'sea') {
      ui.showToast(`⚔️ ${dockCheck.reason}`, 'warn');
      startPortSiege(targetPort);
    } else {
      ui.showToast(dockCheck.reason, 'warn');
    }
    return;
  }
  audio.unlock();
  audio.playBell();
  audio.setSceneVolume('port');
  state.scene = 'port';
  state.currentPortId = portId;
  state.discoveredPorts[portId] = true;
  if (!state.visitedPorts) state.visitedPorts = {};
  state.visitedPorts[portId] = true;
  if (state.targetPortId === portId) state.targetPortId = null;
  resetPlayerAtQuay(portScene);
  ui.closeModal();
  const port = PORTS_BY_ID[portId];
  const owner = getPortOwner(state, portId);
  addLog(state, `Escale à ${port.name} (${port.region}).`);
  if (owner === 'unclaimed') {
    ui.showToast(`🏳️ ${port.name} est une ville libre ! Cliquez sur « 🏴 Revendiquer » pour l’annexer à votre Royaume !`, 'good');
  } else {
    ui.showToast(`Accostage à ${port.name} (${port.region}).`, 'good');
  }
  if (state.tutorial && portId !== state.tutorial.startPortId) {
    notifyTutorialAdvance('arrive');
    if (authUser?.isGuest && !state.guestPromptShown) {
      state.guestPromptShown = true;
      ui.showToast('👑 Premier voyage réussi ! Créez un compte depuis le Menu (⚙️ → Menu Principal) pour sauvegarder en ligne.', 'good');
    }
  } else {
    updateTutorialCard();
  }
  ui.checkAndNotifyMissions(state);
  saveGame();
}

function interactInPort(id) {
  audio.unlock();
  if (id === 'caravelle') enterSea();
  else if (['bourse', 'taverne', 'chantier', 'entrepot'].includes(id)) {
    ui.openModal(id, state, seaScene);
  }
}

function resizeCanvas() {
  canvas.width = window.innerWidth;
  canvas.height = window.innerHeight;
}
window.addEventListener('resize', resizeCanvas);
resizeCanvas();

const mobileCtrl = initMobileControls({
  canvas,
  keys,
  callbacks: {
    onInteract: () => {
      if (state.scene === 'port' && portScene.nearbyInteractable) {
        interactInPort(portScene.nearbyInteractable.id);
      }
    },
    onSeaSailDelta: (delta) => {
      if (state.scene === 'sea') setSailState(seaScene, seaScene.sailState + delta, audio);
    },
    onToggleCloseHauled: () => {
      if (state.scene !== 'sea') return;
      seaScene.closeHauledMode = !seaScene.closeHauledMode;
      ui.showToast(seaScene.closeHauledMode ? '⛵ Allure : Courir au plus près activé.' : '⛵ Allure normale.', 'good');
    },
    onToggleFalseFlag: () => {
      if (state.scene !== 'sea') return;
      state.falseFlag = !state.falseFlag;
      ui.showToast(state.falseFlag ? '🏳️ Faux pavillon neutre hissé !' : '🏴 Pavillon national hissé.', 'warn');
    },
    onSeaEngage: () => {
      if (state.scene !== 'sea') return;
      const target = findEngageableShip(seaScene, state);
      if (target) startBattle(target);
    },
    onSeaDock: () => {
      if (state.scene === 'sea' && seaScene.nearbyPort) dockAtPort(seaScene.nearbyPort.id);
    },
    onZoom: (delta) => {
      if (battle) adjustBattleZoom(battle, delta * 0.25);
      else if (state.scene === 'sea') applySeaZoom(adjustSeaZoom(seaScene, delta));
    },
    onBattleSailDelta: (delta) => {
      if (battle && !battle.finished && !battle.paused) setBattleSail(battle, delta, audio);
    },
    onBattleFire: (side, single) => {
      if (!battle) return;
      if (battle.finished) { endBattle(); return; }
      playerFire(battle, audio, { side: side || undefined, single: Boolean(single) });
    },
    onBattleAmmo: (ammoId) => {
      if (battle && !battle.finished && !battle.paused) setBattleAmmo(battle, ammoId);
    },
    onBattleBoard: () => {
      if (battle && !battle.finished && !battle.paused) requestBoarding(battle, audio);
    },
    onBattleFightFire: () => {
      if (battle && !battle.finished && !battle.paused) toggleFightFire(battle);
    },
    onBattlePump: () => {
      if (battle && !battle.finished && !battle.paused) togglePump(battle, audio);
    },
    onBattlePause: () => {
      if (!battle) return;
      if (battle.finished) endBattle();
      else battle.paused = !battle.paused;
    },
    onMenuAction: (action) => {
      if (!started || ui.activeModal === 'event') return;
      if (action === 'missions') ui.openModal('missions', state, seaScene);
      else if (action === 'routes') ui.openModal('routes', state, seaScene);
      else if (action === 'multiplayer') ui.openModal('multiplayer', state, seaScene);
      else if (action === 'ledger') ui.openModal('ledger', state, seaScene);
      else if (action === 'pause') ui.openModal('pause', state, seaScene);
      else if (action === 'defenses') ui.openModal('chantier', state, seaScene, { tab: 'defenses' });
      else if (action === 'mute') {
        audio.toggleMute();
        syncAudioButtons();
      } else if (action === 'chat' && mpChatBox) {
        const collapsed = mpChatBox.classList.toggle('collapsed');
        if (btnChatToggle) btnChatToggle.textContent = collapsed ? '▸' : '▾';
      }
    },
  },
});

window.addEventListener('keydown', (e) => {
  if (!started) return;
  if (document.activeElement && ['INPUT', 'TEXTAREA', 'SELECT'].includes(document.activeElement.tagName)) return;

  if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Tab', 'Space'].includes(e.code)) {
    e.preventDefault();
  }

  // Commandes dédiées à l'arène de combat naval 2D
  if (battle) {
    if (e.code === 'Escape') {
      if (battle.finished) endBattle();
      else battle.paused = !battle.paused;
      return;
    }
    if (e.code === 'Enter' && battle.finished) {
      endBattle();
      return;
    }
    if (e.code === 'Space') {
      if (battle.finished) endBattle();
      else if (!e.repeat) playerFire(battle, audio, { single: false });
      return;
    }
    if (!battle.finished && !battle.paused && !e.repeat) {
      if (e.code === 'KeyZ' || e.code === 'KeyW' || e.code === 'ArrowUp') {
        setBattleSail(battle, +1, audio);
      } else if (e.code === 'KeyS' || e.code === 'ArrowDown') {
        setBattleSail(battle, -1, audio);
      } else if (e.code === 'KeyT') {
        playerFire(battle, audio, { single: true });
      } else if (e.code === 'Digit1' || e.code === 'Numpad1') {
        setBattleAmmo(battle, 'boulet');
      } else if (e.code === 'Digit2' || e.code === 'Numpad2') {
        setBattleAmmo(battle, 'chaine');
      } else if (e.code === 'Digit3' || e.code === 'Numpad3') {
        setBattleAmmo(battle, 'mitraille');
      } else if (e.code === 'KeyB') {
        requestBoarding(battle, audio);
      } else if (e.code === 'KeyF') {
        toggleFightFire(battle);
      } else if (e.code === 'KeyR') {
        togglePump(battle, audio);
      }
    }
    keys.add(e.code);
    return;
  }

  if (e.code === 'Escape') {
    if (ui.activeModal === 'event') return;
    if (ui.isModalOpen()) ui.closeModal();
    else ui.openModal('pause', state, seaScene);
    return;
  }

  if (e.code === 'Tab' || e.code === 'KeyM') {
    if (ui.activeModal === 'event') return;
    if (ui.activeModal === 'ledger') ui.closeModal();
    else ui.openModal('ledger', state, seaScene);
    return;
  }

  if (e.code === 'KeyJ') {
    if (ui.activeModal === 'event') return;
    if (ui.activeModal === 'missions') ui.closeModal();
    else ui.openModal('missions', state, seaScene);
    return;
  }

  if (e.code === 'KeyL') {
    if (ui.activeModal === 'event') return;
    if (ui.activeModal === 'routes') ui.closeModal();
    else ui.openModal('routes', state, seaScene);
    return;
  }

  if (e.code === 'KeyP') {
    if (ui.activeModal === 'event') return;
    if (ui.activeModal === 'multiplayer') ui.closeModal();
    else ui.openModal('multiplayer', state, seaScene);
    return;
  }

  if (ui.isModalOpen()) return;

  if (e.code === 'KeyE') {
    if (state.scene === 'port' && portScene.nearbyInteractable) {
      interactInPort(portScene.nearbyInteractable.id);
    } else if (state.scene === 'sea' && seaScene.nearbyPort) {
      dockAtPort(seaScene.nearbyPort.id);
    }
    return;
  }

  if (state.scene === 'sea' && !e.repeat) {
    if (e.code === 'Space') {
      const target = findEngageableShip(seaScene, state);
      if (target) {
        e.preventDefault();
        startBattle(target);
      }
      return;
    }
    if (e.code === 'KeyZ' || e.code === 'KeyW' || e.code === 'ArrowUp') {
      setSailState(seaScene, seaScene.sailState + 1, audio);
    } else if (e.code === 'KeyS' || e.code === 'ArrowDown') {
      setSailState(seaScene, seaScene.sailState - 1, audio);
    } else if (e.code === 'KeyC') {
      seaScene.closeHauledMode = !seaScene.closeHauledMode;
      ui.showToast(seaScene.closeHauledMode ? '⛵ Allure : Courir au plus près activé.' : '⛵ Allure normale.', 'good');
    } else if (e.code === 'KeyG') {
      state.falseFlag = !state.falseFlag;
      ui.showToast(state.falseFlag ? '🏳️ Faux pavillon neutre hissé !' : '🏴 Pavillon national hissé.', 'warn');
    }
  }

  keys.add(e.code);
});

window.addEventListener('keyup', (e) => keys.delete(e.code));
window.addEventListener('blur', () => keys.clear());

// Suivi du curseur pour la visée (arène 2D & mer)
canvas.addEventListener('mousemove', (e) => {
  if (!started) return;
  if (battle) {
    setBattleMouse(battle, canvas, e.clientX, e.clientY);
    return;
  }
  if (state.scene === 'sea') updateSeaMousePos(seaScene, canvas, e.clientX, e.clientY);
});

// Molette souris : zoom caméra (arène 2D ou mer)
canvas.addEventListener(
  'wheel',
  (e) => {
    if (!started || ui.isModalOpen()) return;
    if (battle) {
      e.preventDefault();
      adjustBattleZoom(battle, e.deltaY < 0 ? 0.07 : -0.07);
      return;
    }
    if (state.scene !== 'sea') return;
    e.preventDefault();
    const nextZoom = adjustSeaZoom(seaScene, e.deltaY < 0 ? 0.25 : -0.25);
    applySeaZoom(nextZoom);
    updateSeaMousePos(seaScene, canvas, e.clientX, e.clientY);
  },
  { passive: false }
);

// Clic droit désactivé pour le combat (tout se joue au clic gauche et au clavier)
canvas.addEventListener('contextmenu', (e) => {
  e.preventDefault();
});

// Clic gauche : bordée complète en arène 2D, marcher/interagir au port, engager/accoster en mer
canvas.addEventListener('click', (e) => {
  if (!started || ui.isModalOpen()) return;
  audio.unlock();
  if (battle) {
    if (battle.finished) endBattle();
    else {
      setBattleMouse(battle, canvas, e.clientX, e.clientY);
      playerFire(battle, audio, { single: false });
    }
    return;
  }
  const rect = canvas.getBoundingClientRect();
  const cx = (e.clientX - rect.left) * (canvas.width / rect.width);
  const cy = (e.clientY - rect.top) * (canvas.height / rect.height);

  if (state.scene === 'port') {
    const { scale, offsetX, offsetY } = getPortViewportTransform(canvas);
    handlePortClick(portScene, state, (cx - offsetX) / scale, (cy - offsetY) / scale, interactInPort);
  } else if (state.scene === 'sea') {
    const target = findEngageableShip(seaScene, state);
    if (target) {
      startBattle(target);
    } else if (seaScene.nearbyPort) {
      dockAtPort(seaScene.nearbyPort.id);
    }
  }
});

minimapCanvas.style.cursor = 'pointer';
minimapCanvas.addEventListener('click', () => {
  if (!started || battle || ui.activeModal === 'event') return;
  ui.openModal('ledger', state, seaScene);
});

document.getElementById('btn-cannons').addEventListener('click', () => {
  if (!started || battle || state.scene !== 'sea' || ui.activeModal === 'event') return;
  audio.unlock();
  const target = findEngageableShip(seaScene, state);
  if (target) startBattle(target);
  else ui.showToast('Aucun ennemi à portée d’engagement (approchez-vous d’un pirate ou d’un navire ennemi).', 'warn');
});

document.getElementById('btn-claim-port').addEventListener('click', () => {
  if (!started || state.scene !== 'port' || ui.activeModal === 'event') return;
  ui.openModal('bourse', state, seaScene);
});

document.getElementById('btn-routes').addEventListener('click', () => {
  if (!started || ui.activeModal === 'event') return;
  if (ui.activeModal === 'routes') ui.closeModal();
  else ui.openModal('routes', state, seaScene);
});

const hudGoalStripEl = document.getElementById('hud-goal-strip');
if (hudGoalStripEl) {
  hudGoalStripEl.addEventListener('click', () => {
    if (!started || battle || ui.activeModal === 'event') return;
    if (state.scene === 'port') ui.openModal('chantier', state, seaScene, { tab: 'warship' });
    else ui.openModal('missions', state, seaScene);
  });
}

if (btnMultiplayer) {
  btnMultiplayer.addEventListener('click', () => {
    if (!started || ui.activeModal === 'event') return;
    if (ui.activeModal === 'multiplayer') ui.closeModal();
    else ui.openModal('multiplayer', state, seaScene);
  });
}

if (btnChatToggle && mpChatBox) {
  btnChatToggle.addEventListener('click', () => {
    const collapsed = mpChatBox.classList.toggle('collapsed');
    btnChatToggle.textContent = collapsed ? '▸' : '▾';
  });
}

if (mpChatForm && mpChatInput) {
  mpChatForm.addEventListener('submit', (e) => {
    e.preventDefault();
    const txt = mpChatInput.value.trim();
    if (!txt) return;
    if (!mp.connected) {
      ui.showToast('Mode Solo : connectez-vous à un serveur multijoueur pour discuter.', 'warn');
      return;
    }
    mp.sendChat(txt);
    mpChatInput.value = '';
  });
}

document.getElementById('btn-toggle-scene').addEventListener('click', () => {
  if (!started || ui.activeModal === 'event') return;
  if (state.scene === 'port') enterSea();
  else dockAtPort(seaScene.nearbyPort ? seaScene.nearbyPort.id : state.currentPortId);
});

document.getElementById('btn-missions').addEventListener('click', () => {
  if (!started || ui.activeModal === 'event') return;
  if (ui.activeModal === 'missions') ui.closeModal();
  else ui.openModal('missions', state, seaScene);
});

document.getElementById('btn-ledger').addEventListener('click', () => {
  if (!started || ui.activeModal === 'event') return;
  if (ui.activeModal === 'ledger') ui.closeModal();
  else ui.openModal('ledger', state, seaScene);
});

document.getElementById('btn-pause').addEventListener('click', () => {
  if (!started || ui.activeModal === 'event') return;
  if (ui.activeModal === 'pause') ui.closeModal();
  else ui.openModal('pause', state, seaScene);
});

if (btnHudMute) {
  btnHudMute.addEventListener('click', () => {
    audio.unlock();
    audio.toggleMute();
    syncAudioButtons();
  });
}

[0, 1, 2].forEach((lvl) => {
  document.getElementById(`btn-sail-${lvl}`).addEventListener('click', () => {
    if (state.scene === 'sea') setSailState(seaScene, lvl, audio);
  });
});

const btnJoinBattle = document.getElementById('btn-join-battle');
if (btnJoinBattle) {
  btnJoinBattle.addEventListener('click', () => {
    if (!started || battle || state.scene !== 'sea') return;
    const bt = findNearbyActiveBattle(seaScene);
    const id = btnJoinBattle.dataset.battleId || bt?.id;
    if (!id) return;
    if (!mp.connected) {
      ui.showToast('Connectez-vous au serveur multijoueur pour rejoindre une bataille.', 'warn');
      return;
    }
    mp.joinBattle(id, null);
  });
}

const btnPortDefenses = document.getElementById('btn-port-defenses');
if (btnPortDefenses) {
  btnPortDefenses.addEventListener('click', () => {
    if (!started || state.scene !== 'port' || ui.activeModal === 'event') return;
    ui.openModal('chantier', state, seaScene, { tab: 'defenses' });
  });
}

let hasSave = false;
try { hasSave = Boolean(localStorage.getItem(SAVE_KEY)); } catch {}
const continueBtn = document.getElementById('btn-continue');
if (!hasSave && continueBtn) continueBtn.style.display = 'none';

// Navigation du Menu Principal (Jouer / Paramètres / Retour)
const btnMenuPlay = document.getElementById('btn-menu-play');
const btnMenuSettings = document.getElementById('btn-menu-settings');
const btnBackHome1 = document.getElementById('btn-back-home-1');
const btnBackHome2 = document.getElementById('btn-back-home-2');
const btnSendGmail = document.getElementById('btn-send-gmail');
const btnSendMailto = document.getElementById('btn-send-mailto');

if (btnMenuPlay) {
  btnMenuPlay.addEventListener('click', () => {
    audio.unlock();
    showMenuView('new');
    if (captainInput) captainInput.focus();
  });
}
if (btnMenuSettings) {
  btnMenuSettings.addEventListener('click', () => {
    audio.unlock();
    showMenuView('settings');
  });
}
if (btnBackHome1) btnBackHome1.addEventListener('click', () => showMenuView('home'));
if (btnBackHome2) btnBackHome2.addEventListener('click', () => showMenuView('home'));

if (btnSettingsMute) {
  btnSettingsMute.addEventListener('click', () => {
    audio.unlock();
    audio.toggleMute();
    syncAudioButtons();
  });
}

if (inputSeaZoom) {
  inputSeaZoom.value = seaScene.cameraZoom.toFixed(1);
  if (valSeaZoom) valSeaZoom.textContent = `×${seaScene.cameraZoom.toFixed(1)}`;
  inputSeaZoom.addEventListener('input', () => applySeaZoom(inputSeaZoom.value));
}

if (inputCreatorEmail) {
  inputCreatorEmail.value = getCreatorEmail();
  inputCreatorEmail.addEventListener('change', () => setCreatorEmail(inputCreatorEmail.value));
}

function handleMenuSendMessage(mode) {
  const res = sendCreatorMessage(
    mode,
    inputCreatorEmail ? inputCreatorEmail.value : '',
    inputMsgSubject ? inputMsgSubject.value : '',
    inputPlayerMsg ? inputPlayerMsg.value : ''
  );
  if (msgSendStatus) {
    msgSendStatus.textContent = res.msg;
    msgSendStatus.style.color = res.ok ? '#1f6b3b' : '#9c2219';
  }
}
if (btnSendGmail) btnSendGmail.addEventListener('click', () => handleMenuSendMessage('gmail'));
if (btnSendMailto) btnSendMailto.addEventListener('click', () => handleMenuSendMessage('mailto'));

function startNewCompany() {
  audio.unlock();
  audio.playBell();
  const rawName = captainInput ? captainInput.value.trim() : '';
  const captainName = rawName || 'Jean-Baptiste';
  state = createInitialState(captainName, selectedNationId);
  resetPlayerAtQuay(portScene);
  launchFromPort(seaScene, state.homePortId);
  titleScreen.classList.add('hidden');
  started = true;
  saveGame();
  updateTutorialCard();
  connectMultiplayerFromInputs();

  const nation = NATIONS_BY_ID[state.nationId] || NATIONS_BY_ID.france;
  const homePort = PORTS_BY_ID[state.homePortId] || PORTS_BY_ID.la_rochelle;
  ui.showToast(
    `${nation.flag} Bienvenue Capitaine ${state.captainName} à ${homePort.name} ! Suivez le tutoriel (🎓) pour votre premier voyage rentable.`,
    'good'
  );
}

document.getElementById('btn-start-new').addEventListener('click', startNewCompany);
if (captainInput) {
  captainInput.addEventListener('keydown', (e) => { if (e.key === 'Enter') startNewCompany(); });
}

if (continueBtn) {
  continueBtn.addEventListener('click', () => {
    audio.unlock();
    audio.playBell();
    loadSavedGame();
    titleScreen.classList.add('hidden');
    started = true;
    updateTutorialCard();
    connectMultiplayerFromInputs();
    const nation = NATIONS_BY_ID[state.nationId] || NATIONS_BY_ID.france;
    ui.showToast(`${nation.flag} Bon retour, Capitaine ${state.captainName} (${PORTS_BY_ID[state.currentPortId]?.name}).`, 'good');
  });
}

document.querySelectorAll('[data-map-style]').forEach((btn) => {
  btn.addEventListener('click', () => {
    applyMapStyle(btn.dataset.mapStyle);
  });
});

if (btnCloseHauled) {
  btnCloseHauled.addEventListener('click', () => {
    seaScene.closeHauledMode = !seaScene.closeHauledMode;
    ui.showToast(seaScene.closeHauledMode ? '⛵ Allure : Courir au plus près activé.' : '⛵ Allure normale.', 'good');
  });
}
if (btnFalseFlag) {
  btnFalseFlag.addEventListener('click', () => {
    state.falseFlag = !state.falseFlag;
    ui.showToast(state.falseFlag ? '🏳️ Faux pavillon neutre hissé !' : '🏴 Pavillon national hissé.', 'warn');
  });
}

showMenuView('auth');
syncAudioButtons();
syncMapStyleButtons();

// Vérifie discrètement si le serveur Render est en veille + restaure la session
(async () => {
  const base = getAuthHttpBase();
  if (!base) return;
  await wakeRenderServerIfSlow();
  if (!authToken || authToken.startsWith('offline_') || authToken.startsWith('guest_')) return;
  try {
    const res = await fetch(`${base}/api/auth/me?token=${encodeURIComponent(authToken)}`);
    if (!res.ok) {
      authToken = null;
      try { localStorage.removeItem(AUTH_TOKEN_KEY); } catch {}
      return;
    }
    const data = await res.json();
    if (data?.ok && data.user) {
      authUser = data.user;
      if (captainInput) captainInput.value = authUser.displayName || authUser.username;
      if (authUser.save?.state?.ship) {
        try { localStorage.setItem(SAVE_KEY, JSON.stringify(authUser.save)); } catch {}
        if (continueBtn) continueBtn.style.display = '';
      }
      showMenuView('home');
    }
  } catch {}
})();

function loop(now) {
  const dt = Math.min(0.05, (now - lastFrameTime) / 1000);
  lastFrameTime = now;

  if (battle) {
    updateBattle(battle, keys, dt, audio);
    if (battle.battleId && !battle.finished && now - lastBattleNetSend >= 80) {
      lastBattleNetSend = now;
      mp.sendBattleState(battle.battleId, {
        side: battle.selfSide,
        x: battle.player.x,
        y: battle.player.y,
        angle: battle.player.angle,
        speed: battle.player.speed,
        rudder: battle.player.rudder,
        heel: battle.player.heel,
        yardAngle: battle.player.yardAngle,
        sailState: battle.player.sailState,
        hull: battle.player.hull,
        sails: battle.player.sails,
        crew: battle.player.crew,
      });
    }
    renderBattle(ctx, canvas, battle);
    mobileCtrl.update({ started, modalOpen: ui.isModalOpen(), scene: state.scene, battle, portScene, seaScene, state });
    requestAnimationFrame(loop);
    return;
  }

  if (started) {
    mp.step(dt);
    seaScene.remotePlayers = mp.getRemotePlayersList();
    seaScene.activeBattles = mp.activeBattles || [];
    seaScene.wrecks = mp.wrecks || [];
    seaScene.royalConvoy = mp.convoy || null;
    mp.sendState(buildMpProfile());
  }

  if (started && !ui.isModalOpen()) {
    if (state.scene === 'port') {
      portDayTimer += dt;
      if (portDayTimer >= 14) {
        portDayTimer -= 14;
        const alerts = advanceDay(state, false);
        alerts.forEach((a) => ui.showToast(a.text, a.type));
      }
      updatePortScene(portScene, state, keys, dt, audio, interactInPort);
    } else {
      updateSeaScene(
        seaScene,
        state,
        keys,
        dt,
        {
          onDayPassed: () => {
            const alerts = advanceDay(state, true);
            alerts.forEach((a) => ui.showToast(a.text, a.type));
            ui.checkAndNotifyMissions(state);
          },
          onToast: (msg, tone) => ui.showToast(msg, tone),
          onCollectWreck: (w) => {
            mp.sendCollectWreck(w.id);
            seaScene.wrecks = (seaScene.wrecks || []).filter((x) => x.id !== w.id);
          },
          onRegionsUnlocked: (unlocked) => {
            audio.playBell();
            unlocked.forEach((u) => {
              ui.showToast(
                `🗺️ TERRA INCOGNITA DÉBLOQUÉE : ${u.regName} (${u.portCount} villes libres à revendiquer, +${u.exp.rewardGold} Écus) !`,
                'good'
              );
            });
            ui.checkAndNotifyMissions(state);
            saveGame();
          },
          onPirateSunk: (pirate, lootGold, bonusText) => {
            audio.playBell();
            addLog(state, `💥 ${pirate.name} coulé au canon ! +${lootGold} Écus${bonusText}, +18 rép.`);
            ui.showToast(`💥 ${pirate.name} COULÉ AU CANON ! +${lootGold} Écus${bonusText}, +18 rép. !`, 'good');
            ui.checkAndNotifyMissions(state);
            saveGame();
          },
          onShipwreck: (cause) => handleShipwreck(cause),
          onPirateContact: (pirate) => startBattle(pirate),
          onRandomSeaEvent: () => {
            keys.clear();
            ui.openModal('event', state, seaScene, rollSeaEvent(state));
          },
        },
        audio
      );
    }
  }

  if (state.scene === 'port') renderPortScene(ctx, canvas, portScene, state);
  else renderSeaScene(ctx, canvas, seaScene, state);

  renderCompass(compassCanvas, seaScene);
  renderMinimap(minimapCanvas, seaScene, state);
  ui.updateHUD(state, seaScene);
  mobileCtrl.update({ started, modalOpen: ui.isModalOpen(), scene: state.scene, battle: null, portScene, seaScene, state });

  requestAnimationFrame(loop);
}

requestAnimationFrame(loop);
