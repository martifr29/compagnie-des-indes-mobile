// ============================================================================
// SCÈNE MER — COMBAT CLIC GAUCHE / ESPACE, TEMPÊTES, CONVOIS, VENT FLUIDE & TERRA INCOGNITA
// ============================================================================

import {
  ASSETS,
  CONTINENT_LABELS,
  DIPLOMACY_POWERS,
  LANDMASSES,
  PORTS,
  PORTS_BY_ID,
  SEA_LABELS,
  SEA_WORLD,
  SHIP_CLASSES,
  WORLD_REGIONS,
  drawNationFlag,
  geoToWorld,
  getOceanCurrent,
  getPortOwner,
  getPortOwnerMeta,
  getPrevailingWind,
  haversineNM,
  isPointRevealed,
  isRegionUnlocked,
  pixelsPerNM,
  shortestDeltaX,
  worldToGeo,
  wrapWorldX,
} from './config.js';
import {
  EXPLORATION_EXPEDITIONS,
  checkExplorationUnlock,
  getCargoDraftRatio,
  getEffectiveMaxKnots,
  getFreeCargoSpace,
  isRivalNation,
  tickTradeRoutes,
} from './economy.js';
import { drawMapTiles } from './maptiles.js';

export const TIME_SCALES = [
  { id: 1,  label: '×1',  desc: 'Temps réel (1h/s)', hoursPerSec: 1.0 },
];

export const ENGAGE_RANGE_PX = 96;
export const JOIN_BATTLE_RANGE_PX = 240;

export function findNearbyActiveBattle(seaScene, range = JOIN_BATTLE_RANGE_PX) {
  const list = Array.isArray(seaScene?.activeBattles) ? seaScene.activeBattles : [];
  let best = null;
  let bestDist = Infinity;
  for (const bt of list) {
    if (!bt || bt.x == null || bt.y == null) continue;
    const d = Math.hypot(shortestDeltaX(seaScene.shipX, bt.x), bt.y - seaScene.shipY);
    if (d <= range && d < bestDist) {
      bestDist = d;
      best = bt;
    }
  }
  return best;
}

// Estimation astronomique XVIe (Astrolabe / Arbalestrille + estime longitude)
export function getEstimatedGeo(seaScene, state) {
  const realLon = seaScene.lon ?? -2;
  const realLat = seaScene.lat ?? 46;
  const stormNoise = seaScene.inStorm ? 1.8 : 0.35;
  const t = seaScene.time || 0;
  const latErr = Math.sin(t * 0.17 + realLon * 0.1) * stormNoise * 0.65;
  const lonErr = Math.cos(t * 0.11 + realLat * 0.1) * (seaScene.inStorm ? 3.2 : 1.15);
  return {
    estLat: realLat + latErr,
    estLon: realLon + lonErr,
    latMargin: seaScene.inStorm ? '±1.2°' : '±0.3°',
    lonMargin: seaScene.inStorm ? '±3.2°' : '±1.1°',
    isRough: Boolean(seaScene.inStorm),
  };
}

export function getBattleEnvironment(_seaScene) {
  // Toutes les batailles navales se déroulent en pleine mer (100 % eau)
  return {
    isOpenSea: true,
    nearestLandDist: Infinity,
    sectors: [],
    biome: 'temperate',
    lon: _seaScene?.lon ?? -3,
    lat: _seaScene?.lat ?? 46,
  };
}

// Toutes les nations rivales s'attaquent + pirates toujours hostiles
export function isHostileAI(state, ai) {
  if (!ai) return false;
  if (ai.type === 'pirate') return true;
  if (ai.type === 'warship' && isRivalNation(state?.nationId, ai.ownerId)) return true;
  return false;
}

export function findEngageableShip(seaScene, state, range = ENGAGE_RANGE_PX, remotePlayers = seaScene.remotePlayers || []) {
  let best = null;
  let bestDist = Infinity;
  for (const rp of remotePlayers || []) {
    if (rp.scene !== 'sea' || rp.inBattle || rp.x == null) continue;
    const d = Math.hypot(shortestDeltaX(seaScene.shipX, rp.x), rp.y - seaScene.shipY);
    if (d <= range && d < bestDist) {
      bestDist = d;
      best = { ...rp, isRemotePlayer: true };
    }
  }
  for (const ai of seaScene.aiShips || []) {
    if (ai.x == null || ai.respawnTimer > 0) continue;
    if (!isHostileAI(state, ai)) continue;
    const d = Math.hypot(shortestDeltaX(seaScene.shipX, ai.x), ai.y - seaScene.shipY);
    if (d <= range && d < bestDist) {
      bestDist = d;
      best = ai;
    }
  }
  return best;
}

export const CHART_REGIONS = {
  world:    { label: '🌍 Monde',         minLon: -180, maxLon: 180, minLat: -58, maxLat: 62 },
  europe:   { label: '⚓ Europe',         minLon: -20,  maxLon: 26,  minLat: 30,  maxLat: 59 },
  indian:   { label: '🌶️ Afrique/Indes', minLon: -26,  maxLon: 95,  minLat: -42, maxLat: 34 },
  asia:     { label: '🏮 Asie/Pacif.',   minLon: 68,   maxLon: 165, minLat: -25, maxLat: 46 },
  americas: { label: '🌎 Amériques',     minLon: -115, maxLon: -28, minLat: -56, maxLat: 54 },
};

export const DEFAULT_SEA_ZOOM = 2.2;
export const MIN_SEA_ZOOM = 1.1;
export const MAX_SEA_ZOOM = 5.0;
export const CANNON_RANGE_PX = 48; // ~125 px à l'écran (zoom ×2.6) — courte portée réaliste près du navire !
export const BROADSIDE_HALF_ARC = 0.36; // ~21° de chaque côté (triangle tribord / bâbord)

export function createSeaScene(startPortId = 'la_rochelle') {
  const startPort = PORTS_BY_ID[startPortId] || PORTS_BY_ID.la_rochelle;
  const initWind = getPrevailingWind(startPort.launchLon, startPort.launchLat, 0, 3);

  // 6 escadres pirates espacées
  const pirates = [
    { name: 'Barbaresques de Gibraltar',   regionId: 'europe',         difficulty: 0.90, lon: -3.2,  lat: 36.1,  rLon: 2.0, rLat: 0.65, phase: 1.8, speed: 0.13 },
    { name: 'Corsaires du Cap-Vert',       regionId: 'west_africa',    difficulty: 1.00, lon: -19.5, lat: 21.0,  rLon: 2.8, rLat: 2.2,  phase: 4.2, speed: 0.12 },
    { name: 'Barbe-Rouge des Caraïbes',    regionId: 'americas_north', difficulty: 1.15, lon: -76.0, lat: 19.5,  rLon: 3.6, rLat: 1.8,  phase: 2.1, speed: 0.13 },
    { name: 'Écumeurs du Brésil',          regionId: 'south_africa',   difficulty: 1.15, lon: -32.0, lat: -16.0, rLon: 3.6, rLat: 2.5,  phase: 1.1, speed: 0.12 },
    { name: 'Corsaires d’Ormuz',           regionId: 'indian_ocean',   difficulty: 1.25, lon: 64.5,  lat: 14.5,  rLon: 3.8, rLat: 2.2,  phase: 1.3, speed: 0.13 },
    { name: 'Wokou de Mer de Chine',       regionId: 'east_asia',      difficulty: 1.35, lon: 118.0, lat: 21.0,  rLon: 3.4, rLat: 2.4,  phase: 4.4, speed: 0.14 },
  ].map((p) => {
    const maxHp = Math.round(85 * p.difficulty);
    return { type: 'pirate', ...p, hp: maxHp, maxHp, cooldown: 0, fireCooldown: 2.4, respawnTimer: 0 };
  });

  // Escadres royales rivales — TOUTES LES NATIONS S'ATTAQUENT !
  const nationalWarships = DIPLOMACY_POWERS.filter((pw) => ['france', 'angleterre', 'espagne'].includes(pw.id)).map((pw) => ({
    type: 'warship',
    ownerId: pw.id,
    name: pw.patrol.name,
    regionId: 'europe',
    difficulty: 1.08,
    lon: pw.patrol.lon,
    lat: pw.patrol.lat,
    rLon: pw.patrol.rLon,
    rLat: pw.patrol.rLat,
    phase: pw.patrol.phase,
    speed: 0.12,
    hp: 105,
    maxHp: 105,
    cooldown: 0,
    fireCooldown: 2.2,
    respawnTimer: 0,
  }));

  // 4 grandes tempêtes océaniques (dimensionnées pour l'océan 18000x7500)
  const storms = [
    { id: 'st_atlantique', name: 'Tempête de l’Atlantique', regionId: 'europe',         baseLon: -8.5,  baseLat: 45.2,  rLon: 2.6, rLat: 1.5, phase: 0.5, speed: 0.13, radius: 75 },
    { id: 'st_caraibes',   name: 'Ouragan des Antilles',    regionId: 'americas_north', baseLon: -67.0, baseLat: 22.0,  rLon: 5.0, rLat: 2.6, phase: 3.1, speed: 0.12, radius: 92 },
    { id: 'st_cap',        name: 'Tempête du Cap',          regionId: 'south_africa',   baseLon: 16.5,  baseLat: -37.0, rLon: 4.8, rLat: 2.4, phase: 1.2, speed: 0.14, radius: 92 },
    { id: 'st_indes',      name: 'Cyclone des Indes',       regionId: 'indian_ocean',   baseLon: 69.5,  baseLat: 11.5,  rLon: 5.2, rLat: 3.0, phase: 4.2, speed: 0.12, radius: 86 },
  ].map((s) => {
    const [x, y] = geoToWorld(s.baseLon, s.baseLat);
    return { ...s, x, y, lon: s.baseLon, lat: s.baseLat };
  });

  return {
    shipX: startPort.launchX,
    shipY: startPort.launchY,
    lon: startPort.launchLon,
    lat: startPort.launchLat,
    angle: Math.PI * 0.72,
    rudder: 0,
    speedKnots: 0,
    sailState: 0,
    closeHauledMode: false, // [C] Courir au plus près
    timeScaleIndex: 0,
    windAngle: initWind.angle,
    windSpeed: initWind.knots,
    apparentWindAngle: initWind.angle,
    apparentWindSpeed: initWind.knots,
    windZone: initWind.zone,
    windEfficiency: 1.0,
    luffing: false,
    currentName: null,
    cameraX: startPort.launchX,
    cameraY: startPort.launchY,
    cameraZoom: DEFAULT_SEA_ZOOM,
    mapStyle: 'satellite',
    wake: [],
    wakeTimer: 0,
    nearbyPort: null,
    chasedByPirate: null,
    engageTarget: null,
    remotePlayers: [],
    activeBattles: [],
    wrecks: [],
    royalConvoy: null,
    dispatchEvent: null,
    seaHoursAccum: 0,
    eventDistanceNM: 720,
    bumpCooldown: 0,
    time: 0,
    // Artillerie & Visée Clic Droit
    aimMode: false,
    aimTimer: 0,
    mouseCanvasX: 0,
    mouseCanvasY: 0,
    mouseWorldX: startPort.launchX + 40,
    mouseWorldY: startPort.launchY,
    cannonCooldown: 0,
    cannonMaxCooldown: 1.6,
    projectiles: [],
    particles: [],
    // Tempêtes dynamiques
    storms,
    inStorm: null,
    stormDamageTimer: 0,
    lightningAlpha: 0,
    thunderTimer: 2.5,
    creakTimer: 5.0,
    aiShips: [
      { type: 'merchant', name: 'Convoi de la Manche',     ownerId: 'independent', regionId: 'europe',         waypoints: [[-2.35, 46.0], [-10.8, 43.9], [-10.45, 38.6]], progress: 0.25, dir: 1, speed: 0.0045, hp: 60, maxHp: 60, difficulty: 0.9, respawnTimer: 0 },
      { type: 'merchant', name: 'Marchand Anglais',        ownerId: 'angleterre',  regionId: 'europe',         waypoints: [[-4.45, 49.55], [0.5, 50.5], [3.4, 52.6]], progress: 0.45, dir: 1, speed: 0.0055,     hp: 60, maxHp: 60, difficulty: 0.9, respawnTimer: 0 },
      { type: 'merchant', name: 'Galion Marchand',         ownerId: 'espagne',     regionId: 'europe',         waypoints: [[-7.45, 36.1], [-5.2, 35.9], [4.8, 40.5], [5.0, 42.45]], progress: 0.35, dir: 1, speed: 0.0045, hp: 60, maxHp: 60, difficulty: 0.95, respawnTimer: 0 },
      { type: 'merchant', name: 'Nef des Canaries',        ownerId: 'espagne',     regionId: 'west_africa',    waypoints: [[-7.45, 36.1], [-15.2, 28.0], [-18.65, 14.5]], progress: 0.45, dir: 1, speed: 0.0033, hp: 60, maxHp: 60, difficulty: 0.95, respawnTimer: 0 },
      { type: 'merchant', name: 'Flotte d’Argent',         ownerId: 'espagne',     regionId: 'americas_north', waypoints: [[-15.2, 28.0], [-48.0, 20.5], [-82.3, 24.25]], progress: 0.35, dir: 1, speed: 0.0017, hp: 60, maxHp: 60, difficulty: 1.0, respawnTimer: 0 },
      { type: 'merchant', name: 'Carraque des Indes',      ownerId: 'independent', regionId: 'indian_ocean',   waypoints: [[17.2, -34.6], [36.0, -32.0], [45.0, -10.0], [72.55, 15.3]], progress: 0.55, dir: 1, speed: 0.0014, hp: 60, maxHp: 60, difficulty: 1.0, respawnTimer: 0 },
      { type: 'merchant', name: 'Jonque des Épices',       ownerId: 'independent', regionId: 'east_asia',      waypoints: [[104.5, 1.5], [113.8, 20.95], [128.6, 32.4]], progress: 0.65, dir: 1, speed: 0.0022, hp: 60, maxHp: 60, difficulty: 1.0, respawnTimer: 0 },
      ...nationalWarships,
      ...pirates,
    ],
  };
}

export function launchFromPort(seaScene, portId) {
  const port = PORTS_BY_ID[portId] || PORTS_BY_ID.la_rochelle;
  seaScene.shipX = port.launchX;
  seaScene.shipY = port.launchY;
  seaScene.lon = port.launchLon;
  seaScene.lat = port.launchLat;
  seaScene.angle = Math.atan2(port.launchY - port.y, shortestDeltaX(port.x, port.launchX));
  seaScene.speedKnots = 2.6;
  seaScene.sailState = 1;
  seaScene.timeScaleIndex = 0;
  seaScene.wake = [];
  seaScene.projectiles = [];
  seaScene.particles = [];
  seaScene.cameraX = seaScene.shipX;
  seaScene.cameraY = seaScene.shipY;
  seaScene.chasedByPirate = null;
  seaScene.inStorm = null;
  seaScene.eventDistanceNM = 820;
  const w = getPrevailingWind(seaScene.lon, seaScene.lat, seaScene.time);
  seaScene.windAngle = w.angle;
  seaScene.windSpeed = w.knots;
  seaScene.windZone = w.zone;
}

export function setSailState(seaScene, nextState, audio) {
  const clamped = Math.max(0, Math.min(2, nextState));
  if (clamped !== seaScene.sailState) {
    seaScene.sailState = clamped;
    if (audio) audio.playSailSnap();
  }
}

export function setTimeScale(seaScene, _index) {
  seaScene.timeScaleIndex = 0;
}

export function adjustSeaZoom(seaScene, delta) {
  const cur = seaScene.cameraZoom || DEFAULT_SEA_ZOOM;
  seaScene.cameraZoom = Math.max(MIN_SEA_ZOOM, Math.min(MAX_SEA_ZOOM, Math.round((cur + delta) * 10) / 10));
  return seaScene.cameraZoom;
}

export function updateSeaMousePos(seaScene, canvas, clientX, clientY) {
  const rect = canvas.getBoundingClientRect();
  const cx = (clientX - rect.left) * (canvas.width / rect.width);
  const cy = (clientY - rect.top) * (canvas.height / rect.height);
  seaScene.mouseCanvasX = cx;
  seaScene.mouseCanvasY = cy;
  const z = seaScene.cameraZoom || DEFAULT_SEA_ZOOM;
  const halfH = canvas.height / (2 * z);
  const camY = Math.max(halfH, Math.min(SEA_WORLD.height - halfH, seaScene.cameraY));
  seaScene.mouseWorldX = wrapWorldX(seaScene.cameraX + (cx - canvas.width / 2) / z);
  seaScene.mouseWorldY = camY + (cy - canvas.height / 2) / z;
}

// ============================================================================
// ARTILLERIE CLIC DROIT — BORDÉES EN TRIANGLE À DROITE (TRIBORD) & GAUCHE (BÂBORD)
// ============================================================================

export function getBroadsideSide(seaScene, targetWorldX, targetWorldY) {
  const dx = shortestDeltaX(seaScene.shipX, targetWorldX);
  const dy = targetWorldY - seaScene.shipY;
  // Produit vectoriel par rapport au cap du navire : >= 0 => Tribord (droite), < 0 => Bâbord (gauche)
  const cross = Math.cos(seaScene.angle) * dy - Math.sin(seaScene.angle) * dx;
  return cross >= 0 ? 'right' : 'left';
}

export function firePlayerCannons(seaScene, state, targetWorldX, targetWorldY, audio) {
  seaScene.aimTimer = 6.5;
  if (state.ship.cannons <= 0) {
    return { ok: false, reason: 'Aucun canon à bord ! Achetez des canons au Chantier Naval.' };
  }
  if (seaScene.cannonCooldown > 0) {
    return { ok: false, reason: `Rechargement des canons (${seaScene.cannonCooldown.toFixed(1)} s)...` };
  }

  const side = getBroadsideSide(seaScene, targetWorldX, targetWorldY);
  const broadsideAngle = seaScene.angle + (side === 'right' ? Math.PI / 2 : -Math.PI / 2);
  const volleyCount = Math.min(7, Math.max(1, Math.ceil(state.ship.cannons * 0.55)));
  const damagePerBall = Math.round(18 + state.ship.cannons * 2.8);

  if (seaScene.timeScaleIndex > 0) seaScene.timeScaleIndex = 0;

  const sideOffsetX = Math.cos(broadsideAngle) * 5.5;
  const sideOffsetY = Math.sin(broadsideAngle) * 5.5;

  for (let i = 0; i < volleyCount; i++) {
    const tFrac = volleyCount === 1 ? 0 : (i / (volleyCount - 1)) - 0.5;
    const spread = tFrac * (BROADSIDE_HALF_ARC * 1.45) + (Math.random() - 0.5) * 0.04;
    const ang = broadsideAngle + spread;
    const spd = 140 + (Math.random() - 0.5) * 10;
    const along = tFrac * 9;
    const ox = sideOffsetX + Math.cos(seaScene.angle) * along;
    const oy = sideOffsetY + Math.sin(seaScene.angle) * along;
    seaScene.projectiles.push({
      owner: 'player',
      x: wrapWorldX(seaScene.shipX + ox),
      y: seaScene.shipY + oy,
      vx: Math.cos(ang) * spd,
      vy: Math.sin(ang) * spd,
      life: CANNON_RANGE_PX / spd,
      damage: damagePerBall,
    });
  }

  // Fumée de poudre le long du flanc tirant (Tribord ou Bâbord)
  for (let i = 0; i < 9; i++) {
    const a = broadsideAngle + (Math.random() - 0.5) * 0.65;
    const s = 10 + Math.random() * 20;
    const along = (Math.random() - 0.5) * 10;
    seaScene.particles.push({
      kind: 'smoke',
      x: wrapWorldX(seaScene.shipX + sideOffsetX + Math.cos(seaScene.angle) * along),
      y: seaScene.shipY + sideOffsetY + Math.sin(seaScene.angle) * along,
      vx: Math.cos(a) * s,
      vy: Math.sin(a) * s,
      radius: 2.0 + Math.random() * 2.5,
      alpha: 0.8,
      life: 0.55,
    });
  }

  seaScene.cannonMaxCooldown = Math.max(0.95, 1.75 - state.ship.cannons * 0.03);
  seaScene.cannonCooldown = seaScene.cannonMaxCooldown;
  if (audio) audio.playCannon();
  return { ok: true, volleyCount, side };
}

// Vent beaucoup plus agréable et fluide : jamais bloqué face au vent !
export function computeWindEfficiency(shipAngle, windAngle, closeHauledBonus = 0.80) {
  const diff = Math.abs(((shipAngle - windAngle + Math.PI * 3) % (Math.PI * 2)) - Math.PI);
  if (diff <= Math.PI * 0.34) return 1.24; // Vent arrière / grand largue (boost agréable)
  if (diff <= Math.PI * 0.64) return 1.18; // Travers rapide
  if (diff <= Math.PI * 0.85) return Math.max(0.84, closeHauledBonus); // Près fluide
  return 0.64; // Face au vent reste tout à fait navigable (au lieu de 0.16 !)
}

export function updateSeaScene(seaScene, state, keys, dt, callbacks, audio = null) {
  seaScene.time += dt;
  const shipClass = SHIP_CLASSES[state.shipClassIndex] || SHIP_CLASSES[0];
  const maxKnots = getEffectiveMaxKnots(state);
  const timeScale = TIME_SCALES[seaScene.timeScaleIndex] || TIME_SCALES[0];

  if (seaScene.cannonCooldown > 0) seaScene.cannonCooldown = Math.max(0, seaScene.cannonCooldown - dt);
  if (seaScene.aimTimer > 0) seaScene.aimTimer = Math.max(0, seaScene.aimTimer - dt);
  if (seaScene.lightningAlpha > 0) seaScene.lightningAlpha = Math.max(0, seaScene.lightningAlpha - dt * 2.6);

  // 1. Tempêtes océaniques dynamiques
  const stormDt = dt * (1 + seaScene.timeScaleIndex * 0.5);
  let activeStorm = null;
  for (const st of seaScene.storms) {
    st.phase += st.speed * stormDt;
    st.lon = st.baseLon + Math.cos(st.phase) * st.rLon;
    st.lat = st.baseLat + Math.sin(st.phase * 0.8) * st.rLat;
    const [sx, sy] = geoToWorld(st.lon, st.lat);
    st.x = sx;
    st.y = sy;
    const dToShip = Math.hypot(shortestDeltaX(seaScene.shipX, st.x), st.y - seaScene.shipY);
    if (dToShip < st.radius) activeStorm = st;
  }
  seaScene.inStorm = activeStorm;

  // 2. Vents planétaires & moussons saisonnières (renforcés en tempête)
  const localWind = getPrevailingWind(seaScene.lon, seaScene.lat, seaScene.time, state.monthIndex ?? 3);
  const stormBoost = activeStorm ? 14 : 0;
  seaScene.windZone = activeStorm ? `⛈️ ${activeStorm.name}` : localWind.zone;
  seaScene.windAngle += normalizeAngle(localWind.angle - seaScene.windAngle) * Math.min(1, dt * 1.1);
  seaScene.windSpeed += (localWind.knots + stormBoost - seaScene.windSpeed) * Math.min(1, dt * 1.4);

  // Franc-bord / enfoncement selon la cargaison (Or & Bois pèsent plus lourd)
  const draftRatio = getCargoDraftRatio(state);
  seaScene.draftRatio = draftRatio;

  // Craquements de coque sous forte tension / mer formée
  seaScene.creakTimer = (seaScene.creakTimer ?? 5) - dt;
  if (seaScene.creakTimer <= 0 && (activeStorm || state.ship.hull < state.ship.maxHull * 0.45)) {
    seaScene.creakTimer = activeStorm ? 4.2 + Math.random() * 2.5 : 8.5 + Math.random() * 4;
    audio?.playHullCreak?.();
  }

  // Effets dangereux des tempêtes : cassent la coque (+ surcoût si cale surchargée) ET peuvent tuer des marins !
  if (activeStorm) {
    seaScene.thunderTimer -= dt;
    if (seaScene.thunderTimer <= 0) {
      seaScene.thunderTimer = 3.0 + Math.random() * 3.5;
      seaScene.lightningAlpha = 0.7;
      if (audio) audio.playThunder();
    }

    const interval = seaScene.sailState === 2 ? 1.7 : seaScene.sailState === 1 ? 3.0 : 4.5;
    seaScene.stormDamageTimer += dt;
    if (seaScene.stormDamageTimer >= interval) {
      seaScene.stormDamageTimer = 0;
      const overloadExtra = Math.round(draftRatio * 3);
      let dmg = 1;
      let crewLossChance = 0;
      if (seaScene.sailState === 2) {
        dmg = 5 + overloadExtra + Math.floor(Math.random() * 4);
        crewLossChance = 0.48;
      } else if (seaScene.sailState === 1) {
        dmg = 2 + Math.floor(overloadExtra * 0.5) + Math.floor(Math.random() * 3);
        crewLossChance = 0.22;
      }

      state.ship.hull = Math.max(0, state.ship.hull - dmg);
      let crewLost = 0;
      if (crewLossChance > 0 && state.ship.crew > 2 && Math.random() < crewLossChance) {
        crewLost = 1;
        state.ship.crew -= 1;
        state.ship.morale = Math.max(5, state.ship.morale - 6);
      }

      if (state.ship.hull <= 0) {
        if (callbacks.onShipwreck) callbacks.onShipwreck(activeStorm.name);
        return;
      }

      if (callbacks.onToast) {
        const crewTxt = crewLost > 0 ? ' et 1 marin emporté par les vagues ☠️' : '';
        callbacks.onToast(
          `⛈️ ${activeStorm.name} ! Coque -${dmg} PV${crewTxt}${overloadExtra >= 2 ? ' (cale lourde !)' : ''}${seaScene.sailState === 2 ? ' — Mettez à l’Ancre !' : ''}`,
          crewLost > 0 || dmg >= 5 ? 'bad' : 'warn'
        );
      }
    }
  } else {
    seaScene.stormDamageTimer = 0;
  }

  // 3. Gouvernail réaliste avec inertie de barre & poids de la cargaison
  let turn = 0;
  if (keys.has('KeyQ') || keys.has('KeyA') || keys.has('ArrowLeft')) turn -= 1;
  if (keys.has('KeyD') || keys.has('ArrowRight')) turn += 1;
  seaScene.rudder = (seaScene.rudder || 0) + (turn - (seaScene.rudder || 0)) * Math.min(1, dt * 3.2);
  const draftTurnMult = 1 - draftRatio * 0.22;
  seaScene.angle = normalizeAngle(
    seaScene.angle + seaScene.rudder * shipClass.turnRate * draftTurnMult * (0.30 + 0.70 * Math.min(1, seaScene.speedKnots / 3.8)) * dt
  );

  // 4. Vitesse en nœuds (lit du vent faseyant, option "Courir au plus près" & poids cale)
  const windFrom = normalizeAngle(seaScene.windAngle + Math.PI);
  const diffFromWind = Math.abs(normalizeAngle(seaScene.angle - windFrom));
  const inIrons = diffFromWind < 0.56 && seaScene.sailState > 0 && !seaScene.closeHauledMode;
  seaScene.luffing = inIrons;

  const sailMultiplier = seaScene.sailState === 0 ? 0 : seaScene.sailState === 1 ? 0.62 : 1.0;
  let windEff = computeWindEfficiency(seaScene.angle, seaScene.windAngle, shipClass.closeHauledBonus);
  if (seaScene.closeHauledMode && diffFromWind < 1.15) windEff = Math.max(0.76, windEff);
  else if (seaScene.closeHauledMode) windEff *= 0.86;
  if (inIrons) windEff = 0.34;
  seaScene.windEfficiency = windEff;

  const windFactor = 0.78 + Math.min(1.25, seaScene.windSpeed / 17.0) * 0.34;
  const crewFactor = 0.78 + 0.22 * Math.min(1, state.ship.crew / Math.max(6, shipClass.maxCrew * 0.45));
  const hullFactor = 0.72 + 0.28 * (state.ship.hull / state.ship.maxHull);
  const draftSpeedMult = 1 - draftRatio * 0.14;

  const targetKnots =
    seaScene.sailState === 0
      ? 0
      : maxKnots * sailMultiplier * seaScene.windEfficiency * windFactor * crewFactor * hullFactor * draftSpeedMult;
  seaScene.speedKnots += (targetKnots - seaScene.speedKnots) * Math.min(1, dt * (targetKnots > seaScene.speedKnots ? 0.65 : 0.95));

  // Vent apparent = vent vrai - vecteur vitesse du navire
  const twx = Math.cos(seaScene.windAngle) * seaScene.windSpeed;
  const twy = Math.sin(seaScene.windAngle) * seaScene.windSpeed;
  const awx = twx - Math.cos(seaScene.angle) * seaScene.speedKnots;
  const awy = twy - Math.sin(seaScene.angle) * seaScene.speedKnots;
  seaScene.apparentWindAngle = Math.atan2(awy, awx);
  seaScene.apparentWindSpeed = Math.hypot(awx, awy);

  // 5. Déplacement Mercator + bouclage 180°
  const seaHours = dt * timeScale.hoursPerSec;
  const current = getOceanCurrent(seaScene.lon, seaScene.lat);
  seaScene.currentName = current.name;

  const pxPerNM = pixelsPerNM(seaScene.lat);
  const vxKnots = Math.cos(seaScene.angle) * seaScene.speedKnots + (seaScene.sailState > 0 ? current.vxKnots : current.vxKnots * 0.2);
  const vyKnots = Math.sin(seaScene.angle) * seaScene.speedKnots + (seaScene.sailState > 0 ? current.vyKnots : current.vyKnots * 0.2);
  const distNM = Math.hypot(vxKnots, vyKnots) * seaHours;

  const nextX = wrapWorldX(seaScene.shipX + vxKnots * seaHours * pxPerNM);
  const nextY = Math.max(24, Math.min(SEA_WORLD.height - 24, seaScene.shipY + vyKnots * seaHours * pxPerNM));

  if (seaScene.bumpCooldown > 0) seaScene.bumpCooldown -= dt;

  let moved = false;
  if (!isPointOnLand(nextX, nextY)) {
    seaScene.shipX = nextX;
    seaScene.shipY = nextY;
    moved = true;
  } else {
    if (!isPointOnLand(nextX, seaScene.shipY)) { seaScene.shipX = nextX; moved = true; }
    else if (!isPointOnLand(seaScene.shipX, nextY)) { seaScene.shipY = nextY; moved = true; }
    else seaScene.speedKnots *= 0.25;
    if (seaScene.timeScaleIndex > 0) seaScene.timeScaleIndex = 0;
    if (seaScene.speedKnots > 3.5 && seaScene.bumpCooldown <= 0) {
      seaScene.bumpCooldown = 2.2;
      state.ship.hull = Math.max(5, state.ship.hull - 3);
      if (callbacks.onToast) callbacks.onToast('Haut-fond côtier ! Coque -3 PV (temps ramené à ×1).', 'warn');
    }
  }

  const geo = worldToGeo(seaScene.shipX, seaScene.shipY);
  seaScene.lon = geo.lon;
  seaScene.lat = geo.lat;
  if (moved && distNM > 0) state.stats.totalNM = (state.stats.totalNM || 0) + distNM;

  // 6. Convois de Lignes Commerciales automatiques
  const convoyNotices = tickTradeRoutes(state, seaHours);
  if (convoyNotices.length > 0 && callbacks.onToast) {
    convoyNotices.forEach((n) => callbacks.onToast(n.text, n.type));
  }

  // 7. Expéditions d'Exploration (déblocage live de Terra Incognita !)
  const unlocked = checkExplorationUnlock(state, seaScene.lon, seaScene.lat);
  if (unlocked.length > 0 && callbacks.onRegionsUnlocked) {
    seaScene.timeScaleIndex = 0;
    callbacks.onRegionsUnlocked(unlocked);
  }

  // 8. Temps historique
  seaScene.seaHoursAccum += seaHours;
  while (seaScene.seaHoursAccum >= 24) {
    seaScene.seaHoursAccum -= 24;
    if (callbacks.onDayPassed) callbacks.onDayPassed();
  }

  // 9. Sillage
  seaScene.wakeTimer -= dt;
  if (seaScene.speedKnots > 1.2 && seaScene.wakeTimer <= 0) {
    seaScene.wakeTimer = 0.06;
    const sternX = wrapWorldX(seaScene.shipX - Math.cos(seaScene.angle) * 8);
    const sternY = seaScene.shipY - Math.sin(seaScene.angle) * 8;
    seaScene.wake.push({ x: sternX + (Math.random() - 0.5) * 1.4, y: sternY + (Math.random() - 0.5) * 1.4, radius: 1.1 + seaScene.sailState * 0.55, alpha: 0.48 });
    if (seaScene.wake.length > 60) seaScene.wake.shift();
  }
  for (let i = seaScene.wake.length - 1; i >= 0; i--) {
    seaScene.wake[i].radius += dt * 2.4;
    seaScene.wake[i].alpha -= dt * 0.25;
    if (seaScene.wake[i].alpha <= 0) seaScene.wake.splice(i, 1);
  }

  // 10. Caméra fluide cyclique
  seaScene.cameraX = wrapWorldX(seaScene.cameraX + shortestDeltaX(seaScene.cameraX, seaScene.shipX) * Math.min(1, dt * 8));
  seaScene.cameraY += (seaScene.shipY - seaScene.cameraY) * Math.min(1, dt * 8);

  // 11. Détection des ports débloqués proches
  let nearPort = null;
  let nearDist = Infinity;
  for (const port of PORTS) {
    if (!isRegionUnlocked(state, port.regionId)) continue;
    const d = Math.hypot(shortestDeltaX(seaScene.shipX, port.x), port.y - seaScene.shipY);
    if (d <= port.dockRadius * 1.15 && d < nearDist) {
      nearPort = port;
      nearDist = d;
    }
  }
  if (nearPort && !seaScene.nearbyPort && seaScene.timeScaleIndex > 0) seaScene.timeScaleIndex = 0;
  seaScene.nearbyPort = nearPort;

  // 12. Navires IA + Pirates Chasseurs actifs (l'artillerie se joue désormais en arène 2D !)
  const aiDt = dt * (1 + seaScene.timeScaleIndex * 0.85);
  let activeChaser = null;
  for (const ai of seaScene.aiShips) {
    if (ai.type === 'merchant') {
      if (ai.respawnTimer > 0) {
        ai.respawnTimer -= dt;
        if (ai.respawnTimer <= 0) ai.hp = ai.maxHp || 60;
        continue;
      }
      ai.progress += ai.speed * aiDt * (ai.dir || 1);
      if (ai.progress >= 1) { ai.progress = 1; ai.dir = -1; }
      else if (ai.progress <= 0) { ai.progress = 0; ai.dir = 1; }
      const wps = ai.waypoints;
      const scnt = wps.length - 1;
      const scd = ai.progress * scnt;
      const idx = Math.min(scnt - 1, Math.floor(scd));
      const lt = scd - idx;
      const [ax, ay] = geoToWorld(wps[idx][0], wps[idx][1]);
      const [bx, by] = geoToWorld(wps[idx + 1][0], wps[idx + 1][1]);
      ai.x = ax + (bx - ax) * lt;
      ai.y = ay + (by - ay) * lt;
      ai.angle = Math.atan2((by - ay) * (ai.dir || 1), (bx - ax) * (ai.dir || 1));
    } else if (ai.type === 'pirate' || ai.type === 'warship') {
      const isHostileToPlayer =
        ai.type === 'pirate' ||
        (ai.type === 'warship' && isRivalNation(state.nationId, ai.ownerId));
      if (ai.respawnTimer > 0) {
        ai.respawnTimer -= dt;
        if (ai.respawnTimer <= 0) {
          ai.hp = ai.maxHp;
          ai.cooldown = 0;
        }
        continue;
      }
      if (ai.cooldown > 0) ai.cooldown -= dt;
      if (ai.fireCooldown > 0) ai.fireCooldown -= dt;

      ai.phase += ai.speed * aiDt;
      const [homeX, homeY] = geoToWorld(ai.lon + Math.cos(ai.phase) * ai.rLon, ai.lat + Math.sin(ai.phase) * ai.rLat);
      if (ai.x == null) { ai.x = homeX; ai.y = homeY; }

      const dxToPlayer = shortestDeltaX(ai.x, seaScene.shipX);
      const dyToPlayer = seaScene.shipY - ai.y;
      const distToPlayer = Math.hypot(dxToPlayer, dyToPlayer);

      // Faux pavillon réduit fortement la distance de détection des nations rivales !
      const detectRadius = state.falseFlag && ai.type === 'warship' ? 32 : ai.chasing ? 165 : 105;
      if (isHostileToPlayer && ai.cooldown <= 0 && !nearPort && distToPlayer < detectRadius) {
        ai.chasing = true;
        activeChaser = ai;
        const chaseAngle = Math.atan2(dyToPlayer, dxToPlayer);
        ai.angle = chaseAngle;
        const chaseStep = 4.2 * seaHours * pxPerNM;
        const pnx = wrapWorldX(ai.x + Math.cos(chaseAngle) * chaseStep);
        const pny = ai.y + Math.sin(chaseAngle) * chaseStep;
        if (!isPointOnLand(pnx, pny)) { ai.x = pnx; ai.y = pny; }

        if (distToPlayer < 20) {
          ai.cooldown = 40;
          ai.chasing = false;
          seaScene.timeScaleIndex = 0;
          if (callbacks.onPirateContact) callbacks.onPirateContact(ai);
        }
      } else {
        ai.chasing = false;
        const dxH = shortestDeltaX(ai.x, homeX);
        const dyH = homeY - ai.y;
        ai.angle = Math.atan2(dyH, dxH);
        ai.x = wrapWorldX(ai.x + dxH * Math.min(1, dt * 1.4));
        ai.y += dyH * Math.min(1, dt * 1.4);
      }

      // Escarmouches entre nations rivales & pirates !
      if (ai.fireCooldown <= 0) {
        for (const other of seaScene.aiShips) {
          if (other === ai || other.respawnTimer > 0 || other.x == null) continue;
          const areRivals =
            (ai.type === 'warship' && other.type === 'warship' && isRivalNation(ai.ownerId, other.ownerId)) ||
            (ai.type === 'warship' && other.type === 'pirate') ||
            (ai.type === 'pirate' && other.type === 'warship');
          if (!areRivals) continue;
          const od = Math.hypot(shortestDeltaX(ai.x, other.x), other.y - ai.y);
          if (od < 95) {
            ai.fireCooldown = 3.2;
            other.hp = Math.max(0, other.hp - 12);
            spawnImpactParticles(seaScene, other.x, other.y, 'hit');
            if (other.hp <= 0) {
              other.respawnTimer = 65;
              spawnImpactParticles(seaScene, other.x, other.y, 'sink');
            }
            break;
          }
        }
      }
    }
  }
  seaScene.chasedByPirate = activeChaser;
  seaScene.engageTarget = nearPort ? null : findEngageableShip(seaScene, state, ENGAGE_RANGE_PX, seaScene.remotePlayers || []);

  // Récupération automatique des épaves flottantes proches
  if (Array.isArray(seaScene.wrecks) && seaScene.wrecks.length > 0 && callbacks.onCollectWreck) {
    for (const w of seaScene.wrecks) {
      if (w.x == null) continue;
      const dw = Math.hypot(shortestDeltaX(seaScene.shipX, w.x), w.y - seaScene.shipY);
      if (dw < 26) {
        callbacks.onCollectWreck(w);
        break;
      }
    }
  }

  // 13. Boulets de canon & Impacts en temps réel
  for (let i = seaScene.projectiles.length - 1; i >= 0; i--) {
    const p = seaScene.projectiles[i];
    p.x = wrapWorldX(p.x + p.vx * dt);
    p.y += p.vy * dt;
    p.life -= dt;

    let hit = false;
    if (p.owner === 'player') {
      for (const ai of seaScene.aiShips) {
        if (!isHostileAI(state, ai) || ai.respawnTimer > 0 || ai.x == null) continue;
        const d = Math.hypot(shortestDeltaX(p.x, ai.x), p.y - ai.y);
        if (d < 11) {
          hit = true;
          ai.hp = Math.max(0, ai.hp - p.damage);
          ai.chasing = true;
          ai.cooldown = 0;
          spawnImpactParticles(seaScene, p.x, p.y, 'hit');
          if (audio) audio.playExplosion();

          if (ai.hp <= 0) {
            ai.respawnTimer = 85;
            ai.chasing = false;
            spawnImpactParticles(seaScene, ai.x, ai.y, 'sink');
            const lootGold = Math.round((160 + Math.floor(Math.random() * 140)) * ai.difficulty);
            state.gold += lootGold;
            state.reputation += ai.type === 'warship' ? 24 : 18;
            if (ai.type === 'warship') state.stats.warshipsSunk = (state.stats.warshipsSunk || 0) + 1;
            else state.stats.piratesDefeated = (state.stats.piratesDefeated || 0) + 1;
            let bonusText = '';
            if (getFreeCargoSpace(state) >= 1) {
              state.ship.cargo.or = (state.ship.cargo.or || 0) + 1;
              bonusText = ' + 1 t d’Or';
            }
            if (callbacks.onPirateSunk) callbacks.onPirateSunk(ai, lootGold, bonusText);
          }
          break;
        }
      }
    } else if (p.owner === 'pirate') {
      const d = Math.hypot(shortestDeltaX(p.x, seaScene.shipX), p.y - seaScene.shipY);
      if (d < 10) {
        hit = true;
        state.ship.hull = Math.max(0, state.ship.hull - p.damage);
        spawnImpactParticles(seaScene, p.x, p.y, 'hit');
        if (audio) audio.playExplosion();
        if (state.ship.hull <= 0) {
          seaScene.projectiles.splice(i, 1);
          if (callbacks.onShipwreck) callbacks.onShipwreck(p.sourceName);
          return;
        }
        if (callbacks.onToast) callbacks.onToast(`💥 Boulet de ${p.sourceName} reçu ! Coque -${p.damage} PV.`, 'bad');
      }
    }

    if (hit) {
      seaScene.projectiles.splice(i, 1);
    } else if (p.life <= 0) {
      spawnImpactParticles(seaScene, p.x, p.y, 'splash');
      seaScene.projectiles.splice(i, 1);
    }
  }

  // Particules (fumée, éclats, éclaboussures)
  for (let i = seaScene.particles.length - 1; i >= 0; i--) {
    const pt = seaScene.particles[i];
    pt.x = wrapWorldX(pt.x + (pt.vx || 0) * dt);
    pt.y += (pt.vy || 0) * dt;
    pt.life -= dt;
    if (pt.kind === 'splash') pt.radius += dt * 11;
    else if (pt.kind === 'smoke') pt.radius += dt * 4.5;
    pt.alpha = Math.max(0, pt.life * 1.3);
    if (pt.life <= 0) seaScene.particles.splice(i, 1);
  }

  // 14. Événements aléatoires en haute mer
  if (!nearPort && !activeChaser && distNM > 0) {
    seaScene.eventDistanceNM -= distNM;
    if (seaScene.eventDistanceNM <= 0) {
      seaScene.eventDistanceNM = 1050 + Math.random() * 650;
      seaScene.timeScaleIndex = 0;
      if (callbacks.onRandomSeaEvent) callbacks.onRandomSeaEvent();
    }
  }
}

function spawnImpactParticles(seaScene, x, y, type) {
  if (type === 'splash') {
    seaScene.particles.push({ kind: 'splash', x, y, vx: 0, vy: 0, radius: 1.8, alpha: 0.78, life: 0.42 });
    return;
  }
  const count = type === 'sink' ? 18 : 8;
  for (let i = 0; i < count; i++) {
    const a = Math.random() * Math.PI * 2;
    const s = 12 + Math.random() * (type === 'sink' ? 42 : 28);
    seaScene.particles.push({
      kind: i % 2 === 0 ? 'fire' : 'smoke',
      x,
      y,
      vx: Math.cos(a) * s,
      vy: Math.sin(a) * s,
      radius: type === 'sink' ? 2.5 + Math.random() * 3.0 : 1.8 + Math.random() * 1.8,
      alpha: 0.9,
      life: 0.5 + Math.random() * 0.3,
    });
  }
}

export function isPointOnLand(x, y) {
  const wx = wrapWorldX(x);
  for (let i = 0; i < LANDMASSES.length; i++) {
    const land = LANDMASSES[i];
    if (wx < land.minX || wx > land.maxX || y < land.minY || y > land.maxY) continue;
    if (pointInPolygon(wx, y, land.points)) return true;
  }
  return false;
}

function pointInPolygon(x, y, poly) {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const xi = poly[i][0], yi = poly[i][1], xj = poly[j][0], yj = poly[j][1];
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi + 0.00001) + xi) inside = !inside;
  }
  return inside;
}

function normalizeAngle(a) {
  while (a > Math.PI) a -= Math.PI * 2;
  while (a < -Math.PI) a += Math.PI * 2;
  return a;
}

// ============================================================================
// RELIEF GÉOGRAPHIQUE DÉTERMINISTE & COMPAS NAUTIQUE (CACHE 60 FPS)
// ============================================================================

function seaHash(seed) {
  const x = Math.sin(seed * 127.1 + 311.7) * 43758.5453123;
  return x - Math.floor(x);
}

// ============================================================================
// CARTE SATELLITE MONDIALE PROCÉDURALE (STYLE NASA BLUE MARBLE — CACHE 1440×600)
// ============================================================================

let _satWorldCanvas = null;

function satHash2(ix, iy) {
  const n = Math.sin(ix * 127.1 + iy * 311.7) * 43758.5453123;
  return n - Math.floor(n);
}

function satNoise2(x, y) {
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  const fx = x - ix;
  const fy = y - iy;
  const ux = fx * fx * (3 - 2 * fx);
  const uy = fy * fy * (3 - 2 * fy);
  const a = satHash2(ix, iy);
  const b = satHash2(ix + 1, iy);
  const c = satHash2(ix, iy + 1);
  const d = satHash2(ix + 1, iy + 1);
  return a + (b - a) * ux + (c - a) * uy + (a - b - c + d) * ux * uy;
}

function satFbm(x, y) {
  return (
    satNoise2(x, y) * 0.56 +
    satNoise2(x * 2.07 + 13.1, y * 2.03 + 7.7) * 0.28 +
    satNoise2(x * 4.19 + 5.3, y * 4.11 + 19.4) * 0.16
  );
}

const SAT_MOUNTAINS = [
  // [lon1, lat1, lon2, lat2, widthDeg, height]
  [5, 45.2, 16, 47.4, 2.2, 0.92],       // Alpes
  [-2, 42.6, 3, 42.4, 1.5, 0.78],       // Pyrénées
  [10, 44.5, 16.5, 39.2, 1.6, 0.65],    // Apennins
  [19, 49, 26, 45.5, 2.0, 0.68],        // Carpates
  [-9, 31, 9, 36.2, 2.4, 0.80],         // Atlas
  [36, 7, 42, 14, 3.0, 0.75],           // Hauts plateaux d'Éthiopie
  [-72, 10, -73, -52, 3.2, 1.0],        // Cordillère des Andes
  [-124, 58, -106, 32, 4.5, 0.88],      // Montagnes Rocheuses
  [-83, 35, -70, 45, 2.8, 0.62],        // Appalaches
  [73, 35, 98, 28, 4.5, 1.08],          // Himalaya & Tibet
  [59, 62, 58, 51, 2.6, 0.62],          // Oural
];

const SAT_RIVERS = [
  [[-1.8, 47.2], [0.5, 47.3], [2.4, 47.9], [3.2, 46.8]],                     // Loire
  [[0.1, 49.4], [1.6, 49.2], [2.4, 48.8], [3.9, 48.1]],                      // Seine
  [[4.8, 43.4], [4.9, 44.9], [5.8, 46.2], [7.5, 46.5]],                      // Rhône
  [[4.2, 52.0], [6.5, 51.3], [7.7, 50.0], [8.3, 48.2]],                      // Rhin
  [[29.6, 45.2], [25.0, 43.8], [20.5, 44.8], [16.3, 48.2], [10.0, 48.4]],    // Danube
  [[30.8, 31.4], [31.2, 29.8], [32.7, 25.7], [32.5, 15.6], [32.2, 5.0]],     // Nil
  [[-50.5, 0.2], [-56.0, -2.2], [-61.0, -3.2], [-69.5, -4.2], [-74.5, -5.0]],// Amazone
  [[12.5, -6.0], [15.5, -4.2], [18.5, -0.5], [22.0, 2.0], [25.2, 0.5]],      // Congo
  [[-89.3, 29.1], [-91.2, 31.5], [-90.2, 36.2], [-91.1, 40.5], [-93.2, 44.9]],// Mississippi
  [[-64.5, 49.0], [-69.5, 47.8], [-73.6, 45.5], [-76.5, 44.2]],              // Saint-Laurent
  [[88.5, 22.0], [85.2, 25.6], [80.4, 26.5], [78.0, 29.8]],                  // Gange
  [[121.6, 31.3], [116.5, 29.8], [112.0, 30.2], [106.5, 29.5], [100.0, 28.0]],// Yangtsé
];

function satDistSeg(px, py, x1, y1, x2, y2) {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const len2 = dx * dx + dy * dy;
  if (len2 < 1e-6) return Math.hypot(px - x1, py - y1);
  const t = Math.max(0, Math.min(1, ((px - x1) * dx + (py - y1) * dy) / len2));
  return Math.hypot(px - (x1 + t * dx), py - (y1 + t * dy));
}

function satMountainElev(lon, lat) {
  let e = 0;
  for (let i = 0; i < SAT_MOUNTAINS.length; i++) {
    const m = SAT_MOUNTAINS[i];
    const d = satDistSeg(lon, lat, m[0], m[1], m[2], m[3]);
    if (d < m[4]) {
      const f = 1 - d / m[4];
      const val = f * f * m[5];
      if (val > e) e = val;
    }
  }
  return e;
}

function getSatelliteWorldCanvas() {
  if (_satWorldCanvas) return _satWorldCanvas;
  if (typeof document === 'undefined') return null;

  const W = 1800;
  const H = 750;
  const sx = W / SEA_WORLD.width;
  const sy = H / SEA_WORLD.height;

  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');

  // Masque terre/mer haute vitesse à partir des polygones fractals
  const maskCanvas = document.createElement('canvas');
  maskCanvas.width = W;
  maskCanvas.height = H;
  const mctx = maskCanvas.getContext('2d');
  mctx.fillStyle = '#000';
  mctx.fillRect(0, 0, W, H);
  mctx.fillStyle = '#fff';
  for (const land of LANDMASSES) {
    mctx.beginPath();
    for (let i = 0; i < land.points.length; i++) {
      const px = land.points[i][0] * sx;
      const py = land.points[i][1] * sy;
      if (i === 0) mctx.moveTo(px, py);
      else mctx.lineTo(px, py);
    }
    mctx.closePath();
    mctx.fill();
  }
  const maskData = mctx.getImageData(0, 0, W, H).data;

  // Pré-calcul d'élévation grossière pour le hillshading directionnel NW
  const img = ctx.createImageData(W, H);
  const data = img.data;

  for (let y = 0; y < H; y++) {
    const wy = y / sy;
    const { lat } = worldToGeo(0, wy);
    const absLat = Math.abs(lat);
    for (let x = 0; x < W; x++) {
      const idx = (y * W + x) * 4;
      const wx = x / sx;
      const lon = -180 + (wx / SEA_WORLD.width) * 360;
      const isLand = maskData[idx] > 120;

      if (!isLand) {
        // Bathymétrie océanique réaliste : dorsales, fosses & plateaux continentaux
        const n = satFbm(lon * 0.065 + 40, lat * 0.065 + 20);
        let depth = 0.72 + (n - 0.5) * 0.28; // 0=peu profond, 1=fosse abyssale

        // Dorsale médio-atlantique
        const ridgeLon = -28 + Math.sin(lat * 0.055) * 11;
        const dRidge = Math.abs(lon - ridgeLon);
        if (lat > -48 && lat < 60 && dRidge < 9) {
          depth -= (1 - dRidge / 9) * 0.22;
        }
        // Fosses profondes (Porto Rico, Java, Pérou-Chili, Mariannes)
        const dPR = Math.hypot(lon + 66, lat - 19);
        const dJava = Math.hypot(lon - 108, lat + 10);
        const dPeru = Math.hypot(lon + 75, lat + 20);
        const dMar = Math.hypot(lon - 142, lat - 16);
        if (dPR < 7) depth += (1 - dPR / 7) * 0.24;
        if (dJava < 8) depth += (1 - dJava / 8) * 0.22;
        if (dPeru < 9) depth += (1 - dPeru / 9) * 0.22;
        if (dMar < 8) depth += (1 - dMar / 8) * 0.24;

        // Plateaux peu profonds (Mer du Nord / Manche, Caraïbes, Sonde, Golfe Persique, Grands Bancs)
        if (lon > -7 && lon < 9 && lat > 48 && lat < 58) depth -= 0.34;
        if (lon > -86 && lon < -62 && lat > 14 && lat < 27) depth -= 0.24;
        if (lon > 98 && lon < 118 && lat > -8 && lat < 8) depth -= 0.30;
        if (lon > 48 && lon < 57 && lat > 23 && lat < 30) depth -= 0.32;
        if (lon > -57 && lon < -47 && lat > 43 && lat < 48) depth -= 0.26;

        depth = Math.max(0, Math.min(1, depth));
        // Dégradé bleu satellite (NASA Blue Marble)
        data[idx]     = Math.round(28 * (1 - depth) + 4 * depth);
        data[idx + 1] = Math.round(108 * (1 - depth) + 24 * depth);
        data[idx + 2] = Math.round(142 * (1 - depth) + 52 * depth);
        data[idx + 3] = 255;
      } else {
        // Biomes terrestres réalistes + élévation & ombrage NW
        const n1 = satFbm(lon * 0.11 + 10, lat * 0.11 + 30);
        const n2 = satFbm(lon * 0.28 + 90, lat * 0.28 + 40);
        const mnt = satMountainElev(lon, lat);
        const elev = mnt + (n2 - 0.35) * 0.36;
        // Dérivée rapide pour hillshade NW
        const mntNW = satMountainElev(lon - 0.65, lat + 0.65) + (satNoise2((lon - 0.65) * 0.35, (lat + 0.65) * 0.35) - 0.35) * 0.28;
        const mntSE = satMountainElev(lon + 0.65, lat - 0.65) + (satNoise2((lon + 0.65) * 0.35, (lat - 0.65) * 0.35) - 0.35) * 0.28;
        const shade = Math.max(0.62, Math.min(1.32, 0.98 + (mntNW - mntSE) * 0.95));

        let r = 68, g = 104, b = 52;
        // Glace Groenland & hauts sommets arctiques
        if (lon > -56 && lon < -18 && lat > 59) {
          r = 214; g = 226; b = 235;
        } else if (absLat > 57) {
          // Toundra boréale
          r = 88 + n1 * 36; g = 104 + n1 * 28; b = 74 + n1 * 22;
        } else if (
          // Sahara / Arabie / Gobi / Australie centrale / Atacama
          (lon > -17 && lon < 60 && lat > 14 && lat < 33) ||
          (lon > 60 && lon < 110 && lat > 36 && lat < 46) ||
          (lon > 116 && lon < 146 && lat < -18 && lat > -32) ||
          (lon > -74 && lon < -67 && lat < -18 && lat > -29)
        ) {
          const sand = 0.72 + n1 * 0.32;
          r = 204 * sand; g = 172 * sand; b = 122 * sand;
        } else if (
          // Forêts tropicales (Amazonie, Congo, Asie du Sud-Est)
          (absLat < 12) ||
          (lon > -78 && lon < -46 && lat > -15 && lat < 10) ||
          (lon > 94 && lon < 130 && lat > -9 && lat < 16)
        ) {
          r = 26 + n1 * 28; g = 74 + n1 * 36; b = 34 + n1 * 20;
        } else if (lat > 32 && lat < 44 && lon > -11 && lon < 38) {
          // Méditerranée (garrigue, olive, ocre chaud)
          r = 108 + n1 * 48; g = 114 + n1 * 30; b = 68 + n1 * 20;
        } else {
          // Forêts & prairies tempérées (Europe, Amérique du Nord, Asie de l'Est)
          r = 56 + n1 * 48; g = 92 + n1 * 36; b = 46 + n1 * 22;
        }

        // Roches montagneuses & neiges éternelles
        if (elev > 0.78) {
          const rockT = Math.min(1, (elev - 0.78) / 0.24);
          r = r * (1 - rockT) + 122 * rockT;
          g = g * (1 - rockT) + 114 * rockT;
          b = b * (1 - rockT) + 104 * rockT;
        }
        if (elev > 0.96 || (elev > 0.84 && absLat > 42)) {
          const snowT = Math.min(1, (elev - 0.84) / 0.20);
          r = r * (1 - snowT) + 236 * snowT;
          g = g * (1 - snowT) + 242 * snowT;
          b = b * (1 - snowT) + 248 * snowT;
        }

        data[idx]     = Math.max(0, Math.min(255, Math.round(r * shade)));
        data[idx + 1] = Math.max(0, Math.min(255, Math.round(g * shade)));
        data[idx + 2] = Math.max(0, Math.min(255, Math.round(b * shade)));
        data[idx + 3] = 255;
      }
    }
  }
  ctx.putImageData(img, 0, 0);

  // Halo turquoise 3 couches des plateaux côtiers (dessiné SOUS le découpage terre)
  ctx.save();
  ctx.lineJoin = 'round';
  for (const [col, lw] of [
    ['rgba(15, 109, 136, 0.30)', 16],
    ['rgba(27, 154, 176, 0.32)', 8.5],
    ['rgba(79, 209, 217, 0.38)', 3.6],
  ]) {
    ctx.strokeStyle = col;
    ctx.lineWidth = lw;
    for (const land of LANDMASSES) {
      ctx.beginPath();
      for (let i = 0; i < land.points.length; i++) {
        const px = land.points[i][0] * sx;
        const py = land.points[i][1] * sy;
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
      ctx.stroke();
    }
  }
  // Re-clipper uniquement les terres satellite par-dessus le halo interne
  const landOnly = document.createElement('canvas');
  landOnly.width = W;
  landOnly.height = H;
  const lctx = landOnly.getContext('2d');
  lctx.putImageData(img, 0, 0);
  lctx.globalCompositeOperation = 'destination-in';
  lctx.beginPath();
  for (const land of LANDMASSES) {
    for (let i = 0; i < land.points.length; i++) {
      const px = land.points[i][0] * sx;
      const py = land.points[i][1] * sy;
      if (i === 0) lctx.moveTo(px, py);
      else lctx.lineTo(px, py);
    }
    lctx.closePath();
  }
  lctx.fillStyle = '#fff';
  lctx.fill();
  ctx.drawImage(landOnly, 0, 0);

  // Grands fleuves vus de l'espace
  ctx.strokeStyle = 'rgba(22, 82, 128, 0.72)';
  ctx.lineWidth = 1.25;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  for (const river of SAT_RIVERS) {
    ctx.beginPath();
    for (let i = 0; i < river.length; i++) {
      const [rx, ry] = geoToWorld(river[i][0], river[i][1]);
      if (i === 0) ctx.moveTo(rx * sx, ry * sy);
      else ctx.lineTo(rx * sx, ry * sy);
    }
    ctx.stroke();
  }
  ctx.restore();

  _satWorldCanvas = canvas;
  return _satWorldCanvas;
}

function getLandRelief(land) {
  if (land._relief) return land._relief;
  let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
  for (const [px, py] of land.points) {
    if (px < minX) minX = px;
    if (px > maxX) maxX = px;
    if (py < minY) minY = py;
    if (py > maxY) maxY = py;
  }
  const w = Math.max(10, maxX - minX);
  const h = Math.max(10, maxY - minY);
  const seedBase = land.name.length * 17.3 + minX * 0.13 + minY * 0.29;
  const centerGeo = worldToGeo((minX + maxX) / 2, (minY + maxY) / 2);
  const hills = [];
  const trees = [];
  const ridgeCount = Math.min(22, Math.max(4, Math.floor((w * h) / 2600)));
  for (let i = 0; i < ridgeCount; i++) {
    const rx = minX + seaHash(seedBase + i * 3.1) * w;
    const ry = minY + seaHash(seedBase + i * 7.7) * h;
    if (!pointInPolygon(rx, ry, land.points)) continue;
    const rad = 10 + seaHash(seedBase + i * 11.3) * 26;
    const kind = seaHash(seedBase + i * 13.9) > 0.45 ? 'ridge' : 'basin';
    hills.push({ x: rx, y: ry, r: rad, kind });
  }
  const treeCount = Math.min(36, Math.max(5, Math.floor((w * h) / 1400)));
  for (let i = 0; i < treeCount; i++) {
    const tx = minX + seaHash(seedBase + 100 + i * 5.3) * w;
    const ty = minY + seaHash(seedBase + 100 + i * 9.1) * h;
    if (!pointInPolygon(tx, ty, land.points)) continue;
    trees.push({ x: tx, y: ty, r: 4.5 + seaHash(seedBase + 100 + i * 2.7) * 9.5 });
  }
  land._relief = { minX, maxX, minY, maxY, w, h, lat: centerGeo.lat, hills, trees };
  return land._relief;
}

function drawAntiqueCompassRose(ctx, rx, ry, invZ) {
  ctx.save();
  ctx.translate(rx, ry);
  // 16 loxodromes rayonnants (très discrets)
  ctx.strokeStyle = 'rgba(226, 200, 142, 0.08)';
  ctx.lineWidth = 0.9 * invZ;
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * Math.PI * 2;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(Math.cos(a) * 520, Math.sin(a) * 520);
    ctx.stroke();
  }
  // Cercle extérieur
  ctx.strokeStyle = 'rgba(232, 205, 145, 0.22)';
  ctx.lineWidth = 1.2 * invZ;
  ctx.beginPath();
  ctx.arc(0, 0, 26, 0, Math.PI * 2);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(0, 0, 22, 0, Math.PI * 2);
  ctx.stroke();
  // Étoile 8 branches
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2 - Math.PI / 2;
    const len = i % 2 === 0 ? 25 : 16;
    ctx.fillStyle = i % 2 === 0 ? 'rgba(232, 205, 145, 0.28)' : 'rgba(200, 170, 110, 0.16)';
    ctx.beginPath();
    ctx.moveTo(Math.cos(a) * len, Math.sin(a) * len);
    ctx.lineTo(Math.cos(a + 0.25) * 5, Math.sin(a + 0.25) * 5);
    ctx.lineTo(0, 0);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();
}

// ============================================================================
// RENDU MER — TERRA INCOGNITA, RELIEF, BATHYMÉTRIE, NUAGES & PHARES
// ============================================================================

export function renderSeaScene(ctx, canvas, seaScene, state) {
  const t = seaScene.time;
  const z = seaScene.cameraZoom || DEFAULT_SEA_ZOOM;
  const invZ = 1 / z;
  const halfW = canvas.width / (2 * z);
  const halfH = canvas.height / (2 * z);
  const camX = seaScene.cameraX;
  const camY = Math.max(halfH, Math.min(SEA_WORLD.height - halfH, seaScene.cameraY));

  ctx.save();
  const bg = ctx.createRadialGradient(
    canvas.width * 0.5,
    canvas.height * 0.42,
    60,
    canvas.width * 0.5,
    canvas.height * 0.5,
    Math.max(canvas.width, canvas.height) * 0.85
  );
  if (seaScene.inStorm) {
    bg.addColorStop(0, '#102e42');
    bg.addColorStop(0.55, '#0b2233');
    bg.addColorStop(1, '#05131d');
  } else {
    bg.addColorStop(0, '#135270');
    bg.addColorStop(0.52, '#0d3b54');
    bg.addColorStop(1, '#072235');
  }
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  // Parallèles (adaptés au zoom)
  ctx.save();
  ctx.translate(0, canvas.height / 2);
  ctx.scale(1, z);
  ctx.translate(0, -camY);
  drawLatitudes(ctx, canvas.width, z);
  ctx.restore();

  const wraps = [0];
  if (camX - halfW < 0) wraps.push(-SEA_WORLD.width);
  if (camX + halfW > SEA_WORLD.width) wraps.push(SEA_WORLD.width);

  const windDirX = Math.cos(seaScene.windAngle);
  const windDirY = Math.sin(seaScene.windAngle);

  for (const shiftX of wraps) {
    ctx.save();
    ctx.translate(canvas.width / 2, canvas.height / 2);
    ctx.scale(z, z);
    ctx.translate(-camX + shiftX, -camY);

    // Fond carte satellite mondiale (fallback hors-ligne instantané) + tuiles HD Web Mercator en direct
    const satCanvas = getSatelliteWorldCanvas();
    if (satCanvas) {
      ctx.drawImage(satCanvas, -1, 0, SEA_WORLD.width + 2, SEA_WORLD.height);
    }
    const tilesActive = drawMapTiles(
      ctx,
      seaScene.mapStyle || 'satellite',
      {
        minX: camX - shiftX - halfW,
        maxX: camX - shiftX + halfW,
        minY: Math.max(0, camY - halfH),
        maxY: Math.min(SEA_WORLD.height, camY + halfH),
      },
      z,
      8
    );

    // Méridiens discrets
    for (let lon = -180; lon <= 160; lon += 10) {
      const [x] = geoToWorld(lon, 0);
      if (Math.abs(x - (camX - shiftX)) > halfW + 120) continue;
      ctx.strokeStyle = lon === 0 ? 'rgba(224, 198, 140, 0.08)' : 'rgba(224, 198, 140, 0.06)';
      ctx.lineWidth = invZ;
      ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, SEA_WORLD.height); ctx.stroke();
    }

    // Rose des vents antique et loxodromes dans l'Atlantique central
    const [roseX, roseY] = geoToWorld(-24, 34);
    if (Math.abs(roseX - (camX - shiftX)) < halfW + 540 && Math.abs(roseY - camY) < halfH + 540) {
      drawAntiqueCompassRose(ctx, roseX, roseY, invZ);
    }

    // Houle océanique & reflets solaires animés (visibles quand la caméra est zoomée)
    if (z >= 1.7) {
      const step = 36;
      const sx0 = Math.floor((camX - shiftX - halfW) / step) * step;
      const sy0 = Math.floor((camY - halfH) / step) * step;
      ctx.strokeStyle = seaScene.inStorm ? 'rgba(186, 214, 232, 0.16)' : 'rgba(210, 240, 255, 0.11)';
      ctx.lineWidth = 1.0 * invZ;
      for (let gx = sx0; gx <= camX - shiftX + halfW + step; gx += step) {
        for (let gy = sy0; gy <= camY + halfH + step; gy += step) {
          const drift = (t * 6.5 + gx * 0.21 + gy * 0.17) % step;
          const wx = gx + windDirX * drift * 0.5 + Math.sin(gy * 0.08 + t * 1.1) * 4;
          const wy = gy + windDirY * drift * 0.5 + Math.cos(gx * 0.07 + t * 0.9) * 3;
          ctx.beginPath();
          ctx.moveTo(wx - 4.5, wy);
          ctx.quadraticCurveTo(wx, wy - 1.7, wx + 4.5, wy);
          ctx.stroke();
        }
      }
    }

    drawGlobalStreamlines(ctx, t, invZ);

    // Lignes commerciales du joueur (tracés émeraude pointillés)
    for (const r of state.tradeRoutes || []) {
      if (!r.active) continue;
      const pA = PORTS_BY_ID[r.portAId];
      const pB = PORTS_BY_ID[r.portBId];
      if (!pA || !pB) continue;
      const dx = shortestDeltaX(pA.x, pB.x);
      ctx.save();
      ctx.strokeStyle = 'rgba(52, 211, 153, 0.55)';
      ctx.lineWidth = 2.0 * invZ;
      ctx.setLineDash([7 * invZ, 7 * invZ]);
      ctx.beginPath();
      ctx.moveTo(pA.x, pA.y);
      ctx.lineTo(pA.x + dx, pB.y);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.restore();
    }

    // Ressac côtier discret le long des vraies côtes Natural Earth (culled par AABB)
    const viewMinX = camX - shiftX - halfW - 12;
    const viewMaxX = camX - shiftX + halfW + 12;
    const viewMinY = camY - halfH - 12;
    const viewMaxY = camY + halfH + 12;
    const surfPulse = Math.sin(t * 2.4) * 0.35;
    ctx.save();
    ctx.lineJoin = 'round';
    for (let i = 0; i < LANDMASSES.length; i++) {
      const land = LANDMASSES[i];
      if (land.maxX < viewMinX || land.minX > viewMaxX || land.maxY < viewMinY || land.minY > viewMaxY) continue;
      if (!tilesActive && !satCanvas) {
        tracePolygon(ctx, land.points);
        ctx.fillStyle = '#5c7c48';
        ctx.fill();
      }
      tracePolygon(ctx, land.points);
      ctx.strokeStyle = tilesActive
        ? 'rgba(230, 248, 255, 0.22)'
        : 'rgba(232, 214, 168, 0.62)';
      ctx.lineWidth = (tilesActive ? 1.5 + surfPulse * 0.5 : 1.0) * invZ;
      ctx.stroke();
    }
    ctx.restore();

    // Voile Terra Incognita sur les régions non encore explorées
    ctx.save();
    for (const [id, reg] of Object.entries(WORLD_REGIONS)) {
      if (isRegionUnlocked(state, id)) continue;
      for (const b of reg.fogBoxes) {
        const [x0, y0] = geoToWorld(b.minLon, b.maxLat);
        const [x1, y1] = geoToWorld(b.maxLon, b.minLat);
        if (x1 < viewMinX || x0 > viewMaxX || y1 < viewMinY || y0 > viewMaxY) continue;
        const rw = x1 - x0;
        const rh = y1 - y0;
        ctx.fillStyle = 'rgba(18, 25, 34, 0.78)';
        ctx.fillRect(x0, y0, rw, rh);
        if (b.label) {
          ctx.strokeStyle = 'rgba(212, 179, 108, 0.22)';
          ctx.lineWidth = 1.2 * invZ;
          ctx.setLineDash([8 * invZ, 6 * invZ]);
          ctx.strokeRect(x0 + 2, y0 + 2, rw - 4, rh - 4);
          ctx.setLineDash([]);
          ctx.fillStyle = 'rgba(226, 214, 188, 0.62)';
          ctx.font = `italic bold ${Math.max(12, Math.round(14 * invZ * 1.4))}px Georgia, serif`;
          ctx.textAlign = 'center';
          ctx.fillText('TERRA INCOGNITA', x0 + rw / 2, y0 + rh / 2);
        }
      }
    }
    ctx.restore();

    // Noms des continents révélés
    ctx.save();
    ctx.textAlign = 'center';
    for (const c of CONTINENT_LABELS) {
      if (!isRegionUnlocked(state, c.regionId)) continue;
      if (Math.abs(c.pos[0] - (camX - shiftX)) > halfW + 240 || Math.abs(c.pos[1] - camY) > halfH + 120) continue;
      ctx.font = 'bold 12px Georgia, serif';
      ctx.strokeStyle = 'rgba(10, 14, 18, 0.68)';
      ctx.lineWidth = 2.6 * invZ;
      ctx.fillStyle = 'rgba(250, 240, 214, 0.68)';
      ctx.strokeText(c.text, c.pos[0], c.pos[1]);
      ctx.fillText(c.text, c.pos[0], c.pos[1]);
    }
    ctx.restore();

    // Ombres de nuages translucides glissant doucement sur l'océan et les côtes
    ctx.save();
    for (let i = 0; i < 6; i++) {
      const cx = ((((i * 390 + t * 5.2 * (windDirX + 0.35)) % SEA_WORLD.width) + SEA_WORLD.width) % SEA_WORLD.width);
      const cy = ((((i * 210 + 90 + t * 2.1 * windDirY) % SEA_WORLD.height) + SEA_WORLD.height) % SEA_WORLD.height);
      if (Math.abs(cx - (camX - shiftX)) > halfW + 160 || Math.abs(cy - camY) > halfH + 160) continue;
      const cg = ctx.createRadialGradient(cx, cy, 8, cx, cy, 68 + (i % 3) * 18);
      cg.addColorStop(0, seaScene.inStorm ? 'rgba(6, 14, 22, 0.30)' : 'rgba(8, 24, 38, 0.14)');
      cg.addColorStop(1, 'rgba(8, 24, 38, 0)');
      ctx.fillStyle = cg;
      ctx.beginPath();
      ctx.ellipse(cx, cy, 88 + (i % 3) * 20, 46 + (i % 2) * 14, 0.25, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();

    // Étiquettes des océans débloqués (contour doux pour rester lisible sur Relief/Plan)
    ctx.textAlign = 'center';
    for (const lbl of SEA_LABELS) {
      if (!isRegionUnlocked(state, lbl.regionId)) continue;
      const [lx, ly] = geoToWorld(lbl.lon, lbl.lat);
      ctx.font = `italic ${Math.round(lbl.size * 0.55)}px Georgia, serif`;
      ctx.strokeStyle = 'rgba(8, 16, 26, 0.52)';
      ctx.lineWidth = 2.4 * invZ;
      ctx.strokeText(lbl.text, lx, ly);
      ctx.fillStyle = 'rgba(244, 228, 188, 0.58)';
      ctx.fillText(lbl.text, lx, ly);
    }

    // Tempêtes dynamiques visibles (vortex nuageux tournoyants !)
    for (const st of seaScene.storms) {
      if (!isRegionUnlocked(state, st.regionId) && Math.hypot(shortestDeltaX(seaScene.shipX, st.x), st.y - seaScene.shipY) > 150) continue;
      drawStormVortex(ctx, st, t, invZ);
    }

    // Ports des régions débloquées (môle de pierre, toits, phare lumineux & drapeau !)
    for (const port of PORTS) {
      if (!isRegionUnlocked(state, port.regionId)) continue;
      if (Math.abs(port.x - (camX - shiftX)) > halfW + 90 || Math.abs(port.y - camY) > halfH + 90) continue;
      const isNear = seaScene.nearbyPort?.id === port.id;
      const isTarget = state.targetPortId === port.id;
      const isHome = port.id === state.homePortId;
      const owner = getPortOwner(state, port.id);
      const pulse = Math.sin(t * 3.5) * 1.4;
      const dockR = port.dockRadius * 1.15;

      ctx.save();
      ctx.strokeStyle = isNear ? 'rgba(246, 209, 107, 0.96)' : isTarget ? 'rgba(246, 209, 107, 0.72)' : 'rgba(232, 206, 145, 0.35)';
      ctx.lineWidth = (isNear ? 2.4 : 1.4) * invZ;
      ctx.setLineDash([5 * invZ, 5 * invZ]);
      ctx.beginPath();
      ctx.arc(port.x, port.y, dockR + (isNear ? pulse : 0), 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();

      // Icône détaillée du port + Phare à faisceau rotatif + Drapeau national
      ctx.save();
      ctx.translate(port.x, port.y);
      ctx.scale(invZ, invZ);

      // Faisceau tournant doux du phare
      const beamAng = t * 1.3 + port.x * 0.05;
      ctx.save();
      ctx.translate(8, 3);
      ctx.rotate(beamAng);
      const beamGrad = ctx.createLinearGradient(0, 0, 28, 0);
      beamGrad.addColorStop(0, 'rgba(254, 240, 138, 0.32)');
      beamGrad.addColorStop(1, 'rgba(254, 240, 138, 0)');
      ctx.fillStyle = beamGrad;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(28, -5);
      ctx.lineTo(28, 5);
      ctx.closePath();
      ctx.fill();
      ctx.restore();

      // Môle / digue de pierre courbe
      ctx.strokeStyle = '#9e927c';
      ctx.lineWidth = 3.2;
      ctx.beginPath();
      ctx.arc(0, 1, 12, -0.4, 2.3);
      ctx.stroke();

      // Socle de la cité portuaire
      ctx.fillStyle = '#d3c19b';
      ctx.strokeStyle = '#3f301e';
      ctx.lineWidth = 1.6;
      ctx.beginPath(); ctx.arc(0, 0, 10, 0, Math.PI * 2); ctx.fill(); ctx.stroke();

      // Toits terracotta / ardoise + petite citadelle
      ctx.fillStyle = port.roofColor;
      ctx.fillRect(-5.5, -4.5, 4.5, 5.2);
      ctx.fillRect(0.5, -2.5, 4.5, 5.0);
      ctx.fillStyle = '#6c6252';
      ctx.fillRect(-2.5, 1.5, 4.5, 3.8);

      // Tour de phare
      ctx.fillStyle = '#f8f3e6';
      ctx.fillRect(6.5, -2, 3, 5.5);
      ctx.fillStyle = '#fef08a';
      ctx.beginPath(); ctx.arc(8, -2, 1.6, 0, Math.PI * 2); ctx.fill();

      // Mât & drapeau national
      ctx.strokeStyle = '#2d1e12';
      ctx.lineWidth = 1.6;
      ctx.beginPath(); ctx.moveTo(0, -24); ctx.lineTo(0, -3); ctx.stroke();
      drawNationFlag(ctx, 1, -24, 20, 13, owner, t * 4.2 + port.x);

      const distNM = Math.round(haversineNM(seaScene.lon, seaScene.lat, port.lon, port.lat));
      const ownerTag = owner === 'unclaimed' ? 'Libre • ' : '';
      const labelText = `${isHome ? '★ ' : ''}${ownerTag}${port.name} (${distNM} NM)`;
      ctx.font = 'bold 11.5px Georgia, serif';
      const tw = ctx.measureText(labelText).width;
      ctx.fillStyle =
        owner === 'unclaimed'
          ? 'rgba(30, 41, 59, 0.92)'
          : isTarget
          ? 'rgba(66, 40, 16, 0.94)'
          : 'rgba(26, 18, 11, 0.88)';
      ctx.strokeStyle =
        owner === 'unclaimed'
          ? '#cbd5e1'
          : isHome || isTarget
          ? '#f4cc6a'
          : '#b89452';
      ctx.lineWidth = 1.2;
      ctx.fillRect(-tw / 2 - 7, 13, tw + 14, 18);
      ctx.strokeRect(-tw / 2 - 7, 13, tw + 14, 18);
      ctx.fillStyle = '#faf0d7';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(labelText, 0, 22);
      ctx.restore();
    }

    // Balises dorées des Expéditions d'Exploration actives
    for (const exp of EXPLORATION_EXPEDITIONS) {
      if (!state.activeExpeditions?.[exp.id] || state.unlockedRegions?.[exp.unlockRegion]) continue;
      const [bx, by] = geoToWorld(exp.beacon.lon, exp.beacon.lat);
      const rPx = exp.beacon.radiusNM * pixelsPerNM(exp.beacon.lat);
      ctx.save();
      ctx.strokeStyle = 'rgba(250, 204, 21, 0.78)';
      ctx.fillStyle = 'rgba(250, 204, 21, 0.12)';
      ctx.lineWidth = 2.2 * invZ;
      ctx.setLineDash([8 * invZ, 6 * invZ]);
      ctx.beginPath();
      ctx.arc(bx, by, Math.min(120, Math.max(24, rPx * 0.35)) + Math.sin(t * 3) * 2.5, 0, Math.PI * 2);
      ctx.fill(); ctx.stroke();
      ctx.setLineDash([]);

      ctx.translate(bx, by);
      ctx.scale(invZ, invZ);
      const dNM = Math.round(haversineNM(seaScene.lon, seaScene.lat, exp.beacon.lon, exp.beacon.lat));
      const tag = `${exp.icon} Zone d’Exploration (${dNM} NM)`;
      ctx.font = 'bold 12px Georgia, serif';
      const tw = ctx.measureText(tag).width;
      ctx.fillStyle = 'rgba(42, 28, 12, 0.92)';
      ctx.strokeStyle = '#facc15';
      ctx.lineWidth = 1.4;
      ctx.fillRect(-tw / 2 - 9, -11, tw + 18, 22);
      ctx.strokeRect(-tw / 2 - 9, -11, tw + 18, 22);
      ctx.fillStyle = '#fef08a';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(tag, 0, 0);
      ctx.restore();
    }

    // Convois commerciaux du joueur (avec drapeau national)
    for (const r of state.tradeRoutes || []) {
      if (!r.active) continue;
      const pA = PORTS_BY_ID[r.portAId];
      const pB = PORTS_BY_ID[r.portBId];
      if (!pA || !pB) continue;
      const dx = shortestDeltaX(pA.x, pB.x);
      const cx = wrapWorldX(pA.x + dx * r.progress);
      const cy = pA.y + (pB.y - pA.y) * r.progress;
      const ang = Math.atan2((pB.y - pA.y) * r.dir, dx * r.dir);
      drawPlayerConvoyShip(ctx, cx, cy, ang, r.shipName, state.nationId, t, invZ);
    }

    // Navires IA (Marchands, Patrouilles nationales & Pirates avec barre de PV)
    for (const ai of seaScene.aiShips) {
      if (ai.x == null || ai.respawnTimer > 0) continue;
      const nearShip = Math.hypot(shortestDeltaX(seaScene.shipX, ai.x), ai.y - seaScene.shipY) < 160;
      if (!isRegionUnlocked(state, ai.regionId) && !nearShip) continue;
      drawAIShip(ctx, ai, t, invZ, state);
    }

    // Sillage
    for (const w of seaScene.wake) {
      ctx.fillStyle = `rgba(218, 243, 255, ${w.alpha})`;
      ctx.beginPath();
      ctx.arc(w.x, w.y, w.radius, 0, Math.PI * 2);
      ctx.fill();
    }

    // Boulets de canon en vol
    for (const p of seaScene.projectiles) {
      ctx.save();
      ctx.fillStyle = p.owner === 'player' ? '#1c1917' : '#7f1d1d';
      ctx.strokeStyle = p.owner === 'player' ? '#fde047' : '#fca5a5';
      ctx.lineWidth = 1.4 * invZ;
      ctx.beginPath();
      ctx.arc(p.x, p.y, 1.9, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }

    // Particules (fumée, feu, éclaboussures)
    for (const pt of seaScene.particles) {
      ctx.save();
      if (pt.kind === 'splash') {
        ctx.strokeStyle = `rgba(224, 247, 255, ${pt.alpha})`;
        ctx.lineWidth = 1.6 * invZ;
        ctx.beginPath(); ctx.arc(pt.x, pt.y, pt.radius, 0, Math.PI * 2); ctx.stroke();
      } else if (pt.kind === 'fire') {
        ctx.fillStyle = `rgba(249, 115, 22, ${pt.alpha})`;
        ctx.beginPath(); ctx.arc(pt.x, pt.y, pt.radius, 0, Math.PI * 2); ctx.fill();
      } else {
        ctx.fillStyle = `rgba(226, 232, 240, ${pt.alpha * 0.7})`;
        ctx.beginPath(); ctx.arc(pt.x, pt.y, pt.radius, 0, Math.PI * 2); ctx.fill();
      }
      ctx.restore();
    }

    ctx.restore();
  }

  // Voile de brume grise sur les zones maritimes inexplorées
  if (!isPointRevealed(state, seaScene.lon, seaScene.lat)) {
    const fog = ctx.createRadialGradient(canvas.width / 2, canvas.height / 2, 130, canvas.width / 2, canvas.height / 2, Math.max(canvas.width, canvas.height) * 0.65);
    fog.addColorStop(0, 'rgba(30, 38, 46, 0.0)');
    fog.addColorStop(0.55, 'rgba(30, 38, 46, 0.48)');
    fog.addColorStop(1, 'rgba(22, 28, 34, 0.78)');
    ctx.fillStyle = fog;
    ctx.fillRect(0, 0, canvas.width, canvas.height);
  }

  // Vent à l'écran (traits nets)
  ctx.save();
  const wxDir = Math.cos(seaScene.windAngle);
  const wyDir = Math.sin(seaScene.windAngle);
  ctx.strokeStyle = seaScene.inStorm ? 'rgba(203, 213, 225, 0.42)' : 'rgba(244, 232, 198, 0.22)';
  ctx.lineWidth = seaScene.inStorm ? 1.8 : 1.4;
  for (let i = 0; i < (seaScene.inStorm ? 26 : 16); i++) {
    const px = (((i * 211 + t * wxDir * seaScene.windSpeed * 8) % canvas.width) + canvas.width) % canvas.width;
    const py = (((i * 139 + t * wyDir * seaScene.windSpeed * 8) % canvas.height) + canvas.height) % canvas.height;
    ctx.beginPath(); ctx.moveTo(px, py); ctx.lineTo(px + wxDir * 30, py + wyDir * 30); ctx.stroke();
  }
  ctx.restore();

  // Ligne de cap, Triangles de Bordée (courte portée 48u ≈ 125px écran) & Navire du joueur
  ctx.save();
  ctx.translate(canvas.width / 2, canvas.height / 2);
  ctx.scale(z, z);
  ctx.translate(-camX, -camY);

  const shipDrawX = camX + shortestDeltaX(camX, seaScene.shipX);

  let navTargetX = null, navTargetY = null;
  if (state.activeBeacon) {
    [navTargetX, navTargetY] = geoToWorld(state.activeBeacon.lon, state.activeBeacon.lat);
  } else if (state.targetPortId && PORTS_BY_ID[state.targetPortId]) {
    const tp = PORTS_BY_ID[state.targetPortId];
    if (isRegionUnlocked(state, tp.regionId)) { navTargetX = tp.x; navTargetY = tp.y; }
  }
  if (navTargetX != null) {
    const tdx = shortestDeltaX(seaScene.shipX, navTargetX);
    ctx.strokeStyle = state.activeBeacon ? 'rgba(250, 204, 21, 0.72)' : 'rgba(246, 209, 107, 0.52)';
    ctx.lineWidth = 2 * invZ;
    ctx.setLineDash([8 * invZ, 7 * invZ]);
    ctx.beginPath(); ctx.moveTo(shipDrawX, seaScene.shipY); ctx.lineTo(shipDrawX + tdx, navTargetY); ctx.stroke();
    ctx.setLineDash([]);
  }

  // Cercle d'engagement en arène 2D lorsqu'un ennemi ou un joueur est à portée
  if (seaScene.engageTarget && seaScene.engageTarget.x != null) {
    const et = seaScene.engageTarget;
    const etX = camX + shortestDeltaX(camX, et.x);
    const etY = et.y;
    const pulse = 15 + Math.sin(t * 7) * 2.5;
    ctx.save();
    ctx.strokeStyle = et.isRemotePlayer ? 'rgba(56, 189, 248, 0.96)' : 'rgba(250, 204, 21, 0.92)';
    ctx.lineWidth = 2.4 * invZ;
    ctx.setLineDash([5 * invZ, 4 * invZ]);
    ctx.beginPath();
    ctx.arc(etX, etY, pulse, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.translate(etX, etY);
    ctx.scale(invZ, invZ);
    const engageText = et.isRemotePlayer ? `⚔️ Clic gauche / [Espace] : Défier ${et.name}` : '⚔️ Clic gauche / [Espace] : Engager';
    const engageBg = et.isRemotePlayer ? 'rgba(12, 74, 110, 0.94)' : 'rgba(127, 29, 29, 0.94)';
    const engageBd = et.isRemotePlayer ? '#38bdf8' : '#facc15';
    const bannerY = et.isRemotePlayer ? -58 : -40;
    drawFloatingBanner(ctx, 0, bannerY + Math.sin(t * 6) * 2, engageText, engageBg, engageBd, '#fff5d6');
    ctx.restore();
  }

  // Épaves flottantes récupérables (coffres, écus, cargaison)
  for (const w of seaScene.wrecks || []) {
    if (w.x == null) continue;
    const wx = camX + shortestDeltaX(camX, w.x);
    const wy = w.y;
    ctx.save();
    ctx.strokeStyle = 'rgba(250, 204, 21, 0.85)';
    ctx.fillStyle = 'rgba(146, 64, 14, 0.45)';
    ctx.lineWidth = 1.6 * invZ;
    ctx.beginPath();
    ctx.arc(wx, wy, 7 + Math.sin(t * 4) * 1.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.translate(wx, wy);
    ctx.scale(invZ, invZ);
    drawFloatingBanner(ctx, 0, -22, `💎 Épave (+${w.gold || 100} Éc.)`, 'rgba(69, 26, 3, 0.92)', '#facc15', '#fef08a');
    ctx.restore();
  }

  // Convoi Royal IA (événement court de salon)
  if (seaScene.royalConvoy && seaScene.royalConvoy.active && seaScene.royalConvoy.lon != null) {
    const [cxW, cyW] = geoToWorld(seaScene.royalConvoy.lon, seaScene.royalConvoy.lat);
    const rcx = camX + shortestDeltaX(camX, cxW);
    drawCaravelSprite(ctx, rcx, cyW, seaScene.royalConvoy.phase || 0, 2, 3, 0.46, seaScene.royalConvoy.nationId || 'espagne', t, 8);
    ctx.save();
    ctx.translate(rcx, cyW);
    ctx.scale(invZ, invZ);
    drawFloatingBanner(ctx, 0, -34, `👑 ${seaScene.royalConvoy.name} (${seaScene.royalConvoy.hp}/${seaScene.royalConvoy.maxHp})`, 'rgba(66, 32, 6, 0.94)', '#fde047', '#fef9c3');
    ctx.restore();
  }

  // Batailles navales / sièges en cours (rejoignables en direct !)
  for (const bt of seaScene.activeBattles || []) {
    if (!bt || bt.x == null || bt.y == null) continue;
    const bx = camX + shortestDeltaX(camX, bt.x);
    const by = bt.y;
    const pulse = Math.sin(t * 6.0) * 3.5;
    ctx.save();
    ctx.strokeStyle = bt.type === 'siege' ? 'rgba(251, 146, 60, 0.92)' : 'rgba(248, 113, 113, 0.92)';
    ctx.fillStyle = bt.type === 'siege' ? 'rgba(234, 88, 12, 0.16)' : 'rgba(220, 38, 38, 0.14)';
    ctx.lineWidth = 2.2 * invZ;
    ctx.setLineDash([6 * invZ, 4 * invZ]);
    ctx.beginPath();
    ctx.arc(bx, by, 22 + pulse, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.translate(bx, by);
    ctx.scale(invZ, invZ);
    const bTag = bt.type === 'siege'
      ? `🏰 Siège : ${bt.label || 'Port'} (${bt.count || 1} nav.)`
      : `⚔️ Bataille (${bt.count || 1} nav.) — Rejoindre`;
    drawFloatingBanner(
      ctx,
      0,
      -42 + Math.sin(t * 5) * 1.8,
      bTag,
      bt.type === 'siege' ? 'rgba(124, 45, 18, 0.94)' : 'rgba(127, 29, 29, 0.94)',
      bt.type === 'siege' ? '#fb923c' : '#fca5a5',
      '#fff5d6'
    );
    ctx.restore();
  }

  // Navires des autres capitaines connectés en multijoueur
  for (const rp of seaScene.remotePlayers || []) {
    if (rp.scene !== 'sea' || rp.x == null) continue;
    const rx = camX + shortestDeltaX(camX, rp.x);
    const ry = rp.y;
    ctx.save();
    ctx.strokeStyle = rp.bounty > 0 ? 'rgba(249, 115, 22, 0.92)' : rp.inBattle ? 'rgba(248, 113, 113, 0.85)' : 'rgba(56, 189, 248, 0.82)';
    ctx.lineWidth = 2.0 * invZ;
    ctx.beginPath();
    ctx.arc(rx, ry, 13.5 + Math.sin(t * 4.5) * 1.4, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();

    const displayNation = rp.falseFlag ? 'neutral' : rp.nationId || 'france';
    drawCaravelSprite(ctx, rx, ry, rp.angle || 0, rp.sailState ?? 2, rp.shipClassIndex || 0, 0.42, displayNation, t, rp.cannons || 4);

    ctx.save();
    ctx.translate(rx, ry);
    ctx.scale(invZ, invZ);
    const dist = Math.hypot(shortestDeltaX(seaScene.shipX, rp.x), rp.y - seaScene.shipY);
    const bountyTag = rp.bounty > 0 ? ` • 🎯${rp.bounty} Éc.` : '';
    const label = rp.inBattle
      ? `⚔️ ${rp.name} (en duel)`
      : dist <= ENGAGE_RANGE_PX
      ? `⚓ ${rp.name}${bountyTag} • ⚔️ PvP`
      : `⚓ ${rp.name}${bountyTag}`;
    ctx.font = 'bold 11px Georgia, serif';
    const tw = ctx.measureText(label).width;
    ctx.fillStyle = rp.bounty > 0 ? 'rgba(124, 45, 18, 0.92)' : rp.inBattle ? 'rgba(127, 29, 29, 0.9)' : 'rgba(12, 42, 66, 0.9)';
    ctx.strokeStyle = rp.bounty > 0 ? '#fb923c' : rp.inBattle ? '#fca5a5' : '#38bdf8';
    ctx.lineWidth = 1.2;
    ctx.fillRect(-tw / 2 - 7, -34, tw + 14, 17);
    ctx.strokeRect(-tw / 2 - 7, -34, tw + 14, 17);
    ctx.fillStyle = '#e0f2fe';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(label, 0, -25.5);
    ctx.restore();
  }

  // Navire du joueur (vaisseau réaliste XVIe siècle, pavillon neutre si Faux Pavillon actif !)
  const playerFlagNation = state.falseFlag ? 'neutral' : state.nationId;
  drawCaravelSprite(ctx, shipDrawX, seaScene.shipY, seaScene.angle, seaScene.sailState, state.shipClassIndex, 0.42, playerFlagNation, t, state.ship.cannons);

  // Bandeaux contextuels nets à taille écran fixe
  ctx.save();
  ctx.translate(shipDrawX, seaScene.shipY);
  ctx.scale(invZ, invZ);
  if (seaScene.inStorm) {
    const warn = `⛈️ ${seaScene.inStorm.name} — ${seaScene.sailState === 2 ? 'DANGER ! Mettez à l’Ancre !' : seaScene.sailState === 1 ? 'Risque coque/marins !' : 'À la cape (coque protégée)'}`;
    drawFloatingBanner(ctx, 0, -64, warn, 'rgba(30, 41, 59, 0.94)', '#93c5fd', '#e0f2fe');
  } else if (seaScene.chasedByPirate) {
    const warn = `☠️ ${seaScene.chasedByPirate.name} en chasse ! (Clic gauche / [Espace] = Combattre)`;
    drawFloatingBanner(ctx, 0, -64, warn, 'rgba(127, 29, 29, 0.94)', '#fca5a5', '#fee2e2');
  } else if (seaScene.nearbyPort) {
    const owner = getPortOwner(state, seaScene.nearbyPort.id);
    const suffix = owner === 'unclaimed' ? ' (🏳️ À revendiquer !)' : '';
    const msg = `[E] Accoster à ${seaScene.nearbyPort.name}${suffix}`;
    drawFloatingBanner(ctx, 0, -54 + Math.sin(t * 5) * 3, msg, 'rgba(34, 22, 13, 0.94)', '#f2c966', '#fff5d6');
  }
  ctx.restore();

  ctx.restore();

  // Pluie + Éclairs si dans une tempête !
  if (seaScene.inStorm) {
    ctx.save();
    ctx.strokeStyle = 'rgba(191, 219, 254, 0.36)';
    ctx.lineWidth = 1.4;
    for (let i = 0; i < 65; i++) {
      const rx = ((i * 197 + t * 540) % (canvas.width + 80)) - 40;
      const ry = ((i * 113 + t * 760) % (canvas.height + 80)) - 40;
      ctx.beginPath(); ctx.moveTo(rx, ry); ctx.lineTo(rx - 10, ry + 22); ctx.stroke();
    }
    const vig = ctx.createRadialGradient(canvas.width / 2, canvas.height / 2, canvas.height * 0.25, canvas.width / 2, canvas.height / 2, canvas.width * 0.72);
    vig.addColorStop(0, 'rgba(15, 23, 42, 0)');
    vig.addColorStop(1, 'rgba(15, 23, 42, 0.56)');
    ctx.fillStyle = vig;
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    if (seaScene.lightningAlpha > 0) {
      ctx.fillStyle = `rgba(224, 242, 254, ${seaScene.lightningAlpha * 0.45})`;
      ctx.fillRect(0, 0, canvas.width, canvas.height);
    }
    ctx.restore();
  }

  ctx.restore();
}

function drawFloatingBanner(ctx, x, y, text, bg, border, fg) {
  ctx.font = 'bold 12.5px Georgia, serif';
  const w = ctx.measureText(text).width + 22;
  ctx.fillStyle = bg;
  ctx.strokeStyle = border;
  ctx.lineWidth = 2;
  ctx.fillRect(x - w / 2, y, w, 26);
  ctx.strokeRect(x - w / 2, y, w, 26);
  ctx.fillStyle = fg;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, x, y + 13);
}

function drawStormVortex(ctx, st, t, invZ = 1) {
  ctx.save();
  ctx.translate(st.x, st.y);

  const grad = ctx.createRadialGradient(0, 0, 6, 0, 0, st.radius);
  grad.addColorStop(0, 'rgba(15, 23, 42, 0.74)');
  grad.addColorStop(0.55, 'rgba(51, 65, 85, 0.46)');
  grad.addColorStop(1, 'rgba(51, 65, 85, 0.0)');
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.arc(0, 0, st.radius, 0, Math.PI * 2);
  ctx.fill();

  ctx.rotate(t * 0.9);
  ctx.strokeStyle = 'rgba(203, 213, 225, 0.36)';
  ctx.lineWidth = 2.0 * invZ;
  for (let arm = 0; arm < 4; arm++) {
    ctx.rotate(Math.PI / 2);
    ctx.beginPath();
    ctx.arc(7, 0, st.radius * 0.46, 0.2, Math.PI * 1.15);
    ctx.stroke();
  }
  ctx.restore();

  ctx.save();
  ctx.translate(st.x, st.y - st.radius * 0.58);
  ctx.scale(invZ, invZ);
  ctx.font = 'bold 11.5px Georgia, serif';
  ctx.fillStyle = 'rgba(224, 242, 254, 0.88)';
  ctx.textAlign = 'center';
  ctx.fillText(`⛈️ ${st.name}`, 0, 0);
  ctx.restore();
}

function drawPlayerConvoyShip(ctx, x, y, angle, label, nationId = 'france', t = 0, invZ = 1) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);
  ctx.scale(0.32, 0.32);
  drawDetailedSailingShip(ctx, {
    hullLen: 26,
    hullWid: 11,
    masts: 2,
    sailState: 2,
    cannonPairs: 1,
    variant: 'convoy',
    nationId,
    t,
  });
  ctx.restore();

  ctx.save();
  ctx.translate(x, y);
  ctx.scale(invZ, invZ);
  ctx.strokeStyle = '#2d1e12';
  ctx.lineWidth = 1.3;
  ctx.beginPath(); ctx.moveTo(-10, 0); ctx.lineTo(-10, -16); ctx.stroke();
  drawNationFlag(ctx, -9, -16, 14, 9, nationId, t * 5 + x);
  ctx.font = 'bold 10px sans-serif';
  ctx.fillStyle = '#a7f3d0';
  ctx.textAlign = 'center';
  ctx.fillText(`🚢 ${label}`, 0, -22);
  ctx.restore();
}

function drawLatitudes(ctx, viewW, z = 1) {
  const invZ = 1 / z;
  for (let lat = -45; lat <= 60; lat += 15) {
    const [, y] = geoToWorld(0, lat);
    ctx.strokeStyle = lat === 0 ? 'rgba(244, 202, 102, 0.42)' : 'rgba(224, 198, 140, 0.14)';
    ctx.lineWidth = (lat === 0 ? 1.8 : 1) * invZ;
    ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(viewW, y); ctx.stroke();
    ctx.save();
    ctx.translate(12, y - 4 * invZ);
    ctx.scale(1, invZ);
    ctx.font = '11px Georgia, serif';
    ctx.fillStyle = lat === 0 ? 'rgba(248, 214, 126, 0.72)' : 'rgba(235, 214, 165, 0.48)';
    ctx.textAlign = 'left';
    ctx.fillText(lat === 0 ? 'Équateur (0°)' : lat > 0 ? `${lat}° N` : `${Math.abs(lat)}° S`, 0, 0);
    ctx.restore();
  }
}

function drawGlobalStreamlines(ctx, t, invZ = 1) {
  const drawStream = (pts, col, lw, spd) => {
    ctx.strokeStyle = col;
    ctx.lineWidth = lw * invZ;
    ctx.setLineDash([12 * invZ, 16 * invZ]);
    ctx.lineDashOffset = -t * spd * invZ;
    ctx.beginPath();
    pts.forEach(([lo, la], i) => { const [x, y] = geoToWorld(lo, la); if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y); });
    ctx.stroke();
    ctx.setLineDash([]);
  };
  drawStream([[-79, 26], [-72, 32], [-60, 38], [-44, 40], [-28, 40]], 'rgba(104, 211, 224, 0.22)', 2.4, 28);
  drawStream([[-18, 25], [-34, 20], [-54, 19], [-74, 21]], 'rgba(244, 216, 148, 0.18)', 2.0, 22);
  drawStream([[5, -42], [25, -43], [52, -41], [82, -39], [112, -39]], 'rgba(130, 206, 235, 0.20)', 2.4, 30);
  drawStream([[125, 22], [140, 34], [160, 39], [179, 39]], 'rgba(104, 211, 224, 0.20)', 2.2, 26);
  drawStream([[-104, 16], [-130, 14], [-158, 13.5], [-179, 13.5]], 'rgba(244, 216, 148, 0.18)', 2.0, 24);
}

function tracePolygon(ctx, points) {
  ctx.beginPath();
  points.forEach(([x, y], idx) => { if (idx === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y); });
  ctx.closePath();
}

// ============================================================================
// RENDU RÉALISTE DES NAVIRES DU XVIe SIÈCLE (COQUE, PONT, CANONS, MÂTS, VOILES)
// ============================================================================

function traceShipHullPath(ctx, L, W) {
  ctx.beginPath();
  // Proue effilée (+L), flancs galbés, tableau arrière carré biseauté (-L*0.92)
  ctx.moveTo(L + 4, 0);
  ctx.bezierCurveTo(L * 0.72, W * 0.88, L * 0.12, W * 1.04, -L * 0.48, W * 0.84);
  ctx.quadraticCurveTo(-L * 0.80, W * 0.72, -L * 0.92, W * 0.56);
  ctx.quadraticCurveTo(-L * 0.98, 0, -L * 0.92, -W * 0.56);
  ctx.quadraticCurveTo(-L * 0.80, -W * 0.72, -L * 0.48, -W * 0.84);
  ctx.bezierCurveTo(L * 0.12, -W * 1.04, L * 0.72, -W * 0.88, L + 4, 0);
  ctx.closePath();
}

function traceBlueprintHull(ctx, L, W, bp) {
  ctx.beginPath();
  if (bp === 'caravel_lateen') {
    // Caravelle latine (La Niña 1492) : coque fine et effilée, arrière bas
    ctx.moveTo(L + 3.5, 0);
    ctx.bezierCurveTo(L * 0.72, W * 0.74, L * 0.14, W * 0.96, -L * 0.52, W * 0.76);
    ctx.quadraticCurveTo(-L * 0.84, W * 0.62, -L * 0.94, W * 0.44);
    ctx.quadraticCurveTo(-L * 0.98, 0, -L * 0.94, -W * 0.44);
    ctx.quadraticCurveTo(-L * 0.84, -W * 0.62, -L * 0.52, -W * 0.76);
    ctx.bezierCurveTo(L * 0.14, -W * 0.96, L * 0.72, -W * 0.74, L + 3.5, 0);
  } else if (bp === 'fluyt') {
    // Flûte hollandaise (De Halve Maen 1608) : panse en poire ventrue, poupe étroite
    ctx.moveTo(L + 1.5, 0);
    ctx.bezierCurveTo(L * 0.78, W * 0.98, L * 0.15, W * 1.15, -L * 0.42, W * 0.96);
    ctx.quadraticCurveTo(-L * 0.78, W * 0.72, -L * 0.94, W * 0.36);
    ctx.quadraticCurveTo(-L * 1.0, 0, -L * 0.94, -W * 0.36);
    ctx.quadraticCurveTo(-L * 0.78, -W * 0.72, -L * 0.42, -W * 0.96);
    ctx.bezierCurveTo(L * 0.15, -W * 1.15, L * 0.78, -W * 0.98, L + 1.5, 0);
  } else if (bp === 'carrack' || bp === 'grand_carrack' || bp === 'royal_flagship') {
    // Caraque / Grande Nau / Mary Rose : proue large arrondie, flancs puissants
    ctx.moveTo(L + 2.5, 0);
    ctx.bezierCurveTo(L * 0.86, W * 1.02, L * 0.18, W * 1.12, -L * 0.48, W * 0.92);
    ctx.quadraticCurveTo(-L * 0.82, W * 0.78, -L * 0.94, W * 0.62);
    ctx.quadraticCurveTo(-L * 0.99, 0, -L * 0.94, -W * 0.62);
    ctx.quadraticCurveTo(-L * 0.82, -W * 0.78, -L * 0.48, -W * 0.92);
    ctx.bezierCurveTo(L * 0.18, -W * 1.12, L * 0.86, -W * 1.02, L + 2.5, 0);
  } else if (bp === 'galleon' || bp === 'royal_galleon') {
    // Galion (Golden Hind / San Martín) : éperon de proue effilé, tableau arrière carré
    ctx.moveTo(L + 8.5, 0);
    ctx.lineTo(L * 0.72, W * 0.34);
    ctx.bezierCurveTo(L * 0.56, W * 0.88, L * 0.08, W * 1.02, -L * 0.50, W * 0.84);
    ctx.quadraticCurveTo(-L * 0.84, W * 0.72, -L * 0.95, W * 0.58);
    ctx.quadraticCurveTo(-L * 0.98, 0, -L * 0.95, -W * 0.58);
    ctx.quadraticCurveTo(-L * 0.84, -W * 0.72, -L * 0.50, -W * 0.84);
    ctx.bezierCurveTo(L * 0.08, -W * 1.02, L * 0.56, -W * 0.88, L * 0.72, -W * 0.34);
    ctx.lineTo(L + 8.5, 0);
  } else if (bp === 'frigate_18' || bp === 'east_indiaman' || bp === 'ship_of_line_74' || bp === 'first_rate_100') {
    // Carène XVIIIe siècle (frégate fine, East Indiaman, vaisseau de 74 ou 1er rang 104 canons)
    const prowExt = bp === 'frigate_18' ? 7.8 : bp === 'first_rate_100' ? 6.4 : 6.0;
    const beamMul = bp === 'first_rate_100' ? 1.12 : bp === 'ship_of_line_74' ? 1.08 : bp === 'east_indiaman' ? 1.06 : 0.96;
    const sternW = bp === 'first_rate_100' ? 0.66 : bp === 'ship_of_line_74' ? 0.62 : 0.56;
    ctx.moveTo(L + prowExt, 0);
    ctx.quadraticCurveTo(L * 0.84, W * 0.42 * beamMul, L * 0.56, W * 0.84 * beamMul);
    ctx.bezierCurveTo(L * 0.14, W * 1.04 * beamMul, -L * 0.36, W * 0.98 * beamMul, -L * 0.76, W * (sternW + 0.16));
    ctx.lineTo(-L * 0.96, W * sternW);
    ctx.quadraticCurveTo(-L * 1.0, 0, -L * 0.96, -W * sternW);
    ctx.lineTo(-L * 0.76, -W * (sternW + 0.16));
    ctx.bezierCurveTo(-L * 0.36, -W * 0.98 * beamMul, L * 0.14, -W * 1.04 * beamMul, L * 0.56, -W * 0.84 * beamMul);
    ctx.quadraticCurveTo(L * 0.84, -W * 0.42 * beamMul, L + prowExt, 0);
  } else {
    ctx.moveTo(L + 4, 0);
    ctx.bezierCurveTo(L * 0.72, W * 0.88, L * 0.12, W * 1.04, -L * 0.48, W * 0.84);
    ctx.quadraticCurveTo(-L * 0.80, W * 0.72, -L * 0.92, W * 0.56);
    ctx.quadraticCurveTo(-L * 0.98, 0, -L * 0.92, -W * 0.56);
    ctx.quadraticCurveTo(-L * 0.80, -W * 0.72, -L * 0.48, -W * 0.84);
    ctx.bezierCurveTo(L * 0.12, -W * 1.04, L * 0.72, -W * 0.88, L + 4, 0);
  }
  ctx.closePath();
}

export function drawDetailedSailingShip(ctx, opts) {
  const {
    hullLen = 28,
    hullWid = 11.5,
    masts = 2,
    sailState = 2,
    cannonPairs = 2,
    variant = 'merchant', // 'starter' | 'merchant' | 'warship' | 'convoy' | 'pirate'
    nationId = 'france',
    t = 0,
    heel = 0,
    yardAngle = 0,
    brokenMasts = 0,
    detailed = false,
    recoilLeft = 0,
    recoilRight = 0,
    blueprint = null,
    luffing = false,
    sailRatio = null,
  } = opts;

  const isWarship = variant === 'warship';
  const isPirate = variant === 'pirate';
  const isConvoy = variant === 'convoy';
  const bp = blueprint || (isWarship ? 'royal_galleon' : isPirate ? 'galleon' : variant === 'starter' ? 'caravel_lateen' : 'carrack');
  const L = hullLen;
  const W = hullWid;
  const useSails = sailState > 0;
  const clampedHeel = Math.max(-0.22, Math.min(0.22, heel || 0));
  const clampedYard = Math.max(-0.42, Math.min(0.42, yardAngle || 0));

  // 1. Ombre portée dans l'eau (décalée par la gîte) + écume de ligne de flottaison + vague d'étrave en V
  ctx.fillStyle = 'rgba(3, 12, 22, 0.48)';
  ctx.save();
  ctx.translate(-1.8 - Math.sin(clampedHeel) * 3.0, 4.4 + Math.sin(clampedHeel) * 4.5);
  traceBlueprintHull(ctx, L + 1.8, W + 1.4, bp);
  ctx.fill();
  ctx.restore();

  if (useSails) {
    const wavePulse = Math.sin(t * 5.2) * 1.1;
    // Écume blanche le long des flancs (ligne de flottaison)
    ctx.strokeStyle = 'rgba(220, 245, 255, 0.34)';
    ctx.lineWidth = detailed ? 2.6 : 1.9;
    traceBlueprintHull(ctx, L + 1.2, W + 1.5, bp);
    ctx.stroke();

    // Vague d'étrave principale en V (double couche écumeuse)
    ctx.strokeStyle = 'rgba(232, 250, 255, 0.58)';
    ctx.lineWidth = 2.0;
    ctx.beginPath();
    ctx.moveTo(L + 6.5, 0);
    ctx.quadraticCurveTo(L * 0.55, W * 1.22 + wavePulse, -L * 0.48, W * 1.44);
    ctx.moveTo(L + 6.5, 0);
    ctx.quadraticCurveTo(L * 0.55, -W * 1.22 - wavePulse, -L * 0.48, -W * 1.44);
    ctx.stroke();

    ctx.strokeStyle = 'rgba(198, 238, 255, 0.28)';
    ctx.lineWidth = 1.25;
    ctx.beginPath();
    ctx.moveTo(L + 3, 0);
    ctx.quadraticCurveTo(L * 0.18, W * 1.62, -L * 0.85, W * 1.86);
    ctx.moveTo(L + 3, 0);
    ctx.quadraticCurveTo(L * 0.18, -W * 1.62, -L * 0.85, -W * 1.86);
    ctx.stroke();

    if (detailed) {
      ctx.strokeStyle = 'rgba(240, 252, 255, 0.22)';
      ctx.lineWidth = 0.9;
      ctx.beginPath();
      ctx.moveTo(L + 1, 0);
      ctx.quadraticCurveTo(L * 0.0, W * 2.0, -L * 1.15, W * 2.35);
      ctx.moveTo(L + 1, 0);
      ctx.quadraticCurveTo(L * 0.0, -W * 2.0, -L * 1.15, -W * 2.35);
      ctx.stroke();
    }
  }

  // 2. Sabords et canons en bronze/fer avec recul animé (tribord & bâbord)
  const pairs = Math.max(0, Math.min(5, Math.round(cannonPairs)));
  if (pairs > 0) {
    const spanX = L * 0.92;
    for (let i = 0; i < pairs; i++) {
      const frac = pairs === 1 ? 0.5 : i / (pairs - 1);
      const cx = -L * 0.34 + frac * spanX * 0.78;
      const beamAtX = W * (0.96 - Math.abs(cx / L) * 0.22);
      for (const sgn of [-1, 1]) {
        const rec = (sgn > 0 ? recoilRight : recoilLeft) * 2.2;
        if (detailed) {
          // Sabord sombre encadrant le fût
          ctx.fillStyle = '#180d07';
          ctx.fillRect(cx - 2.0, sgn * (beamAtX - 1.5), 4.0, sgn * 1.8);
        }
        // Fût du canon
        ctx.fillStyle = '#1a1e24';
        ctx.fillRect(cx - 1.25, sgn * (beamAtX - 0.9 - rec), 2.5, sgn * 4.5);
        // Anneau de renfort en bronze + bourrelet de bouche
        ctx.fillStyle = '#c29b4d';
        ctx.fillRect(cx - 1.35, sgn * (beamAtX + 1.4 - rec), 2.7, sgn * 0.85);
        if (detailed) {
          ctx.fillStyle = '#2d333b';
          ctx.fillRect(cx - 1.5, sgn * (beamAtX + 3.0 - rec), 3.0, sgn * 0.7);
        }
      }
    }
  }

  // 3. Beaupré (avec arc-boutant / bout-dehors) + figure de proue + gouvernail à la poupe
  ctx.strokeStyle = '#3b210f';
  ctx.lineWidth = 2.8;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(L * 0.70, 0);
  ctx.lineTo(L + 15.5, 0);
  ctx.stroke();
  if (detailed) {
    // Bout-dehors prolongé et arc-boutant
    ctx.strokeStyle = '#533118';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(L + 8, 0);
    ctx.lineTo(L + 20, 0);
    ctx.stroke();
    // Garniture cuivre / figure de proue dorée
    if (!isPirate) {
      ctx.fillStyle = isWarship ? '#e6c062' : '#c99c4a';
      ctx.beginPath();
      ctx.ellipse(L + 1.4, 0, 2.5, 1.35, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    // Ancres en fer amarrées aux bossoirs avant
    ctx.strokeStyle = '#1f2937';
    ctx.lineWidth = 1.1;
    for (const sgn of [-1, 1]) {
      const ax = L * 0.68;
      const ay = sgn * (W * 0.56);
      ctx.beginPath();
      ctx.moveTo(ax, ay);
      ctx.lineTo(ax - 3.6, ay + sgn * 2.1);
      ctx.moveTo(ax - 4.1, ay + sgn * 0.8);
      ctx.quadraticCurveTo(ax - 4.6, ay + sgn * 2.6, ax - 2.3, ay + sgn * 3.0);
      ctx.stroke();
    }
  }

  // Étais fins du beaupré
  ctx.strokeStyle = 'rgba(225, 210, 180, 0.5)';
  ctx.lineWidth = 0.85;
  ctx.beginPath();
  ctx.moveTo(L + (detailed ? 18 : 13.5), 0);
  ctx.lineTo(L * 0.25, W * 0.72);
  ctx.moveTo(L + (detailed ? 18 : 13.5), 0);
  ctx.lineTo(L * 0.25, -W * 0.72);
  ctx.stroke();

  // Safran du gouvernail à la poupe (seulement si pas géré par l'arène)
  if (!detailed) {
    ctx.fillStyle = '#331c0d';
    ctx.fillRect(-L * 1.03, -1.2, L * 0.13, 2.4);
  }

  // 4. Coque extérieure en chêne + doublage sombre / préceintes (wales) — livrée ocre/noire XVIIIe siècle
  const is18thShip = bp === 'frigate_18' || bp === 'east_indiaman' || bp === 'ship_of_line_74' || bp === 'first_rate_100';
  const hullGrad = ctx.createLinearGradient(0, -W, 0, W);
  if (isPirate) {
    hullGrad.addColorStop(0, '#120d0e');
    hullGrad.addColorStop(0.5, '#2b1c1b');
    hullGrad.addColorStop(1, '#100b0c');
  } else if (is18thShip) {
    hullGrad.addColorStop(0, '#141210');
    hullGrad.addColorStop(0.24, bp === 'east_indiaman' ? '#c9973e' : '#e1ab3b');
    hullGrad.addColorStop(0.5, '#2b2016');
    hullGrad.addColorStop(0.76, bp === 'east_indiaman' ? '#c9973e' : '#e1ab3b');
    hullGrad.addColorStop(1, '#12100e');
  } else if (isWarship) {
    hullGrad.addColorStop(0, '#321b0d');
    hullGrad.addColorStop(0.45, '#61371d');
    hullGrad.addColorStop(1, '#28150a');
  } else {
    hullGrad.addColorStop(0, '#462813');
    hullGrad.addColorStop(0.45, '#7c4b27');
    hullGrad.addColorStop(1, '#3e2210');
  }
  ctx.fillStyle = hullGrad;
  traceBlueprintHull(ctx, L, W, bp);
  ctx.fill();

  // Double préceinte / doublage de coque sombre
  ctx.strokeStyle = isPirate ? 'rgba(90, 22, 22, 0.7)' : is18thShip ? 'rgba(20, 16, 12, 0.85)' : 'rgba(32, 16, 6, 0.65)';
  ctx.lineWidth = detailed ? 2.4 : 1.4;
  traceBlueprintHull(ctx, L - 0.8, W - 0.6, bp);
  ctx.stroke();

  ctx.strokeStyle = is18thShip ? '#f1cc6b' : isWarship ? '#dbb258' : isPirate ? '#7f1d1d' : '#2a1609';
  ctx.lineWidth = is18thShip ? 2.1 : isWarship ? 2.0 : 1.65;
  traceBlueprintHull(ctx, L, W, bp);
  ctx.stroke();

  // 5. Pont principal en planches de bois clipsé à l'intérieur de la coque
  ctx.save();
  traceBlueprintHull(ctx, L - 2.4, W - 2.1, bp);
  ctx.clip();

  const deckGrad = ctx.createLinearGradient(-L, 0, L, 0);
  if (isPirate) {
    deckGrad.addColorStop(0, '#543e2e');
    deckGrad.addColorStop(0.5, '#735741');
    deckGrad.addColorStop(1, '#584130');
  } else {
    deckGrad.addColorStop(0, '#8f6438');
    deckGrad.addColorStop(0.5, '#c49760');
    deckGrad.addColorStop(1, '#9d7243');
  }
  ctx.fillStyle = deckGrad;
  ctx.fillRect(-L - 2, -W - 2, L * 2 + 8, W * 2 + 4);

  // Lattes longitudinales du pont (planches de bois)
  ctx.strokeStyle = 'rgba(56, 32, 14, 0.36)';
  ctx.lineWidth = 0.7;
  for (let py = -W + 2.0; py <= W - 2.0; py += 2.2) {
    ctx.beginPath();
    ctx.moveTo(-L, py);
    ctx.lineTo(L + 2, py);
    ctx.stroke();
  }
  // Baux transversaux
  ctx.strokeStyle = 'rgba(56, 32, 14, 0.22)';
  for (let px = -L * 0.7; px <= L * 0.7; px += 7) {
    ctx.beginPath();
    ctx.moveTo(px, -W);
    ctx.lineTo(px, W);
    ctx.stroke();
  }

  // Panneau de cale en caillebotis sombre au centre du pont
  const hatchX = -L * 0.16;
  const hatchW = L * 0.34;
  const hatchH = W * 0.62;
  ctx.fillStyle = '#331e10';
  ctx.fillRect(hatchX, -hatchH / 2, hatchW, hatchH);
  ctx.strokeStyle = '#754c28';
  ctx.lineWidth = 0.9;
  ctx.strokeRect(hatchX, -hatchH / 2, hatchW, hatchH);
  ctx.strokeStyle = 'rgba(185, 145, 92, 0.42)';
  ctx.lineWidth = 0.6;
  for (let gx = hatchX + 2.2; gx < hatchX + hatchW; gx += 2.2) {
    ctx.beginPath(); ctx.moveTo(gx, -hatchH / 2); ctx.lineTo(gx, hatchH / 2); ctx.stroke();
  }
  if (detailed) {
    for (let gy = -hatchH / 2 + 2.0; gy < hatchH / 2; gy += 2.0) {
      ctx.beginPath(); ctx.moveTo(hatchX, gy); ctx.lineTo(hatchX + hatchW, gy); ctx.stroke();
    }
    // Cabestan en bois au centre arrière du panneau de cale
    const capX = L * 0.26;
    ctx.fillStyle = '#472a15';
    ctx.beginPath(); ctx.arc(capX, 0, 2.3, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#d1a858';
    ctx.lineWidth = 0.6;
    ctx.stroke();
    // Barres du cabestan
    ctx.strokeStyle = '#2d180a';
    ctx.lineWidth = 0.65;
    for (let b = 0; b < 4; b++) {
      const ba = b * (Math.PI / 4);
      ctx.beginPath();
      ctx.moveTo(capX - Math.cos(ba) * 3.1, -Math.sin(ba) * 3.1);
      ctx.lineTo(capX + Math.cos(ba) * 3.1, Math.sin(ba) * 3.1);
      ctx.stroke();
    }
    // Glènes de cordage (chanvre enroulé) près des flancs
    for (const [rx, ry] of [[L * 0.04, W * 0.56], [L * 0.04, -W * 0.56], [-L * 0.28, W * 0.52]]) {
      ctx.strokeStyle = '#d6bf8f';
      ctx.lineWidth = 0.7;
      ctx.beginPath(); ctx.arc(rx, ry, 1.45, 0, Math.PI * 2); ctx.stroke();
      ctx.beginPath(); ctx.arc(rx, ry, 0.75, 0, Math.PI * 2); ctx.stroke();
    }
  }

  // Gaillard d'avant (forecastle) surélevé — triangulaire en surplomb sur les caraques
  ctx.fillStyle = isPirate ? '#3c2a21' : '#7c4f2b';
  ctx.fillRect(L * 0.44, -W, L * 0.62, W * 2);
  ctx.strokeStyle = '#361d0e';
  ctx.lineWidth = 1.1;
  ctx.beginPath(); ctx.moveTo(L * 0.44, -W); ctx.lineTo(L * 0.44, W); ctx.stroke();

  if (bp === 'carrack' || bp === 'grand_carrack' || bp === 'royal_flagship') {
    // Chaloupe de bord arrimée dans l'entrepont central
    ctx.fillStyle = '#5c391c';
    ctx.strokeStyle = '#2d190b';
    ctx.lineWidth = 0.8;
    ctx.beginPath();
    ctx.ellipse(-L * 0.02, 0, L * 0.16, W * 0.24, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#a87d4b';
    ctx.beginPath();
    ctx.ellipse(-L * 0.02, 0, L * 0.12, W * 0.16, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  // Filets anti-abordage sur le pont central du vaisseau amiral Tudor (Mary Rose)
  if (bp === 'royal_flagship') {
    ctx.strokeStyle = 'rgba(218, 198, 152, 0.5)';
    ctx.lineWidth = 0.6;
    for (let nx = -L * 0.36; nx <= L * 0.36; nx += 4.2) {
      ctx.beginPath(); ctx.moveTo(nx, -W * 0.78); ctx.lineTo(nx + 4.2, W * 0.78); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(nx + 4.2, -W * 0.78); ctx.lineTo(nx, W * 0.78); ctx.stroke();
    }
  }

  // Château arrière (gaillard d'arrière / dunette surélevée)
  ctx.fillStyle = isWarship ? '#5a3219' : isPirate ? '#31211c' : '#7b4d28';
  ctx.fillRect(-L * 1.0, -W, L * 0.56, W * 2);
  ctx.strokeStyle = isWarship ? '#d9b15a' : '#3a200f';
  ctx.lineWidth = 1.3;
  ctx.beginPath(); ctx.moveTo(-L * 0.44, -W); ctx.lineTo(-L * 0.44, W); ctx.stroke();

  // Planches de dunette + escaliers / barre à roue
  ctx.strokeStyle = 'rgba(35, 19, 8, 0.38)';
  ctx.lineWidth = 0.65;
  for (let py = -W + 2; py <= W - 2; py += 2.5) {
    ctx.beginPath(); ctx.moveTo(-L, py); ctx.lineTo(-L * 0.44, py); ctx.stroke();
  }
  if (detailed) {
    // Petits escaliers de descente sur les bords de dunette
    ctx.fillStyle = '#472a15';
    ctx.fillRect(-L * 0.44, -W * 0.48, 3.2, 3.6);
    ctx.fillRect(-L * 0.44, W * 0.48 - 3.6, 3.2, 3.6);
    // Barre à roue (ship's wheel) sur la dunette
    const whX = -L * 0.64;
    ctx.strokeStyle = '#2d180a';
    ctx.lineWidth = 1.1;
    ctx.beginPath(); ctx.arc(whX, 0, 2.2, 0, Math.PI * 2); ctx.stroke();
    ctx.fillStyle = '#c89b46';
    ctx.beginPath(); ctx.arc(whX, 0, 0.75, 0, Math.PI * 2); ctx.fill();
  }
  ctx.restore();

  // Château d'avant triangulaire en surplomb sur les caraques historiques
  if (bp === 'carrack' || bp === 'grand_carrack' || bp === 'royal_flagship') {
    ctx.fillStyle = bp === 'royal_flagship' ? '#5c3118' : '#734726';
    ctx.strokeStyle = bp === 'royal_flagship' ? '#e2bc63' : '#2a1609';
    ctx.lineWidth = 1.1;
    ctx.beginPath();
    ctx.moveTo(L * 0.56, -W * 0.62);
    ctx.lineTo(L + 8.5, 0);
    ctx.lineTo(L * 0.56, W * 0.62);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  }

  // Pavois héraldiques colorés bordant les flancs (Mary Rose 1511)
  if (bp === 'royal_flagship') {
    const shieldColors = ['#b91c1c', '#facc15', '#1d4ed8'];
    for (let i = 0; i < 6; i++) {
      const sx = -L * 0.40 + i * (L * 0.16);
      const col = shieldColors[i % shieldColors.length];
      ctx.fillStyle = col;
      ctx.strokeStyle = '#fef3c7';
      ctx.lineWidth = 0.55;
      for (const sgn of [-1, 1]) {
        const sy = sgn * (W * 0.86);
        ctx.beginPath();
        ctx.arc(sx, sy, 1.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      }
    }
  }

  // Balustrade dorée / galerie de poupe + fenêtres de cabine illuminées + fanaux
  ctx.strokeStyle = isWarship ? '#e2bc63' : '#b88b4a';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(-L * 0.90, -W * 0.56);
  ctx.quadraticCurveTo(-L * 0.97, 0, -L * 0.90, W * 0.56);
  ctx.stroke();

  if (detailed) {
    // Fenêtres lumineuses de la cabine du capitaine
    ctx.fillStyle = '#fcd34d';
    for (const wy of [-W * 0.34, -W * 0.14, W * 0.14, W * 0.34]) {
      ctx.fillRect(-L * 0.955, wy - 0.9, 1.4, 1.8);
    }
  }

  // Fanaux de poupe en laiton (triple fanal sur galion royal, vaisseau amiral, vaisseau de 74 et 1er rang !)
  const lanternYs = bp === 'royal_galleon' || bp === 'royal_flagship' || bp === 'ship_of_line_74' || bp === 'first_rate_100'
    ? [-W * 0.32, 0, W * 0.32]
    : [0];
  for (const ly of lanternYs) {
    ctx.fillStyle = 'rgba(253, 224, 71, 0.36)';
    ctx.beginPath(); ctx.arc(-L * 0.92, ly, 3.8, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#fef08a';
    ctx.strokeStyle = '#713f12';
    ctx.lineWidth = 0.8;
    ctx.beginPath(); ctx.arc(-L * 0.92, ly, 1.7, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
  }

  // 6. Foc triangulaire (jib) sur le beaupré + Civadière
  if (useSails) {
    // Foc triangulaire gonflé à l'avant
    ctx.fillStyle = isPirate ? 'rgba(92, 24, 24, 0.92)' : 'rgba(250, 240, 218, 0.92)';
    ctx.strokeStyle = isPirate ? '#1f0c0c' : '#7b6345';
    ctx.lineWidth = 0.9;
    ctx.beginPath();
    ctx.moveTo(L + (detailed ? 16.5 : 12.5), 0);
    ctx.quadraticCurveTo(L + 4, 4.4 * Math.sign(clampedYard || 1), L * 0.58, 0);
    ctx.quadraticCurveTo(L + 5, 1.4 * Math.sign(clampedYard || 1), L + (detailed ? 16.5 : 12.5), 0);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    if (sailState >= 2 && masts >= 2) {
      const spritX = L + 7.5;
      const spritSpan = W * 0.62;
      ctx.strokeStyle = '#472a14';
      ctx.lineWidth = 1.5;
      ctx.beginPath(); ctx.moveTo(spritX, -spritSpan); ctx.lineTo(spritX, spritSpan); ctx.stroke();

      ctx.fillStyle = isPirate ? '#5c1818' : '#f7edd5';
      ctx.strokeStyle = isPirate ? '#1f0c0c' : '#80694b';
      ctx.lineWidth = 1.0;
      ctx.beginPath();
      ctx.moveTo(spritX, -spritSpan);
      ctx.quadraticCurveTo(spritX + 5.5, 0, spritX, spritSpan);
      ctx.quadraticCurveTo(spritX + 2.2, 0, spritX, -spritSpan);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }
  }

  // 7. Mâts historiques (caravelle latine, caraque, flûte, galion, grand vaisseau 4 mâts, vaisseaux XVIIIe), vergues brassées & voiles faseyantes
  const mastConfigs = (() => {
    if (bp === 'caravel_lateen') {
      // La Niña (1492) : 3 voiles latines triangulaires sur antennes diagonales
      return [
        { x: -L * 0.56, span: W * 1.18, billow: 6.5, rig: 'lateen', isMain: false, breakAt: 1 },
        { x: -L * 0.04, span: W * 1.56, billow: 8.6, rig: 'lateen', isMain: true, breakAt: 2 },
        { x: L * 0.44, span: W * 1.30, billow: 7.4, rig: 'lateen', isMain: false, breakAt: 1 },
      ];
    }
    if (bp === 'grand_carrack' || bp === 'royal_flagship') {
      // Madre de Deus (1589) / Mary Rose (1511) : 4 mâts (misaine carré, grand-mât perroquet, artimon + contre-artimon latins)
      return [
        { x: -L * 0.72, span: W * 0.96, billow: 5.4, rig: 'lateen', isMain: false, breakAt: 1 },
        { x: -L * 0.36, span: W * 1.16, billow: 6.8, rig: 'lateen', isMain: false, breakAt: 1 },
        { x: L * 0.05, span: W * 1.88, billow: 12.6, rig: 'square', hasTopgallant: true, isMain: true, breakAt: 2 },
        { x: L * 0.50, span: W * 1.44, billow: 9.6, rig: 'square', hasTopgallant: bp === 'royal_flagship', isMain: false, breakAt: 1 },
      ];
    }
    if (bp === 'first_rate_100' || bp === 'ship_of_line_74' || bp === 'frigate_18' || bp === 'east_indiaman') {
      // Vaisseaux du XVIIIe siècle : 3 mâts entièrement gréés carré avec perroquets partout
      const spanMul = bp === 'first_rate_100' ? 1.06 : bp === 'ship_of_line_74' ? 1.02 : bp === 'frigate_18' ? 1.04 : 0.96;
      return [
        { x: -L * 0.58, span: W * 1.34 * spanMul, billow: 8.6, rig: 'square', hasTopgallant: true, isMain: false, breakAt: 1 },
        { x: -L * 0.02, span: W * 1.98 * spanMul, billow: 13.8, rig: 'square', hasTopgallant: true, isMain: true, breakAt: 2 },
        { x: L * 0.48, span: W * 1.56 * spanMul, billow: 10.6, rig: 'square', hasTopgallant: true, isMain: false, breakAt: 1 },
      ];
    }
    if (bp === 'royal_galleon') {
      // San Martín (1580) : 3 mâts puissants avec huniers & perroquets sur misaine et grand-mât, artimon latin
      return [
        { x: -L * 0.56, span: W * 1.24, billow: 7.4, rig: 'lateen', isMain: false, breakAt: 1 },
        { x: -L * 0.02, span: W * 1.86, billow: 12.4, rig: 'square', hasTopgallant: true, isMain: true, breakAt: 2 },
        { x: L * 0.46, span: W * 1.42, billow: 9.4, rig: 'square', hasTopgallant: true, isMain: false, breakAt: 1 },
      ];
    }
    if (bp === 'galleon') {
      // Golden Hind (1577) : galion de course agile avec perroquet au grand-mât & artimon latin
      return [
        { x: -L * 0.54, span: W * 1.14, billow: 6.8, rig: 'lateen', isMain: false, breakAt: 1 },
        { x: -L * 0.01, span: W * 1.78, billow: 11.8, rig: 'square', hasTopgallant: true, isMain: true, breakAt: 2 },
        { x: L * 0.46, span: W * 1.32, billow: 8.8, rig: 'square', hasTopgallant: false, isMain: false, breakAt: 1 },
      ];
    }
    if (bp === 'fluyt') {
      // De Halve Maen (1608) : flûte hollandaise aux vergues plus étroites & artimon latin
      return [
        { x: -L * 0.54, span: W * 1.04, billow: 6.0, rig: 'lateen', isMain: false, breakAt: 1 },
        { x: -L * 0.02, span: W * 1.56, billow: 10.6, rig: 'square', hasTopgallant: false, isMain: true, breakAt: 2 },
        { x: L * 0.44, span: W * 1.18, billow: 7.8, rig: 'square', hasTopgallant: false, isMain: false, breakAt: 1 },
      ];
    }
    // Carrack (La Grande Hermine 1535) ou fallback
    if (masts === 1) {
      return [{ x: L * 0.06, span: W * 1.52, billow: 9.2, rig: 'lateen', isMain: true, breakAt: 2 }];
    }
    if (masts === 2) {
      return [
        { x: -L * 0.16, span: W * 1.62, billow: 10.8, rig: 'square', hasTopgallant: false, isMain: true, breakAt: 2 },
        { x: L * 0.42, span: W * 1.24, billow: 8.2, rig: 'lateen', isMain: false, breakAt: 1 },
      ];
    }
    return [
      { x: -L * 0.55, span: W * 1.12, billow: 6.8, rig: 'lateen', isMain: false, breakAt: 1 },
      { x: -L * 0.02, span: W * 1.76, billow: 11.6, rig: 'square', hasTopgallant: false, isMain: true, breakAt: 2 },
      { x: L * 0.46, span: W * 1.32, billow: 8.8, rig: 'square', hasTopgallant: false, isMain: false, breakAt: 1 },
    ];
  })();

  // Facteur de toile déployée (compatible carte du monde 0..2 et arène 0..3)
  const effectiveSailFrac = sailRatio != null
    ? Math.max(0, Math.min(1, sailRatio))
    : sailState >= 2
    ? 1.0
    : sailState === 1
    ? 0.62
    : 0;
  const showTopgallant = effectiveSailFrac >= 0.62;

  // Couleur de l'emblème de grand-voile selon le pays / camp
  const emblemColor =
    isPirate
      ? '#f8fafc'
      : isConvoy
      ? '#059669'
      : nationId === 'france'
      ? '#002654'
      : nationId === 'angleterre'
      ? '#ce1126'
      : nationId === 'espagne'
      ? '#b91c1c'
      : '#b45309';

  const breath = luffing ? Math.sin(t * 18.5) * 1.5 : Math.sin(t * 3.4) * 0.7;

  // Haubans (shrouds & ratlines) en éventail jusqu'au plat-bord
  if (detailed) {
    ctx.strokeStyle = 'rgba(42, 26, 14, 0.55)';
    ctx.lineWidth = 0.65;
    for (const m of mastConfigs) {
      if (brokenMasts >= m.breakAt) continue;
      for (const sgn of [-1, 1]) {
        const edgeY = sgn * (W * 0.90);
        for (const dx of [-3.2, -1.6, 0, 1.6]) {
          ctx.beginPath();
          ctx.moveTo(m.x, 0);
          ctx.lineTo(m.x + dx - 1.2, edgeY);
          ctx.stroke();
        }
      }
    }
  }

  for (let mIdx = 0; mIdx < mastConfigs.length; mIdx++) {
    const m = mastConfigs[mIdx];
    const isBroken = brokenMasts >= m.breakAt;
    if (isBroken) {
      // Mât brisé : moignon en bois éclaté + lambeau de toile flottant
      ctx.fillStyle = '#3b2210';
      ctx.strokeStyle = '#1e1007';
      ctx.lineWidth = 1.0;
      ctx.beginPath();
      ctx.arc(m.x, 0, 2.3, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.strokeStyle = '#8b5e34';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(m.x, 0);
      ctx.lineTo(m.x + 5.5, 4.2);
      ctx.moveTo(m.x + 2, 1.6);
      ctx.lineTo(m.x - 3.5, 6.2);
      ctx.stroke();
      ctx.fillStyle = isPirate ? 'rgba(92, 24, 24, 0.65)' : 'rgba(226, 214, 190, 0.65)';
      ctx.beginPath();
      ctx.moveTo(m.x + 1, 2);
      ctx.quadraticCurveTo(m.x - 3 + Math.sin(t * 4) * 1.4, 8, m.x + 4, 10);
      ctx.lineTo(m.x + 6, 4);
      ctx.closePath();
      ctx.fill();
      continue;
    }

    const yardHalf = useSails ? m.span * (0.64 + 0.36 * effectiveSailFrac) : m.span * 0.58;

    ctx.save();
    ctx.translate(m.x, 0);

    if (m.rig === 'lateen') {
      // VOILE LATINE HISTORIQUE : antenne diagonale + voile triangulaire courbée vers l'arrière
      const swing = (clampedYard !== 0 ? clampedYard * 0.72 : 0.22) + (luffing ? Math.sin(t * 17 + mIdx) * 0.08 : 0);
      ctx.rotate(swing * 0.65);

      const yardFrontX = yardHalf * 0.72;
      const yardFrontY = -yardHalf * 0.52;
      const yardBackX = -yardHalf * 1.05;
      const yardBackY = yardHalf * 0.58;

      if (useSails) {
        const luffScale = luffing ? 0.16 : (0.50 + 0.50 * effectiveSailFrac);
        const belly = (m.billow * luffScale) + (luffing ? Math.sin(t * 19 + mIdx * 2) * 1.8 : breath);
        const tackX = yardFrontX * 0.28;
        const tackY = yardFrontY * 0.10 + (luffing ? Math.sin(t * 21 + mIdx) * 1.4 : belly * 0.62);

        // Ombre portée sur le pont
        ctx.fillStyle = 'rgba(18, 10, 4, 0.22)';
        ctx.beginPath();
        ctx.moveTo(yardFrontX - 1, yardFrontY + 2);
        ctx.quadraticCurveTo(tackX + belly * 0.45, tackY + 2.8, yardBackX - 1, yardBackY + 2.2);
        ctx.closePath();
        ctx.fill();

        // Toile triangulaire de voile latine
        const latGrad = ctx.createLinearGradient(yardBackX, yardBackY, yardFrontX, yardFrontY);
        if (isPirate) {
          latGrad.addColorStop(0, '#451214');
          latGrad.addColorStop(0.55, '#861d1f');
          latGrad.addColorStop(1, '#4c1416');
        } else if (isConvoy) {
          latGrad.addColorStop(0, '#cbe7d8');
          latGrad.addColorStop(0.55, '#fffdf5');
          latGrad.addColorStop(1, '#e3f5ec');
        } else {
          latGrad.addColorStop(0, '#d3bc8e');
          latGrad.addColorStop(0.55, '#fffaf0');
          latGrad.addColorStop(1, '#dfd0ae');
        }

        ctx.fillStyle = latGrad;
        ctx.strokeStyle = isPirate ? '#1f0a0a' : '#6e573b';
        ctx.lineWidth = 1.25;
        ctx.beginPath();
        ctx.moveTo(yardFrontX, yardFrontY);
        ctx.quadraticCurveTo(
          (yardFrontX + yardBackX) * 0.35 + belly * 0.36,
          (yardFrontY + yardBackY) * 0.5 + belly * 0.92,
          yardBackX,
          yardBackY
        );
        ctx.quadraticCurveTo(
          tackX + belly * 0.14,
          tackY - belly * 0.22,
          yardFrontX,
          yardFrontY
        );
        ctx.closePath();
        ctx.fill();
        ctx.stroke();

        // Coutures parallèles de la toile latine
        if (detailed) {
          ctx.strokeStyle = isPirate ? 'rgba(20, 6, 6, 0.32)' : 'rgba(110, 86, 54, 0.26)';
          ctx.lineWidth = 0.65;
          for (const f of [0.28, 0.52, 0.74]) {
            const p0x = yardFrontX + (yardBackX - yardFrontX) * f;
            const p0y = yardFrontY + (yardBackY - yardFrontY) * f;
            const p1x = p0x + belly * 0.18 * (1 - f * 0.3);
            const p1y = p0y + belly * 0.44 * Math.sin(f * Math.PI);
            ctx.beginPath();
            ctx.moveTo(p0x, p0y);
            ctx.lineTo(p1x, p1y);
            ctx.stroke();
          }
        }

        // Croix / emblème sur la grand-voile latine (ex. La Niña)
        if (m.isMain) {
          const ex = (yardFrontX + yardBackX) * 0.25 + belly * 0.16;
          const ey = (yardFrontY + yardBackY) * 0.32 + belly * 0.36;
          ctx.strokeStyle = emblemColor;
          ctx.lineWidth = 1.9;
          ctx.beginPath();
          ctx.moveTo(ex, ey - 4.0); ctx.lineTo(ex, ey + 4.0);
          ctx.moveTo(ex - 2.8, ey); ctx.lineTo(ex + 2.8, ey);
          ctx.stroke();
        }
      }

      // Antenne diagonale (longue vergue inclinée)
      ctx.strokeStyle = '#3b2210';
      ctx.lineWidth = 2.1;
      ctx.beginPath();
      ctx.moveTo(yardFrontX, yardFrontY);
      ctx.lineTo(yardBackX, yardBackY);
      ctx.stroke();

      if (!useSails) {
        // Toile latine ferlée le long de l'antenne
        ctx.strokeStyle = '#e8dcc0';
        ctx.lineWidth = 3.2;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(yardFrontX * 0.85, yardFrontY * 0.85);
        ctx.lineTo(yardBackX * 0.85, yardBackY * 0.85);
        ctx.stroke();
      }
    } else {
      // VOILES CARRÉES (basse voile + hunier + perroquet optionnel)
      ctx.rotate(useSails ? clampedYard : 0);

      if (useSails) {
        const luffScale = luffing ? 0.14 : (0.48 + 0.52 * effectiveSailFrac);
        const ripple = luffing ? Math.sin(t * 20 + mIdx * 2.1) * 2.0 : 0;
        const puff = m.billow * luffScale + breath;

        // Ombre portée de la voile sur le pont
        ctx.fillStyle = 'rgba(18, 10, 4, 0.25)';
        ctx.beginPath();
        ctx.moveTo(-1.5, -yardHalf * 0.92);
        ctx.quadraticCurveTo(puff * 0.68, 2, -1.5, yardHalf * 0.95);
        ctx.quadraticCurveTo(puff * 0.16, 2, -1.5, -yardHalf * 0.92);
        ctx.closePath();
        ctx.fill();

        // Vergue en bois sombre
        ctx.strokeStyle = '#3b2210';
        ctx.lineWidth = 2.2;
        ctx.beginPath();
        ctx.moveTo(0, -yardHalf - 1.2);
        ctx.lineTo(0, yardHalf + 1.2);
        ctx.stroke();

        // Basse voile (main course) en toile de lin ombrée (faseyante si vent debout)
        const sailGrad = ctx.createLinearGradient(0, -yardHalf * 0.4, Math.max(2, puff), yardHalf * 0.4);
        if (isPirate) {
          sailGrad.addColorStop(0, '#3a1315');
          sailGrad.addColorStop(0.55, '#7f1d1d');
          sailGrad.addColorStop(1, '#4c1416');
        } else if (isConvoy) {
          sailGrad.addColorStop(0, '#e3f5ec');
          sailGrad.addColorStop(0.55, '#fffdf5');
          sailGrad.addColorStop(1, '#cbe7d8');
        } else {
          sailGrad.addColorStop(0, '#dfd0ae');
          sailGrad.addColorStop(0.52, '#fffaf0');
          sailGrad.addColorStop(1, '#d3bc8e');
        }

        ctx.fillStyle = sailGrad;
        ctx.strokeStyle = isPirate ? '#1f0a0a' : '#6e573b';
        ctx.lineWidth = 1.3;
        ctx.beginPath();
        ctx.moveTo(0, -yardHalf);
        ctx.quadraticCurveTo(puff * 1.08 + ripple, 0, 0, yardHalf);
        ctx.quadraticCurveTo(puff * 0.34 - ripple * 0.5, 0, 0, -yardHalf);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();

        // Coutures des laizes de toile
        ctx.strokeStyle = isPirate ? 'rgba(20, 6, 6, 0.38)' : 'rgba(110, 86, 54, 0.28)';
        ctx.lineWidth = 0.7;
        for (const f of [-0.55, -0.22, 0.22, 0.55]) {
          const sy = yardHalf * f;
          const belly = (1 - f * f) * puff;
          ctx.beginPath();
          ctx.moveTo(belly * 0.34, sy);
          ctx.lineTo(belly * 0.96 + ripple * 0.5, sy);
          ctx.stroke();
        }

        // Hunier (topsail) superposé
        const topHalf = yardHalf * 0.68;
        const topPuff = puff * 0.72;
        ctx.fillStyle = 'rgba(20, 12, 6, 0.14)';
        ctx.beginPath();
        ctx.moveTo(0.8, -topHalf);
        ctx.quadraticCurveTo(topPuff * 0.98 + 1.5, 0, 0.8, topHalf);
        ctx.quadraticCurveTo(topPuff * 0.30, 0, 0.8, -topHalf);
        ctx.closePath();
        ctx.fill();

        const topGrad = ctx.createLinearGradient(0, 0, Math.max(2, topPuff), 0);
        if (isPirate) {
          topGrad.addColorStop(0, '#5a1b1d');
          topGrad.addColorStop(0.6, '#991b1b');
          topGrad.addColorStop(1, '#581619');
        } else {
          topGrad.addColorStop(0, '#eae0c8');
          topGrad.addColorStop(0.55, '#fffefb');
          topGrad.addColorStop(1, '#e1d1b0');
        }
        ctx.fillStyle = topGrad;
        ctx.strokeStyle = isPirate ? '#220a0a' : '#7a6345';
        ctx.lineWidth = 1.05;
        ctx.beginPath();
        ctx.moveTo(0.6, -topHalf);
        ctx.quadraticCurveTo(topPuff * 1.02 - ripple * 0.65, 0, 0.6, topHalf);
        ctx.quadraticCurveTo(topPuff * 0.36, 0, 0.6, -topHalf);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();

        // Perroquet (topgallant) pour galions et grands vaisseaux aux voiles hautes
        if (m.hasTopgallant && showTopgallant) {
          const galHalf = yardHalf * 0.44;
          const galPuff = topPuff * 0.64;
          ctx.fillStyle = isPirate ? '#7f1d1d' : '#fffdf7';
          ctx.strokeStyle = isPirate ? '#220a0a' : '#856e4d';
          ctx.lineWidth = 0.85;
          ctx.beginPath();
          ctx.moveTo(1.2, -galHalf);
          ctx.quadraticCurveTo(galPuff * 1.04 + ripple * 0.5, 0, 1.2, galHalf);
          ctx.quadraticCurveTo(galPuff * 0.38, 0, 1.2, -galHalf);
          ctx.closePath();
          ctx.fill();
          ctx.stroke();
        }

        // Bandes de ris (reef-points) sur le hunier
        if (detailed) {
          ctx.fillStyle = isPirate ? 'rgba(25, 10, 10, 0.55)' : 'rgba(102, 78, 48, 0.45)';
          for (const f of [-0.45, -0.15, 0.15, 0.45]) {
            ctx.beginPath();
            ctx.arc(topPuff * (0.58 - Math.abs(f) * 0.25), topHalf * f, 0.55, 0, Math.PI * 2);
            ctx.fill();
          }
        }

        // Emblème historique sur la grand-voile
        if (m.isMain) {
          const ex = Math.max(2.2, topPuff * 0.66);
          if (isPirate) {
            ctx.fillStyle = '#f8fafc';
            ctx.beginPath(); ctx.arc(ex, 0, 2.7, 0, Math.PI * 2); ctx.fill();
            ctx.strokeStyle = '#f8fafc';
            ctx.lineWidth = 1.2;
            ctx.beginPath();
            ctx.moveTo(ex - 3.2, -3.2); ctx.lineTo(ex + 3.2, 3.2);
            ctx.moveTo(ex - 3.2, 3.2); ctx.lineTo(ex + 3.2, -3.2);
            ctx.stroke();
          } else {
            ctx.strokeStyle = emblemColor;
            ctx.lineWidth = 2.0;
            ctx.beginPath();
            ctx.moveTo(ex, -5.0); ctx.lineTo(ex, 5.0);
            ctx.moveTo(ex - 3.1, 0); ctx.lineTo(ex + 3.1, 0);
            ctx.stroke();
          }
        }
      } else {
        // VOILES FERLÉES (à quai ou à l'ancre) : vergue + rouleau de toile ficelé !
        ctx.strokeStyle = '#3b2210';
        ctx.lineWidth = 2.4;
        ctx.beginPath();
        ctx.moveTo(0, -yardHalf);
        ctx.lineTo(0, yardHalf);
        ctx.stroke();

        ctx.strokeStyle = '#e8dcc0';
        ctx.lineWidth = 3.8;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(1.0, -yardHalf * 0.84);
        ctx.lineTo(1.0, yardHalf * 0.84);
        ctx.stroke();

        // Liens sombres (garcettes) autour de la voile ferlée
        ctx.strokeStyle = '#573b22';
        ctx.lineWidth = 0.9;
        for (const f of [-0.62, -0.25, 0.25, 0.62]) {
          const ly = yardHalf * f;
          ctx.beginPath();
          ctx.moveTo(-1.2, ly);
          ctx.lineTo(3.0, ly);
          ctx.stroke();
        }
      }
    }
    ctx.restore();

    // Hune circulaire en bois (crow's nest) + sommet du mât
    ctx.fillStyle = '#4a2b14';
    ctx.strokeStyle = '#241308';
    ctx.lineWidth = 1.0;
    ctx.beginPath();
    ctx.arc(m.x, 0, m.isMain ? 3.2 : 2.4, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#8b5e34';
    ctx.beginPath();
    ctx.arc(m.x, 0, m.isMain ? 1.5 : 1.1, 0, Math.PI * 2);
    ctx.fill();
  }

  // Filins longitudinaux reliant les mâts intacts entre eux et au beaupré
  if (mastConfigs.length >= 2) {
    ctx.strokeStyle = 'rgba(224, 208, 178, 0.48)';
    ctx.lineWidth = 0.85;
    ctx.beginPath();
    ctx.moveTo(mastConfigs[0].x, 0);
    for (let i = 1; i < mastConfigs.length; i++) ctx.lineTo(mastConfigs[i].x, 0);
    ctx.lineTo(L + (detailed ? 17.5 : 13), 0);
    ctx.stroke();
  }
}

export function drawCaravelSprite(ctx, x, y, angle, sailState, shipClassIndex = 0, scale = 1.0, nationId = 'france', t = 0, cannons = null) {
  const sc = SHIP_CLASSES[shipClassIndex] || SHIP_CLASSES[0];
  const isWarship = sc.role === 'warship';
  const isStarter = sc.role === 'starter';
  const sz = (sc.hullScale || 1.0) * scale;

  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);
  ctx.scale(sz, sz);

  const useSails = sailState > 0;
  const asset = useSails ? ASSETS.caravelle_avec_voiles : ASSETS.caravelle_sans_voiles;
  if (asset.loaded && asset.img) {
    ctx.rotate(asset.rotationOffset || 0);
    const size = 62;
    ctx.drawImage(asset.img, -size / 2, -size / 2, size, size);
    ctx.restore();
    if (nationId) {
      ctx.save();
      ctx.translate(x, y);
      ctx.scale(scale, scale);
      ctx.strokeStyle = '#2d1e12';
      ctx.lineWidth = 1.6;
      ctx.beginPath(); ctx.moveTo(0, -6); ctx.lineTo(0, -24); ctx.stroke();
      drawNationFlag(ctx, 1, -24, 18, 12, nationId, t * 5.2);
      ctx.restore();
    }
    return;
  }

  const bp = sc.blueprint || (isStarter ? 'caravel_lateen' : isWarship ? 'royal_galleon' : 'carrack');
  const hullLen = bp === 'first_rate_100' ? 40 : bp === 'ship_of_line_74' ? 37 : bp === 'frigate_18' ? 36 : bp === 'east_indiaman' ? 34 : isStarter ? 24 : isWarship ? 32 : 29;
  const hullWid = bp === 'first_rate_100' ? 14.8 : bp === 'ship_of_line_74' ? 13.8 : bp === 'east_indiaman' ? 13.2 : bp === 'frigate_18' ? 11.4 : isStarter ? 10.2 : isWarship ? 12.2 : 13.0;
  const masts = bp === 'grand_carrack' || bp === 'royal_flagship' ? 4 : bp === 'caravel_lateen' ? 3 : shipClassIndex === 1 || shipClassIndex === 4 ? 2 : 3;
  const activeCannons = cannons != null ? cannons : sc.maxCannons || 1;
  const cannonPairs = activeCannons <= 0 ? 0 : Math.min(7, Math.max(1, Math.ceil(activeCannons / (activeCannons > 48 ? 12 : 4))));

  drawDetailedSailingShip(ctx, {
    hullLen,
    hullWid,
    masts,
    sailState,
    cannonPairs,
    variant: sc.role || 'merchant',
    nationId,
    t,
    detailed: scale >= 1.0,
    blueprint: bp,
  });
  ctx.restore();

  // Pavillon national flottant bien proportionné à la poupe du navire
  if (nationId) {
    const sternX = x - Math.cos(angle) * (hullLen * 0.72 * sz);
    const sternY = y - Math.sin(angle) * (hullLen * 0.72 * sz);
    ctx.save();
    ctx.translate(sternX, sternY);
    ctx.scale(scale, scale);
    ctx.strokeStyle = '#2d1e12';
    ctx.lineWidth = 1.6;
    ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(0, -19); ctx.stroke();
    drawNationFlag(ctx, 1, -19, 18, 11.5, nationId, t * 5.2);
    ctx.restore();
  }
}

function drawAIShip(ctx, ai, t, invZ = 1, _state = null) {
  ctx.save();
  const isPirate = ai.type === 'pirate';
  const isWarship = ai.type === 'warship';
  const isAtWar = false;

  if ((isPirate || isAtWar) && ai.chasing) {
    ctx.strokeStyle = 'rgba(239, 68, 68, 0.85)';
    ctx.lineWidth = 2.0 * invZ;
    ctx.beginPath();
    ctx.arc(ai.x, ai.y, 13 + Math.sin(t * 9) * 1.5, 0, Math.PI * 2);
    ctx.stroke();
  }

  ctx.translate(ai.x, ai.y);
  ctx.rotate(ai.angle || 0);
  const s = isWarship ? 0.34 : isPirate ? 0.32 : 0.28;
  ctx.scale(s, s);

  drawDetailedSailingShip(ctx, {
    hullLen: isWarship ? 30 : isPirate ? 28 : 25,
    hullWid: isWarship ? 12 : 11,
    masts: isWarship ? 3 : 2,
    sailState: 2,
    cannonPairs: isWarship ? 4 : isPirate ? 3 : 1,
    variant: isPirate ? 'pirate' : isWarship ? 'warship' : 'merchant',
    nationId: ai.ownerId || 'independent',
    t,
    blueprint: isWarship ? 'royal_galleon' : isPirate ? 'galleon' : 'fluyt',
  });
  ctx.restore();

  // Drapeau national pour les patrouilles nationales (et marchands en guerre)
  if ((isWarship || isAtWar) && ai.ownerId) {
    ctx.save();
    ctx.translate(ai.x, ai.y);
    ctx.scale(invZ, invZ);
    ctx.strokeStyle = '#2d1e12';
    ctx.lineWidth = 1.4;
    ctx.beginPath(); ctx.moveTo(-6, -4); ctx.lineTo(-6, -20); ctx.stroke();
    drawNationFlag(ctx, -5, -20, 16, 10, ai.ownerId, t * 5 + ai.x);

    const hpRatio = Math.max(0, (ai.hp ?? 100) / (ai.maxHp ?? 100));
    if (isAtWar && (hpRatio < 1 || ai.chasing)) {
      ctx.fillStyle = 'rgba(15, 23, 42, 0.85)';
      ctx.fillRect(-20, -30, 40, 5);
      ctx.fillStyle = hpRatio > 0.4 ? '#ef4444' : '#f97316';
      ctx.fillRect(-19, -29, 38 * hpRatio, 3);
    }
    ctx.font = 'bold 10px sans-serif';
    ctx.textAlign = 'center';
    const aiLabel = `${isAtWar ? '⚔️ ' : ''}${ai.name || 'Navire'}`;
    ctx.strokeStyle = 'rgba(8, 14, 22, 0.85)';
    ctx.lineWidth = 2.8;
    ctx.strokeText(aiLabel, 0, isAtWar ? -34 : -25);
    ctx.fillStyle = isAtWar ? '#fecaca' : 'rgba(248, 250, 252, 0.94)';
    ctx.fillText(aiLabel, 0, isAtWar ? -34 : -25);
    ctx.restore();
  } else if (isPirate) {
    ctx.save();
    ctx.translate(ai.x, ai.y);
    ctx.scale(invZ, invZ);
    // Pavillon noir pirate (Jolly Roger)
    ctx.strokeStyle = '#1c1917';
    ctx.lineWidth = 1.4;
    ctx.beginPath(); ctx.moveTo(-6, -4); ctx.lineTo(-6, -19); ctx.stroke();
    ctx.fillStyle = '#111827';
    ctx.fillRect(-5, -19, 15, 9.5);
    ctx.fillStyle = '#f8fafc';
    ctx.beginPath(); ctx.arc(2.5, -14.2, 2.2, 0, Math.PI * 2); ctx.fill();

    const hpRatio = Math.max(0, (ai.hp ?? 100) / (ai.maxHp ?? 100));
    if (hpRatio < 1 || ai.chasing) {
      ctx.fillStyle = 'rgba(15, 23, 42, 0.82)';
      ctx.fillRect(-20, -29, 40, 5);
      ctx.fillStyle = hpRatio > 0.4 ? '#ef4444' : '#f97316';
      ctx.fillRect(-19, -28, 38 * hpRatio, 3);
    }
    ctx.font = 'bold 10.5px sans-serif';
    ctx.fillStyle = ai.chasing ? '#fecaca' : 'rgba(254, 202, 202, 0.85)';
    ctx.textAlign = 'center';
    ctx.fillText(`☠️ ${ai.name}`, 0, -34);
    ctx.restore();
  }
}

// ============================================================================
// BOUSSOLE, MINIMAP & PLANISPHÈRE INTERACTIF (TERRA INCOGNITA, TEMPÊTES, CONVOIS)
// ============================================================================

export function renderCompass(canvas, seaScene) {
  const ctx = canvas.getContext('2d');
  const w = canvas.width, h = canvas.height, cx = w / 2, cy = h / 2, r = Math.min(w, h) / 2 - 4;
  ctx.clearRect(0, 0, w, h);
  ctx.fillStyle = '#f2e4c4';
  ctx.strokeStyle = '#c9a14a';
  ctx.lineWidth = 2.5;
  ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.fill(); ctx.stroke();

  ctx.fillStyle = '#3a2515';
  ctx.font = 'bold 10px Georgia, serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('N', cx, cy - r + 10);
  ctx.fillText('S', cx, cy + r - 10);
  ctx.fillText('O', cx - r + 10, cy);
  ctx.fillText('E', cx + r - 10, cy);

  ctx.save(); ctx.translate(cx, cy); ctx.rotate(seaScene.windAngle);
  ctx.strokeStyle = '#1b6d96'; ctx.fillStyle = '#1b6d96'; ctx.lineWidth = 2.4;
  ctx.beginPath(); ctx.moveTo(-r * 0.52, 0); ctx.lineTo(r * 0.48, 0); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(r * 0.56, 0); ctx.lineTo(r * 0.34, -5); ctx.lineTo(r * 0.34, 5); ctx.closePath(); ctx.fill();
  ctx.restore();

  ctx.save(); ctx.translate(cx, cy); ctx.rotate(seaScene.angle);
  ctx.fillStyle = '#a3261d';
  ctx.beginPath(); ctx.moveTo(r * 0.4, 0); ctx.lineTo(-4, -3.5); ctx.lineTo(-4, 3.5); ctx.closePath(); ctx.fill();
  ctx.restore();

  ctx.fillStyle = '#3b2412'; ctx.beginPath(); ctx.arc(cx, cy, 3, 0, Math.PI * 2); ctx.fill();
}

function drawFogOfWarOverlay(ctx, state, toCx, toCy, w, h, showText = false) {
  ctx.save();
  for (const [id, reg] of Object.entries(WORLD_REGIONS)) {
    if (isRegionUnlocked(state, id)) continue;
    for (const b of reg.fogBoxes) {
      const [x0, y0] = geoToWorld(b.minLon, b.maxLat);
      const [x1, y1] = geoToWorld(b.maxLon, b.minLat);
      const rx = toCx(x0), ry = toCy(y0), rw = toCx(x1) - rx, rh = toCy(y1) - ry;
      if (rx + rw < 0 || rx > w || ry + rh < 0 || ry > h) continue;

      ctx.fillStyle = 'rgba(18, 25, 34, 0.78)';
      ctx.fillRect(rx, ry, rw, rh);

      if (showText && b.label && rw > 82 && rh > 38) {
        ctx.strokeStyle = 'rgba(212, 179, 108, 0.25)';
        ctx.setLineDash([4, 4]);
        ctx.strokeRect(rx + 2, ry + 2, rw - 4, rh - 4);
        ctx.setLineDash([]);
        ctx.fillStyle = 'rgba(232, 224, 206, 0.80)';
        ctx.font = 'italic bold 10px Georgia, serif';
        ctx.textAlign = 'center';
        ctx.fillText('TERRA INCOGNITA', rx + rw / 2, ry + rh / 2 - 4);
        ctx.font = '9px sans-serif';
        ctx.fillStyle = 'rgba(205, 212, 220, 0.68)';
        ctx.fillText('(Mission d’Exploration)', rx + rw / 2, ry + rh / 2 + 9);
      }
    }
  }
  ctx.restore();
}

export function renderMinimap(canvas, seaScene, state) {
  const ctx = canvas.getContext('2d');
  const w = canvas.width, h = canvas.height;
  const sx = w / SEA_WORLD.width, sy = h / SEA_WORLD.height;
  const toCx = (wx) => wx * sx;
  const toCy = (wy) => wy * sy;

  const satCanvas = getSatelliteWorldCanvas();
  if (satCanvas) {
    ctx.drawImage(satCanvas, 0, 0, w, h);
  } else {
    ctx.fillStyle = '#0c2638';
    ctx.fillRect(0, 0, w, h);
  }

  ctx.save();
  ctx.scale(sx, sy);
  const tilesActive = drawMapTiles(
    ctx,
    seaScene.mapStyle || 'satellite',
    { minX: 0, maxX: SEA_WORLD.width, minY: 0, maxY: SEA_WORLD.height },
    sx,
    2
  );
  ctx.restore();

  if (!tilesActive) {
    for (const land of LANDMASSES) {
      if (!satCanvas) {
        ctx.fillStyle = '#8b9261';
        ctx.beginPath();
        land.points.forEach(([lx, ly], i) => { if (i === 0) ctx.moveTo(lx * sx, ly * sy); else ctx.lineTo(lx * sx, ly * sy); });
        ctx.closePath();
        ctx.fill();
      }
      ctx.strokeStyle = 'rgba(220, 200, 152, 0.35)';
      ctx.lineWidth = 0.45;
      ctx.beginPath();
      land.points.forEach(([lx, ly], i) => { if (i === 0) ctx.moveTo(lx * sx, ly * sy); else ctx.lineTo(lx * sx, ly * sy); });
      ctx.closePath();
      ctx.stroke();
    }
  }

  drawFogOfWarOverlay(ctx, state, toCx, toCy, w, h, false);

  // Lignes commerciales sur minimap
  for (const r of state.tradeRoutes || []) {
    if (!r.active) continue;
    const pA = PORTS_BY_ID[r.portAId], pB = PORTS_BY_ID[r.portBId];
    if (!pA || !pB) continue;
    ctx.strokeStyle = 'rgba(52, 211, 153, 0.85)';
    ctx.lineWidth = 1.2;
    ctx.beginPath(); ctx.moveTo(pA.x * sx, pA.y * sy); ctx.lineTo(pB.x * sx, pB.y * sy); ctx.stroke();
  }

  // Tempêtes visibles
  for (const st of seaScene.storms) {
    if (!isRegionUnlocked(state, st.regionId)) continue;
    ctx.fillStyle = 'rgba(147, 197, 253, 0.45)';
    ctx.beginPath(); ctx.arc(st.x * sx, st.y * sy, 4, 0, Math.PI * 2); ctx.fill();
  }

  // Ports débloqués
  for (const port of PORTS) {
    if (!isRegionUnlocked(state, port.regionId)) continue;
    const owner = getPortOwner(state, port.id);
    ctx.fillStyle = port.id === state.targetPortId ? '#fde047' : owner === 'unclaimed' ? '#cbd5e1' : getPortOwnerMeta(owner).color;
    ctx.beginPath();
    ctx.arc(port.x * sx, port.y * sy, port.id === state.targetPortId ? 2.8 : 1.9, 0, Math.PI * 2);
    ctx.fill();
  }

  // Balises d'exploration
  for (const exp of EXPLORATION_EXPEDITIONS) {
    if (!state.activeExpeditions?.[exp.id] || state.unlockedRegions?.[exp.unlockRegion]) continue;
    const [bx, by] = geoToWorld(exp.beacon.lon, exp.beacon.lat);
    ctx.fillStyle = '#facc15';
    ctx.beginPath(); ctx.arc(bx * sx, by * sy, 3.2, 0, Math.PI * 2); ctx.fill();
  }

  // Pirates visibles
  ctx.fillStyle = '#ef4444';
  for (const ai of seaScene.aiShips) {
    if (ai.type === 'pirate' && ai.respawnTimer <= 0 && ai.x != null && isRegionUnlocked(state, ai.regionId)) {
      ctx.beginPath(); ctx.arc(ai.x * sx, ai.y * sy, 1.6, 0, Math.PI * 2); ctx.fill();
    }
  }

  // Autres capitaines connectés
  ctx.fillStyle = '#38bdf8';
  ctx.strokeStyle = '#0c4a6e';
  ctx.lineWidth = 1;
  for (const rp of seaScene.remotePlayers || []) {
    if (rp.scene !== 'sea' || rp.x == null) continue;
    ctx.beginPath();
    ctx.arc(rp.x * sx, rp.y * sy, 2.8, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  }

  // Batailles / sièges actifs
  for (const bt of seaScene.activeBattles || []) {
    if (!bt || bt.x == null || bt.y == null) continue;
    ctx.strokeStyle = bt.type === 'siege' ? '#fb923c' : '#ef4444';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.arc(bt.x * sx, bt.y * sy, 4.2, 0, Math.PI * 2);
    ctx.stroke();
  }

  // Joueur
  let px = seaScene.shipX, py = seaScene.shipY;
  if (state.scene === 'port') { const p = PORTS_BY_ID[state.currentPortId]; if (p) { px = p.x; py = p.y; } }
  ctx.fillStyle = '#fde047';
  ctx.strokeStyle = '#7c2d12';
  ctx.lineWidth = 1.3;
  ctx.beginPath(); ctx.arc(px * sx, py * sy, 3.2, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
}

export function getChartViewport(regionKey = 'world') {
  const reg = CHART_REGIONS[regionKey] || CHART_REGIONS.world;
  const [x0, y0] = geoToWorld(reg.minLon, reg.maxLat);
  const [x1, y1] = geoToWorld(reg.maxLon, reg.minLat);
  return { x0, y0, vw: Math.max(100, x1 - x0), vh: Math.max(100, y1 - y0), reg };
}

export function renderInteractiveChart(canvas, seaScene, state, regionKey = 'world') {
  const ctx = canvas.getContext('2d');
  const w = canvas.width, h = canvas.height;
  const { x0, y0, vw, vh } = getChartViewport(regionKey);
  const scaleX = w / vw;
  const scaleY = h / vh;
  const toCx = (wx) => (wx - x0) * scaleX;
  const toCy = (wy) => (wy - y0) * scaleY;

  const satCanvas = getSatelliteWorldCanvas();
  if (satCanvas) {
    const ssx = satCanvas.width / SEA_WORLD.width;
    const ssy = satCanvas.height / SEA_WORLD.height;
    ctx.drawImage(satCanvas, x0 * ssx, y0 * ssy, vw * ssx, vh * ssy, 0, 0, w, h);
  } else {
    const bg = ctx.createLinearGradient(0, 0, 0, h);
    bg.addColorStop(0, '#103950');
    bg.addColorStop(0.5, '#164d6b');
    bg.addColorStop(1, '#0d3147');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, w, h);
  }

  ctx.save();
  ctx.beginPath();
  ctx.rect(0, 0, w, h);
  ctx.clip();
  ctx.scale(scaleX, scaleY);
  ctx.translate(-x0, -y0);
  const tilesActive = drawMapTiles(
    ctx,
    seaScene.mapStyle || 'satellite',
    { minX: x0, maxX: x0 + vw, minY: y0, maxY: y0 + vh },
    scaleX,
    5
  );
  ctx.restore();

  ctx.font = '9.5px Georgia, serif';
  ctx.fillStyle = 'rgba(242, 224, 180, 0.72)';
  for (let lat = -45; lat <= 60; lat += 15) {
    const [, wy] = geoToWorld(0, lat);
    const cy = toCy(wy);
    if (cy < 0 || cy > h) continue;
    ctx.strokeStyle = lat === 0 ? 'rgba(244, 202, 102, 0.36)' : 'rgba(235, 214, 165, 0.12)';
    ctx.beginPath(); ctx.moveTo(0, cy); ctx.lineTo(w, cy); ctx.stroke();
    ctx.fillText(lat === 0 ? '0° Éq.' : lat > 0 ? `${lat}°N` : `${Math.abs(lat)}°S`, 4, cy - 3);
  }
  for (let lon = -160; lon <= 160; lon += 20) {
    const [wx] = geoToWorld(lon, 0);
    const cx = toCx(wx);
    if (cx < 0 || cx > w) continue;
    ctx.strokeStyle = 'rgba(235, 214, 165, 0.10)';
    ctx.beginPath(); ctx.moveTo(cx, 0); ctx.lineTo(cx, h); ctx.stroke();
    if (regionKey !== 'world' || lon % 40 === 0) {
      ctx.fillText(lon === 0 ? '0°' : lon < 0 ? `${Math.abs(lon)}°O` : `${lon}°E`, cx + 3, 11);
    }
  }

  if (!tilesActive) {
    for (const land of LANDMASSES) {
      if (!satCanvas) {
        ctx.fillStyle = '#a1a070';
        ctx.beginPath();
        land.points.forEach(([lx, ly], i) => { if (i === 0) ctx.moveTo(toCx(lx), toCy(ly)); else ctx.lineTo(toCx(lx), toCy(ly)); });
        ctx.closePath();
        ctx.fill();
      }
      ctx.strokeStyle = 'rgba(236, 218, 174, 0.45)';
      ctx.lineWidth = 0.7;
      ctx.beginPath();
      land.points.forEach(([lx, ly], i) => { if (i === 0) ctx.moveTo(toCx(lx), toCy(ly)); else ctx.lineTo(toCx(lx), toCy(ly)); });
      ctx.closePath();
      ctx.stroke();
    }
  }

  drawFogOfWarOverlay(ctx, state, toCx, toCy, w, h, true);

  // Lignes commerciales du joueur en vert émeraude
  for (const r of state.tradeRoutes || []) {
    if (!r.active) continue;
    const pA = PORTS_BY_ID[r.portAId], pB = PORTS_BY_ID[r.portBId];
    if (!pA || !pB) continue;
    ctx.strokeStyle = '#34d399';
    ctx.lineWidth = 2;
    ctx.setLineDash([5, 4]);
    ctx.beginPath(); ctx.moveTo(toCx(pA.x), toCy(pA.y)); ctx.lineTo(toCx(pB.x), toCy(pB.y)); ctx.stroke();
    ctx.setLineDash([]);
    const cx = toCx(pA.x + (pB.x - pA.x) * r.progress);
    const cy = toCy(pA.y + (pB.y - pA.y) * r.progress);
    ctx.fillStyle = '#10b981';
    ctx.beginPath(); ctx.arc(cx, cy, 4, 0, Math.PI * 2); ctx.fill();
  }

  // Tempêtes visibles sur le Planisphère
  for (const st of seaScene.storms) {
    if (!isRegionUnlocked(state, st.regionId)) continue;
    const cx = toCx(st.x), cy = toCy(st.y);
    if (cx < -10 || cx > w + 10 || cy < -10 || cy > h + 10) continue;
    ctx.fillStyle = 'rgba(147, 197, 253, 0.32)';
    ctx.strokeStyle = 'rgba(191, 219, 254, 0.72)';
    ctx.lineWidth = 1.2;
    ctx.beginPath(); ctx.arc(cx, cy, regionKey === 'world' ? 7 : 12, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
  }

  let curLon = seaScene.lon, curLat = seaScene.lat, px = seaScene.shipX, py = seaScene.shipY;
  if (state.scene === 'port') { const p = PORTS_BY_ID[state.currentPortId]; if (p) { curLon = p.lon; curLat = p.lat; px = p.x; py = p.y; } }

  if (state.activeBeacon) {
    const [bx, by] = geoToWorld(state.activeBeacon.lon, state.activeBeacon.lat);
    ctx.strokeStyle = '#facc15';
    ctx.lineWidth = 2.2;
    ctx.setLineDash([6, 4]);
    ctx.beginPath(); ctx.moveTo(toCx(px), toCy(py)); ctx.lineTo(toCx(bx), toCy(by)); ctx.stroke();
    ctx.setLineDash([]);
  } else if (state.targetPortId && PORTS_BY_ID[state.targetPortId]) {
    const tp = PORTS_BY_ID[state.targetPortId];
    if (isRegionUnlocked(state, tp.regionId)) {
      ctx.strokeStyle = '#f6d16b';
      ctx.lineWidth = 2;
      ctx.setLineDash([6, 4]);
      ctx.beginPath(); ctx.moveTo(toCx(px), toCy(py)); ctx.lineTo(toCx(tp.x), toCy(tp.y)); ctx.stroke();
      ctx.setLineDash([]);
    }
  }

  // Pirates visibles
  for (const ai of seaScene.aiShips) {
    if (ai.type !== 'pirate' || ai.respawnTimer > 0 || ai.x == null || !isRegionUnlocked(state, ai.regionId)) continue;
    const cx = toCx(ai.x), cy = toCy(ai.y);
    if (cx < 0 || cx > w || cy < 0 || cy > h) continue;
    ctx.fillStyle = '#ef4444';
    ctx.beginPath(); ctx.arc(cx, cy, 3.2, 0, Math.PI * 2); ctx.fill();
  }

  // Balises d'Expéditions actives
  for (const exp of EXPLORATION_EXPEDITIONS) {
    if (!state.activeExpeditions?.[exp.id] || state.unlockedRegions?.[exp.unlockRegion]) continue;
    const [bx, by] = geoToWorld(exp.beacon.lon, exp.beacon.lat);
    const cx = toCx(bx), cy = toCy(by);
    ctx.fillStyle = '#facc15';
    ctx.strokeStyle = '#451a03';
    ctx.lineWidth = 2;
    ctx.beginPath(); ctx.arc(cx, cy, 7, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#451a03';
    ctx.font = 'bold 10px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('?', cx, cy);
  }

  // Ports débloqués avec couleur d'appartenance (gris clair si non revendiqué !)
  const isWorld = regionKey === 'world';
  ctx.font = isWorld ? 'bold 9.5px Georgia, serif' : 'bold 10.5px Georgia, serif';
  for (const port of PORTS) {
    if (!isRegionUnlocked(state, port.regionId)) continue;
    const cx = toCx(port.x), cy = toCy(port.y);
    if (cx < -10 || cx > w + 10 || cy < -10 || cy > h + 10) continue;

    const isTarget = state.targetPortId === port.id;
    const owner = getPortOwner(state, port.id);
    const ownerMeta = getPortOwnerMeta(owner);
    const distNM = Math.round(haversineNM(curLon, curLat, port.lon, port.lat));

    ctx.fillStyle = isTarget ? '#fde047' : owner === 'unclaimed' ? '#e2e8f0' : ownerMeta.color;
    ctx.strokeStyle = '#2b1d12';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.arc(cx, cy, isTarget ? 5.6 : isWorld ? 4.0 : 5.0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    if (!isWorld) {
      drawNationFlag(ctx, cx - 6, cy - 15, 13, 8.5, owner, 0);
    }

    const shortName = port.name.split(' (')[0];
    const tag = owner === 'unclaimed' ? `🏳️ ${shortName}` : shortName;
    const label = isWorld ? tag : `${tag} (${distNM} NM)`;
    const align = cx > w * 0.72 ? 'right' : 'left';
    const dx = align === 'right' ? -7 : 7;
    const dy = port.id === 'bordeaux' ? 9 : port.id === 'plymouth' ? -7 : port.id === 'seville' ? 9 : -2;
    ctx.textAlign = align;
    const tw = ctx.measureText(label).width;
    const lx = cx + dx, ly = cy + dy;
    ctx.fillStyle = 'rgba(18, 13, 8, 0.84)';
    ctx.fillRect(align === 'right' ? lx - tw - 3 : lx - 2, ly - 7, tw + 5, 13);
    ctx.fillStyle = isTarget ? '#fde047' : owner === 'unclaimed' ? '#e2e8f0' : '#faf0d7';
    ctx.fillText(label, align === 'right' ? lx - 1 : lx + 1, ly + 2);
  }

  // Autres capitaines connectés sur le Planisphère
  for (const rp of seaScene.remotePlayers || []) {
    if (rp.scene !== 'sea' || rp.x == null) continue;
    const rcx = toCx(rp.x), rcy = toCy(rp.y);
    if (rcx < -10 || rcx > w + 10 || rcy < -10 || rcy > h + 10) continue;
    ctx.fillStyle = '#38bdf8';
    ctx.strokeStyle = '#0c4a6e';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.arc(rcx, rcy, 4.6, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    const rLabel = `⚓ ${rp.name || 'Capitaine'}`;
    ctx.font = 'bold 9.5px sans-serif';
    ctx.textAlign = 'left';
    const rtw = ctx.measureText(rLabel).width;
    ctx.fillStyle = 'rgba(12, 42, 66, 0.88)';
    ctx.fillRect(rcx + 6, rcy - 7, rtw + 6, 13);
    ctx.fillStyle = '#e0f2fe';
    ctx.fillText(rLabel, rcx + 9, rcy + 2);
  }

  // Batailles / sièges actifs sur le Planisphère
  for (const bt of seaScene.activeBattles || []) {
    if (!bt || bt.x == null || bt.y == null) continue;
    const bcx = toCx(bt.x), bcy = toCy(bt.y);
    if (bcx < -12 || bcx > w + 12 || bcy < -12 || bcy > h + 12) continue;
    ctx.fillStyle = bt.type === 'siege' ? '#ea580c' : '#dc2626';
    ctx.strokeStyle = '#fde047';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.arc(bcx, bcy, 5.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    const bLabel = `⚔️ ${bt.label || 'Bataille'} (${bt.count || 1})`;
    ctx.font = 'bold 9.5px sans-serif';
    ctx.textAlign = 'left';
    const btw = ctx.measureText(bLabel).width;
    ctx.fillStyle = 'rgba(127, 29, 29, 0.9)';
    ctx.fillRect(bcx + 7, bcy - 7, btw + 6, 13);
    ctx.fillStyle = '#fef3c7';
    ctx.fillText(bLabel, bcx + 10, bcy + 2);
  }

  // Navire joueur
  ctx.fillStyle = '#ef4444';
  ctx.strokeStyle = '#fff';
  ctx.lineWidth = 1.8;
  ctx.beginPath(); ctx.arc(toCx(px), toCy(py), 5.2, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
}
