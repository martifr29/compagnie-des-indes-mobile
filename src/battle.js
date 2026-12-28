// ============================================================================
// ARÈNE DE COMBAT NAVAL 2D — HAUTE MER / CÔTES, MANŒUVRES & BALISTIQUE RÉALISTES
// ============================================================================

import { SHIP_CLASSES, drawNationFlag } from './config.js';
import { computeWindEfficiency, drawDetailedSailingShip } from './ship.js';

export const BATTLE_ARENA = { w: 5600, h: 3800 };
export const BATTLE_SHIP_SCALE = 2.35;
export const BATTLE_BOARDING_RANGE = 135;

const BATTLE_KNOT_UNITS = 3.6;
const BATTLE_BROADSIDE_ARC = 0.42;
const BATTLE_SAIL_LABELS = ['Voiles ferlées', 'Voiles de combat', 'Demi-voiles', 'Pleines voiles'];
const BATTLE_SAIL_FRACS = [0, 0.38, 0.68, 1.0];
const BATTLE_MAX_PARTICLES = 210;
const BATTLE_MAX_DEBRIS = 48;
const BATTLE_MAX_WAKES = 120;
const BATTLE_FLEE_DIST = 2200;
const BATTLE_SAFE_CENTER_RADIUS = 1150;

export const BATTLE_AMMO = {
  boulet: {
    id: 'boulet',
    key: '1',
    name: 'Boulets ronds',
    short: 'Boulets',
    hull: 6.4,
    sail: 1.5,
    crew: 0.32,
    range: 740,
    speed: 450,
    color: '#1c1917',
    glow: '#fde047',
  },
  chaine: {
    id: 'chaine',
    key: '2',
    name: 'Boulets chaînés',
    short: 'Chaînés',
    hull: 1.7,
    sail: 9.2,
    crew: 0.25,
    range: 540,
    speed: 380,
    color: '#334155',
    glow: '#93c5fd',
  },
  mitraille: {
    id: 'mitraille',
    key: '3',
    name: 'Mitraille',
    short: 'Mitraille',
    hull: 0.95,
    sail: 1.2,
    crew: 1.85,
    range: 360,
    speed: 420,
    color: '#7c2d12',
    glow: '#fb923c',
  },
};

const BATTLE_BIOME_PALETTES = {
  temperate: {
    shelfOuter: 'rgba(22, 134, 152, 0.20)',
    shelfInner: 'rgba(42, 178, 186, 0.28)',
    shore: '#b9ac8e',
    cliffLight: '#7c7669',
    cliffDark: '#413e36',
    landFill: '#546b45',
    landRim: '#324229',
    treeDark: '#264c29',
    treeLight: '#3f733e',
  },
  mediterranean: {
    shelfOuter: 'rgba(24, 168, 198, 0.20)',
    shelfInner: 'rgba(54, 210, 224, 0.28)',
    shore: '#d9c496',
    cliffLight: '#c4b08e',
    cliffDark: '#7a6c56',
    landFill: '#7f8953',
    landRim: '#4d5431',
    treeDark: '#36542d',
    treeLight: '#5a7e44',
  },
  desert: {
    shelfOuter: 'rgba(28, 166, 188, 0.18)',
    shelfInner: 'rgba(64, 202, 210, 0.25)',
    shore: '#e3cc99',
    cliffLight: '#cfa870',
    cliffDark: '#87633b',
    landFill: '#c9a66b',
    landRim: '#8a6d42',
    treeDark: '#3e5e2e',
    treeLight: '#5e8442',
  },
  tropical: {
    shelfOuter: 'rgba(24, 190, 206, 0.22)',
    shelfInner: 'rgba(66, 228, 222, 0.30)',
    shore: '#e8d8ad',
    cliffLight: '#8a8068',
    cliffDark: '#4f483a',
    landFill: '#3b723f',
    landRim: '#214524',
    treeDark: '#1b5028',
    treeLight: '#3a8641',
  },
};

function battleNormAngle(a) {
  let out = a;
  while (out > Math.PI) out -= Math.PI * 2;
  while (out < -Math.PI) out += Math.PI * 2;
  return out;
}

function battleClamp(v, min, max) {
  return Math.max(min, Math.min(max, v));
}

function battlePointInPoly(x, y, poly) {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const xi = poly[i].x;
    const yi = poly[i].y;
    const xj = poly[j].x;
    const yj = poly[j].y;
    const intersect = (yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi + 1e-9) + xi;
    if (intersect) inside = !inside;
  }
  return inside;
}

function battlePolyBounds(poly) {
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const pt of poly) {
    if (pt.x < minX) minX = pt.x;
    if (pt.y < minY) minY = pt.y;
    if (pt.x > maxX) maxX = pt.x;
    if (pt.y > maxY) maxY = pt.y;
  }
  return { minX, minY, maxX, maxY };
}

function battleGetPlayerVisualSpec(state) {
  const idx = state.shipClassIndex || 0;
  const sc = SHIP_CLASSES[idx] || SHIP_CLASSES[0];
  const isStarter = sc.role === 'starter';
  const isWarship = sc.role === 'warship';
  const bp = sc.blueprint || (isStarter ? 'caravel_lateen' : isWarship ? 'royal_galleon' : 'carrack');
  const masts = bp === 'grand_carrack' || bp === 'royal_flagship' ? 4 : bp === 'caravel_lateen' ? 3 : idx === 1 || idx === 4 ? 2 : 3;
  const hullLen = bp === 'first_rate_100' ? 40 : bp === 'ship_of_line_74' ? 37 : bp === 'frigate_18' ? 36 : bp === 'east_indiaman' ? 34 : isStarter ? 24 : isWarship ? 32 : 29;
  const hullWid = bp === 'first_rate_100' ? 14.8 : bp === 'ship_of_line_74' ? 13.8 : bp === 'east_indiaman' ? 13.2 : bp === 'frigate_18' ? 11.4 : isStarter ? 10.2 : isWarship ? 12.2 : 13.0;
  return {
    sc,
    hullLen,
    hullWid,
    masts,
    blueprint: bp,
    variant: sc.role || 'merchant',
  };
}

function battleBuildRockPolygon(radius, seed) {
  const pts = [];
  const count = 13;
  for (let i = 0; i < count; i++) {
    const ang = (i / count) * Math.PI * 2;
    const wobble = 0.8 + Math.sin(ang * 3 + seed) * 0.12 + Math.cos(ang * 5 - seed * 1.3) * 0.08;
    pts.push({
      x: Math.cos(ang) * radius * wobble,
      y: Math.sin(ang) * radius * wobble,
    });
  }
  return pts;
}

function battleBuildRockTrees(radius, seed) {
  const trees = [];
  for (let i = 0; i < 7; i++) {
    const ang = seed + i * 2.1;
    const d = radius * (0.08 + ((i * 37) % 10) * 0.025);
    trees.push({
      x: -radius * 0.08 + Math.cos(ang) * d,
      y: -radius * 0.10 + Math.sin(ang) * d,
      r: 7 + (i % 3) * 3.5,
    });
  }
  return trees;
}

function battleBuildCoastalGeography(env) {
  // Arène 100 % eau (pleine mer ouverte sans côtes ni rochers)
  return {
    coastlines: [],
    rocks: [],
    biome: env?.biome || 'temperate',
    envLabel: '🌊 Pleine Mer',
  };
}

function _unusedBattleCoastBuilder(env) {

  const cx = BATTLE_ARENA.w / 2;
  const cy = BATTLE_ARENA.h / 2;
  const biome = env.biome || 'temperate';
  const sorted = [...env.sectors].sort((a, b) => a.angle - b.angle);

  // Regroupe les secteurs côtiers proches en 1 à 2 masses continentales directionnelles
  const clusters = [];
  let cur = [sorted[0]];
  for (let i = 1; i < sorted.length; i++) {
    const diff = Math.abs(battleNormAngle(sorted[i].angle - sorted[i - 1].angle));
    if (diff < 0.62) {
      cur.push(sorted[i]);
    } else {
      clusters.push(cur);
      cur = [sorted[i]];
    }
  }
  clusters.push(cur);
  if (clusters.length > 1) {
    const wrapDiff = Math.abs(battleNormAngle(sorted[0].angle - sorted[sorted.length - 1].angle));
    if (wrapDiff < 0.62) {
      clusters[0] = [...clusters[clusters.length - 1], ...clusters[0]];
      clusters.pop();
    }
  }

  clusters.sort((a, b) => b.length - a.length);
  const picked = clusters.slice(0, 2);

  const coastlines = [];
  const rocks = [];

  picked.forEach((cluster, cIdx) => {
    let sx = 0;
    let sy = 0;
    let minD = Infinity;
    for (const s of cluster) {
      sx += Math.cos(s.angle);
      sy += Math.sin(s.angle);
      if (s.dist < minD) minD = s.dist;
    }
    const meanAngle = Math.atan2(sy, sx);
    const dirX = Math.cos(meanAngle);
    const dirY = Math.sin(meanAngle);
    const tanX = -dirY;
    const tanY = dirX;

    // La côte reste toujours hors du cercle central navigable (1150 px min)
    const closeness = battleClamp(1 - (minD - 28) / 180, 0, 1);
    const frontDist = BATTLE_SAFE_CENTER_RADIUS + 260 + (1 - closeness) * 520 + cIdx * 120;
    const coastHalfSpan = 980 + Math.min(8, cluster.length) * 185;
    const landDepth = 1550;
    const seed = Math.abs((env.lon || 0) * 13.7 + (env.lat || 0) * 7.3 + cIdx * 31.1);

    const poly = [];
    const steps = 18;
    for (let i = 0; i <= steps; i++) {
      const u = i / steps - 0.5;
      const along = u * 2 * coastHalfSpan;
      const curveBack = u * u * 540;
      const noise =
        Math.sin(u * 14 + seed) * 115 +
        Math.cos(u * 27 - seed * 0.7) * 58 +
        Math.sin(u * 7 + seed * 1.4) * 70;
      const d = Math.max(BATTLE_SAFE_CENTER_RADIUS + 160, frontDist + curveBack + noise);
      poly.push({
        x: cx + dirX * d + tanX * along,
        y: cy + dirY * d + tanY * along,
      });
    }

    // Ferme la masse continentale loin vers l'arrière pour dépasser les bords de l'arène
    for (let i = steps; i >= 0; i--) {
      const u = i / steps - 0.5;
      const along = u * 2 * (coastHalfSpan + 620);
      const d = frontDist + landDepth;
      poly.push({
        x: cx + dirX * d + tanX * along,
        y: cy + dirY * d + tanY * along,
      });
    }

    const innerPoly = poly.map((pt, idx) => {
      if (idx <= steps) {
        return { x: pt.x + dirX * 92, y: pt.y + dirY * 92 };
      }
      return { x: pt.x, y: pt.y };
    });

    // Arbres / palmiers regroupés sur les hauteurs de la côte
    const trees = [];
    const treeCount = biome === 'desert' ? 9 : 26;
    for (let tIdx = 0; tIdx < treeCount; tIdx++) {
      const u = ((tIdx * 37) % 100) / 100 - 0.5;
      const along = u * 2 * coastHalfSpan * 0.84;
      const d = frontDist + 210 + ((tIdx * 83) % 390) + u * u * 460;
      const tx = cx + dirX * d + tanX * along;
      const ty = cy + dirY * d + tanY * along;
      if (battlePointInPoly(tx, ty, innerPoly)) {
        trees.push({
          x: tx,
          y: ty,
          r: (biome === 'desert' ? 12 : 16) + (tIdx % 4) * 5,
        });
      }
    }

    // Petite tour de guet sur le cap principal
    const towerU = Math.sin(seed) * 0.22;
    const towerD = frontDist + 165 + towerU * towerU * 500;
    const tower = {
      x: cx + dirX * towerD + tanX * (towerU * 2 * coastHalfSpan),
      y: cy + dirY * towerD + tanY * (towerU * 2 * coastHalfSpan),
    };

    const bounds = battlePolyBounds(poly);
    coastlines.push({
      poly,
      innerPoly,
      trees,
      tower,
      dirX,
      dirY,
      bounds,
    });

    // 1 à 2 petits hauts-fonds rocheux uniquement nichés près de la côte
    const shoalCount = cIdx === 0 ? 2 : 1;
    for (let rIdx = 0; rIdx < shoalCount; rIdx++) {
      const u = (rIdx === 0 ? -0.34 : 0.36) + Math.sin(seed + rIdx * 5) * 0.08;
      const along = u * 2 * coastHalfSpan * 0.72;
      const d = Math.max(BATTLE_SAFE_CENTER_RADIUS + 85, frontDist - 175 - rIdx * 55 + u * u * 480);
      const rx = cx + dirX * d + tanX * along;
      const ry = cy + dirY * d + tanY * along;
      const rr = 46 + ((rIdx * 17 + Math.round(seed)) % 22);
      rocks.push({
        x: rx,
        y: ry,
        r: rr,
        hasGreens: rIdx === 0 && biome !== 'desert',
        poly: battleBuildRockPolygon(rr, seed + rIdx * 2.3),
        trees: battleBuildRockTrees(rr, seed + rIdx * 1.1),
      });
    }
  });

  const envLabel = '🏔️ Eaux côtières';
  return { coastlines, rocks, biome, envLabel };
}

function battlePushMsg(b, text, color = '#f8f0d8') {
  b.messages.unshift({ text, color, life: 5.6, maxLife: 5.6 });
  if (b.messages.length > 5) b.messages.pop();
}

function battleSpawnDebris(b, x, y, count = 2) {
  for (let i = 0; i < count; i++) {
    if (b.debris.length >= BATTLE_MAX_DEBRIS) b.debris.shift();
    const ang = Math.random() * Math.PI * 2;
    const spd = 8 + Math.random() * 18;
    b.debris.push({
      x: x + (Math.random() - 0.5) * 18,
      y: y + (Math.random() - 0.5) * 18,
      vx: Math.cos(ang) * spd,
      vy: Math.sin(ang) * spd,
      rot: Math.random() * Math.PI * 2,
      vRot: (Math.random() - 0.5) * 0.8,
      kind: Math.random() < 0.28 ? 'barrel' : 'plank',
      life: 16 + Math.random() * 10,
      maxLife: 26,
    });
  }
}

function battleSpawnParticles(b, x, y, count, kind, baseAngle = 0, spread = Math.PI * 2, speedMin = 20, speedMax = 90) {
  for (let i = 0; i < count; i++) {
    if (b.particles.length >= BATTLE_MAX_PARTICLES) b.particles.shift();
    const ang = baseAngle + (Math.random() - 0.5) * spread;
    const spd = speedMin + Math.random() * (speedMax - speedMin);
    const maxLife =
      kind === 'smoke'
        ? 1.9 + Math.random() * 1.5
        : kind === 'flash'
        ? 0.18 + Math.random() * 0.08
        : kind === 'geyser'
        ? 0.58 + Math.random() * 0.24
        : 0.45 + Math.random() * 0.42;
    const radius =
      kind === 'smoke'
        ? 11 + Math.random() * 12
        : kind === 'flash'
        ? 9 + Math.random() * 6
        : kind === 'splash'
        ? 5 + Math.random() * 5
        : kind === 'geyser'
        ? 19 + Math.random() * 13
        : kind === 'fire'
        ? 4 + Math.random() * 5
        : 2 + Math.random() * 2.8;
    b.particles.push({
      x,
      y,
      vx: kind === 'geyser' ? 0 : Math.cos(ang) * spd,
      vy: kind === 'geyser' ? -24 - Math.random() * 18 : Math.sin(ang) * spd,
      life: maxLife,
      maxLife,
      radius,
      kind,
      rot: Math.random() * Math.PI * 2,
    });
  }
}

function battleHeelRangeModifier(ship, side) {
  // La gîte sous le vent modifie légèrement l'élévation effective des sabords
  const heel = ship.heel || 0;
  const sideSign = side === 'right' ? 1 : -1;
  return battleClamp(1 + sideSign * heel * 0.45 / 0.16 * 0.16, 0.85, 1.15);
}

export function createBattle(state, ai, opts = {}) {
  const cx = BATTLE_ARENA.w / 2;
  const cy = BATTLE_ARENA.h / 2;
  const spec = battleGetPlayerVisualSpec(state);
  const sc = spec.sc;
  const playerCannons = Math.max(0, state.ship.cannons || 0);

  const isPvP = Boolean(opts.isPvP);
  const isSiege = Boolean(opts.isSiege);
  const hasEnemyShip = !isSiege && Boolean(ai);
  const pvpRole = opts.role === 'guest' ? 'guest' : 'host';
  const selfSide = opts.selfSide || (isSiege ? 'attacker' : pvpRole === 'guest' ? 'defender' : 'attacker');
  const draftRatio = opts.draftRatio ?? 0;

  const playerSpawnX = isSiege
    ? cx + (Math.random() - 0.5) * 180
    : isPvP
    ? pvpRole === 'host'
      ? cx - 390
      : cx + 390
    : cx - 390;
  const playerSpawnY = isSiege
    ? 1480
    : isPvP
    ? pvpRole === 'host'
      ? cy + 110
      : cy - 100
    : cy + 110;
  const playerSpawnAngle = isSiege
    ? 0.08
    : isPvP
    ? pvpRole === 'host'
      ? Math.atan2(-110, 390) - 0.52
      : Math.PI + 0.34
    : Math.atan2(-110, 390) - 0.52;

  const player = {
    isPlayer: true,
    side: selfSide,
    name: state.ship.name || 'Votre Navire',
    className: sc.name || 'Caravelle',
    nationId: state.falseFlag ? 'neutral' : state.nationId || 'france',
    variant: spec.variant,
    blueprint: spec.blueprint,
    hullLen: spec.hullLen,
    hullWid: spec.hullWid,
    masts: spec.masts,
    cannonPairs: playerCannons <= 0 ? 0 : Math.min(7, Math.max(1, Math.ceil(playerCannons / (playerCannons > 48 ? 10 : playerCannons > 20 ? 5 : 2)))),
    x: playerSpawnX,
    y: playerSpawnY,
    angle: playerSpawnAngle,
    speed: 12,
    sailState: 2,
    rudder: 0,
    heel: 0,
    yardAngle: 0,
    luffing: false,
    brokenMasts: 0,
    recoilLeft: 0,
    recoilRight: 0,
    hull: Math.max(1, state.ship.hull || sc.maxHull || 70),
    maxHull: Math.max(1, state.ship.maxHull || sc.maxHull || 70),
    sails: 100,
    maxSails: 100,
    crew: Math.max(1, state.ship.crew || 10),
    maxCrew: Math.max(1, state.ship.maxCrew || 16),
    morale: state.ship.morale ?? 80,
    cannons: playerCannons,
    maxKnots: opts.maxKnots || sc.maxKnots || 6.2,
    closeHauledBonus: sc.closeHauledBonus || 0.80,
    turnRate: battleClamp((sc.turnRate || 0.85) * 0.25 * (1 - draftRatio * 0.22), 0.11, 0.30),
    reloadTime: Math.max(7.2, 12.6 - Math.min(36, playerCannons) * 0.13),
    reloadLeft: 0,
    reloadRight: 0,
    rangingCooldown: 0,
    ammo: 'boulet',
    ammoStock: {
      boulet: Number.isFinite(state.ship?.ammo?.boulet) ? state.ship.ammo.boulet : 60,
      chaine: Number.isFinite(state.ship?.ammo?.chaine) ? state.ship.ammo.chaine : 24,
      mitraille: Number.isFinite(state.ship?.ammo?.mitraille) ? state.ship.ammo.mitraille : 24,
    },
    onFire: 0,
    leaking: 0,
    fightingFire: false,
    pumping: false,
    groundingCooldown: 0,
    scorchMarks: [],
    sailHoles: [],
    pendingVolley: [],
    wakeTimer: 0,
    sinkT: 0,
  };

  // Fortifications portuaires en mode Siège
  const forts = [];
  if (isSiege) {
    const rawForts = opts.defenseState?.forts || [
      { id: 'fort_1', name: 'Bastion Ouest', hp: 100, maxHp: 100, cannons: 2 },
      { id: 'fort_2', name: 'Batterie Centrale', hp: 100, maxHp: 100, cannons: 2 },
    ];
    const count = rawForts.length;
    const span = Math.min(1800, 620 * Math.max(1, count - 1));
    rawForts.forEach((f, idx) => {
      const fx = count === 1 ? cx : cx - span / 2 + (idx / (count - 1)) * span;
      const fy = idx % 2 === 0 ? 730 : 695;
      forts.push({
        id: f.id || `fort_${idx + 1}`,
        name: f.name || `Batterie ${idx + 1}`,
        x: fx,
        y: fy,
        r: 58,
        hp: Math.max(0, Math.round(f.hp ?? f.maxHp ?? 100)),
        maxHp: Math.max(40, Math.round(f.maxHp ?? 100)),
        cannons: Math.max(1, f.cannons || 2),
        reload: 2.8 + idx * 1.4,
        reloadTime: Math.max(7.2, 11.4 - (f.cannons || 2) * 0.45),
        flash: 0,
        owner: opts.portOwner || 'espagne',
      });
    });
    if (forts.every((f) => f.hp <= 0)) forts[0].hp = Math.max(40, Math.round(forts[0].maxHp * 0.4));
  }

  const d = ai?.difficulty || 1.0;
  const aiType = isSiege ? 'siege' : isPvP ? 'pvp' : ai?.type || 'pirate';
  let eProfile;
  if (isSiege) {
    const firstFort = forts[0] || { hp: 100, maxHp: 100, cannons: 2, name: 'Fort' };
    eProfile = {
      label: `Défenses Niv. ${opts.defenseState?.level || 1}`,
      blueprint: 'royal_galleon',
      maxHull: firstFort.maxHp,
      cannons: firstFort.cannons,
      crew: 20,
      maxKnots: 0,
      reloadTime: 11.5,
      turnRate: 0,
      hullLen: 30,
      hullWid: 12,
      masts: 0,
      variant: 'warship',
      nationId: opts.portOwner || 'espagne',
    };
  } else if (isPvP) {
    const rsc = SHIP_CLASSES[ai?.shipClassIndex || 0] || SHIP_CLASSES[0];
    const rCannons = Math.max(2, ai?.cannons || 4);
    eProfile = {
      label: 'Capitaine joueur',
      blueprint: rsc.blueprint || 'caravel',
      maxHull: Math.max(40, ai?.maxHull || rsc.maxHull || 80),
      cannons: rCannons,
      crew: Math.max(6, ai?.maxCrew || rsc.maxCrew || 16),
      maxKnots: rsc.maxKnots || 6.2,
      reloadTime: Math.max(7.2, 12.6 - Math.min(36, rCannons) * 0.13),
      turnRate: battleClamp((rsc.turnRate || 0.85) * 0.25, 0.14, 0.30),
      hullLen: rsc.hullLen || 28,
      hullWid: rsc.hullWid || 11.2,
      masts: rsc.masts || 3,
      variant: 'warship',
      nationId: ai?.falseFlag ? 'neutral' : ai?.nationId || 'angleterre',
    };
  } else if (aiType === 'warship') {
    eProfile = {
      label: 'Frégate de Patrouille',
      blueprint: 'galleon',
      maxHull: 265,
      cannons: 16,
      crew: 64,
      maxKnots: 6.8,
      reloadTime: 11.4,
      turnRate: 0.20,
      hullLen: 32,
      hullWid: 12.2,
      masts: 3,
      variant: 'warship',
      nationId: ai.ownerId || 'espagne',
    };
  } else if (aiType === 'merchant') {
    eProfile = {
      label: 'Flûte Marchande',
      blueprint: 'fluyt',
      maxHull: 130,
      cannons: 4,
      crew: 18,
      maxKnots: 5.5,
      reloadTime: 14.0,
      turnRate: 0.17,
      hullLen: 27,
      hullWid: 11.8,
      masts: 3,
      variant: 'merchant',
      nationId: ai.ownerId || 'independent',
    };
  } else {
    eProfile = {
      label: 'Corsaire pirate',
      blueprint: 'galleon',
      maxHull: Math.round(145 * d),
      cannons: 4 + Math.round(4 * d),
      crew: Math.round(28 * d),
      maxKnots: 7.4,
      reloadTime: 10.8,
      turnRate: 0.24,
      hullLen: 28,
      hullWid: 11.2,
      masts: 3,
      variant: 'pirate',
      nationId: 'pirate',
    };
  }

  const hpScale = ai?.hp != null && ai?.maxHp ? Math.max(0.35, ai.hp / ai.maxHp) : 1.0;
  const enemySpawnX = isSiege ? cx : isPvP ? (pvpRole === 'host' ? cx + 390 : cx - 390) : cx + 390;
  const enemySpawnY = isSiege ? 720 : isPvP ? (pvpRole === 'host' ? cy - 100 : cy + 110) : cy - 100;
  const enemySpawnAngle = isPvP ? (pvpRole === 'host' ? Math.PI + 0.34 : Math.atan2(-110, 390) - 0.52) : Math.PI + 0.34;

  const enemy = {
    id: isPvP ? ai?.id || null : null,
    isPlayer: false,
    isRemotePlayer: isPvP,
    side: selfSide === 'attacker' ? 'defender' : 'attacker',
    type: aiType,
    label: eProfile.label,
    name: isSiege
      ? `Fortifications de ${opts.portName || 'Port'}`
      : ai?.name || (isPvP ? 'Capitaine adverse' : aiType === 'merchant' ? 'Flûte Marchande' : aiType === 'warship' ? 'Escadre Royale' : 'Corsaire'),
    nationId: eProfile.nationId,
    variant: eProfile.variant,
    blueprint: eProfile.blueprint,
    hullLen: eProfile.hullLen,
    hullWid: eProfile.hullWid,
    masts: eProfile.masts,
    cannonPairs: Math.min(5, Math.max(1, Math.ceil(eProfile.cannons / 2))),
    x: enemySpawnX,
    y: enemySpawnY,
    angle: enemySpawnAngle,
    speed: isSiege ? 0 : 12,
    sailState: isSiege ? 0 : 2,
    rudder: 0,
    heel: 0,
    yardAngle: 0,
    luffing: false,
    brokenMasts: 0,
    recoilLeft: 0,
    recoilRight: 0,
    hull: isSiege
      ? forts.reduce((s, f) => s + f.hp, 0)
      : isPvP
      ? Math.max(10, Math.min(eProfile.maxHull, ai?.hull || eProfile.maxHull))
      : Math.max(10, Math.round(eProfile.maxHull * hpScale)),
    maxHull: isSiege ? forts.reduce((s, f) => s + f.maxHp, 0) : eProfile.maxHull,
    sails: 100,
    maxSails: 100,
    crew: isPvP ? Math.max(1, ai?.crew || eProfile.crew) : eProfile.crew,
    maxCrew: eProfile.crew,
    morale: 75,
    cannons: isSiege ? forts.reduce((s, f) => s + f.cannons, 0) : eProfile.cannons,
    maxKnots: eProfile.maxKnots,
    closeHauledBonus: 0.80,
    turnRate: eProfile.turnRate,
    reloadTime: eProfile.reloadTime,
    reloadLeft: isPvP ? 0 : 2.2,
    reloadRight: isPvP ? 0 : 2.2,
    rangingCooldown: 0,
    ammo: 'boulet',
    aiAmmoTimer: 5,
    aiSideBias: 1,
    onFire: 0,
    leaking: 0,
    groundingCooldown: 0,
    scorchMarks: [],
    sailHoles: [],
    pendingVolley: [],
    wakeTimer: 0,
    sinkT: 0,
    _netTarget: null,
  };

  const geo = battleBuildCoastalGeography(opts.env);

  const b = {
    isPvP,
    isSiege,
    hasEnemyShip,
    portId: opts.portId || null,
    portName: opts.portName || null,
    portOwner: opts.portOwner || null,
    battleId: opts.battleId || null,
    role: pvpRole,
    selfSide,
    pvpCallbacks: opts.pvpCallbacks || null,
    windAngle: opts.windAngle ?? 0.5,
    windSpeed: opts.windSpeed ?? 13,
    player,
    enemy,
    extraShips: new Map(),
    forts,
    env: { isOpenSea: !isSiege, biome: geo.biome, sectors: [] },
    biome: geo.biome,
    envLabel: isSiege ? `🏰 Siège : ${opts.portName || 'Port'}` : geo.envLabel,
    coastlines: [],
    rocks: [],
    projectiles: [],
    particles: [],
    debris: [],
    wakes: [],
    messages: [],
    camX: isSiege ? cx : (player.x + enemy.x) * 0.5,
    camY: isSiege ? 1120 : (player.y + enemy.y) * 0.5,
    shake: 0,
    zoom: isSiege ? 0.62 : 0.72,
    aimRange: 460,
    mouseCanvasX: 0,
    mouseCanvasY: 0,
    mouseWorldX: enemy.x,
    mouseWorldY: enemy.y,
    selectedSide: 'right',
    time: 0,
    paused: false,
    boardCooldown: 0,
    inStorm: Boolean(opts.inStorm),
    fleeTimer: 0,
    captureInfo: null,
    falseFlagTriggered: false,
    finished: false,
    result: null,
    summary: '',
    aiRef: ai,
  };

  if (Array.isArray(opts.extraParticipants)) {
    for (const part of opts.extraParticipants) {
      if (part && part.id && part.id !== enemy.id) addBattleParticipant(b, part);
    }
  }

  if (isSiege) {
    battlePushMsg(b, `🏰 SIÈGE DE ${String(opts.portName || 'PORT').toUpperCase()} ! Détruisez les ${forts.length} batteries pour conquérir le port.`, '#fde68a');
  } else if (isPvP) {
    battlePushMsg(b, `⚔️ BATAILLE PvP (Pleine Mer) contre ${enemy.name} ! [F] Feu • [R] Pomper • [B] Aborder`, '#7dd3fc');
  } else {
    battlePushMsg(b, `🌊 Pleine Mer — Engagement contre ${enemy.name} ! Réglez la hausse à la souris.`, '#fde68a');
  }
  return b;
}

export function addBattleParticipant(b, snap) {
  if (!b || !snap || !snap.id) return null;
  if (b.enemy?.isRemotePlayer && b.enemy.id === snap.id) return b.enemy;
  if (b.extraShips.has(snap.id)) return b.extraShips.get(snap.id);
  const rsc = SHIP_CLASSES[snap.shipClassIndex || 0] || SHIP_CLASSES[0];
  const cannons = Math.max(2, snap.cannons || 4);
  const cx = BATTLE_ARENA.w / 2;
  const idx = b.extraShips.size;
  const spawnX = cx + (idx % 2 === 0 ? -520 : 520);
  const spawnY = b.isSiege ? 1640 : 1960 + idx * 140;
  const shipObj = {
    id: snap.id,
    isPlayer: false,
    isRemotePlayer: true,
    side: snap.side || 'attacker',
    name: snap.name || 'Capitaine',
    nationId: snap.falseFlag ? 'neutral' : snap.nationId || 'france',
    variant: rsc.role || 'warship',
    blueprint: rsc.blueprint || 'galleon',
    hullLen: rsc.role === 'warship' ? 31 : 27,
    hullWid: rsc.role === 'warship' ? 12 : 11,
    masts: rsc.blueprint === 'royal_flagship' || rsc.blueprint === 'grand_carrack' ? 4 : 3,
    cannonPairs: Math.min(5, Math.max(1, Math.ceil(cannons / 2))),
    x: snap.x ?? spawnX,
    y: snap.y ?? spawnY,
    angle: snap.angle ?? -Math.PI / 2,
    speed: snap.speed ?? 10,
    sailState: snap.sailState ?? 2,
    rudder: 0,
    heel: 0,
    yardAngle: 0,
    luffing: false,
    brokenMasts: 0,
    recoilLeft: 0,
    recoilRight: 0,
    hull: Math.max(1, snap.hull || rsc.maxHull || 80),
    maxHull: Math.max(1, snap.maxHull || rsc.maxHull || 80),
    sails: snap.sails ?? 100,
    maxSails: 100,
    crew: Math.max(1, snap.crew || rsc.maxCrew || 20),
    maxCrew: Math.max(1, snap.maxCrew || rsc.maxCrew || 20),
    cannons,
    onFire: 0,
    leaking: 0,
    scorchMarks: [],
    sailHoles: [],
    pendingVolley: [],
    wakeTimer: 0,
    sinkT: 0,
    _netTarget: null,
  };
  b.extraShips.set(snap.id, shipObj);
  battlePushMsg(b, `⚓ ${shipObj.name} rejoint la bataille (${shipObj.side === 'defender' ? 'Défenseur' : 'Attaquant'}) !`, '#7dd3fc');
  return shipObj;
}

export function removeBattleParticipant(b, playerId) {
  if (!b || !playerId) return;
  const ex = b.extraShips.get(playerId);
  if (ex) {
    b.extraShips.delete(playerId);
    battlePushMsg(b, `⛵ ${ex.name} a quitté la bataille.`, '#fde68a');
  }
}

export function setBattleSail(b, delta, audio = null) {
  if (!b || b.finished || b.paused) return;
  const next = battleClamp(b.player.sailState + delta, 0, BATTLE_SAIL_LABELS.length - 1);
  if (next !== b.player.sailState) {
    b.player.sailState = next;
    audio?.playSailSnap?.();
    battlePushMsg(b, `Voiles : ${BATTLE_SAIL_LABELS[next]}`, '#e2e8f0');
  }
}

export function setBattleAmmo(b, ammoId) {
  if (!b || b.finished || b.paused) return;
  const ammo = BATTLE_AMMO[ammoId];
  if (!ammo || b.player.ammo === ammoId) return;
  b.player.ammo = ammoId;
  const minReload = b.player.reloadTime * 0.45;
  b.player.reloadLeft = Math.max(b.player.reloadLeft, minReload);
  b.player.reloadRight = Math.max(b.player.reloadRight, minReload);
  b.aimRange = battleClamp(b.aimRange, 120, ammo.range);
  battlePushMsg(b, `Munitions : ${ammo.name} (portée ${ammo.range} m)`, ammo.glow);
}

export function adjustBattleZoom(b, delta) {
  if (!b) return 0.85;
  b.zoom = battleClamp(Math.round((b.zoom + delta) * 100) / 100, 0.38, 1.45);
  return b.zoom;
}

export function setBattleMouse(b, canvas, clientX, clientY) {
  if (!b || !canvas) return;
  const rect = canvas.getBoundingClientRect();
  const cx = (clientX - rect.left) * (canvas.width / rect.width);
  const cy = (clientY - rect.top) * (canvas.height / rect.height);
  b.mouseCanvasX = cx;
  b.mouseCanvasY = cy;
  b.mouseWorldX = (cx - canvas.width / 2) / b.zoom + b.camX;
  b.mouseWorldY = (cy - canvas.height / 2) / b.zoom + b.camY;
  const dx = b.mouseWorldX - b.player.x;
  const dy = b.mouseWorldY - b.player.y;
  const cross = Math.cos(b.player.angle) * dy - Math.sin(b.player.angle) * dx;
  b.selectedSide = cross >= 0 ? 'right' : 'left';
  const ammo = BATTLE_AMMO[b.player.ammo] || BATTLE_AMMO.boulet;
  const heelMod = battleHeelRangeModifier(b.player, b.selectedSide);
  b.aimRange = battleClamp(Math.hypot(dx, dy), 120, Math.round(ammo.range * heelMod));
}

function battleQueueBroadside(ship, side, targetRange, single = false) {
  const realBalls = single ? 1 : Math.max(1, Math.ceil(ship.cannons / 2));
  const balls = Math.min(10, realBalls);
  const dmgScale = single ? 1.0 : Math.max(1.0, realBalls / balls);
  const halfLen = ship.hullLen * BATTLE_SHIP_SCALE * 0.55;
  for (let i = 0; i < balls; i++) {
    const frac = balls === 1 ? 0 : i / (balls - 1) - 0.5;
    ship.pendingVolley.push({
      side,
      ammoId: ship.ammo || 'boulet',
      offsetX: frac * 2 * halfLen,
      delay: i * 0.11,
      targetRange,
      single,
      dmgScale,
    });
  }
  if (single) {
    ship.rangingCooldown = 1.2;
  } else {
    if (side === 'left') ship.reloadLeft = ship.reloadTime;
    else ship.reloadRight = ship.reloadTime;
  }
}

export function playerFire(b, audio = null, opts = {}) {
  if (!b || b.finished || b.paused) return { ok: false, reason: 'Combat en pause ou terminé.' };
  const p = b.player;
  if (p.cannons <= 0) {
    battlePushMsg(b, 'Aucun canon à bord ! Tentez un abordage [B] ou fuyez.', '#fca5a5');
    return { ok: false, reason: 'Aucun canon à bord.' };
  }
  const side = opts.side === 'left' || opts.side === 'right' ? opts.side : b.selectedSide;
  b.selectedSide = side;
  const isSingle = Boolean(opts.single);

  // Vérification du stock de munitions (fallback boulet si spécial épuisé)
  if (!p.ammoStock) p.ammoStock = { boulet: 60, chaine: 24, mitraille: 24 };
  let ammoId = p.ammo || 'boulet';
  if ((p.ammoStock[ammoId] || 0) <= 0 && ammoId !== 'boulet') {
    battlePushMsg(b, `Stock de ${BATTLE_AMMO[ammoId]?.short || ammoId} épuisé — bascule sur Boulets ronds !`, '#fde68a');
    ammoId = 'boulet';
    p.ammo = 'boulet';
  }
  const ammo = BATTLE_AMMO[ammoId] || BATTLE_AMMO.boulet;
  const maxEffRange = Math.round(ammo.range * battleHeelRangeModifier(p, side));
  const aimRange = battleClamp(b.aimRange || ammo.range * 0.72, 120, maxEffRange);

  const consumeAmmo = (single) => {
    const qty = single ? 1 : Math.min(4, Math.max(1, Math.ceil(p.cannons / 4)));
    p.ammoStock[ammoId] = Math.max(0, (p.ammoStock[ammoId] || 0) - qty);
  };

  if (isSingle) {
    if (p.rangingCooldown > 0) {
      return { ok: false, reason: 'Tir d’essai en cours.' };
    }
    consumeAmmo(true);
    battleQueueBroadside(p, side, aimRange, true);
    if (b.isPvP || b.battleId) b.pvpCallbacks?.onFire?.({ side, ammoId: p.ammo, targetRange: aimRange, single: true });
    audio?.playCannon?.();
    battlePushMsg(b, `🎯 Tir d’essai ${side === 'right' ? 'tribord' : 'bâbord'} (hausse ${Math.round(aimRange)} m)`, '#fde68a');
    return { ok: true, mode: 'ranging' };
  }

  const rem = side === 'left' ? p.reloadLeft : p.reloadRight;
  if (rem > 0) {
    battlePushMsg(b, `Bordée ${side === 'right' ? 'tribord' : 'bâbord'} en rechargement (${rem.toFixed(1)} s)`, '#cbd5e1');
    return { ok: false, reason: 'Rechargement en cours.' };
  }
  // Tirer sous faux pavillon déclenche le statut de pirate / recherché !
  if (p.nationId === 'neutral' && !b.falseFlagTriggered) {
    b.falseFlagTriggered = true;
    battlePushMsg(b, '☠️ Tir sous faux pavillon ! Statut RECHERCHÉ (+150 Éc. de prime, taxes doublées) !', '#fca5a5');
  }
  consumeAmmo(false);
  battleQueueBroadside(p, side, aimRange, false);
  if (b.isPvP || b.battleId) b.pvpCallbacks?.onFire?.({ side, ammoId: p.ammo, targetRange: aimRange, single: false });
  audio?.playCannon?.();
  battlePushMsg(b, `💥 Feu ${side === 'right' ? 'TRIBORD' : 'BÂBORD'} ! (${ammo.short} • ${Math.round(aimRange)} m)`, ammo.glow);
  return { ok: true, mode: 'broadside' };
}

function battleResolveBoarding(b, initiator, audio) {
  if (b.finished || b.boardCooldown > 0) return;
  const p = b.player;
  const e = b.enemy;
  const enemySurrenders = initiator === 'player' && e.morale < 25;
  const pPow = p.crew * (0.5 + (p.morale ?? 80) / 100) * (1.05 + Math.random() * 0.2);
  const ePow = e.crew * (0.5 + (e.morale ?? 80) / 100) * (0.9 + Math.random() * 0.2);
  audio?.playExplosion?.();
  b.shake = Math.max(b.shake, 7);
  battleSpawnParticles(b, (p.x + e.x) / 2, (p.y + e.y) / 2, 16, 'smoke', 0, Math.PI * 2, 15, 60);

  if (enemySurrenders || pPow >= ePow) {
    const pLoss = enemySurrenders ? 0 : Math.max(1, Math.round(p.crew * (0.08 + Math.random() * 0.12)));
    p.crew = Math.max(1, p.crew - pLoss);
    e.crew = 0;
    const baseLoot = e.type === 'warship' ? 280 : e.type === 'merchant' ? 180 : 210;
    const mult = e.difficulty || 1;
    b.captureInfo = {
      enemyName: e.name,
      enemyType: e.type,
      surrendered: enemySurrenders,
      pLoss,
      lootGold: Math.round(baseLoot * mult * 1.4),
      ransomGold: Math.round(baseLoot * mult * 1.25),
      captureValue: Math.round(baseLoot * mult * 1.9),
      canCaptureShip: p.crew >= 6 && !b.isPvP,
    };
    b.finished = true;
    b.result = 'captured';
    b.summary = enemySurrenders
      ? `${e.name} amène son pavillon et se rend (moral < 25 %) !`
      : `Abordage victorieux ! ${e.name} vaincu (-${pLoss} marins). Choisissez son sort !`;
    battlePushMsg(b, `🏴 ${b.summary}`, '#86efac');
    audio?.playBell?.();
    if (b.isPvP) b.pvpCallbacks?.onEnd?.('sunk');
  } else {
    const pLoss = Math.max(1, Math.round(p.crew * (0.2 + Math.random() * 0.15)));
    const eLoss = Math.max(1, Math.round(e.crew * (0.15 + Math.random() * 0.1)));
    p.crew = Math.max(0, p.crew - pLoss);
    e.crew = Math.max(1, e.crew - eLoss);
    b.boardCooldown = 18;
    if (initiator === 'enemy' && p.crew <= 2) {
      b.finished = true;
      b.result = 'defeat';
      b.summary = `Votre équipage a été submergé par ${e.name} lors de l’abordage !`;
      battlePushMsg(b, `☠️ ${b.summary}`, '#fca5a5');
    } else {
      p.crew = Math.max(1, p.crew);
      battlePushMsg(b, `⚔️ Abordage repoussé ! (-${pLoss} marins chez vous, -${eLoss} chez l’ennemi)`, '#fca5a5');
    }
  }
}

export function requestBoarding(b, audio = null) {
  if (!b || b.finished || b.paused) return false;
  if (b.isSiege || !b.hasEnemyShip) {
    battlePushMsg(b, 'Impossible d’aborder une fortification en pierre : détruisez-la au canon !', '#fde68a');
    return false;
  }
  const dist = Math.hypot(b.enemy.x - b.player.x, b.enemy.y - b.player.y);
  if (dist > BATTLE_BOARDING_RANGE) {
    battlePushMsg(b, `Trop loin pour aborder (${Math.round(dist)}/${BATTLE_BOARDING_RANGE}).`, '#cbd5e1');
    return false;
  }
  const sailPct = b.enemy.sails / Math.max(1, b.enemy.maxSails);
  const relSpeed = Math.abs((b.player.speed || 0) - (b.enemy.speed || 0));
  if (sailPct >= 0.30 && Math.abs(b.enemy.speed || 0) > 4.5 && relSpeed > 2.2) {
    battlePushMsg(b, 'Ralentissez l’ennemi (voiles < 30 % avec [2] Chaînés) avant d’aborder !', '#fde68a');
    return false;
  }
  if (b.boardCooldown > 0) {
    battlePushMsg(b, `Abordage impossible avant ${Math.ceil(b.boardCooldown)} s.`, '#cbd5e1');
    return false;
  }
  battleResolveBoarding(b, 'player', audio);
  return true;
}

export function toggleFightFire(b) {
  if (!b || b.finished || b.paused) return;
  if (b.player.onFire <= 0) {
    b.player.fightingFire = false;
    battlePushMsg(b, 'Aucun incendie à bord.', '#cbd5e1');
    return;
  }
  b.player.fightingFire = !b.player.fightingFire;
  if (b.player.fightingFire) b.player.pumping = false;
  battlePushMsg(
    b,
    b.player.fightingFire ? '🧯 Équipage mobilisé contre l’incendie (rechargement suspendu)' : 'Canonniers de retour aux pièces.',
    '#fde68a'
  );
}

export function togglePump(b, audio = null) {
  if (!b || b.finished || b.paused) return;
  if (b.player.leaking <= 0) {
    b.player.pumping = false;
    battlePushMsg(b, 'Cale sèche : aucune voie d’eau.', '#cbd5e1');
    return;
  }
  b.player.pumping = !b.player.pumping;
  if (b.player.pumping) {
    b.player.fightingFire = false;
    audio?.playPump?.();
  }
  battlePushMsg(
    b,
    b.player.pumping ? '💦 Pompage de la voie d’eau en cours (rechargement suspendu)' : 'Pompage arrêté.',
    '#7dd3fc'
  );
}

function battleCheckCoastGrounding(b, ship, dt, audio) {
  if (ship.groundingCooldown > 0) ship.groundingCooldown = Math.max(0, ship.groundingCooldown - dt);
  if (!b.coastlines || b.coastlines.length === 0) return;
  for (const coast of b.coastlines) {
    const bd = coast.bounds;
    if (ship.x < bd.minX - 60 || ship.x > bd.maxX + 60 || ship.y < bd.minY - 60 || ship.y > bd.maxY + 60) continue;
    if (battlePointInPoly(ship.x, ship.y, coast.poly)) {
      // Repousse le navire vers la mer
      ship.x -= coast.dirX * 16;
      ship.y -= coast.dirY * 16;
      ship.speed *= 0.25;
      if (ship.groundingCooldown <= 0) {
        ship.groundingCooldown = 1.6;
        const dmg = Math.max(2, Math.round(4 + ship.speed * 0.25));
        ship.hull = Math.max(0, ship.hull - dmg);
        battleSpawnParticles(b, ship.x, ship.y, 10, 'splinter');
        battleSpawnDebris(b, ship.x, ship.y, 2);
        b.shake = Math.max(b.shake, 5.5);
        audio?.playExplosion?.();
        if (ship.isPlayer) battlePushMsg(b, `💥 Échouage sur les hauts-fonds côtiers ! (-${dmg} coque)`, '#fca5a5');
      }
    }
  }
}

function battleStepShip(b, ship, steer, dt, audio) {
  // Inertie lourde du gouvernail & de la coque en bois d'époque
  ship.rudder += (steer - ship.rudder) * Math.min(1, dt * 1.9);
  ship.recoilLeft = Math.max(0, ship.recoilLeft - dt * 3.0);
  ship.recoilRight = Math.max(0, ship.recoilRight - dt * 3.0);
  if (ship.rangingCooldown > 0) ship.rangingCooldown = Math.max(0, ship.rangingCooldown - dt);

  const windFrom = battleNormAngle(b.windAngle + Math.PI);
  const diffFromWind = Math.abs(battleNormAngle(ship.angle - windFrom));
  const inIrons = diffFromWind < 0.66 && ship.sailState > 0; // ~38° face au vent
  ship.luffing = inIrons;

  const baseWindEff = computeWindEfficiency(ship.angle, b.windAngle, ship.closeHauledBonus);
  const windEff = inIrons ? 0.08 : baseWindEff;
  const sailFrac = BATTLE_SAIL_FRACS[ship.sailState] ?? 0.68;
  const sailHealth = 0.28 + 0.72 * (ship.sails / Math.max(1, ship.maxSails));
  const crewEff = 0.50 + 0.50 * (ship.crew / Math.max(1, ship.maxCrew));
  const maxSpeed = ship.maxKnots * BATTLE_KNOT_UNITS;
  const targetSpeed = maxSpeed * sailFrac * sailHealth * crewEff * windEff;

  ship.speed += (targetSpeed - ship.speed) * Math.min(1, dt * 0.40);
  const turnFactor = 0.20 + 0.80 * battleClamp(Math.abs(ship.speed) / Math.max(1, maxSpeed), 0, 1);
  ship.angle = battleNormAngle(ship.angle + ship.rudder * ship.turnRate * turnFactor * dt);
  ship.x += Math.cos(ship.angle) * ship.speed * dt;
  ship.y += Math.sin(ship.angle) * ship.speed * dt;

  // Dérive latérale (leeway) au près et léger recul vent debout
  const relWind = battleNormAngle(b.windAngle - ship.angle);
  if (inIrons) {
    ship.x += Math.cos(b.windAngle) * 3.4 * dt;
    ship.y += Math.sin(b.windAngle) * 3.4 * dt;
  } else if (sailFrac > 0 && Math.abs(Math.sin(relWind)) > 0.3) {
    const closeFactor = diffFromWind < 1.75 ? 1.0 : 0.4;
    const leewaySpeed = Math.sin(relWind) * sailFrac * (b.windSpeed / 16) * 2.2 * closeFactor;
    ship.x += -Math.sin(ship.angle) * leewaySpeed * dt;
    ship.y += Math.cos(ship.angle) * leewaySpeed * dt;
  }

  // Gîte sous le vent & brassage des vergues
  const targetHeel = inIrons ? Math.sin(b.time * 5.2) * 0.025 : Math.sin(relWind) * sailFrac * (b.windSpeed / 18) * 0.16;
  ship.heel += (targetHeel - ship.heel) * Math.min(1, dt * 1.6);
  const targetYard = inIrons ? 0 : battleClamp(Math.sin(relWind) * 0.40, -0.40, 0.40);
  ship.yardAngle += (targetYard - ship.yardAngle) * Math.min(1, dt * 1.3);

  // Sillage réaliste
  ship.wakeTimer -= dt;
  if (ship.wakeTimer <= 0 && ship.speed > 3.5) {
    ship.wakeTimer = 0.18;
    const sternDist = ship.hullLen * BATTLE_SHIP_SCALE * 0.78;
    const sx = ship.x - Math.cos(ship.angle) * sternDist;
    const sy = ship.y - Math.sin(ship.angle) * sternDist;
    if (b.wakes.length >= BATTLE_MAX_WAKES) b.wakes.shift();
    b.wakes.push({
      x: sx,
      y: sy,
      radius: ship.hullWid * BATTLE_SHIP_SCALE * 0.44,
      alpha: 0.38,
      life: 2.3,
      maxLife: 2.3,
      listing: ship.hull < ship.maxHull * 0.3,
    });
  }

  // Collisions hauts-fonds rocheux & côtes continentales
  const shipRad = ship.hullWid * BATTLE_SHIP_SCALE * 0.95;
  for (const rock of b.rocks) {
    const dx = ship.x - rock.x;
    const dy = ship.y - rock.y;
    const dist = Math.hypot(dx, dy);
    const minDist = rock.r + shipRad;
    if (dist < minDist && dist > 0.01) {
      const nx = dx / dist;
      const ny = dy / dist;
      ship.x = rock.x + nx * minDist;
      ship.y = rock.y + ny * minDist;
      if (ship.speed > 7) {
        const dmg = Math.max(2, Math.round(ship.speed * 0.25));
        ship.hull = Math.max(0, ship.hull - dmg);
        battleSpawnParticles(b, rock.x + nx * rock.r, rock.y + ny * rock.r, 8, 'splinter', Math.atan2(ny, nx), 1.4, 30, 85);
        battleSpawnDebris(b, rock.x + nx * rock.r, rock.y + ny * rock.r, 2);
        b.shake = Math.max(b.shake, 5.5);
        audio?.playExplosion?.();
        if (ship.isPlayer) battlePushMsg(b, `💥 Récif heurté ! (-${dmg} coque)`, '#fca5a5');
      }
      ship.speed *= 0.3;
    }
  }
  battleCheckCoastGrounding(b, ship, dt, audio);

  // Incendie à bord & lutte anti-incendie [F]
  if (ship.onFire > 0) {
    if (ship.fightingFire) {
      ship.onFire = Math.max(0, ship.onFire - dt * 2.5);
      if (ship.onFire <= 0) {
        ship.fightingFire = false;
        if (ship.isPlayer) battlePushMsg(b, '✅ Incendie maîtrisé ! Canonniers aux pièces.', '#86efac');
      }
    } else {
      ship.onFire = Math.max(0, ship.onFire - dt);
      ship.hull = Math.max(0, ship.hull - 2.2 * dt);
    }
    if (Math.random() < dt * 8) {
      battleSpawnParticles(
        b,
        ship.x + (Math.random() - 0.5) * 34,
        ship.y + (Math.random() - 0.5) * 20,
        1,
        Math.random() < 0.55 ? 'fire' : 'smoke',
        -Math.PI / 2,
        1.2,
        15,
        45
      );
    }
  } else if (ship.fightingFire) {
    ship.fightingFire = false;
  }

  // Voie d'eau & pompage [R] (gîte progressive + perte lente de coque)
  if ((ship.leaking || 0) > 0) {
    if (ship.pumping) {
      ship.leaking = Math.max(0, ship.leaking - dt * 22);
      if (ship.leaking <= 0) {
        ship.pumping = false;
        if (ship.isPlayer) battlePushMsg(b, '✅ Voie d’eau colmatée !', '#86efac');
      }
    } else {
      ship.leaking = Math.min(100, ship.leaking + dt * 1.4);
      ship.hull = Math.max(0, ship.hull - (0.35 + ship.leaking * 0.015) * dt);
      ship.heel += 0.06 * (ship.leaking / 100);
    }
  } else if (ship.pumping) {
    ship.pumping = false;
  }

  // Rechargement ralenti si équipage réduit ou suspendu pendant lutte incendie / pompage
  const reloadMult = ship.fightingFire || ship.pumping ? 0.08 : 0.48 + 0.52 * (ship.crew / Math.max(1, ship.maxCrew));
  if (ship.reloadLeft > 0) ship.reloadLeft = Math.max(0, ship.reloadLeft - dt * reloadMult);
  if (ship.reloadRight > 0) ship.reloadRight = Math.max(0, ship.reloadRight - dt * reloadMult);

  // Tir échelonné réaliste (ripple broadside) avec dispersion ±8% sur la hausse
  for (let i = ship.pendingVolley.length - 1; i >= 0; i--) {
    const shot = ship.pendingVolley[i];
    shot.delay -= dt;
    if (shot.delay <= 0) {
      ship.pendingVolley.splice(i, 1);
      const ammo = BATTLE_AMMO[shot.ammoId] || BATTLE_AMMO.boulet;
      const sideSign = shot.side === 'right' ? 1 : -1;
      if (shot.side === 'right') ship.recoilRight = 1.0;
      else ship.recoilLeft = 1.0;

      const broadAngle = ship.angle + sideSign * (Math.PI / 2);
      const gunDist = ship.hullWid * BATTLE_SHIP_SCALE * 0.92;
      const cosA = Math.cos(ship.angle);
      const sinA = Math.sin(ship.angle);
      const sx = ship.x + cosA * shot.offsetX - sinA * sideSign * gunDist;
      const sy = ship.y + sinA * shot.offsetX + cosA * sideSign * gunDist;
      const stormSpreadMult = b.inStorm ? 1.30 : 1.0;
      const moraleSpreadMult = (ship.morale ?? 80) < 40 ? 1.22 : (ship.morale ?? 80) > 85 ? 0.90 : 1.0;
      const spread = (Math.random() - 0.5) * (ship.isPlayer ? 0.048 : 0.088) * stormSpreadMult * moraleSpreadMult;
      const fireAngle = broadAngle + spread;
      const maxEffRange = ammo.range * battleHeelRangeModifier(ship, shot.side);
      const scatteredRange = battleClamp(
        (shot.targetRange || maxEffRange * 0.72) * (0.92 + Math.random() * 0.16),
        105,
        maxEffRange * 1.05
      );

      b.projectiles.push({
        owner: ship.isPlayer ? 'player' : 'enemy',
        ownerId: ship.id || null,
        ownerSide: ship.side || (ship.isPlayer ? b.selfSide : 'defender'),
        ammoId: ammo.id,
        dmgScale: shot.dmgScale || 1.0,
        x: sx,
        y: sy,
        vx: Math.cos(fireAngle) * ammo.speed,
        vy: Math.sin(fireAngle) * ammo.speed,
        dist: 0,
        targetRange: scatteredRange,
        maxRange: ammo.range,
        rot: Math.random() * Math.PI * 2,
      });

      b.shake = Math.max(b.shake, ship.isPlayer ? (shot.single ? 2.0 : 3.4) : 1.9);
      battleSpawnParticles(b, sx, sy, 2, 'flash', fireAngle, 0.5, 8, 28);
      battleSpawnParticles(b, sx, sy, shot.single ? 4 : 6, 'smoke', fireAngle, 0.72, 18, 62);
      if (i === 0 && !ship.isPlayer) audio?.playCannon?.();
    }
  }
}

function battleCheckMastBreakage(b, target, audio) {
  const pct = target.sails / Math.max(1, target.maxSails);
  const nextBroken = pct < 0.25 ? 2 : pct < 0.60 ? 1 : 0;
  if (nextBroken > target.brokenMasts) {
    target.brokenMasts = nextBroken;
    battleSpawnParticles(b, target.x, target.y, 14, 'splinter', 0, Math.PI * 2, 24, 95);
    battleSpawnParticles(b, target.x, target.y, 8, 'smoke', 0, Math.PI * 2, 15, 50);
    battleSpawnDebris(b, target.x, target.y, 3);
    b.shake = Math.max(b.shake, 6.5);
    audio?.playExplosion?.();
    const who = target.isPlayer ? 'un de vos mâts' : `un mât de ${target.name}`;
    battlePushMsg(b, `💥 Mât brisé ! (${who})`, target.isPlayer ? '#fca5a5' : '#fde047');
  }
}

function battleSteerEnemyAI(b, dt, audio) {
  const e = b.enemy;
  const p = b.player;
  const dx = p.x - e.x;
  const dy = p.y - e.y;
  const dist = Math.hypot(dx, dy);
  const toPlayer = Math.atan2(dy, dx);

  let desiredAngle = e.angle;
  if (e.type === 'merchant') {
    e.sailState = 3;
    const edgeDist = Math.min(e.x, BATTLE_ARENA.w - e.x, e.y, BATTLE_ARENA.h - e.y);
    if (edgeDist < 620) {
      const targetEdgeX = e.x < BATTLE_ARENA.w / 2 ? -200 : BATTLE_ARENA.w + 200;
      const targetEdgeY = e.y < BATTLE_ARENA.h / 2 ? -200 : BATTLE_ARENA.h + 200;
      desiredAngle =
        Math.min(e.x, BATTLE_ARENA.w - e.x) < Math.min(e.y, BATTLE_ARENA.h - e.y)
          ? Math.atan2(0, targetEdgeX - e.x)
          : Math.atan2(targetEdgeY - e.y, 0);
    } else {
      desiredAngle = Math.atan2(-dy, -dx);
    }
  } else {
    e.aiAmmoTimer -= dt;
    if (e.aiAmmoTimer <= 0) {
      e.aiAmmoTimer = 8;
      if (dist < 280 && p.crew > 6) e.ammo = 'mitraille';
      else if (p.sails > 55 && p.speed > 14 && dist > 300) e.ammo = 'chaine';
      else e.ammo = 'boulet';
    }

    if (e.reloadRight <= 0 && e.reloadLeft > 0) e.aiSideBias = 1;
    else if (e.reloadLeft <= 0 && e.reloadRight > 0) e.aiSideBias = -1;
    else {
      const optRight = Math.abs(battleNormAngle(toPlayer - Math.PI / 2 - e.angle));
      const optLeft = Math.abs(battleNormAngle(toPlayer + Math.PI / 2 - e.angle));
      e.aiSideBias = optRight <= optLeft ? 1 : -1;
    }

    const wantsBoard = e.type === 'pirate' && e.crew > p.crew * 1.35 && b.boardCooldown <= 0;
    const prefDist = wantsBoard ? 65 : e.type === 'warship' ? 410 : 340;

    if (wantsBoard) {
      desiredAngle = toPlayer;
      e.sailState = 3;
    } else {
      const broadTarget = toPlayer - e.aiSideBias * (Math.PI / 2);
      const radialCorr = battleClamp((dist - prefDist) / 300, -0.78, 0.78) * e.aiSideBias;
      desiredAngle = broadTarget + radialCorr;
      e.sailState = dist < prefDist * 0.7 ? 1 : dist < prefDist * 1.45 ? 2 : 3;
    }

    if (wantsBoard && dist <= BATTLE_BOARDING_RANGE) {
      battleResolveBoarding(b, 'enemy', audio);
      return 0;
    }

    const ammo = BATTLE_AMMO[e.ammo] || BATTLE_AMMO.boulet;
    if (e.cannons > 0 && dist <= ammo.range * 0.96) {
      for (const side of ['right', 'left']) {
        const rem = side === 'right' ? e.reloadRight : e.reloadLeft;
        if (rem > 0) continue;
        const center = e.angle + (side === 'right' ? Math.PI / 2 : -Math.PI / 2);
        if (Math.abs(battleNormAngle(toPlayer - center)) <= BATTLE_BROADSIDE_ARC * 0.95) {
          battleQueueBroadside(e, side, dist, false);
          battlePushMsg(b, `⚠️ ${e.name} ouvre le feu (${side === 'right' ? 'tribord' : 'bâbord'}) !`, '#fca5a5');
          break;
        }
      }
    }
  }

  // Évitement des récifs et des côtes continentales
  for (const rock of b.rocks) {
    const rdx = rock.x - e.x;
    const rdy = rock.y - e.y;
    if (Math.hypot(rdx, rdy) < rock.r + 220) desiredAngle = Math.atan2(-rdy, -rdx);
  }
  for (const coast of b.coastlines) {
    const probeX = e.x + Math.cos(e.angle) * 260;
    const probeY = e.y + Math.sin(e.angle) * 260;
    if (battlePointInPoly(probeX, probeY, coast.poly)) {
      desiredAngle = Math.atan2(-coast.dirY, -coast.dirX);
    }
  }

  if (e.type !== 'merchant') {
    const margin = 320;
    if (e.x < margin || e.x > BATTLE_ARENA.w - margin || e.y < margin || e.y > BATTLE_ARENA.h - margin) {
      desiredAngle = Math.atan2(BATTLE_ARENA.h / 2 - e.y, BATTLE_ARENA.w / 2 - e.x);
    }
  }

  const diff = battleNormAngle(desiredAngle - e.angle);
  return battleClamp(diff * 2.1, -1, 1);
}

export function updateBattle(b, keys, dt, audio = null) {
  if (!b || b.paused) return;
  b.time += dt;
  b.shake = Math.max(0, b.shake - dt * 16);

  const windDriftX = Math.cos(b.windAngle) * b.windSpeed * 2.2;
  const windDriftY = Math.sin(b.windAngle) * b.windSpeed * 2.2;

  for (let i = b.messages.length - 1; i >= 0; i--) {
    b.messages[i].life -= dt;
    if (b.messages[i].life <= 0) b.messages.splice(i, 1);
  }

  for (let i = b.particles.length - 1; i >= 0; i--) {
    const pt = b.particles[i];
    if (pt.kind === 'smoke') {
      pt.x += (pt.vx + windDriftX) * dt;
      pt.y += (pt.vy + windDriftY) * dt;
      pt.radius += 11 * dt;
      pt.vx *= 0.94;
      pt.vy *= 0.94;
    } else if (pt.kind === 'geyser') {
      pt.y += pt.vy * dt;
      pt.vy += 45 * dt;
    } else {
      pt.x += pt.vx * dt;
      pt.y += pt.vy * dt;
      pt.vx *= 0.96;
      pt.vy *= 0.96;
    }
    pt.life -= dt;
    if (pt.life <= 0) b.particles.splice(i, 1);
  }

  for (let i = b.debris.length - 1; i >= 0; i--) {
    const dr = b.debris[i];
    dr.x += (dr.vx + windDriftX * 0.25) * dt;
    dr.y += (dr.vy + windDriftY * 0.25) * dt;
    dr.vx *= 0.95;
    dr.vy *= 0.95;
    dr.rot += dr.vRot * dt;
    dr.life -= dt;
    if (dr.life <= 0) b.debris.splice(i, 1);
  }

  for (let i = b.wakes.length - 1; i >= 0; i--) {
    const w = b.wakes[i];
    w.life -= dt;
    w.radius += 7.0 * dt;
    w.alpha = 0.38 * (w.life / w.maxLife);
    if (w.life <= 0) b.wakes.splice(i, 1);
  }

  if (b.finished) {
    if (b.result === 'sunk') {
      b.enemy.sinkT += dt;
      if (b.enemy.sinkT < 4.5 && Math.random() < dt * 10) {
        battleSpawnParticles(
          b,
          b.enemy.x + (Math.random() - 0.5) * 60,
          b.enemy.y + (Math.random() - 0.5) * 35,
          1,
          'splash',
          0,
          Math.PI * 2,
          4,
          16
        );
      }
    }
    return;
  }

  if (b.boardCooldown > 0) b.boardCooldown = Math.max(0, b.boardCooldown - dt);

  // Fuite propre : quitter le cercle de combat (> 1150) pendant 15 s
  if (!b.isSiege && b.hasEnemyShip) {
    const fDist = Math.hypot(b.enemy.x - b.player.x, b.enemy.y - b.player.y);
    if (fDist > 1150) {
      b.fleeTimer = (b.fleeTimer || 0) + dt;
      if (b.fleeTimer >= 15) {
        b.finished = true;
        b.result = 'fled';
        b.summary = 'Distance rompue (15 s hors du cercle) : vous quittez le duel.';
        battlePushMsg(b, `🏳️ ${b.summary}`, '#fde68a');
        if (b.isPvP) b.pvpCallbacks?.onEnd?.('fled');
        return;
      }
    } else if (b.fleeTimer > 0) {
      b.fleeTimer = Math.max(0, b.fleeTimer - dt * 2);
    }
  }

  let pSteer = 0;
  if (keys.has('KeyQ') || keys.has('KeyA') || keys.has('ArrowLeft')) pSteer -= 1;
  if (keys.has('KeyD') || keys.has('ArrowRight')) pSteer += 1;

  battleStepShip(b, b.player, pSteer, dt, audio);
  if (b.isSiege) {
    // Empêche les navires de traverser le môle / quai fortifié
    if (b.player.y < 825) {
      b.player.y = 825;
      b.player.speed *= 0.6;
    }
    // Mise à jour des batteries côtières (tirs de riposte + fumée)
    let totalHp = 0;
    let totalMax = 0;
    let activeCannons = 0;
    for (const fort of b.forts) {
      fort.flash = Math.max(0, (fort.flash || 0) - dt * 4);
      totalMax += fort.maxHp;
      if (fort.hp <= 0) {
        if (Math.random() < dt * 2.5) {
          battleSpawnParticles(b, fort.x + (Math.random() - 0.5) * 44, fort.y + (Math.random() - 0.5) * 28, 1, 'smoke', -Math.PI / 2, 0.8, 10, 30);
        }
        continue;
      }
      totalHp += fort.hp;
      activeCannons += fort.cannons;
      if (fort.hp < fort.maxHp * 0.55 && Math.random() < dt * 3.5) {
        battleSpawnParticles(b, fort.x + (Math.random() - 0.5) * 40, fort.y + (Math.random() - 0.5) * 20, 1, Math.random() < 0.45 ? 'fire' : 'smoke', -Math.PI / 2, 1.0, 12, 34);
      }
      if (b.selfSide === 'attacker') {
        fort.reload -= dt;
        const distP = Math.hypot(b.player.x - fort.x, b.player.y - fort.y);
        if (fort.reload <= 0 && distP < 1050) {
          fort.reload = fort.reloadTime;
          fort.flash = 1.0;
          const aimAng = Math.atan2(b.player.y - fort.y, b.player.x - fort.x);
          const shots = Math.min(3, Math.max(1, Math.ceil(fort.cannons / 2)));
          for (let k = 0; k < shots; k++) {
            const ang = aimAng + (Math.random() - 0.5) * 0.14;
            const rng = battleClamp(distP * (0.9 + Math.random() * 0.2), 200, 960);
            b.projectiles.push({
              owner: 'enemy',
              ownerId: fort.id,
              ownerSide: 'defender',
              ammoId: 'boulet',
              dmgScale: 0.72,
              x: fort.x + Math.cos(ang) * (fort.r + 6),
              y: fort.y + Math.sin(ang) * (fort.r + 6),
              vx: Math.cos(ang) * 430,
              vy: Math.sin(ang) * 430,
              dist: 0,
              targetRange: rng,
              maxRange: 980,
              rot: 0,
            });
          }
          battleSpawnParticles(b, fort.x, fort.y + 34, 6, 'smoke', aimAng, 0.8, 18, 55);
          battleSpawnParticles(b, fort.x, fort.y + 34, 2, 'flash', aimAng, 0.5, 10, 26);
          audio?.playCannon?.();
        }
      }
    }
    b.enemy.hull = totalHp;
    b.enemy.maxHull = Math.max(1, totalMax);
    b.enemy.cannons = activeCannons;
  } else if (b.isPvP && b.hasEnemyShip) {
    const e = b.enemy;
    e.recoilLeft = Math.max(0, e.recoilLeft - dt * 3.0);
    e.recoilRight = Math.max(0, e.recoilRight - dt * 3.0);
    if (e._netTarget) {
      const nt = e._netTarget;
      const k = Math.min(1, dt * 8.5);
      e.x += (nt.x - e.x) * k;
      e.y += (nt.y - e.y) * k;
      const da = battleNormAngle(nt.angle - e.angle);
      e.angle = battleNormAngle(e.angle + da * k);
      e.speed += (nt.speed - e.speed) * k;
      e.rudder += (nt.rudder - e.rudder) * k;
      e.heel += (nt.heel - e.heel) * k;
      e.yardAngle += (nt.yardAngle - e.yardAngle) * k;
      e.sailState = nt.sailState ?? e.sailState;
      if (nt.hull != null) e.hull = nt.hull;
      if (nt.sails != null) e.sails = nt.sails;
      if (nt.crew != null) e.crew = nt.crew;
    }
    e.wakeTimer -= dt;
    if (e.wakeTimer <= 0 && e.speed > 3.5) {
      e.wakeTimer = 0.18;
      const sternDist = e.hullLen * BATTLE_SHIP_SCALE * 0.78;
      if (b.wakes.length >= BATTLE_MAX_WAKES) b.wakes.shift();
      b.wakes.push({
        x: e.x - Math.cos(e.angle) * sternDist,
        y: e.y - Math.sin(e.angle) * sternDist,
        radius: e.hullWid * BATTLE_SHIP_SCALE * 0.44,
        alpha: 0.38,
        life: 2.3,
        maxLife: 2.3,
        listing: e.hull < e.maxHull * 0.3,
      });
    }
    battleStepPendingVolley(b, e, dt, audio);
    if (e.onFire > 0) {
      e.onFire = Math.max(0, e.onFire - dt);
      if (Math.random() < dt * 8) {
        battleSpawnParticles(b, e.x + (Math.random() - 0.5) * 34, e.y + (Math.random() - 0.5) * 20, 1, Math.random() < 0.55 ? 'fire' : 'smoke', -Math.PI / 2, 1.2, 15, 45);
      }
    }
  } else if (b.hasEnemyShip) {
    const eSteer = battleSteerEnemyAI(b, dt, audio);
    if (!b.finished) battleStepShip(b, b.enemy, eSteer, dt, audio);
  }

  // Mise à jour des autres capitaines ayant rejoint la bataille en direct
  for (const ex of b.extraShips.values()) {
    ex.recoilLeft = Math.max(0, ex.recoilLeft - dt * 3.0);
    ex.recoilRight = Math.max(0, ex.recoilRight - dt * 3.0);
    if (ex._netTarget) {
      const nt = ex._netTarget;
      const k = Math.min(1, dt * 8.5);
      ex.x += (nt.x - ex.x) * k;
      ex.y += (nt.y - ex.y) * k;
      const da = battleNormAngle(nt.angle - ex.angle);
      ex.angle = battleNormAngle(ex.angle + da * k);
      ex.speed += (nt.speed - ex.speed) * k;
      ex.rudder += (nt.rudder - ex.rudder) * k;
      ex.heel += (nt.heel - ex.heel) * k;
      ex.yardAngle += (nt.yardAngle - ex.yardAngle) * k;
      ex.sailState = nt.sailState ?? ex.sailState;
      if (nt.hull != null) ex.hull = nt.hull;
      if (nt.sails != null) ex.sails = nt.sails;
      if (nt.crew != null) ex.crew = nt.crew;
    }
    ex.wakeTimer -= dt;
    if (ex.wakeTimer <= 0 && ex.speed > 3.5) {
      ex.wakeTimer = 0.2;
      const sternDist = ex.hullLen * BATTLE_SHIP_SCALE * 0.78;
      if (b.wakes.length >= BATTLE_MAX_WAKES) b.wakes.shift();
      b.wakes.push({
        x: ex.x - Math.cos(ex.angle) * sternDist,
        y: ex.y - Math.sin(ex.angle) * sternDist,
        radius: ex.hullWid * BATTLE_SHIP_SCALE * 0.42,
        alpha: 0.34,
        life: 2.0,
        maxLife: 2.0,
        listing: ex.hull < ex.maxHull * 0.3,
      });
    }
    battleStepPendingVolley(b, ex, dt, audio);
    if (ex.onFire > 0) {
      ex.onFire = Math.max(0, ex.onFire - dt);
      if (Math.random() < dt * 7) {
        battleSpawnParticles(b, ex.x + (Math.random() - 0.5) * 34, ex.y + (Math.random() - 0.5) * 20, 1, Math.random() < 0.55 ? 'fire' : 'smoke', -Math.PI / 2, 1.2, 15, 45);
      }
    }
  }

  // Collision navire-à-navire
  if (b.hasEnemyShip) {
    const sdx = b.enemy.x - b.player.x;
    const sdy = b.enemy.y - b.player.y;
    const sDist = Math.hypot(sdx, sdy);
    if (sDist < 68 && sDist > 0.01) {
      const nx = sdx / sDist;
      const ny = sdy / sDist;
      const push = (68 - sDist) * 0.5;
      b.player.x -= nx * push;
      b.player.y -= ny * push;
      b.enemy.x += nx * push;
      b.enemy.y += ny * push;
      const relSpeed = Math.abs(b.player.speed - b.enemy.speed);
      if (relSpeed > 8) {
        const bump = Math.max(1, Math.round(relSpeed * 0.14));
        b.player.hull = Math.max(0, b.player.hull - bump);
        if (!b.isPvP) b.enemy.hull = Math.max(0, b.enemy.hull - bump);
        battleSpawnParticles(b, (b.player.x + b.enemy.x) / 2, (b.player.y + b.enemy.y) / 2, 6, 'splinter');
        battleSpawnDebris(b, (b.player.x + b.enemy.x) / 2, (b.player.y + b.enemy.y) / 2, 1);
        audio?.playExplosion?.();
      }
    }
  }

  // Projectiles avec trajectoire parabolique, ricochets, pénétration, tir en enfilade & forts côtiers
  for (let i = b.projectiles.length - 1; i >= 0; i--) {
    const pr = b.projectiles[i];
    const stepX = pr.vx * dt;
    const stepY = pr.vy * dt;
    pr.x += stepX;
    pr.y += stepY;
    const stepLen = Math.hypot(stepX, stepY);
    pr.dist += stepLen;
    pr.rot += dt * 11;

    const arcT = battleClamp(pr.dist / Math.max(1, pr.targetRange), 0, 1);
    const height = Math.sin(arcT * Math.PI) * (pr.ammoId === 'boulet' ? 30 : 20);

    let hit = false;
    for (const rock of b.rocks) {
      if (Math.hypot(pr.x - rock.x, pr.y - rock.y) < rock.r) {
        hit = true;
        battleSpawnParticles(b, pr.x, pr.y, 4, 'smoke', 0, Math.PI * 2, 10, 40);
        break;
      }
    }

    // Impact sur les batteries portuaires (mode Siège)
    if (!hit && b.isSiege && pr.ownerSide === 'attacker' && height < 28) {
      for (const fort of b.forts) {
        if (fort.hp <= 0) continue;
        if (Math.hypot(pr.x - fort.x, pr.y - fort.y) <= fort.r + 14) {
          hit = true;
          const ammo = BATTLE_AMMO[pr.ammoId] || BATTLE_AMMO.boulet;
          const mult = (ammo.id === 'boulet' ? 1.15 : 0.35) * (pr.dmgScale || 1.0);
          if (pr.owner === 'player') {
            const dmg = Math.round(ammo.hull * mult * (0.9 + Math.random() * 0.25));
            fort.hp = Math.max(0, fort.hp - dmg);
            b.shake = Math.max(b.shake, fort.hp <= 0 ? 8.5 : 3.2);
            if (fort.hp <= 0) {
              battlePushMsg(b, `💥 ${fort.name} DÉTRUITE !`, '#86efac');
              battleSpawnParticles(b, fort.x, fort.y, 20, 'smoke', 0, Math.PI * 2, 22, 85);
              battleSpawnDebris(b, fort.x, fort.y, 6);
            }
            b.pvpCallbacks?.onFortHit?.({ fortId: fort.id, dmg, hp: fort.hp });
          }
          battleSpawnParticles(b, pr.x, pr.y, 6, 'splinter');
          battleSpawnParticles(b, pr.x, pr.y, 4, 'smoke', 0, Math.PI * 2, 10, 40);
          audio?.playExplosion?.();
          break;
        }
      }
    }

    // Impact sur les navires participants supplémentaires (rejoints en direct)
    if (!hit && height < 22 && pr.owner === 'player' && b.extraShips.size > 0) {
      for (const ex of b.extraShips.values()) {
        if (ex.side === b.selfSide || ex.hull <= 0) continue;
        const dx = pr.x - ex.x;
        const dy = pr.y - ex.y;
        const cosA = Math.cos(-ex.angle);
        const sinA = Math.sin(-ex.angle);
        const lx = dx * cosA - dy * sinA;
        const ly = dx * sinA + dy * cosA;
        const halfL = ex.hullLen * BATTLE_SHIP_SCALE;
        const halfW = ex.hullWid * BATTLE_SHIP_SCALE * (pr.ammoId === 'chaine' ? 1.45 : 1.05);
        if ((lx * lx) / (halfL * halfL) + (ly * ly) / (halfW * halfW) <= 1.0) {
          hit = true;
          const ammo = BATTLE_AMMO[pr.ammoId] || BATTLE_AMMO.boulet;
          const hullDmg = ammo.hull * (pr.dmgScale || 1.0);
          const sailDmg = ammo.sail * (pr.dmgScale || 1.0);
          ex.hull = Math.max(0, ex.hull - hullDmg);
          ex.sails = Math.max(0, ex.sails - sailDmg);
          b.pvpCallbacks?.onHit?.({
            targetId: ex.id,
            hullDmg: Math.round(hullDmg * 10) / 10,
            sailDmg: Math.round(sailDmg * 10) / 10,
            crewDmg: ammo.id === 'mitraille' ? 2 : 0,
            isCrit: false,
            isRake: false,
            isRicochet: false,
            isLeak: Math.random() < 0.18,
            lx,
            ly,
            ammoId: ammo.id,
          });
          battleSpawnParticles(b, pr.x, pr.y, 6, 'splinter');
          audio?.playExplosion?.();
          break;
        }
      }
    }

    if (!hit && height < 22) {
      // Pas de tir allié sur le joueur
      const isFriendlyShot = pr.owner !== 'player' && pr.ownerSide && pr.ownerSide === b.selfSide;
      const target = pr.owner === 'player' ? (b.hasEnemyShip ? b.enemy : null) : isFriendlyShot ? null : b.player;
      if (target) {
        const dx = pr.x - target.x;
        const dy = pr.y - target.y;
        const cosA = Math.cos(-target.angle);
        const sinA = Math.sin(-target.angle);
        const lx = dx * cosA - dy * sinA;
        const ly = dx * sinA + dy * cosA;
        const halfL = target.hullLen * BATTLE_SHIP_SCALE;
        const halfW = target.hullWid * BATTLE_SHIP_SCALE * (pr.ammoId === 'chaine' ? 1.45 : 1.05);

        if ((lx * lx) / (halfL * halfL) + (ly * ly) / (halfW * halfW) <= 1.0) {
          hit = true;
          const ammo = BATTLE_AMMO[pr.ammoId] || BATTLE_AMMO.boulet;
          // En PvP, seul le tireur calcule et applique autoritativement ses coups sur la cible
          if (b.isPvP && !b.isSiege && pr.owner === 'enemy') {
            battleSpawnParticles(b, pr.x, pr.y, 5, 'splinter');
            battleSpawnParticles(b, pr.x, pr.y, 3, 'smoke', 0, Math.PI * 2, 10, 35);
          } else {
            const ownerMult = (pr.owner === 'enemy' ? 0.78 : 1.0) * (pr.dmgScale || 1.0);
            const vMag = Math.hypot(pr.vx, pr.vy) || 1;
            const hitDot = Math.abs((pr.vx / vMag) * Math.cos(target.angle) + (pr.vy / vMag) * Math.sin(target.angle));
            const penMult = battleClamp(1.18 - (pr.dist / Math.max(1, ammo.range)) * 0.50, 0.65, 1.18);

            let hullMult = 1.0;
            let crewMult = 1.0;
            const isRake = hitDot > 0.78;
            const isRicochet = !isRake && ammo.id === 'boulet' && hitDot > 0.44 && pr.dist > 220 && Math.random() < 0.40;
            const isCrit = !isRicochet && Math.random() < 0.09;

            if (isRake) {
              hullMult = 1.65;
              crewMult = 2.2;
              battlePushMsg(b, '💥 TIR EN ENFILADE ! Dégâts dévastateurs !', pr.owner === 'player' ? '#fde047' : '#f87171');
            } else if (isRicochet) {
              hullMult = 0.30;
              crewMult = 0.25;
              if (pr.owner === 'player') battlePushMsg(b, '⚡ Ricochet sur la coque !', '#cbd5e1');
            }

            const critMult = isCrit ? 1.7 : 1.0;
            const hullDmg = ammo.hull * ownerMult * penMult * hullMult * critMult;
            const sailDmg = ammo.sail * ownerMult * (isRicochet ? 0.5 : 1.0) * critMult;
            const crewDmg =
              Math.random() < ammo.crew * 0.48 * ownerMult * crewMult || ammo.id === 'mitraille' || isRake
                ? Math.max(0, Math.round(ammo.crew * ownerMult * crewMult * (0.7 + Math.random() * 0.6)))
                : 0;

            target.hull = Math.max(0, target.hull - hullDmg);
            target.sails = Math.max(0, target.sails - sailDmg);
            if (crewDmg > 0) {
              target.crew = Math.max(target.isPlayer ? 1 : 0, target.crew - crewDmg);
            }

            const isLeak = !isRicochet && ammo.id === 'boulet' && (isRake || isCrit || Math.random() < 0.22);
            if (isCrit) {
              target.onFire = 5.0;
              b.shake = Math.max(b.shake, 7.5);
              if (pr.owner === 'player') battlePushMsg(b, `🔥 COUP CRITIQUE ! ${target.name} est en feu !`, '#fb923c');
              else battlePushMsg(b, '🔥 Coup critique ! Incendie à bord ! [F] Éteindre', '#f87171');
            } else {
              b.shake = Math.max(b.shake, isRake ? 6.0 : isRicochet ? 1.5 : 2.8);
            }
            if (isLeak) {
              target.leaking = Math.min(100, (target.leaking || 0) + (isRake ? 32 : 20));
              if (target.isPlayer) battlePushMsg(b, '💦 Voie d’eau ouverte ! [R] Pomper la cale', '#7dd3fc');
            }

            battleCheckMastBreakage(b, target, audio);

            if (ammo.id === 'chaine') {
              if (target.sailHoles.length < 18) target.sailHoles.push({ x: lx * 0.65, y: ly * 0.65, r: 4 + Math.random() * 4 });
            } else {
              if (target.scorchMarks.length < 18) target.scorchMarks.push({ x: lx * 0.8, y: ly * 0.8, r: 3.5 + Math.random() * 3.5 });
              if (isCrit || isRake || Math.random() < 0.35) battleSpawnDebris(b, pr.x, pr.y, 1);
            }

            if (b.isPvP && pr.owner === 'player' && target.id) {
              b.pvpCallbacks?.onHit?.({
                targetId: target.id,
                hullDmg: Math.round(hullDmg * 10) / 10,
                sailDmg: Math.round(sailDmg * 10) / 10,
                crewDmg,
                isCrit,
                isRake,
                isRicochet,
                isLeak,
                lx,
                ly,
                ammoId: ammo.id,
              });
            }

            battleSpawnParticles(b, pr.x, pr.y, isRake || isCrit ? 12 : isRicochet ? 3 : 6, isRicochet ? 'flash' : 'splinter');
            battleSpawnParticles(b, pr.x, pr.y, 4, 'smoke', 0, Math.PI * 2, 12, 42);
            audio?.playExplosion?.();
          }
        }
      }
    }

    if (hit) {
      b.projectiles.splice(i, 1);
    } else if (pr.dist >= pr.targetRange) {
      battleSpawnParticles(b, pr.x, pr.y, 1, 'geyser');
      battleSpawnParticles(b, pr.x, pr.y, 4, 'splash', 0, Math.PI * 2, 6, 20);
      b.projectiles.splice(i, 1);
    }
  }

  // Caméra fluide centrée joueur (72%) / cible (28%)
  const targetCamX = b.isSiege ? b.player.x * 0.72 + (BATTLE_ARENA.w / 2) * 0.28 : b.player.x * 0.72 + b.enemy.x * 0.28;
  const targetCamY = b.isSiege ? b.player.y * 0.65 + 780 * 0.35 : b.player.y * 0.72 + b.enemy.y * 0.28;
  const maxOff = 360;
  const clampedCamX = battleClamp(targetCamX, b.player.x - maxOff, b.player.x + maxOff);
  const clampedCamY = battleClamp(targetCamY, b.player.y - maxOff, b.player.y + maxOff);
  b.camX += (clampedCamX - b.camX) * Math.min(1, dt * 4.5);
  b.camY += (clampedCamY - b.camY) * Math.min(1, dt * 4.5);

  b.selectedSide =
    Math.cos(b.player.angle) * (b.mouseWorldY - b.player.y) -
      Math.sin(b.player.angle) * (b.mouseWorldX - b.player.x) >=
    0
      ? 'right'
      : 'left';

  // Conditions de fin
  const distBetween = Math.hypot(b.enemy.x - b.player.x, b.enemy.y - b.player.y);
  if (!b.finished) {
    if (b.isSiege && b.forts.length > 0 && b.forts.every((f) => f.hp <= 0)) {
      b.finished = true;
      b.result = 'port_captured';
      b.summary = `CONQUÊTE ! Toutes les défenses de ${b.portName || 'ce port'} sont détruites !`;
      b.shake = Math.max(b.shake, 11);
      battlePushMsg(b, `🏴 ${b.summary}`, '#86efac');
      audio?.playBell?.();
      if (b.battleId) b.pvpCallbacks?.onEnd?.('port_captured');
    } else if (!b.isSiege && b.hasEnemyShip && b.enemy.hull <= 0) {
      b.finished = true;
      b.result = 'sunk';
      b.summary = `VICTOIRE ! ${b.enemy.name} sombre sous vos bordées !`;
      b.shake = Math.max(b.shake, 10);
      battlePushMsg(b, `💥 ${b.summary}`, '#86efac');
      battleSpawnParticles(b, b.enemy.x, b.enemy.y, 24, 'smoke', 0, Math.PI * 2, 20, 85);
      battleSpawnParticles(b, b.enemy.x, b.enemy.y, 16, 'splinter');
      battleSpawnDebris(b, b.enemy.x, b.enemy.y, 8);
      audio?.playExplosion?.();
      audio?.playBell?.();
      if (b.isPvP) b.pvpCallbacks?.onEnd?.('sunk');
    } else if (!b.isSiege && !b.isPvP && (b.enemy.crew <= 0 || (b.enemy.type === 'merchant' && b.enemy.hull < b.enemy.maxHull * 0.15))) {
      b.finished = true;
      b.result = 'captured';
      b.summary = `${b.enemy.name} amène son pavillon et se rend ! Butin majoré (+50%) !`;
      battlePushMsg(b, `🏳️ ${b.summary}`, '#86efac');
      audio?.playBell?.();
    } else if (b.player.hull <= 0) {
      b.finished = true;
      b.result = 'defeat';
      b.summary = `Votre navire a été coulé par ${b.enemy.name}...`;
      battlePushMsg(b, `💥 ${b.summary}`, '#fca5a5');
      audio?.playExplosion?.();
      if (b.isPvP || b.battleId) b.pvpCallbacks?.onEnd?.('defeat');
    } else if (
      b.player.x < 0 ||
      b.player.x > BATTLE_ARENA.w ||
      b.player.y < 0 ||
      b.player.y > BATTLE_ARENA.h ||
      (!b.isSiege && distBetween > BATTLE_FLEE_DIST)
    ) {
      b.finished = true;
      b.result = 'fled';
      b.summary = 'Vous avez rompu l’engagement et regagné la haute mer.';
      if (b.isPvP || b.battleId) b.pvpCallbacks?.onEnd?.('fled');
    } else if (
      !b.isSiege &&
      b.enemy.type === 'merchant' &&
      (b.enemy.x < 0 || b.enemy.x > BATTLE_ARENA.w || b.enemy.y < 0 || b.enemy.y > BATTLE_ARENA.h)
    ) {
      b.finished = true;
      b.result = 'enemy_fled';
      b.summary = `${b.enemy.name} s’est échappé hors de la zone de combat !`;
    }
  }
}

function battleStepPendingVolley(b, ship, dt, audio) {
  for (let i = ship.pendingVolley.length - 1; i >= 0; i--) {
    const shot = ship.pendingVolley[i];
    shot.delay -= dt;
    if (shot.delay <= 0) {
      ship.pendingVolley.splice(i, 1);
      const ammo = BATTLE_AMMO[shot.ammoId] || BATTLE_AMMO.boulet;
      const sideSign = shot.side === 'right' ? 1 : -1;
      if (shot.side === 'right') ship.recoilRight = 1.0;
      else ship.recoilLeft = 1.0;

      const broadAngle = ship.angle + sideSign * (Math.PI / 2);
      const gunDist = ship.hullWid * BATTLE_SHIP_SCALE * 0.92;
      const cosA = Math.cos(ship.angle);
      const sinA = Math.sin(ship.angle);
      const sx = ship.x + cosA * shot.offsetX - sinA * sideSign * gunDist;
      const sy = ship.y + sinA * shot.offsetX + cosA * sideSign * gunDist;
      const spread = (Math.random() - 0.5) * 0.068;
      const fireAngle = broadAngle + spread;
      const maxEffRange = ammo.range * battleHeelRangeModifier(ship, shot.side);
      const scatteredRange = battleClamp(
        (shot.targetRange || maxEffRange * 0.72) * (0.92 + Math.random() * 0.16),
        105,
        maxEffRange * 1.05
      );

      b.projectiles.push({
        owner: ship.isPlayer ? 'player' : 'enemy',
        ownerId: ship.id || null,
        ownerSide: ship.side || 'defender',
        ammoId: ammo.id,
        dmgScale: shot.dmgScale || 1.0,
        x: sx,
        y: sy,
        vx: Math.cos(fireAngle) * ammo.speed,
        vy: Math.sin(fireAngle) * ammo.speed,
        dist: 0,
        targetRange: scatteredRange,
        maxRange: ammo.range,
        rot: Math.random() * Math.PI * 2,
      });

      b.shake = Math.max(b.shake, 1.9);
      battleSpawnParticles(b, sx, sy, 2, 'flash', fireAngle, 0.5, 8, 28);
      battleSpawnParticles(b, sx, sy, shot.single ? 4 : 6, 'smoke', fireAngle, 0.72, 18, 62);
      if (i === 0 && !ship.isPlayer) audio?.playCannon?.();
    }
  }
}

export function applyRemoteBattleState(b, data) {
  if (!b || !data) return;
  const fromId = data.fromId || null;
  let targetShip = null;
  if (fromId && b.extraShips.has(fromId)) {
    targetShip = b.extraShips.get(fromId);
  } else if (b.enemy?.isRemotePlayer && (!fromId || b.enemy.id === fromId)) {
    targetShip = b.enemy;
  } else if (fromId) {
    targetShip = addBattleParticipant(b, { id: fromId, ...data });
  }
  if (!targetShip) return;
  targetShip._netTarget = {
    x: Number(data.x ?? targetShip.x),
    y: Number(data.y ?? targetShip.y),
    angle: Number(data.angle ?? targetShip.angle),
    speed: Number(data.speed ?? 0),
    rudder: Number(data.rudder ?? 0),
    heel: Number(data.heel ?? 0),
    yardAngle: Number(data.yardAngle ?? 0),
    sailState: Number(data.sailState ?? 2),
    hull: data.hull != null ? Number(data.hull) : undefined,
    sails: data.sails != null ? Number(data.sails) : undefined,
    crew: data.crew != null ? Number(data.crew) : undefined,
  };
}

export function applyRemoteBattleFire(b, data, audio = null) {
  if (!b || !data) return;
  const fromId = data.fromId || null;
  const shooter = fromId && b.extraShips.has(fromId) ? b.extraShips.get(fromId) : b.enemy?.isRemotePlayer ? b.enemy : null;
  if (!shooter) return;
  shooter.ammo = data.ammoId || 'boulet';
  battleQueueBroadside(shooter, data.side === 'left' ? 'left' : 'right', Number(data.targetRange || 420), Boolean(data.single));
  audio?.playCannon?.();
}

export function applyRemoteFortHit(b, data, audio = null) {
  if (!b || !b.isSiege || !data) return;
  const fort = b.forts.find((f) => f.id === data.fortId);
  if (!fort || fort.hp <= 0) return;
  fort.hp = data.hp != null ? Math.max(0, Number(data.hp)) : Math.max(0, fort.hp - Number(data.dmg || 0));
  battleSpawnParticles(b, fort.x, fort.y, fort.hp <= 0 ? 18 : 6, fort.hp <= 0 ? 'smoke' : 'splinter');
  if (fort.hp <= 0) battlePushMsg(b, `💥 ${fort.name} détruite par un allié !`, '#86efac');
  audio?.playExplosion?.();
}

export function applyRemoteBattleHit(b, data, audio = null) {
  if (!b || !data || b.finished) return;
  const p = b.player;
  p.hull = Math.max(0, p.hull - Number(data.hullDmg || 0));
  p.sails = Math.max(0, p.sails - Number(data.sailDmg || 0));
  if (Number(data.crewDmg || 0) > 0) {
    p.crew = Math.max(1, p.crew - Number(data.crewDmg));
  }
  if (data.isCrit) {
    p.onFire = 5.0;
    battlePushMsg(b, '🔥 Coup critique ! Incendie à bord ! [F] Éteindre', '#f87171');
  } else if (data.isRake) {
    battlePushMsg(b, '💥 TIR EN ENFILADE subi !', '#f87171');
  }
  if (data.isLeak) {
    p.leaking = Math.min(100, (p.leaking || 0) + (data.isRake ? 32 : 20));
    battlePushMsg(b, '💦 Voie d’eau ouverte ! [R] Pomper la cale', '#7dd3fc');
  }
  b.shake = Math.max(b.shake, data.isCrit ? 7.5 : data.isRake ? 6.0 : data.isRicochet ? 1.5 : 2.8);
  battleCheckMastBreakage(b, p, audio);
  if (data.ammoId === 'chaine') {
    if (p.sailHoles.length < 18) p.sailHoles.push({ x: (data.lx || 0) * 0.65, y: (data.ly || 0) * 0.65, r: 4 + Math.random() * 4 });
  } else {
    if (p.scorchMarks.length < 18) p.scorchMarks.push({ x: (data.lx || 0) * 0.8, y: (data.ly || 0) * 0.8, r: 3.5 + Math.random() * 3.5 });
  }
  battleSpawnParticles(b, p.x, p.y, data.isRake || data.isCrit ? 10 : 5, data.isRicochet ? 'flash' : 'splinter');
  audio?.playExplosion?.();
  if (p.hull <= 0) {
    b.finished = true;
    b.result = 'defeat';
    b.summary = `Votre navire a été coulé...`;
    battlePushMsg(b, `💥 ${b.summary}`, '#fca5a5');
    b.pvpCallbacks?.onEnd?.('defeat');
  }
}

export function handleRemoteBattleEnd(b, result, reason = '') {
  if (!b || (!b.isPvP && !b.battleId) || b.finished) return;
  b.finished = true;
  if (result === 'port_captured') {
    b.result = 'port_captured';
    b.summary = `SIÈGE TERMINÉ ! ${b.portName || 'Le port'} a été conquis !`;
  } else if (reason === 'opponent_left' || result === 'fled') {
    b.result = 'enemy_fled';
    b.summary = reason === 'opponent_left'
      ? `${b.enemy.name} a quitté la bataille.`
      : `${b.enemy.name} a rompu l’engagement !`;
  } else if (result === 'defeat') {
    b.result = 'sunk';
    b.summary = `VICTOIRE PvP ! ${b.enemy.name} sombre sous vos bordées !`;
  } else if (result === 'sunk') {
    b.result = 'defeat';
    b.summary = `Votre navire a été coulé par ${b.enemy.name}...`;
  } else {
    b.result = result || 'fled';
    b.summary = 'Bataille terminée.';
  }
  battlePushMsg(b, `⚔️ ${b.summary}`, b.result === 'sunk' || b.result === 'port_captured' ? '#86efac' : '#fde68a');
}

function battleDrawJollyRoger(ctx, x, y, w, h, wave) {
  ctx.save();
  ctx.translate(x, y);
  ctx.fillStyle = '#111827';
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.quadraticCurveTo(w * 0.5, wave, w, wave * 0.5);
  ctx.lineTo(w, h + wave * 0.5);
  ctx.quadraticCurveTo(w * 0.5, h + wave, 0, h);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = 'rgba(248, 250, 252, 0.3)';
  ctx.lineWidth = 1;
  ctx.stroke();

  ctx.strokeStyle = '#f8fafc';
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(w * 0.25, h * 0.25 + wave * 0.4);
  ctx.lineTo(w * 0.75, h * 0.75 + wave * 0.4);
  ctx.moveTo(w * 0.75, h * 0.25 + wave * 0.4);
  ctx.lineTo(w * 0.25, h * 0.75 + wave * 0.4);
  ctx.stroke();

  ctx.fillStyle = '#f8fafc';
  ctx.beginPath();
  ctx.arc(w * 0.5, h * 0.46 + wave * 0.45, Math.min(w, h) * 0.22, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function battleDrawShipWithDetails(ctx, ship, t) {
  ctx.save();
  ctx.translate(ship.x, ship.y);

  const sinkFrac = ship.sinkT > 0 ? battleClamp(ship.sinkT / 4.2, 0, 1) : 0;
  if (sinkFrac > 0) ctx.globalAlpha = Math.max(0.18, 1 - sinkFrac * 0.82);

  ctx.rotate(ship.angle + sinkFrac * 0.45);
  ctx.scale(BATTLE_SHIP_SCALE * (1 - sinkFrac * 0.22), BATTLE_SHIP_SCALE * (1 - sinkFrac * 0.22));

  // Safran du gouvernail mobile à la poupe
  ctx.save();
  ctx.translate(-ship.hullLen * 0.98, 0);
  ctx.rotate(-ship.rudder * 0.58);
  ctx.fillStyle = '#3b2412';
  ctx.fillRect(-5.8, -1.4, 6.2, 2.8);
  ctx.restore();

  drawDetailedSailingShip(ctx, {
    hullLen: ship.hullLen,
    hullWid: ship.hullWid,
    masts: ship.masts,
    sailState: ship.sailState,
    sailRatio: BATTLE_SAIL_FRACS[ship.sailState] ?? 0.68,
    cannonPairs: ship.cannonPairs,
    variant: ship.variant,
    blueprint: ship.blueprint,
    nationId: ship.nationId,
    t,
    heel: ship.heel,
    yardAngle: ship.yardAngle,
    luffing: ship.luffing,
    brokenMasts: ship.brokenMasts,
    detailed: true,
    recoilLeft: ship.recoilLeft,
    recoilRight: ship.recoilRight,
  });

  // Marins animés sur le gaillard avant et la dunette
  const dotCount = Math.min(14, Math.max(1, Math.round(ship.crew / 3)));
  ctx.fillStyle = ship.variant === 'pirate' ? '#fca5a5' : '#fef3c7';
  for (let i = 0; i < dotCount; i++) {
    const onStern = i % 2 === 0;
    const dx = onStern ? -ship.hullLen * 0.52 + ((i * 7) % 10) - 5 : ship.hullLen * 0.34 + ((i * 5) % 8) - 4;
    const dy = (((i * 11) % 9) - 4) * 1.15;
    ctx.beginPath();
    ctx.arc(dx, dy + Math.sin(t * 3 + i) * 0.25, 0.95, 0, Math.PI * 2);
    ctx.fill();
  }

  // Traces d'impacts & trous dans les voiles
  ctx.scale(1 / BATTLE_SHIP_SCALE, 1 / BATTLE_SHIP_SCALE);
  for (const sc of ship.scorchMarks) {
    ctx.fillStyle = 'rgba(20, 14, 10, 0.72)';
    ctx.beginPath();
    ctx.arc(sc.x, sc.y, sc.r, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(249, 115, 22, 0.45)';
    ctx.lineWidth = 1;
    ctx.stroke();
  }
  for (const hole of ship.sailHoles) {
    ctx.fillStyle = 'rgba(15, 23, 42, 0.78)';
    ctx.beginPath();
    ctx.arc(hole.x, hole.y, hole.r, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();

  // Pavillon de poupe bien droit
  if (sinkFrac < 0.8) {
    const sternX = ship.x - Math.cos(ship.angle) * (ship.hullLen * BATTLE_SHIP_SCALE * 0.72);
    const sternY = ship.y - Math.sin(ship.angle) * (ship.hullLen * BATTLE_SHIP_SCALE * 0.72);
    ctx.save();
    ctx.translate(sternX, sternY);
    if (sinkFrac > 0) ctx.globalAlpha = 1 - sinkFrac;
    ctx.strokeStyle = '#2d1e12';
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(0, -34);
    ctx.stroke();
    if (ship.variant === 'pirate') {
      battleDrawJollyRoger(ctx, 1, -34, 28, 17, Math.sin(t * 5.4) * 2.2);
    } else {
      drawNationFlag(ctx, 1, -34, 28, 17, ship.nationId || 'france', t * 5.4 + ship.x * 0.01);
    }
    ctx.restore();
  }

  // Barre de PV et nom au-dessus de l'ennemi
  if (!ship.isPlayer && sinkFrac < 0.9) {
    const hpRatio = battleClamp(ship.hull / Math.max(1, ship.maxHull), 0, 1);
    ctx.save();
    ctx.translate(ship.x, ship.y - ship.hullWid * BATTLE_SHIP_SCALE - 38);
    ctx.fillStyle = 'rgba(15, 23, 42, 0.86)';
    ctx.fillRect(-48, 0, 96, 8);
    ctx.fillStyle = hpRatio > 0.5 ? '#22c55e' : hpRatio > 0.25 ? '#f59e0b' : '#ef4444';
    ctx.fillRect(-47, 1, 94 * hpRatio, 6);
    ctx.font = 'bold 12px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillStyle = '#fff5d6';
    ctx.strokeStyle = 'rgba(0,0,0,0.75)';
    ctx.lineWidth = 3;
    const label = `${ship.type === 'pirate' ? '☠️ ' : ship.type === 'warship' || ship.isRemotePlayer || ship.side ? '⚔️ ' : '⛵ '}${ship.name}`;
    ctx.strokeText(label, 0, -6);
    ctx.fillText(label, 0, -6);
    ctx.restore();
  }
}

function battleDrawPointOfSail(shipAngle, windAngle) {
  const windFrom = battleNormAngle(windAngle + Math.PI);
  const diffFromWind = Math.abs(battleNormAngle(shipAngle - windFrom));
  if (diffFromWind < 0.66) return { label: 'Vent debout', color: '#fca5a5' };
  const diff = Math.abs(battleNormAngle(shipAngle - windAngle));
  if (diff < 0.55) return { label: 'Vent arrière', color: '#86efac' };
  if (diff < 1.5) return { label: 'Largue', color: '#fde047' };
  return { label: 'Au près', color: '#fdba74' };
}

function battleDrawHUDPanel(ctx, x, y, w, h) {
  const grad = ctx.createLinearGradient(x, y, x, y + h);
  grad.addColorStop(0, 'rgba(19, 24, 31, 0.86)');
  grad.addColorStop(1, 'rgba(11, 15, 20, 0.91)');
  ctx.fillStyle = grad;
  ctx.strokeStyle = 'rgba(212, 179, 108, 0.45)';
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, 10);
  ctx.fill();
  ctx.stroke();

  // Reflet spéculaire supérieur discret
  ctx.strokeStyle = 'rgba(255, 243, 214, 0.14)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(x + 10, y + 1);
  ctx.lineTo(x + w - 10, y + 1);
  ctx.stroke();
}

function battleDrawStatBar(ctx, x, y, w, label, val, max, color) {
  const ratio = battleClamp(val / Math.max(1, max), 0, 1);
  ctx.font = '600 10px Inter, system-ui, sans-serif';
  ctx.fillStyle = '#ddd1ba';
  ctx.textAlign = 'left';
  ctx.fillText(label, x, y);
  ctx.textAlign = 'right';
  ctx.fillText(`${Math.round(val)}/${Math.round(max)}`, x + w, y);
  ctx.fillStyle = 'rgba(255, 255, 255, 0.12)';
  ctx.beginPath();
  ctx.roundRect(x, y + 4, w, 5, 3);
  ctx.fill();
  if (ratio > 0) {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.roundRect(x, y + 4, Math.max(4, w * ratio), 5, 3);
    ctx.fill();
  }
}

function battleDrawMinimap(ctx, W, H, b) {
  const mw = 166;
  const mh = 112;
  const mx = W - mw - 16;
  const my = H - mh - 42;
  const sx = mw / BATTLE_ARENA.w;
  const sy = mh / BATTLE_ARENA.h;

  battleDrawHUDPanel(ctx, mx, my, mw, mh);
  ctx.save();
  ctx.beginPath();
  ctx.rect(mx + 3, my + 3, mw - 6, mh - 6);
  ctx.clip();
  ctx.fillStyle = 'rgba(9, 34, 52, 0.90)';
  ctx.fillRect(mx + 3, my + 3, mw - 6, mh - 6);

  // Côtes directionnelles (si combat côtier)
  const pal = BATTLE_BIOME_PALETTES[b.biome] || BATTLE_BIOME_PALETTES.temperate;
  for (const coast of b.coastlines) {
    ctx.fillStyle = pal.landFill;
    ctx.strokeStyle = pal.shore;
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    coast.poly.forEach((pt, idx) => {
      const px = mx + pt.x * sx;
      const py = my + pt.y * sy;
      if (idx === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    });
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  }

  // Récifs côtiers
  ctx.fillStyle = '#a8a29e';
  for (const r of b.rocks) {
    ctx.beginPath();
    ctx.arc(mx + r.x * sx, my + r.y * sy, Math.max(2.0, r.r * sx), 0, Math.PI * 2);
    ctx.fill();
  }

  // Fortifications portuaires (si mode Siège)
  if (b.isSiege && b.forts?.length) {
    ctx.fillStyle = '#9ca3af';
    ctx.fillRect(mx + 3, my + 3, mw - 6, 14);
    for (const fort of b.forts) {
      ctx.fillStyle = fort.hp > 0 ? '#f97316' : '#4b5563';
      ctx.fillRect(mx + battleClamp(fort.x * sx, 6, mw - 6) - 3, my + battleClamp(fort.y * sy, 6, mh - 6) - 3, 6, 6);
    }
  }

  // Ennemi principal (rouge)
  if (b.hasEnemyShip) {
    ctx.fillStyle = '#ef4444';
    ctx.beginPath();
    ctx.arc(mx + battleClamp(b.enemy.x * sx, 4, mw - 4), my + battleClamp(b.enemy.y * sy, 4, mh - 4), 4, 0, Math.PI * 2);
    ctx.fill();
  }

  // Navires supplémentaires rejoints en direct (cyan allié / rouge ennemi)
  for (const ex of b.extraShips.values()) {
    ctx.fillStyle = ex.side === b.selfSide ? '#38bdf8' : '#f87171';
    ctx.beginPath();
    ctx.arc(mx + battleClamp(ex.x * sx, 4, mw - 4), my + battleClamp(ex.y * sy, 4, mh - 4), 3.4, 0, Math.PI * 2);
    ctx.fill();
  }

  // Joueur (or)
  const px = mx + battleClamp(b.player.x * sx, 4, mw - 4);
  const py = my + battleClamp(b.player.y * sy, 4, mh - 4);
  ctx.save();
  ctx.translate(px, py);
  ctx.rotate(b.player.angle);
  ctx.fillStyle = '#facc15';
  ctx.beginPath();
  ctx.moveTo(6, 0);
  ctx.lineTo(-4, -3.5);
  ctx.lineTo(-4, 3.5);
  ctx.closePath();
  ctx.fill();
  ctx.restore();

  // Flèche vent miniature
  ctx.save();
  ctx.translate(mx + 16, my + 16);
  ctx.rotate(b.windAngle);
  ctx.strokeStyle = '#93c5fd';
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(-6, 0);
  ctx.lineTo(6, 0);
  ctx.lineTo(3, -2.5);
  ctx.moveTo(6, 0);
  ctx.lineTo(3, 2.5);
  ctx.stroke();
  ctx.restore();
  ctx.restore();
}

function battleDrawPortSiegeForts(ctx, b, t) {
  if (!b.isSiege || !b.forts?.length) return;
  const wallY = 670;
  const cx = BATTLE_ARENA.w / 2;

  // Haut-fond turquoise devant le môle
  ctx.fillStyle = 'rgba(56, 198, 214, 0.20)';
  ctx.fillRect(0, wallY - 40, BATTLE_ARENA.w, 165);

  // Ressac blanc le long du quai
  ctx.strokeStyle = `rgba(232, 250, 255, ${0.42 + Math.sin(t * 2.2) * 0.12})`;
  ctx.lineWidth = 10;
  ctx.beginPath();
  ctx.moveTo(0, wallY + 95);
  ctx.lineTo(BATTLE_ARENA.w, wallY + 95);
  ctx.stroke();

  // Terre & esplanade de la citadelle derrière la muraille
  const landGrad = ctx.createLinearGradient(0, 0, 0, wallY + 85);
  landGrad.addColorStop(0, '#3f5a36');
  landGrad.addColorStop(0.75, '#5a6e44');
  landGrad.addColorStop(1, '#c9bb9a');
  ctx.fillStyle = landGrad;
  ctx.fillRect(0, 0, BATTLE_ARENA.w, wallY + 82);

  // Rempart de pierre continu
  ctx.fillStyle = '#9e9583';
  ctx.fillRect(cx - 1400, wallY - 12, 2800, 96);
  ctx.strokeStyle = '#474139';
  ctx.lineWidth = 5;
  ctx.strokeRect(cx - 1400, wallY - 12, 2800, 96);

  // Maisons / toits du port en arrière-plan
  for (let i = -5; i <= 5; i++) {
    const hx = cx + i * 210;
    const hy = wallY - 175 - ((Math.abs(i) * 37) % 90);
    ctx.fillStyle = 'rgba(20, 16, 12, 0.25)';
    ctx.fillRect(hx + 8, hy + 8, 92, 62);
    ctx.fillStyle = '#dfd4be';
    ctx.fillRect(hx, hy, 92, 62);
    ctx.fillStyle = '#9e472d';
    ctx.fillRect(hx - 6, hy - 8, 104, 24);
  }

  // Chaque bastion / batterie destructible
  for (const fort of b.forts) {
    const alive = fort.hp > 0;
    const pct = battleClamp(fort.hp / Math.max(1, fort.maxHp), 0, 1);
    ctx.save();
    ctx.translate(fort.x, fort.y);

    // Ombre portée
    ctx.fillStyle = 'rgba(15, 18, 22, 0.42)';
    ctx.beginPath();
    ctx.arc(10, 12, fort.r + 4, 0, Math.PI * 2);
    ctx.fill();

    // Corps du bastion octogonal en pierre
    ctx.fillStyle = alive ? '#b8ae99' : '#57534e';
    ctx.strokeStyle = alive ? (fort.flash > 0.1 ? '#fef08a' : '#3a342c') : '#292524';
    ctx.lineWidth = 5;
    ctx.beginPath();
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2 + Math.PI / 8;
      const fx = Math.cos(a) * fort.r;
      const fy = Math.sin(a) * fort.r;
      if (i === 0) ctx.moveTo(fx, fy);
      else ctx.lineTo(fx, fy);
    }
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Embrasures de canons vers le sud (la mer)
    if (alive) {
      ctx.fillStyle = '#1f2937';
      const guns = Math.min(4, Math.max(2, Math.ceil(fort.cannons / 2)));
      for (let g = 0; g < guns; g++) {
        const gx = (g - (guns - 1) / 2) * 20;
        ctx.fillRect(gx - 4, fort.r * 0.55, 8, 24);
      }
    }

    // Drapeau national (ou drapeau blanc si détruit)
    drawNationFlag(ctx, 0, -fort.r - 18, 34, 22, alive ? fort.owner : 'unclaimed', t * 3.8 + fort.x * 0.01);
    ctx.fillStyle = '#3f2e1e';
    ctx.fillRect(-2, -fort.r - 18, 3, 28);

    // Barre de vie de la batterie
    const bw = 112;
    ctx.fillStyle = 'rgba(15, 23, 42, 0.85)';
    ctx.fillRect(-bw / 2, fort.r + 18, bw, 12);
    ctx.fillStyle = alive ? (pct > 0.5 ? '#22c55e' : pct > 0.25 ? '#f59e0b' : '#ef4444') : '#64748b';
    ctx.fillRect(-bw / 2 + 2, fort.r + 20, (bw - 4) * pct, 8);
    ctx.font = 'bold 12px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillStyle = '#fef3c7';
    ctx.fillText(alive ? `${fort.name} (${Math.round(fort.hp)}/${fort.maxHp})` : `${fort.name} (Détruite)`, 0, fort.r + 45);
    ctx.restore();
  }
}

function battleDrawCoastlines(ctx, b, t) {
  if (!b.coastlines || b.coastlines.length === 0) return;
  const pal = BATTLE_BIOME_PALETTES[b.biome] || BATTLE_BIOME_PALETTES.temperate;

  for (const coast of b.coastlines) {
    const poly = coast.poly;

    // 1. Haut-fond turquoise extérieur
    ctx.strokeStyle = pal.shelfOuter;
    ctx.lineWidth = 165;
    ctx.lineJoin = 'round';
    ctx.beginPath();
    poly.forEach((pt, i) => (i === 0 ? ctx.moveTo(pt.x, pt.y) : ctx.lineTo(pt.x, pt.y)));
    ctx.closePath();
    ctx.stroke();

    // 2. Eau peu profonde turquoise
    ctx.strokeStyle = pal.shelfInner;
    ctx.lineWidth = 82;
    ctx.stroke();

    // 3. Ressac blanc animé
    const foamW = 16 + Math.sin(t * 2.1) * 6;
    ctx.strokeStyle = 'rgba(232, 250, 255, 0.50)';
    ctx.lineWidth = foamW;
    ctx.stroke();

    // 4. Rivage / grève sableuse
    ctx.fillStyle = pal.shore;
    ctx.beginPath();
    poly.forEach((pt, i) => (i === 0 ? ctx.moveTo(pt.x, pt.y) : ctx.lineTo(pt.x, pt.y)));
    ctx.closePath();
    ctx.fill();

    // 5. Terres / falaises intérieures
    ctx.fillStyle = pal.landFill;
    ctx.strokeStyle = pal.cliffDark;
    ctx.lineWidth = 5;
    ctx.beginPath();
    coast.innerPoly.forEach((pt, i) => (i === 0 ? ctx.moveTo(pt.x, pt.y) : ctx.lineTo(pt.x, pt.y)));
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // 6. Végétation côtière / palmiers
    for (const tr of coast.trees) {
      ctx.fillStyle = 'rgba(18, 22, 16, 0.28)';
      ctx.beginPath(); ctx.arc(tr.x + 5, tr.y + 5, tr.r, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = pal.treeDark;
      ctx.beginPath(); ctx.arc(tr.x, tr.y, tr.r, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = pal.treeLight;
      ctx.beginPath(); ctx.arc(tr.x - 3, tr.y - 3, tr.r * 0.58, 0, Math.PI * 2); ctx.fill();
    }

    // 7. Tour de guet sur le cap
    const tw = coast.tower;
    if (tw) {
      ctx.save();
      ctx.translate(tw.x, tw.y);
      ctx.fillStyle = 'rgba(18, 16, 12, 0.35)';
      ctx.beginPath(); ctx.arc(6, 7, 17, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#c8beaa';
      ctx.strokeStyle = '#524b3f';
      ctx.lineWidth = 2.4;
      ctx.beginPath(); ctx.arc(0, 0, 15, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#8b3a2b';
      ctx.beginPath(); ctx.arc(0, 0, 9.5, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#f8e6b4';
      ctx.beginPath(); ctx.arc(0, 0, 2.5, 0, Math.PI * 2); ctx.fill();
      ctx.restore();
    }
  }
}

export function renderBattle(ctx, canvas, b) {
  const W = canvas.width;
  const H = canvas.height;
  const t = b.time;

  // Océan profond avec dégradé lumineux
  const seaGrad = ctx.createRadialGradient(W * 0.5, H * 0.42, 80, W * 0.5, H * 0.5, Math.max(W, H) * 0.85);
  seaGrad.addColorStop(0, '#166080');
  seaGrad.addColorStop(0.55, '#0d405d');
  seaGrad.addColorStop(1, '#072133');
  ctx.fillStyle = seaGrad;
  ctx.fillRect(0, 0, W, H);

  const shakeX = b.shake > 0 ? (Math.random() - 0.5) * b.shake * 1.4 : 0;
  const shakeY = b.shake > 0 ? (Math.random() - 0.5) * b.shake * 1.4 : 0;

  ctx.save();
  ctx.translate(W / 2 + shakeX, H / 2 + shakeY);
  ctx.scale(b.zoom, b.zoom);
  ctx.translate(-b.camX, -b.camY);

  const wx = Math.cos(b.windAngle);
  const wy = Math.sin(b.windAngle);

  // Houle océanique multicouche perpendiculaire au vent + reflets solaires
  const spacing = 140;
  const startX = Math.floor((b.camX - W / b.zoom / 2) / spacing) * spacing - spacing;
  const startY = Math.floor((b.camY - H / b.zoom / 2) / spacing) * spacing - spacing;
  const endX = b.camX + W / b.zoom / 2 + spacing;
  const endY = b.camY + H / b.zoom / 2 + spacing;
  ctx.strokeStyle = 'rgba(186, 232, 250, 0.14)';
  ctx.lineWidth = 2.4;
  for (let gx = startX; gx <= endX; gx += spacing) {
    for (let gy = startY; gy <= endY; gy += spacing) {
      const shift = (t * 18 + gx * 0.11 + gy * 0.09) % spacing;
      const px = gx + wx * shift + Math.sin(gy * 0.015 + t) * 14;
      const py = gy + wy * shift + Math.cos(gx * 0.015 + t * 0.8) * 10;
      ctx.beginPath();
      ctx.moveTo(px - 28, py);
      ctx.quadraticCurveTo(px, py - 8, px + 28, py);
      ctx.stroke();

      const glint = 0.08 + Math.max(0, Math.sin(t * 2.4 + gx * 0.03 + gy * 0.05)) * 0.22;
      ctx.fillStyle = `rgba(240, 250, 255, ${glint})`;
      ctx.beginPath();
      ctx.ellipse(px, py - 4, 8, 2.2, b.windAngle + Math.PI / 2, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // Ombres de nuages lentes
  for (let i = 0; i < 6; i++) {
    const cx = (((i * 1040 + t * 18 * wx) % (BATTLE_ARENA.w + 600)) + (BATTLE_ARENA.w + 600)) % (BATTLE_ARENA.w + 600) - 300;
    const cy = (((i * 760 + 220 + t * 10 * wy) % (BATTLE_ARENA.h + 500)) + (BATTLE_ARENA.h + 500)) % (BATTLE_ARENA.h + 500) - 250;
    const cg = ctx.createRadialGradient(cx, cy, 30, cx, cy, 290);
    cg.addColorStop(0, 'rgba(4, 15, 24, 0.20)');
    cg.addColorStop(1, 'rgba(4, 15, 24, 0)');
    ctx.fillStyle = cg;
    ctx.beginPath();
    ctx.ellipse(cx, cy, 300, 175, 0.25, 0, Math.PI * 2);
    ctx.fill();
  }

  // Bordure assombrie hors zone de combat
  ctx.fillStyle = 'rgba(2, 10, 18, 0.52)';
  ctx.fillRect(-3000, -3000, BATTLE_ARENA.w + 6000, 3000);
  ctx.fillRect(-3000, BATTLE_ARENA.h, BATTLE_ARENA.w + 6000, 3000);
  ctx.fillRect(-3000, 0, 3000, BATTLE_ARENA.h);
  ctx.fillRect(BATTLE_ARENA.w, 0, 3000, BATTLE_ARENA.h);

  // Limite dorée pointillée de l'arène
  ctx.strokeStyle = 'rgba(246, 209, 107, 0.55)';
  ctx.lineWidth = 4;
  ctx.setLineDash([24, 16]);
  ctx.strokeRect(0, 0, BATTLE_ARENA.w, BATTLE_ARENA.h);
  ctx.setLineDash([]);

  // Côtes continentales (uniquement près des vraies côtes)
  battleDrawCoastlines(ctx, b, t);

  // Hauts-fonds rocheux côtiers (zéro rocher en haute mer)
  for (const rock of b.rocks) {
    ctx.save();
    ctx.translate(rock.x, rock.y);
    ctx.fillStyle = 'rgba(34, 178, 198, 0.16)';
    ctx.beginPath(); ctx.arc(0, 0, rock.r + 36, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = 'rgba(56, 208, 214, 0.22)';
    ctx.beginPath(); ctx.arc(0, 0, rock.r + 20, 0, Math.PI * 2); ctx.fill();

    const foamPulse = Math.sin(t * 2.2 + rock.r) * 0.04;
    ctx.save();
    ctx.scale(1.10 + foamPulse, 1.10 + foamPulse);
    ctx.strokeStyle = 'rgba(232, 250, 255, 0.48)';
    ctx.lineWidth = 4.5;
    ctx.beginPath();
    rock.poly.forEach((pt, idx) => (idx === 0 ? ctx.moveTo(pt.x, pt.y) : ctx.lineTo(pt.x, pt.y)));
    ctx.closePath();
    ctx.stroke();
    ctx.restore();

    ctx.fillStyle = '#c8b489';
    ctx.beginPath();
    rock.poly.forEach((pt, idx) => (idx === 0 ? ctx.moveTo(pt.x, pt.y) : ctx.lineTo(pt.x, pt.y)));
    ctx.closePath();
    ctx.fill();

    ctx.save();
    ctx.scale(0.88, 0.88);
    const rg = ctx.createLinearGradient(-rock.r, -rock.r, rock.r, rock.r);
    rg.addColorStop(0, '#857b6d');
    rg.addColorStop(0.55, '#595147');
    rg.addColorStop(1, '#363029');
    ctx.fillStyle = rg;
    ctx.beginPath();
    rock.poly.forEach((pt, idx) => (idx === 0 ? ctx.moveTo(pt.x, pt.y) : ctx.lineTo(pt.x, pt.y)));
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = '#29241e';
    ctx.lineWidth = 2.6;
    ctx.stroke();
    ctx.restore();

    if (rock.hasGreens) {
      for (const tr of rock.trees) {
        ctx.fillStyle = 'rgba(18, 22, 16, 0.32)';
        ctx.beginPath(); ctx.arc(tr.x + 4, tr.y + 4, tr.r, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = '#2e5932';
        ctx.beginPath(); ctx.arc(tr.x, tr.y, tr.r, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = '#487f47';
        ctx.beginPath(); ctx.arc(tr.x - 2, tr.y - 2, tr.r * 0.58, 0, Math.PI * 2); ctx.fill();
      }
    }
    ctx.restore();
  }

  // Sillages
  for (const w of b.wakes) {
    ctx.strokeStyle = w.listing ? `rgba(196, 224, 240, ${w.alpha * 0.8})` : `rgba(224, 247, 255, ${w.alpha})`;
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.arc(w.x, w.y, w.radius, 0, Math.PI * 2);
    ctx.stroke();
  }

  // Débris flottants
  for (const dr of b.debris) {
    const a = battleClamp(dr.life / 4.0, 0, 1);
    ctx.save();
    ctx.globalAlpha = a;
    ctx.translate(dr.x, dr.y);
    ctx.rotate(dr.rot);
    if (dr.kind === 'barrel') {
      ctx.fillStyle = '#6f4725';
      ctx.strokeStyle = '#2e1b0b';
      ctx.lineWidth = 1;
      ctx.beginPath(); ctx.ellipse(0, 0, 4.5, 3.2, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    } else {
      ctx.fillStyle = '#7c532e';
      ctx.fillRect(-7, -1.6, 14, 3.2);
    }
    ctx.restore();
  }

  // Cônes de bordée + réticule de hausse & ellipse de dispersion
  if (!b.finished) {
    const p = b.player;
    const ammo = BATTLE_AMMO[p.ammo] || BATTLE_AMMO.boulet;
    const eAng = Math.atan2(b.enemy.y - p.y, b.enemy.x - p.x);
    const eDist = Math.hypot(b.enemy.x - p.x, b.enemy.y - p.y);

    for (const side of ['left', 'right']) {
      const isSelected = b.selectedSide === side;
      const center = p.angle + (side === 'right' ? Math.PI / 2 : -Math.PI / 2);
      const a1 = center - BATTLE_BROADSIDE_ARC;
      const a2 = center + BATTLE_BROADSIDE_ARC;
      const effRange = Math.round(ammo.range * battleHeelRangeModifier(p, side));
      const rem = side === 'right' ? p.reloadRight : p.reloadLeft;
      const ready = rem <= 0 && p.cannons > 0;
      let inCone = false;
      if (b.isSiege && b.forts?.length) {
        for (const f of b.forts) {
          if (f.hp <= 0) continue;
          const fa = Math.atan2(f.y - p.y, f.x - p.x);
          const fd = Math.hypot(f.x - p.x, f.y - p.y);
          if (fd <= effRange + f.r && Math.abs(battleNormAngle(fa - center)) <= BATTLE_BROADSIDE_ARC + 0.08) {
            inCone = true;
            break;
          }
        }
      } else if (b.hasEnemyShip) {
        inCone = eDist <= effRange + 45 && Math.abs(battleNormAngle(eAng - center)) <= BATTLE_BROADSIDE_ARC + 0.06;
      }

      ctx.save();
      ctx.beginPath();
      ctx.moveTo(p.x, p.y);
      ctx.arc(p.x, p.y, effRange, a1, a2);
      ctx.closePath();

      if (isSelected) {
        ctx.fillStyle = inCone
          ? 'rgba(239, 68, 68, 0.16)'
          : ready
          ? 'rgba(250, 204, 21, 0.10)'
          : 'rgba(148, 163, 184, 0.08)';
        ctx.strokeStyle = inCone ? 'rgba(248, 113, 113, 0.85)' : ready ? 'rgba(250, 204, 21, 0.72)' : 'rgba(148, 163, 184, 0.55)';
        ctx.lineWidth = 2.4;
      } else {
        ctx.fillStyle = inCone ? 'rgba(239, 68, 68, 0.06)' : 'rgba(250, 204, 21, 0.03)';
        ctx.strokeStyle = 'rgba(250, 204, 21, 0.24)';
        ctx.lineWidth = 1.5;
        ctx.setLineDash([10, 10]);
      }
      ctx.fill();
      ctx.stroke();
      ctx.setLineDash([]);

      // Arc de hausse doré & ellipse de dispersion sur le bord sélectionné
      if (isSelected && p.cannons > 0) {
        const aimR = battleClamp(b.aimRange || effRange * 0.7, 120, effRange);
        ctx.strokeStyle = inCone ? 'rgba(254, 202, 202, 0.92)' : 'rgba(253, 224, 71, 0.95)';
        ctx.lineWidth = 3.0;
        ctx.beginPath();
        ctx.arc(p.x, p.y, aimR, a1 + 0.03, a2 - 0.03);
        ctx.stroke();

        const ex = p.x + Math.cos(center) * aimR;
        const ey = p.y + Math.sin(center) * aimR;
        ctx.save();
        ctx.translate(ex, ey);
        ctx.rotate(center + Math.PI / 2);
        ctx.fillStyle = inCone ? 'rgba(239, 68, 68, 0.20)' : 'rgba(250, 204, 21, 0.16)';
        ctx.strokeStyle = inCone ? '#fca5a5' : '#fde047';
        ctx.lineWidth = 1.8;
        ctx.beginPath();
        ctx.ellipse(0, 0, Math.max(42, aimR * 0.18), Math.max(18, aimR * 0.075), 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.restore();

        const readout = `Hausse : ${Math.round(aimR)} m • Clic G / Espace : Bordée • T : Tir d'essai`;
        const readoutY = ey + Math.max(26, aimR * 0.08) + 14;
        ctx.font = 'bold 11.5px sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        const rw = ctx.measureText(readout).width + 14;
        ctx.fillStyle = 'rgba(18, 12, 8, 0.86)';
        ctx.fillRect(ex - rw / 2, readoutY - 10, rw, 20);
        ctx.fillStyle = '#fde68a';
        ctx.fillText(readout, ex, readoutY);
      }

      const lx = p.x + Math.cos(center) * (effRange * 0.20);
      const ly = p.y + Math.sin(center) * (effRange * 0.20);
      const txt =
        p.cannons <= 0
          ? 'Aucun canon'
          : ready
          ? `${side === 'right' ? 'TRIBORD' : 'BÂBORD'} • PRÊT`
          : `${side === 'right' ? 'TRIBORD' : 'BÂBORD'} • ${rem.toFixed(1)}s`;
      ctx.font = 'bold 12px sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      const tw = ctx.measureText(txt).width + 14;
      ctx.fillStyle = isSelected ? 'rgba(20, 14, 9, 0.84)' : 'rgba(20, 14, 9, 0.48)';
      ctx.fillRect(lx - tw / 2, ly - 11, tw, 22);
      ctx.fillStyle = inCone ? '#fca5a5' : ready ? '#fde047' : '#cbd5e1';
      ctx.fillText(txt, lx, ly);
      ctx.restore();
    }
  }

  // Fortifications du port en mode Siège
  battleDrawPortSiegeForts(ctx, b, t);

  // Navires
  if (b.hasEnemyShip) battleDrawShipWithDetails(ctx, b.enemy, t);
  for (const ex of b.extraShips.values()) {
    battleDrawShipWithDetails(ctx, ex, t);
  }
  battleDrawShipWithDetails(ctx, b.player, t);

  // Projectiles avec trajectoire parabolique réaliste
  for (const pr of b.projectiles) {
    const ammo = BATTLE_AMMO[pr.ammoId] || BATTLE_AMMO.boulet;
    const arcT = battleClamp(pr.dist / Math.max(1, pr.targetRange), 0, 1);
    const height = Math.sin(arcT * Math.PI) * (ammo.id === 'boulet' ? 30 : 20);
    const sc = 1 + height * 0.012;

    ctx.fillStyle = 'rgba(4, 14, 22, 0.45)';
    ctx.beginPath();
    ctx.ellipse(pr.x, pr.y + height * 0.45, 4.4, 2.5, 0, 0, Math.PI * 2);
    ctx.fill();

    const trailLen = ammo.id === 'boulet' ? 18 : 12;
    const vMag = Math.hypot(pr.vx, pr.vy) || 1;
    ctx.strokeStyle = 'rgba(241, 245, 249, 0.34)';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(pr.x, pr.y - height);
    ctx.lineTo(pr.x - (pr.vx / vMag) * trailLen, pr.y - height - (pr.vy / vMag) * trailLen);
    ctx.stroke();

    ctx.save();
    ctx.translate(pr.x, pr.y - height);
    ctx.scale(sc, sc);
    if (ammo.id === 'chaine') {
      ctx.rotate(pr.rot);
      ctx.strokeStyle = '#e2e8f0';
      ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(-8, 0); ctx.lineTo(8, 0); ctx.stroke();
      ctx.fillStyle = '#0f172a';
      ctx.beginPath();
      ctx.arc(-8, 0, 3.6, 0, Math.PI * 2);
      ctx.arc(8, 0, 3.6, 0, Math.PI * 2);
      ctx.fill();
    } else if (ammo.id === 'mitraille') {
      ctx.fillStyle = '#fb923c';
      for (let k = 0; k < 4; k++) {
        const ka = pr.rot + k * 1.57;
        ctx.beginPath();
        ctx.arc(Math.cos(ka) * 3.8, Math.sin(ka) * 3.8, 2.0, 0, Math.PI * 2);
        ctx.fill();
      }
    } else {
      ctx.fillStyle = '#1c1917';
      ctx.strokeStyle = ammo.glow;
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.arc(0, 0, 4.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }
    ctx.restore();
  }

  // Particules
  for (const pt of b.particles) {
    const a = battleClamp(pt.life / pt.maxLife, 0, 1);
    ctx.save();
    if (pt.kind === 'geyser') {
      const colH = pt.radius * Math.sin(a * Math.PI);
      const gg = ctx.createLinearGradient(pt.x, pt.y, pt.x, pt.y - colH);
      gg.addColorStop(0, `rgba(224, 247, 255, ${a * 0.9})`);
      gg.addColorStop(1, 'rgba(255, 255, 255, 0)');
      ctx.fillStyle = gg;
      ctx.beginPath();
      ctx.ellipse(pt.x, pt.y - colH * 0.45, 5.5 + (1 - a) * 5, Math.max(2, colH * 0.65), 0, 0, Math.PI * 2);
      ctx.fill();
    } else if (pt.kind === 'splash') {
      ctx.strokeStyle = `rgba(224, 247, 255, ${a * 0.85})`;
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.arc(pt.x, pt.y, pt.radius + (1 - a) * 14, 0, Math.PI * 2);
      ctx.stroke();
    } else if (pt.kind === 'flash') {
      ctx.fillStyle = `rgba(254, 240, 138, ${a})`;
      ctx.beginPath();
      ctx.arc(pt.x, pt.y, pt.radius, 0, Math.PI * 2);
      ctx.fill();
    } else if (pt.kind === 'fire') {
      ctx.fillStyle = `rgba(249, 115, 22, ${a * 0.9})`;
      ctx.beginPath();
      ctx.arc(pt.x, pt.y, pt.radius, 0, Math.PI * 2);
      ctx.fill();
    } else if (pt.kind === 'splinter') {
      ctx.translate(pt.x, pt.y);
      ctx.rotate(pt.rot);
      ctx.fillStyle = `rgba(146, 94, 48, ${a})`;
      ctx.fillRect(-4, -1.3, 8, 2.6);
    } else {
      ctx.fillStyle = `rgba(226, 232, 240, ${a * 0.50})`;
      ctx.beginPath();
      ctx.arc(pt.x, pt.y, pt.radius, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  ctx.restore(); // end world transform

  // Filets de vent à l'écran
  ctx.save();
  ctx.strokeStyle = 'rgba(244, 232, 198, 0.16)';
  ctx.lineWidth = 1.3;
  for (let i = 0; i < 16; i++) {
    const px = (((i * 211 + t * wx * b.windSpeed * 8) % W) + W) % W;
    const py = (((i * 139 + t * wy * b.windSpeed * 8) % H) + H) % H;
    ctx.beginPath();
    ctx.moveTo(px, py);
    ctx.lineTo(px + wx * 32, py + wy * 32);
    ctx.stroke();
  }
  ctx.restore();

  // ================= HUD TACTIQUE =================
  battleDrawHUDPanel(ctx, 16, 16, 272, 220);
  ctx.font = 'bold 13px Georgia, serif';
  ctx.fillStyle = '#f6d16b';
  ctx.textAlign = 'left';
  ctx.fillText(`⛵ ${b.player.name}`, 28, 35);
  ctx.font = '9.8px sans-serif';
  ctx.fillStyle = '#e7d5b5';
  ctx.fillText(b.player.className, 28, 49);
  ctx.font = '10.5px sans-serif';
  ctx.fillStyle = b.player.luffing ? '#fca5a5' : '#d6c3a3';
  ctx.fillText(
    `${(b.player.speed / BATTLE_KNOT_UNITS).toFixed(1)} nds • ${BATTLE_SAIL_LABELS[b.player.sailState]}${b.player.luffing ? ' (Faseye !)' : ''}`,
    28,
    64
  );
  battleDrawStatBar(ctx, 28, 79, 246, 'Coque', b.player.hull, b.player.maxHull, '#22c55e');
  battleDrawStatBar(ctx, 28, 98, 246, 'Voiles', b.player.sails, b.player.maxSails, '#60a5fa');
  battleDrawStatBar(ctx, 28, 117, 246, 'Équipage', b.player.crew, b.player.maxCrew, '#f59e0b');

  // Barres de rechargement Bâbord / Tribord
  const rMax = Math.max(0.1, b.player.reloadTime);
  const readyL = battleClamp(1 - b.player.reloadLeft / rMax, 0, 1);
  const readyR = battleClamp(1 - b.player.reloadRight / rMax, 0, 1);
  ctx.font = 'bold 10px sans-serif';
  ctx.fillStyle = '#e9dcc0';
  ctx.textAlign = 'left';
  ctx.fillText(b.player.reloadLeft > 0 ? `Bâb. ${b.player.reloadLeft.toFixed(1)}s` : 'Bâb. PRÊT', 28, 138);
  ctx.textAlign = 'right';
  ctx.fillText(b.player.reloadRight > 0 ? `Trib. ${b.player.reloadRight.toFixed(1)}s` : 'Trib. PRÊT', 274, 138);
  ctx.fillStyle = 'rgba(15, 23, 42, 0.85)';
  ctx.fillRect(28, 142, 116, 6);
  ctx.fillRect(158, 142, 116, 6);
  ctx.fillStyle = readyL >= 1 ? '#fde047' : '#94a3b8';
  ctx.fillRect(29, 143, 114 * readyL, 4);
  ctx.fillStyle = readyR >= 1 ? '#fde047' : '#94a3b8';
  ctx.fillRect(159, 143, 114 * readyR, 4);

  // Indicateur de barre (gouvernail)
  ctx.font = 'bold 9.5px sans-serif';
  ctx.fillStyle = '#d6c3a3';
  ctx.textAlign = 'center';
  ctx.fillText('◀ Bâbord     Barre     Tribord ▶', 151, 163);
  ctx.fillStyle = 'rgba(15, 23, 42, 0.85)';
  ctx.fillRect(66, 167, 170, 7);
  ctx.fillStyle = '#c8a258';
  ctx.fillRect(150, 166, 2, 9);
  const rudX = 151 + battleClamp(b.player.rudder, -1, 1) * 78;
  ctx.fillStyle = '#facc15';
  ctx.beginPath();
  ctx.arc(rudX, 170.5, 4.2, 0, Math.PI * 2);
  ctx.fill();

  // Sélecteur munitions (avec stock restant)
  const ammoList = [BATTLE_AMMO.boulet, BATTLE_AMMO.chaine, BATTLE_AMMO.mitraille];
  ammoList.forEach((am, idx) => {
    const ax = 28 + idx * 83;
    const ay = 188;
    const active = b.player.ammo === am.id;
    const stock = b.player.ammoStock ? Math.floor(b.player.ammoStock[am.id] ?? 0) : 0;
    ctx.fillStyle = active ? 'rgba(200, 162, 88, 0.35)' : 'rgba(15, 23, 42, 0.65)';
    ctx.strokeStyle = active ? am.glow : stock <= 0 ? '#7f1d1d' : '#6b5239';
    ctx.lineWidth = active ? 1.8 : 1;
    ctx.fillRect(ax, ay, 79, 25);
    ctx.strokeRect(ax, ay, 79, 25);
    ctx.font = 'bold 9.5px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillStyle = stock <= 0 ? '#fca5a5' : active ? '#fff5d6' : '#cbd5e1';
    ctx.fillText(`[${am.key}] ${am.short} (${stock})`, ax + 39.5, ay + 16);
  });

  if (b.fleeTimer > 0.5) {
    ctx.save();
    ctx.fillStyle = 'rgba(124, 45, 18, 0.90)';
    ctx.strokeStyle = '#fb923c';
    ctx.lineWidth = 1.5;
    ctx.fillRect(W / 2 - 140, 128, 280, 26);
    ctx.strokeRect(W / 2 - 140, 128, 280, 26);
    ctx.font = 'bold 12px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillStyle = '#fff5d6';
    ctx.fillText(`🏳️ Fuite du duel dans ${Math.max(0, Math.ceil(15 - b.fleeTimer))} s…`, W / 2, 145);
    ctx.restore();
  }

  // Panneau ennemi (haut-droite)
  const ex = W - 268;
  battleDrawHUDPanel(ctx, ex, 16, 252, 128);
  const eDist = Math.round(Math.hypot(b.enemy.x - b.player.x, b.enemy.y - b.player.y));
  const curRange = (BATTLE_AMMO[b.player.ammo] || BATTLE_AMMO.boulet).range;
  ctx.font = 'bold 13px Georgia, serif';
  ctx.fillStyle = '#fca5a5';
  ctx.textAlign = 'left';
  ctx.fillText(`${b.enemy.type === 'pirate' ? '☠️' : b.enemy.type === 'warship' ? '⚔️' : '⛵'} ${b.enemy.name}`, ex + 12, 36);
  ctx.font = '10.5px sans-serif';
  ctx.fillStyle = eDist <= curRange ? '#86efac' : '#d6c3a3';
  ctx.fillText(`${b.enemy.label} • ${eDist} m ${eDist <= curRange ? '• À PORTÉE' : ''}`, ex + 12, 52);
  battleDrawStatBar(ctx, ex + 12, 68, 226, 'Coque', b.enemy.hull, b.enemy.maxHull, '#ef4444');
  battleDrawStatBar(ctx, ex + 12, 88, 226, 'Voiles', b.enemy.sails, b.enemy.maxSails, '#60a5fa');
  battleDrawStatBar(ctx, ex + 12, 108, 226, 'Équipage', b.enemy.crew, b.enemy.maxCrew, '#f59e0b');

  // Boussole du vent + badge environnement + alerte Vent Debout
  const wcx = W / 2;
  const wcy = 58;
  battleDrawHUDPanel(ctx, wcx - 94, 16, 188, 104);
  ctx.font = 'bold 10.5px sans-serif';
  ctx.textAlign = 'center';
  ctx.fillStyle = b.isPvP ? '#38bdf8' : b.coastlines.length > 0 ? '#fde68a' : '#7dd3fc';
  ctx.fillText(b.isPvP ? `⚔️ DUEL PvP • ${b.envLabel}` : b.envLabel, wcx, 32);

  ctx.save();
  ctx.translate(wcx, wcy + 5);
  ctx.strokeStyle = 'rgba(200, 162, 88, 0.7)';
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.arc(0, 0, 21, 0, Math.PI * 2);
  ctx.stroke();
  ctx.rotate(b.windAngle);
  ctx.strokeStyle = '#93c5fd';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(-13, 0);
  ctx.lineTo(13, 0);
  ctx.stroke();
  ctx.fillStyle = '#93c5fd';
  ctx.beginPath();
  ctx.moveTo(15, 0);
  ctx.lineTo(6.5, -5);
  ctx.lineTo(6.5, 5);
  ctx.closePath();
  ctx.fill();
  ctx.restore();

  const posInfo = battleDrawPointOfSail(b.player.angle, b.windAngle);
  ctx.font = 'bold 10.5px sans-serif';
  ctx.textAlign = 'center';
  ctx.fillStyle = posInfo.color;
  ctx.fillText(`Vent ${Math.round(b.windSpeed)} nds • ${posInfo.label}`, wcx, 99);
  if (b.player.luffing) {
    ctx.fillStyle = '#ef4444';
    ctx.fillText('⚠️ VENT DEBOUT', wcx, 113);
  }

  // Mini-carte tactique (bas-droite)
  battleDrawMinimap(ctx, W, H, b);

  // Barre d'état sinistres (incendie / voie d'eau)
  if (b.player.onFire > 0 || (b.player.leaking || 0) > 0) {
    const statusParts = [];
    if (b.player.onFire > 0) {
      statusParts.push(b.player.fightingFire ? '🧯 Extinction incendie...' : '🔥 INCENDIE ! [F] Éteindre');
    }
    if ((b.player.leaking || 0) > 0) {
      statusParts.push(
        b.player.pumping
          ? `💦 Pompage (${Math.round(b.player.leaking)}%)`
          : `💧 VOIE D’EAU ${Math.round(b.player.leaking)}% ! [R] Pomper`
      );
    }
    const warnTxt = statusParts.join('  •  ');
    ctx.font = 'bold 12px sans-serif';
    const wtw = ctx.measureText(warnTxt).width + 26;
    ctx.fillStyle = 'rgba(127, 29, 29, 0.9)';
    ctx.strokeStyle = '#fb923c';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.roundRect(W / 2 - wtw / 2, 128, wtw, 28, 7);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#fff5d6';
    ctx.textAlign = 'center';
    ctx.fillText(warnTxt, W / 2, 146);
  }

  // Bandeau d'abordage avec jauge de pression d'équipage / bord de zone
  if (!b.finished) {
    if (!b.isSiege && b.hasEnemyShip && eDist <= BATTLE_BOARDING_RANGE) {
      const pPow = Math.max(1, b.player.crew * (0.65 + 0.55 * (b.player.morale / 100)));
      const ePow = Math.max(1, b.enemy.crew * (0.65 + 0.55 * (b.enemy.morale / 100)));
      const ratio = pPow / (pPow + ePow);
      const txt =
        b.boardCooldown > 0
          ? `Abordage disponible dans ${Math.ceil(b.boardCooldown)} s`
          : `⚔️ [B] Aborder ! (Équipage ${Math.round(ratio * 100)}% vs ${Math.round((1 - ratio) * 100)}%)`;
      ctx.font = 'bold 13.5px sans-serif';
      const tw = Math.max(260, ctx.measureText(txt).width + 28);
      ctx.fillStyle = 'rgba(127, 29, 29, 0.9)';
      ctx.strokeStyle = '#fca5a5';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.roundRect(W / 2 - tw / 2, H - 102, tw, 44, 8);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#fff5d6';
      ctx.textAlign = 'center';
      ctx.fillText(txt, W / 2, H - 82);
      ctx.fillStyle = 'rgba(15,23,42,0.75)';
      ctx.fillRect(W / 2 - tw / 2 + 16, H - 72, tw - 32, 7);
      ctx.fillStyle = '#22c55e';
      ctx.fillRect(W / 2 - tw / 2 + 16, H - 72, (tw - 32) * ratio, 7);
    } else if (
      b.player.x < 280 ||
      b.player.x > BATTLE_ARENA.w - 280 ||
      b.player.y < 280 ||
      b.player.y > BATTLE_ARENA.h - 280
    ) {
      ctx.font = 'bold 12px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillStyle = '#fde68a';
      ctx.fillText('⚠️ Franchissez la limite dorée pour rompre le combat et fuir', W / 2, H - 62);
    }
  }

  // Journal de combat
  b.messages.forEach((m, idx) => {
    const a = battleClamp(m.life / 1.2, 0, 1);
    ctx.font = 'bold 12px sans-serif';
    ctx.textAlign = 'left';
    ctx.fillStyle = `rgba(15, 23, 42, ${a * 0.72})`;
    const tw = ctx.measureText(m.text).width + 16;
    const my = 248 + idx * 24;
    ctx.fillRect(16, my, tw, 20);
    ctx.fillStyle = m.color;
    ctx.globalAlpha = a;
    ctx.fillText(m.text, 24, my + 14);
    ctx.globalAlpha = 1;
  });

  // Objectif tactique de bataille (en haut sous le panneau ennemi)
  if (!b.finished && !b.paused) {
    const objW = 264;
    const objH = 74;
    const objX = W - objW - 16;
    const objY = 122;
    battleDrawHUDPanel(ctx, objX, objY, objW, objH);
    ctx.textAlign = 'left';
    ctx.font = 'bold 11.5px sans-serif';
    ctx.fillStyle = '#fde047';
    ctx.fillText(b.isSiege ? '🎯 OBJECTIF : PRISE DU PORT' : '🎯 OBJECTIF DU DUEL', objX + 12, objY + 19);
    ctx.font = '11px sans-serif';
    ctx.fillStyle = '#f8fafc';
    if (b.isSiege) {
      const aliveForts = (b.forts || []).filter((f) => f.hp > 0).length;
      const totalForts = (b.forts || []).length;
      ctx.fillText(`Détruire les bastions (${totalForts - aliveForts}/${totalForts} tombés)`, objX + 12, objY + 38);
      ctx.fillStyle = '#fcd34d';
      ctx.fillText('Prime : Conquête du port + Réputation', objX + 12, objY + 56);
    } else {
      const sailPct = Math.round((b.enemy.sails / Math.max(1, b.enemy.maxSails)) * 100);
      const hullPct = Math.round((b.enemy.hull / Math.max(1, b.enemy.maxHull)) * 100);
      const canBoardTip = sailPct < 30 ? '✓ Démâté — Abordage [B] !' : 'Démâter (<30% voiles) ou couler';
      ctx.fillText(`Coque adv. : ${hullPct}% • Voiles : ${sailPct}%`, objX + 12, objY + 38);
      ctx.fillStyle = sailPct < 30 ? '#86efac' : '#cbd5e1';
      ctx.fillText(`${canBoardTip} • Enfilade ×1.5`, objX + 12, objY + 56);
    }
  }

  // Barre d'aide en bas
  ctx.fillStyle = 'rgba(18, 12, 8, 0.86)';
  ctx.fillRect(0, H - 30, W, 30);
  ctx.font = '11px sans-serif';
  ctx.fillStyle = '#e6d3ad';
  ctx.textAlign = 'center';
  ctx.fillText(
    "Q/D Barre • Z/S Voiles • Clic G / Espace Bordée • T Tir d'essai • 1-2-3 Munitions • F Feu • R Pomper • B Aborder • Molette Zoom • Échap Pause",
    W / 2,
    H - 11
  );

  // Pause overlay
  if (b.paused) {
    ctx.fillStyle = 'rgba(6, 12, 18, 0.6)';
    ctx.fillRect(0, 0, W, H);
    battleDrawHUDPanel(ctx, W / 2 - 190, H / 2 - 58, 380, 116);
    ctx.font = 'bold 26px Georgia, serif';
    ctx.fillStyle = '#f6d16b';
    ctx.textAlign = 'center';
    ctx.fillText('PAUSE', W / 2, H / 2 - 8);
    ctx.font = '13px sans-serif';
    ctx.fillStyle = '#e9dcc0';
    ctx.fillText('Appuyez sur Échap pour reprendre le combat', W / 2, H / 2 + 26);
  }

  // Résultat overlay
  if (b.finished) {
    ctx.fillStyle = 'rgba(6, 12, 18, 0.56)';
    ctx.fillRect(0, 0, W, H);
    battleDrawHUDPanel(ctx, W / 2 - 250, H / 2 - 85, 500, 170);
    const title =
      b.result === 'port_captured'
        ? '🏰 PORT CONQUIS !'
        : b.result === 'sunk'
        ? '💥 VICTOIRE NAVALE'
        : b.result === 'captured'
        ? '🏴 PRISE DE GUERRE'
        : b.result === 'defeat'
        ? '☠️ DÉFAITE'
        : '⛵ COMBAT ROMPU';
    const titleCol =
      b.result === 'port_captured' || b.result === 'sunk' || b.result === 'captured'
        ? '#86efac'
        : b.result === 'defeat'
        ? '#fca5a5'
        : '#fde68a';
    ctx.font = 'bold 26px Georgia, serif';
    ctx.fillStyle = titleCol;
    ctx.textAlign = 'center';
    ctx.fillText(title, W / 2, H / 2 - 36);
    ctx.font = '13.5px sans-serif';
    ctx.fillStyle = '#f8f0d8';
    ctx.fillText(b.summary, W / 2, H / 2 + 4);
    ctx.font = 'bold 12.5px sans-serif';
    ctx.fillStyle = '#f6d16b';
    ctx.fillText('Cliquez ou appuyez sur Entrée pour revenir à la carte', W / 2, H / 2 + 48);
  }
}
