// ============================================================================
// ÉCONOMIE, EXPÉDITIONS D'EXPLORATION (DÉBLOCAGE CARTE), PIRATES & MISSIONS
// ============================================================================

import {
  CONVOY_SHIPS_BY_ID,
  DIPLOMACY_BY_ID,
  DIPLOMACY_POWERS,
  GOODS,
  GOODS_BY_ID,
  NATIONS_BY_ID,
  PORTS,
  PORTS_BY_ID,
  PORT_DEFENSE_TIERS,
  SHIP_CLASSES,
  MONTHS_FR,
  WORLD_REGIONS,
  getPortOwner,
  getPortOwnerMeta,
  haversineNM,
  isRegionUnlocked,
} from './config.js';

// ============================================================================
// 6 GRANDES EXPÉDITIONS D'EXPLORATION (DÉBLOQUENT LA CARTE GRISÉE)
// ============================================================================

export const EXPLORATION_EXPEDITIONS = [
  {
    id: 'exp_west_africa',
    unlockRegion: 'west_africa',
    requires: 'europe',
    icon: '🧭',
    title: 'Expédition I : Îles Atlantiques & Afrique',
    description: 'Quittez les eaux européennes et naviguez au Sud-Ouest jusqu’à la balise des Canaries (28°N, 16°O) pour cartographier Madère, les Açores, les Canaries, Gorée et Elmina.',
    beacon: { lon: -16.1, lat: 28.5, radiusNM: 300 },
    rewardGold: 420,
    rewardRep: 25,
  },
  {
    id: 'exp_americas',
    unlockRegion: 'americas_north',
    requires: 'west_africa',
    icon: '🌎',
    title: 'Expédition II : La Route du Nouveau Monde',
    description: 'Profitez des Alizés depuis les Canaries et franchissez l’Atlantique jusqu’à la balise des Caraïbes (22°N, 66°O) pour révéler Québec, La Havane, Saint-Domingue, Vera Cruz et Carthagène.',
    beacon: { lon: -66.0, lat: 22.0, radiusNM: 480 },
    rewardGold: 880,
    rewardRep: 45,
  },
  {
    id: 'exp_south_africa',
    unlockRegion: 'south_africa',
    requires: 'west_africa',
    icon: '🌊',
    title: 'Expédition III : Brésil & Cap de Bonne-Espérance',
    description: 'Franchissez l’Équateur vers l’Atlantique Sud jusqu’aux approches du Cap (32°S, 14°E) pour révéler Salvador de Bahia, Rio de Janeiro, Le Cap et Zanzibar.',
    beacon: { lon: 14.0, lat: -32.0, radiusNM: 540 },
    altBeacon: { lon: -35.0, lat: -12.0, radiusNM: 420 },
    rewardGold: 980,
    rewardRep: 50,
  },
  {
    id: 'exp_indian_ocean',
    unlockRegion: 'indian_ocean',
    requires: 'south_africa',
    icon: '🌶️',
    title: 'Expédition IV : La Route des Indes',
    description: 'Doublez l’Afrique et traversez l’Océan Indien jusqu’au large de Goa (14°N, 68°E) pour cartographier Mascate, Goa, Colombo (Ceylan) et Malacca.',
    beacon: { lon: 68.0, lat: 14.0, radiusNM: 540 },
    rewardGold: 1450,
    rewardRep: 65,
  },
  {
    id: 'exp_east_asia',
    unlockRegion: 'east_asia',
    requires: 'indian_ocean',
    icon: '🏮',
    title: 'Expédition V : Chine, Japon & Moluques',
    description: 'Franchissez le détroit de Malacca vers la Mer de Chine (19°N, 113°E) pour cartographier Batavia, Macao, Manille et Nagasaki.',
    beacon: { lon: 113.8, lat: 19.0, radiusNM: 500 },
    rewardGold: 1950,
    rewardRep: 85,
  },
  {
    id: 'exp_pacific',
    unlockRegion: 'pacific_south',
    requires: 'east_asia',
    altRequires: 'americas_north',
    icon: '🌍',
    title: 'Expédition VI : Mer du Sud & Tour du Monde',
    description: 'Naviguez vers l’Océan Pacifique (14°N, 102°O ou franchissez le méridien 160°E) pour révéler Acapulco, Callao, Valparaíso et Terra Australis — Carte de la Terre complète !',
    beacon: { lon: -102.0, lat: 14.0, radiusNM: 560 },
    altBeacon: { lon: 162.0, lat: 16.0, radiusNM: 580 },
    rewardGold: 2600,
    rewardRep: 120,
  },
];

// ============================================================================
// 10 MISSIONS SUPPLÉMENTAIRES (CORSAIRES, DIPLOMATIE, COMPAGNIE, TOUR DU MONDE)
// ============================================================================

export const MISSIONS_CATALOG = [
  {
    id: 'm_europe_trade',
    category: 'Commerce',
    icon: '✉️',
    title: 'Dépêche Royale en Méditerranée',
    description: 'Franchissez le détroit de Gibraltar et accostez à Venise ou Marseille.',
    targetPortId: 'venise',
    rewardGold: 480,
    rewardRep: 24,
    check: (s) => Boolean(s.visitedPorts.venise || s.visitedPorts.marseille),
    progressText: (s) => (s.visitedPorts.venise || s.visitedPorts.marseille ? 'Accomplie' : 'Accoster à Venise ou Marseille'),
  },
  {
    id: 'm_north_sea',
    category: 'Commerce',
    icon: '⚓',
    title: 'Accord de la Mer du Nord',
    description: 'Établissez un lien commercial avec la bourse d’Amsterdam.',
    targetPortId: 'amsterdam',
    rewardGold: 320,
    rewardRep: 16,
    check: (s) => Boolean(s.visitedPorts.amsterdam),
    progressText: (s) => (s.visitedPorts.amsterdam ? 'Accomplie' : 'Accoster à Amsterdam'),
  },
  {
    id: 'm_pirate_1',
    category: 'Corsaires',
    icon: '⚔️',
    title: 'Chasse aux Barbaresques',
    description: 'Affrontez et vainquez 1 navire pirate en haute mer.',
    targetPortId: 'seville',
    rewardGold: 450,
    rewardRep: 25,
    check: (s) => (s.stats.piratesDefeated || 0) >= 1,
    progressText: (s) => `${Math.min(1, s.stats.piratesDefeated || 0)} / 1 pirate vaincu`,
  },
  {
    id: 'm_pirate_3',
    category: 'Corsaires',
    icon: '☠️',
    title: 'Terreur des Flibustiers',
    description: 'Remportez 3 batailles navales contre des pirates à travers les mers.',
    targetPortId: 'lisbonne',
    rewardGold: 1150,
    rewardRep: 55,
    check: (s) => (s.stats.piratesDefeated || 0) >= 3,
    progressText: (s) => `${Math.min(3, s.stats.piratesDefeated || 0)} / 3 pirates vaincus`,
  },
  {
    id: 'm_pirate_6',
    category: 'Corsaires',
    icon: '💣',
    title: 'Amiral Chasseur de Corsaires',
    description: 'Détruisez ou mettez en fuite 6 flottes pirates sur les océans du globe.',
    targetPortId: 'havane',
    rewardGold: 2200,
    rewardRep: 95,
    check: (s) => (s.stats.piratesDefeated || 0) >= 6,
    progressText: (s) => `${Math.min(6, s.stats.piratesDefeated || 0)} / 6 pirates vaincus`,
  },
  {
    id: 'm_caraque',
    category: 'Compagnie',
    icon: '⛵',
    title: 'Armateur de Haute Mer',
    description: 'Commandez une Caraque au Chantier naval ou accumulez 3 000 Écus.',
    targetPortId: null,
    rewardGold: 550,
    rewardRep: 30,
    check: (s) => s.shipClassIndex >= 1 || s.gold >= 3000,
    progressText: (s) => (s.shipClassIndex >= 1 ? 'Caraque armée !' : `${Math.floor(s.gold)} / 3 000 Écus`),
  },
  {
    id: 'm_quebec',
    category: 'Commerce',
    icon: '🪵',
    title: 'Comptoir du Saint-Laurent',
    description: 'Une fois les Amériques découvertes, accostez à Québec (Nouvelle-France).',
    targetPortId: 'quebec',
    rewardGold: 950,
    rewardRep: 45,
    check: (s) => Boolean(s.visitedPorts.quebec),
    progressText: (s) => (s.visitedPorts.quebec ? 'Comptoir établi' : 'Accoster à Québec'),
  },
  {
    id: 'm_silk_road',
    category: 'Commerce',
    icon: '🏮',
    title: 'Route Maritime de la Soie',
    description: 'Accostez à Macao (Chine) et Nagasaki (Japon).',
    targetPortId: 'macao',
    rewardGold: 1800,
    rewardRep: 75,
    check: (s) => Boolean(s.visitedPorts.macao && s.visitedPorts.nagasaki),
    progressText: (s) => `${(s.visitedPorts.macao ? 1 : 0) + (s.visitedPorts.nagasaki ? 1 : 0)} / 2 ports (Macao, Nagasaki)`,
  },
  {
    id: 'm_atlas_12',
    category: 'Compagnie',
    icon: '🗺️',
    title: 'Grand Cartographe (12 Ports)',
    description: 'Accostez dans 12 ports historiques différents à travers la planète.',
    targetPortId: null,
    rewardGold: 1700,
    rewardRep: 75,
    check: (s) => Object.keys(s.visitedPorts || {}).length >= 12,
    progressText: (s) => `${Object.keys(s.visitedPorts || {}).length} / 12 ports visités`,
  },
  {
    id: 'm_trade_route',
    category: 'Compagnie',
    icon: '🚢',
    title: 'Première Ligne Commerciale',
    description: 'Créez votre première ligne commerciale automatique entre deux villes au Port.',
    targetPortId: null,
    rewardGold: 420,
    rewardRep: 24,
    check: (s) => (s.tradeRoutes || []).length >= 1,
    progressText: (s) => `${(s.tradeRoutes || []).length} / 1 ligne commerciale`,
  },
  {
    id: 'm_colonies_3',
    category: 'Commerce',
    icon: '🏴',
    title: 'Bâtisseur d’Empire (3 Colonies)',
    description: 'Revendiquez ou capturez 3 villes découvertes hors d’Europe pour votre Royaume.',
    targetPortId: null,
    rewardGold: 1350,
    rewardRep: 65,
    check: (s) => (s.stats.coloniesClaimed || 0) >= 3,
    progressText: (s) => `${Math.min(3, s.stats.coloniesClaimed || 0)} / 3 colonies revendiquées`,
  },
  {
    id: 'm_magellan',
    category: 'Compagnie',
    icon: '👑',
    title: 'Le Tour du Monde Complet',
    description: 'Débloquez les 7 régions de la Terre et parcourez au moins 20 000 NM.',
    targetPortId: null,
    rewardGold: 5000,
    rewardRep: 200,
    check: (s) => Object.keys(s.unlockedRegions || {}).length >= 7 && (s.stats.totalNM || 0) >= 20000,
    progressText: (s) => `${Object.keys(s.unlockedRegions || {}).length}/7 régions • ${Math.round(s.stats.totalNM || 0)} / 20 000 NM`,
  },
];

export function canStartExpedition(state, exp) {
  if (state.unlockedRegions?.[exp.unlockRegion]) return false;
  const reqOk = Boolean(state.unlockedRegions?.[exp.requires]);
  const altOk = exp.altRequires ? Boolean(state.unlockedRegions?.[exp.altRequires]) : false;
  return reqOk || altOk;
}

export function checkExplorationUnlock(state, lon, lat) {
  const unlockedNow = [];
  for (const exp of EXPLORATION_EXPEDITIONS) {
    if (state.unlockedRegions?.[exp.unlockRegion]) continue;
    // Autorise le déblocage si l'expédition est lancée OU si prérequis débloqué et navire sur zone
    if (!canStartExpedition(state, exp)) continue;
    if (!state.activeExpeditions?.[exp.id]) continue;

    const dMain = haversineNM(lon, lat, exp.beacon.lon, exp.beacon.lat);
    const dAlt = exp.altBeacon ? haversineNM(lon, lat, exp.altBeacon.lon, exp.altBeacon.lat) : Infinity;

    if (dMain <= exp.beacon.radiusNM || (exp.altBeacon && dAlt <= exp.altBeacon.radiusNM)) {
      state.unlockedRegions[exp.unlockRegion] = true;
      delete state.activeExpeditions[exp.id];
      if (state.activeBeacon?.expId === exp.id) state.activeBeacon = null;

      state.gold += exp.rewardGold;
      state.reputation += exp.rewardRep;

      // Révèle les ports de cette région
      const newPorts = PORTS.filter((p) => p.regionId === exp.unlockRegion);
      newPorts.forEach((p) => { state.discoveredPorts[p.id] = true; });

      const regName = WORLD_REGIONS[exp.unlockRegion]?.name || exp.unlockRegion;
      addLog(state, `🗺️ Nouvelle région cartographiée : ${regName} (${newPorts.length} ports révélés, +${exp.rewardGold} Écus) !`);
      refreshContracts(state);
      unlockedNow.push({ exp, regName, portCount: newPorts.length });
    }
  }
  return unlockedNow;
}

export function evaluateMissions(state) {
  if (!state.completedMissions) state.completedMissions = {};
  if (!state.visitedPorts) state.visitedPorts = { [state.currentPortId]: true };

  const newlyCompleted = [];
  for (const m of MISSIONS_CATALOG) {
    if (state.completedMissions[m.id]) continue;
    if (m.check(state)) {
      state.completedMissions[m.id] = true;
      state.gold += m.rewardGold;
      state.reputation += m.rewardRep;
      addLog(state, `🏆 Mission accomplie : « ${m.title} » (+${m.rewardGold} Écus, +${m.rewardRep} rép.) !`);
      newlyCompleted.push(m);
    }
  }
  return newlyCompleted;
}

// ============================================================================
// CRÉATION D'UNE PARTIE AVEC NOM DU CAPITAINE & PAYS (FRANCE/ANGLETERRE/ESPAGNE)
// ============================================================================

export function createInitialState(captainName = 'Jean-Baptiste', nationId = 'france') {
  const nation = NATIONS_BY_ID[nationId] || NATIONS_BY_ID.france;
  const homePort = PORTS_BY_ID[nation.homePortId] || PORTS_BY_ID.la_rochelle;
  const cleanName = (captainName || '').trim().slice(0, 28) || 'Jean-Baptiste';

  const markets = {};
  PORTS.forEach((port) => {
    markets[port.id] = {};
    GOODS.forEach((g) => {
      markets[port.id][g.id] = {
        stock: port.stockBase[g.id] ?? 15,
        demandShift: 1.0,
      };
    });
  });

  const starterShip = SHIP_CLASSES[0];
  const maxHull = starterShip.maxHull + (nation.hullBonus || 0);
  const discoveredPorts = {};
  const portOwners = {};
  PORTS.forEach((p) => {
    portOwners[p.id] = p.initialOwner;
    if (p.regionId === 'europe') discoveredPorts[p.id] = true;
  });

  // Destination initiale européenne pertinente selon le pays choisi
  const firstTarget =
    nation.id === 'france' ? 'lisbonne' : nation.id === 'angleterre' ? 'la_rochelle' : 'lisbonne';

  const state = {
    captainName: cleanName,
    nationId: nation.id,
    homePortId: homePort.id,
    scene: 'port',
    currentPortId: homePort.id,
    targetPortId: firstTarget,
    activeBeacon: null, // { expId, lon, lat, label }
    dayCount: 1,
    year: 1532,
    monthIndex: 3,
    dayOfMonth: 12,
    gold: nation.startGold,
    reputation: 15,
    letterOfMarque: null, // 'france' | 'angleterre' | 'espagne'
    falseFlag: false,
    bounty: 0,
    cargoInsurance: null, // { insuredValue, premiumPaid, rate, portId, purchasedAtDay }
    guestPromptShown: false,
    tutorial: {
      active: true,
      dismissed: false,
      completed: false,
      stepIndex: 0,
      startPortId: homePort.id,
      targetPortId: firstTarget,
      rewarded: {},
    },
    roomMarketShifts: {},
    health: {
      scurvy: 0, // 0..100
      fever: 0, // 0..100 (zones tropicales)
      freshWater: 100, // 0..100
    },
    shipClassIndex: 0,
    ship: {
      name: nation.shipName,
      hull: maxHull,
      maxHull,
      cargoCapacity: starterShip.maxCargo,
      cargoUpgradeLevel: 0,
      sailUpgradeLevel: 0,
      hullUpgradeLevel: 0,
      crew: 10,
      maxCrew: starterShip.maxCrew,
      morale: 90,
      provisions: 38,
      maxProvisions: starterShip.maxProvisions,
      cannons: nation.cannonsStart,
      maxCannons: starterShip.maxCannons,
      ammo: { boulet: 60, chaine: 24, mitraille: 24 },
      cargo: { ...nation.startCargo },
    },
    warehouse: {},
    markets,
    portOwners,
    portDefenses: {},
    tradeRoutes: [],
    contracts: [],
    // SEULE L'EUROPE EST DÉBLOQUÉE AU DÉBUT ! Le reste du globe est grisé.
    unlockedRegions: { europe: true },
    activeExpeditions: {},
    visitedPorts: { [homePort.id]: true },
    discoveredPorts,
    completedMissions: {},
    log: [
      `12 Avril 1532 — Capitaine ${cleanName} (${nation.name}) débute sur une ${starterShip.roleLabel} (${nation.shipName}) à ${homePort.name}. Toutes les nations s’affrontent en pleine mer !`,
    ],
    stats: {
      tradesCompleted: 0,
      contractsCompleted: 0,
      piratesDefeated: 0,
      warshipsSunk: 0,
      coloniesClaimed: 0,
      totalProfit: 0,
      totalNM: 0,
    },
  };

  refreshContracts(state);
  return state;
}

// Toutes les nations rivales (France, Angleterre, Espagne) s'attaquent !
export function isRivalNation(nationA, nationB) {
  if (!nationA || !nationB) return false;
  if (nationA === 'unclaimed' || nationB === 'unclaimed') return false;
  if (nationA === 'independent' || nationB === 'independent') return false;
  return nationA !== nationB;
}

// Vérifie si le joueur commande actuellement un navire de guerre
export function isPlayerWarship(state) {
  const sc = SHIP_CLASSES[state?.shipClassIndex || 0] || SHIP_CLASSES[0];
  return sc.role === 'warship';
}

// Les navires de guerre ne peuvent pas accoster dans les ports d'une autre nation (ni Cité Libre)
export function canShipDockAtPort(state, portId) {
  if (!isPlayerWarship(state)) return { allowed: true, reason: '' };
  const owner = getPortOwner(state, portId);
  if (owner === state.nationId || owner === 'unclaimed') {
    return { allowed: true, reason: '' };
  }
  const ownerMeta = getPortOwnerMeta(owner);
  return {
    allowed: false,
    reason: `Navire de guerre interdit dans ce port (${ownerMeta.name}). Lancez un siège pour détruire les défenses !`,
    owner,
  };
}

export function getPortDefenseTier(level = 1) {
  const idx = Math.max(0, Math.min(PORT_DEFENSE_TIERS.length - 1, Math.round(level) - 1));
  return PORT_DEFENSE_TIERS[idx];
}

function buildFortsForLevel(level, keepRatio = 1.0) {
  const tier = getPortDefenseTier(level);
  const names = ['Bastion Ouest', 'Batterie Centrale', 'Tour de l’Est', 'Môle Royal'];
  const forts = [];
  for (let i = 0; i < tier.fortCount; i++) {
    forts.push({
      id: `fort_${i + 1}`,
      name: names[i] || `Batterie ${i + 1}`,
      hp: Math.max(0, Math.round(tier.hpPerFort * keepRatio)),
      maxHp: tier.hpPerFort,
      cannons: tier.cannonsPerFort,
    });
  }
  return forts;
}

export function ensurePortDefense(state, portId) {
  if (!state.portDefenses) state.portDefenses = {};
  let def = state.portDefenses[portId];
  if (!def || !Array.isArray(def.forts) || def.forts.length === 0) {
    def = {
      level: 1,
      forts: buildFortsForLevel(1, 1.0),
    };
    state.portDefenses[portId] = def;
  }
  return def;
}

export function getPortDefenseSummary(state, portId) {
  const def = ensurePortDefense(state, portId);
  const tier = getPortDefenseTier(def.level);
  const hp = def.forts.reduce((s, f) => s + Math.max(0, f.hp || 0), 0);
  const maxHp = def.forts.reduce((s, f) => s + Math.max(1, f.maxHp || 100), 0);
  const missingHp = Math.max(0, maxHp - hp);
  const repairCost = Math.ceil(missingHp * 1.5);
  const canUpgrade = def.level < PORT_DEFENSE_TIERS.length;
  const upgradeCost = canUpgrade ? tier.upgradeCost : 0;
  const nextTier = canUpgrade ? getPortDefenseTier(def.level + 1) : null;
  const totalCannons = def.forts.reduce((s, f) => s + (f.cannons || 2), 0);
  return {
    level: def.level,
    name: tier.name,
    forts: def.forts,
    hp,
    maxHp,
    missingHp,
    repairCost,
    canUpgrade,
    upgradeCost,
    nextTier,
    totalCannons,
  };
}

export function repairPortDefenses(state, portId) {
  const owner = getPortOwner(state, portId);
  if (owner !== state.nationId) {
    return { ok: false, reason: 'Vous ne pouvez réparer que les défenses de votre nation.' };
  }
  const sum = getPortDefenseSummary(state, portId);
  if (sum.missingHp <= 0) return { ok: false, reason: 'Les défenses sont déjà intactes.' };
  if (state.gold < sum.repairCost) {
    return { ok: false, reason: `Il vous faut ${sum.repairCost} Écus pour réparer les fortifications.` };
  }
  state.gold -= sum.repairCost;
  const def = ensurePortDefense(state, portId);
  def.forts.forEach((f) => { f.hp = f.maxHp; });
  addLog(state, `🛡️ Défenses de ${PORTS_BY_ID[portId]?.name || portId} réparées (-${sum.repairCost} Écus).`);
  return { ok: true, cost: sum.repairCost, defense: def };
}

export function upgradePortDefenses(state, portId) {
  const owner = getPortOwner(state, portId);
  if (owner !== state.nationId) {
    return { ok: false, reason: 'Vous ne pouvez améliorer que les défenses de votre nation.' };
  }
  const sum = getPortDefenseSummary(state, portId);
  if (!sum.canUpgrade) return { ok: false, reason: 'Fortifications déjà au niveau maximal (Forteresse royale).' };
  if (state.gold < sum.upgradeCost) {
    return { ok: false, reason: `Il vous faut ${sum.upgradeCost} Écus pour améliorer les fortifications.` };
  }
  state.gold -= sum.upgradeCost;
  const nextLevel = sum.level + 1;
  const nextTier = getPortDefenseTier(nextLevel);
  const newDef = {
    level: nextLevel,
    forts: buildFortsForLevel(nextLevel, 1.0),
  };
  state.portDefenses[portId] = newDef;
  state.reputation += 15;
  addLog(state, `🛡️ Fortifications de ${PORTS_BY_ID[portId]?.name || portId} portées au Niv. ${nextLevel} (${nextTier.name}) !`);
  return { ok: true, cost: sum.upgradeCost, defense: newDef, tier: nextTier };
}

// Rapport d'enfoncement de la coque selon le poids (Or & Bois pèsent plus lourd !)
export function getCargoDraftRatio(state) {
  const cap = Math.max(1, state.ship?.cargoCapacity || 38);
  let weighted = 0;
  for (const [id, qty] of Object.entries(state.ship?.cargo || {})) {
    if (qty <= 0) continue;
    const heaviness = id === 'or' ? 1.45 : id === 'bois' ? 1.3 : 1.0;
    weighted += qty * heaviness;
  }
  return Math.max(0, Math.min(1.0, weighted / cap));
}

// Commerce libre : tous les ports sont ouverts (bonus -10% sur les ports de votre nation).
export function canTradeWithPort(state, portId) {
  return { ok: true, status: 'open', ownerId: getPortOwner(state, portId) };
}

export function getShipClass(state) {
  return SHIP_CLASSES[state.shipClassIndex] || SHIP_CLASSES[0];
}

export function getEffectiveMaxKnots(state) {
  const sc = getShipClass(state);
  return sc.maxKnots + (state.ship?.sailUpgradeLevel || 0) * 0.85;
}

export function getCargoWeight(cargoObj) {
  let total = 0;
  for (const [id, qty] of Object.entries(cargoObj)) {
    if (qty > 0 && GOODS_BY_ID[id]) total += qty * GOODS_BY_ID[id].weight;
  }
  return total;
}

export function getFreeCargoSpace(state) {
  return Math.max(0, state.ship.cargoCapacity - getCargoWeight(state.ship.cargo));
}

export function getCompanyRank(reputation) {
  if (reputation >= 500) return 'Amiral des Sept Mers';
  if (reputation >= 260) return 'Grand Amiral des Indes';
  if (reputation >= 140) return 'Directeur Royal';
  if (reputation >= 70) return 'Armateur Confirmé';
  if (reputation >= 30) return 'Marchand Hauturier';
  return 'Capitaine Débutant';
}

export function formatDate(state) {
  return `${state.dayOfMonth} ${MONTHS_FR[state.monthIndex]} ${state.year}`;
}

export function addLog(state, message) {
  state.log.unshift(`${formatDate(state)} — ${message}`);
  if (state.log.length > 50) state.log.pop();
}

// ============================================================================
// SAISONS, ASSURANCE MARITIME & TUTORIEL DU PREMIER VOYAGE
// ============================================================================

export function getSeasonInfo(monthIndex = 0) {
  const m = ((Number(monthIndex) || 0) % 12 + 12) % 12;
  if (m === 11 || m === 0 || m === 1) return { id: 'winter', label: 'Hiver', icon: '❄️', desc: 'Draps & épices +20 %' };
  if (m >= 2 && m <= 4) return { id: 'spring', label: 'Printemps', icon: '🌱', desc: 'Bois +12 %' };
  if (m >= 5 && m <= 7) return { id: 'summer', label: 'Été', icon: '☀️', desc: 'Sucre & soie +10 %, draps -10 %' };
  return { id: 'autumn', label: 'Automne', icon: '🍂', desc: 'Vin & blé -15 % (vendanges)' };
}

const SEASONAL_PRICE_MODIFIERS = {
  winter: { draps: 1.20, epices: 1.18, vin: 1.10, the: 1.10, ble: 1.08, bois: 0.90 },
  spring: { bois: 1.12, draps: 1.05, sucre: 0.95 },
  summer: { sucre: 1.12, soie: 1.10, epices: 0.92, draps: 0.90 },
  autumn: { vin: 0.85, ble: 0.85, epices: 1.08, or: 1.05 },
};

export function getSeasonalPriceFactor(monthIndex, goodId) {
  const season = getSeasonInfo(monthIndex);
  return SEASONAL_PRICE_MODIFIERS[season.id]?.[goodId] ?? 1.0;
}

export function getPortPrice(state, portId, goodId, mode = 'buy') {
  const port = PORTS_BY_ID[portId];
  const good = GOODS_BY_ID[goodId];
  const market = state.markets[portId]?.[goodId];
  if (!port || !good || !market) return good ? good.basePrice : 10;

  const bias = port.priceBias[goodId] ?? 1.0;
  const stockRatio = (port.stockBase[goodId] || 15) / Math.max(4, market.stock);
  const stockFactor = Math.max(0.76, Math.min(1.32, Math.pow(stockRatio, 0.22)));
  const roomShift = state.roomMarketShifts?.[`${portId}:${goodId}`] || 0;
  const roomFactor = Math.max(0.68, Math.min(1.48, 1 + roomShift));
  const seasonFactor = getSeasonalPriceFactor(state.monthIndex, goodId);
  const midPrice = good.basePrice * bias * market.demandShift * stockFactor * roomFactor * seasonFactor;
  const isOwn = getPortOwner(state, portId) === state.nationId;
  const ownMult = mode === 'buy' && isOwn ? 0.90 : 1.0;
  const spread = mode === 'buy' ? 1.03 : 0.97;
  return Math.max(5, Math.round(midPrice * spread * ownMult));
}

export function getCargoEstimatedValue(state, portId = state?.currentPortId) {
  let total = 0;
  for (const [goodId, qty] of Object.entries(state?.ship?.cargo || {})) {
    if (!qty || qty <= 0) continue;
    total += qty * getPortPrice(state, portId || state.homePortId, goodId, 'sell');
  }
  return Math.round(total);
}

export function getInsuranceQuote(state, portId = state?.currentPortId) {
  const insuredValue = getCargoEstimatedValue(state, portId);
  const owner = getPortOwner(state, portId);
  const baseRate = owner === state.nationId ? 0.05 : 0.08;
  const rate = state.bounty > 0 ? 0.12 : baseRate;
  const premium = insuredValue > 0 ? Math.max(8, Math.round(insuredValue * rate)) : 0;
  const payout = Math.round(insuredValue * 0.70);
  return { insuredValue, rate, premium, payout };
}

export function buyCargoInsurance(state, portId = state?.currentPortId) {
  const quote = getInsuranceQuote(state, portId);
  if (quote.insuredValue <= 0) return { ok: false, reason: 'Votre cale est vide : chargez des marchandises avant d’assurer.' };
  const existing = state.cargoInsurance;
  if (existing && existing.insuredValue >= quote.insuredValue) {
    return { ok: false, reason: `Cargaison déjà assurée jusqu’à ${existing.payout} Écus.` };
  }
  if (state.gold < quote.premium) {
    return { ok: false, reason: `Fonds insuffisants (${quote.premium} Écus requis).` };
  }
  state.gold -= quote.premium;
  state.cargoInsurance = {
    insuredValue: quote.insuredValue,
    premiumPaid: quote.premium,
    rate: quote.rate,
    payout: quote.payout,
    portId,
    purchasedAtDay: state.dayCount,
  };
  addLog(state, `🛡️ Assurance maritime souscrite (-${quote.premium} Écus, indemnisation 70 % : ${quote.payout} Écus).`);
  return { ok: true, insurance: state.cargoInsurance, ...quote };
}

export function claimCargoInsurance(state) {
  const ins = state?.cargoInsurance;
  if (!ins || !ins.payout) return { ok: false, payout: 0 };
  const payout = Math.round(ins.payout);
  state.gold += payout;
  state.cargoInsurance = null;
  addLog(state, `🛡️ Assurance maritime versée : +${payout} Écus remboursés (70 % de la cargaison).`);
  return { ok: true, payout };
}

export function ensureShipAmmo(state) {
  if (!state.ship) return { boulet: 60, chaine: 24, mitraille: 24 };
  if (!state.ship.ammo || typeof state.ship.ammo !== 'object') {
    state.ship.ammo = { boulet: 60, chaine: 24, mitraille: 24 };
  }
  const a = state.ship.ammo;
  if (!Number.isFinite(a.boulet)) a.boulet = 60;
  if (!Number.isFinite(a.chaine)) a.chaine = 24;
  if (!Number.isFinite(a.mitraille)) a.mitraille = 24;
  return a;
}

export function getAmmoRefillCost(state) {
  const a = ensureShipAmmo(state);
  const needB = Math.max(0, 60 - Math.floor(a.boulet));
  const needC = Math.max(0, 24 - Math.floor(a.chaine));
  const needM = Math.max(0, 24 - Math.floor(a.mitraille));
  return { needB, needC, needM, cost: Math.ceil(needB * 0.5 + needC * 1.2 + needM * 1.2) };
}

export function refillShipAmmo(state) {
  const info = getAmmoRefillCost(state);
  if (info.cost <= 0) return { ok: false, reason: 'Soute à munitions déjà pleine.' };
  if (state.gold < info.cost) return { ok: false, reason: `Fonds insuffisants (${info.cost} Écus).` };
  state.gold -= info.cost;
  state.ship.ammo = { boulet: 60, chaine: 24, mitraille: 24 };
  addLog(state, `💣 Soute à munitions réapprovisionnée (-${info.cost} Écus).`);
  return { ok: true, cost: info.cost };
}

export function getPortTaxRate(state, portId) {
  const owner = getPortOwner(state, portId);
  const base = owner === state.nationId ? 0.05 : owner === 'independent' || owner === 'unclaimed' ? 0.12 : 0.20;
  return (state.bounty || 0) > 0 ? Math.min(0.45, base * 2) : base;
}

export const TUTORIAL_STEPS = [
  {
    id: 'buy',
    title: 'Achetez votre 1ʳᵉ cargaison',
    desc: 'Ouvrez La Bourse et achetez au moins 1 tonne (repérez les prix saisonniers verts !).',
    actionLabel: 'Ouvrir La Bourse',
    rewardGold: 40,
    rewardRep: 5,
  },
  {
    id: 'insure',
    title: 'Assurez votre cargaison',
    desc: 'Dans La Bourse, souscrivez l’assurance maritime (rembourse 70 % en cas de naufrage) ou passez cette étape.',
    actionLabel: 'Assurer à La Bourse',
    rewardGold: 20,
    rewardRep: 2,
  },
  {
    id: 'sail',
    title: 'Prenez la mer',
    desc: 'Cliquez sur « Prendre la Mer » pour quitter le port. Le cap conseillé est déjà tracé sur la carte.',
    actionLabel: 'Prendre la Mer',
    rewardGold: 30,
    rewardRep: 5,
  },
  {
    id: 'arrive',
    title: 'Rejoignez le port voisin',
    desc: 'Naviguez avec Z/Q/S/D (touche C face au vent) jusqu’au port cible et accostez.',
    actionLabel: 'Voir la Carte (M)',
    rewardGold: 80,
    rewardRep: 10,
  },
  {
    id: 'sell',
    title: 'Vendez & encaissez votre profit',
    desc: 'Ouvrez La Bourse et vendez votre cargaison pour boucler votre premier voyage commercial !',
    actionLabel: 'Ouvrir La Bourse',
    rewardGold: 120,
    rewardRep: 15,
  },
];

export function ensureTutorial(state) {
  if (!state.tutorial || typeof state.tutorial !== 'object') {
    const startPortId = state.homePortId || state.currentPortId || 'la_rochelle';
    const targetPortId = state.targetPortId || (startPortId === 'la_rochelle' ? 'lisbonne' : 'la_rochelle');
    state.tutorial = {
      active: false,
      dismissed: true,
      completed: false,
      stepIndex: 0,
      startPortId,
      targetPortId,
      rewarded: {},
    };
  }
  if (!state.tutorial.rewarded) state.tutorial.rewarded = {};
  return state.tutorial;
}

export function getCurrentTutorialStep(state) {
  const tut = ensureTutorial(state);
  if (!tut.active || tut.dismissed || tut.completed) return null;
  const idx = Math.max(0, Math.min(TUTORIAL_STEPS.length - 1, tut.stepIndex || 0));
  const raw = TUTORIAL_STEPS[idx];
  const targetName = PORTS_BY_ID[tut.targetPortId]?.name || 'le port voisin';
  const desc = raw.id === 'arrive'
    ? `Naviguez avec Z/Q/S/D (C face au vent) jusqu’à ${targetName} et accostez.`
    : raw.desc;
  return { ...raw, desc, index: idx, total: TUTORIAL_STEPS.length };
}

export function advanceTutorialAction(state, actionId) {
  const tut = ensureTutorial(state);
  if (!tut.active || tut.dismissed || tut.completed) return null;
  const cur = TUTORIAL_STEPS[tut.stepIndex];
  if (!cur || cur.id !== actionId) return null;

  let rewardGold = 0;
  let rewardRep = 0;
  if (!tut.rewarded[cur.id]) {
    tut.rewarded[cur.id] = true;
    rewardGold = cur.rewardGold || 0;
    rewardRep = cur.rewardRep || 0;
    state.gold += rewardGold;
    state.reputation += rewardRep;
    addLog(state, `🎓 Tutoriel : « ${cur.title} » validé (+${rewardGold} Écus) !`);
  }
  tut.stepIndex++;
  if (tut.stepIndex >= TUTORIAL_STEPS.length) {
    tut.completed = true;
    tut.active = false;
    return { completed: true, step: cur, rewardGold, rewardRep };
  }
  return { completed: false, step: cur, next: TUTORIAL_STEPS[tut.stepIndex], rewardGold, rewardRep };
}

export function skipTutorialStep(state) {
  const tut = ensureTutorial(state);
  if (!tut.active || tut.completed) return null;
  tut.stepIndex++;
  if (tut.stepIndex >= TUTORIAL_STEPS.length) {
    tut.completed = true;
    tut.active = false;
    return { completed: true };
  }
  return { completed: false, next: TUTORIAL_STEPS[tut.stepIndex] };
}

export function dismissTutorial(state) {
  const tut = ensureTutorial(state);
  tut.dismissed = true;
  tut.active = false;
}

export function resetTutorial(state) {
  const home = state.currentPortId || state.homePortId || 'la_rochelle';
  const fallbackTarget = home === 'la_rochelle' ? 'lisbonne' : home === 'plymouth' ? 'la_rochelle' : 'lisbonne';
  state.targetPortId = fallbackTarget;
  state.tutorial = {
    active: true,
    dismissed: false,
    completed: false,
    stepIndex: 0,
    startPortId: home,
    targetPortId: fallbackTarget,
    rewarded: {},
  };
}

export function getPriceAssessment(portId, goodId, price) {
  const good = GOODS_BY_ID[goodId];
  if (!good) return 'mid';
  const ratio = price / good.basePrice;
  if (ratio <= 0.88) return 'low';
  if (ratio >= 1.18) return 'high';
  return 'mid';
}

export function ensureAllMarkets(state) {
  if (!state.markets || typeof state.markets !== 'object') state.markets = {};
  PORTS.forEach((port) => {
    if (!state.markets[port.id]) state.markets[port.id] = {};
    GOODS.forEach((g) => {
      if (!state.markets[port.id][g.id]) {
        state.markets[port.id][g.id] = {
          stock: port.stockBase[g.id] ?? 15,
          demandShift: 1.0,
        };
      }
    });
  });
  if (!state.portOwners || typeof state.portOwners !== 'object') state.portOwners = {};
  PORTS.forEach((p) => {
    if (!state.portOwners[p.id]) state.portOwners[p.id] = p.initialOwner;
    if (p.regionId === 'europe') {
      if (!state.discoveredPorts) state.discoveredPorts = {};
      state.discoveredPorts[p.id] = true;
    }
  });
}

export function getBestSellPortForGood(state, fromPortId, goodId) {
  ensureAllMarkets(state);
  const fromPort = PORTS_BY_ID[fromPortId] || PORTS_BY_ID.la_rochelle;
  const buyHere = getPortPrice(state, fromPortId, goodId, 'buy');
  const unlocked = PORTS.filter((p) => p.id !== fromPortId && isRegionUnlocked(state, p.regionId));
  let best = null;
  for (const p of unlocked) {
    const sellThere = getPortPrice(state, p.id, goodId, 'sell');
    const margin = sellThere - buyHere;
    const distNM = Math.max(40, Math.round(haversineNM(fromPort.lon, fromPort.lat, p.lon, p.lat)));
    const score = margin > 0 ? margin / Math.pow(distNM / 180, 0.35) : margin;
    if (!best || score > best.score) {
      best = { portId: p.id, portName: p.name, buyHere, sellPrice: sellThere, margin, distNM, score };
    }
  }
  return best;
}

export function getTopTradeDeals(state, fromPortId, limit = 3) {
  ensureAllMarkets(state);
  const deals = [];
  for (const g of GOODS) {
    const stock = Math.floor(state.markets[fromPortId]?.[g.id]?.stock || 0);
    if (stock < 2) continue;
    const best = getBestSellPortForGood(state, fromPortId, g.id);
    if (best && best.margin >= 6) {
      deals.push({ goodId: g.id, goodName: g.name, icon: g.icon, stock, ...best });
    }
  }
  deals.sort((a, b) => b.score - a.score);
  return deals.slice(0, limit);
}

export function buyGood(state, portId, goodId, quantity) {
  ensureAllMarkets(state);
  const access = canTradeWithPort(state, portId);
  if (!access.ok) return { ok: false, reason: access.reason };
  const market = state.markets[portId][goodId];
  const good = GOODS_BY_ID[goodId];
  if (!market || !good || quantity <= 0) return { ok: false, reason: 'Quantité invalide.' };

  const freeSpace = getFreeCargoSpace(state);
  const maxBySpace = Math.floor(freeSpace / good.weight);
  const actualQty = Math.min(quantity, Math.floor(market.stock), maxBySpace);
  if (actualQty <= 0) return { ok: false, reason: maxBySpace <= 0 ? 'Cale pleine !' : 'Stock épuisé.' };

  let totalCost = 0;
  let bought = 0;
  for (let i = 0; i < actualQty; i++) {
    const unitPrice = getPortPrice(state, portId, goodId, 'buy');
    if (state.gold < totalCost + unitPrice) break;
    totalCost += unitPrice;
    market.stock = Math.max(0, market.stock - 1);
    market.demandShift = Math.min(1.45, market.demandShift + 0.012);
    bought++;
  }
  if (bought === 0) return { ok: false, reason: 'Pas assez d’Écus.' };

  if (!state.cargoAvgCost) state.cargoAvgCost = {};
  const prevQty = state.ship.cargo[goodId] || 0;
  const prevAvg = state.cargoAvgCost[goodId] || Math.round(totalCost / bought);
  const nextQty = prevQty + bought;
  state.cargoAvgCost[goodId] = Math.round(((prevQty * prevAvg) + totalCost) / nextQty);

  state.gold -= totalCost;
  state.ship.cargo[goodId] = nextQty;
  state.stats.tradesCompleted++;
  return { ok: true, qty: bought, total: totalCost, unitPrice: Math.round(totalCost / bought) };
}

export function sellGood(state, portId, goodId, quantity) {
  ensureAllMarkets(state);
  const access = canTradeWithPort(state, portId);
  if (!access.ok) return { ok: false, reason: access.reason };
  const held = state.ship.cargo[goodId] || 0;
  const market = state.markets[portId][goodId];
  if (!market || held <= 0 || quantity <= 0) return { ok: false, reason: 'Rien à vendre en cale.' };

  const actualQty = Math.min(quantity, held);
  let totalGain = 0;
  for (let i = 0; i < actualQty; i++) {
    totalGain += getPortPrice(state, portId, goodId, 'sell');
    market.stock += 1;
    market.demandShift = Math.max(0.62, market.demandShift - 0.016);
  }
  const avgCost = state.cargoAvgCost?.[goodId] || 0;
  const estProfit = avgCost > 0 ? totalGain - avgCost * actualQty : 0;
  state.ship.cargo[goodId] = held - actualQty;
  if (state.ship.cargo[goodId] <= 0) {
    delete state.ship.cargo[goodId];
    if (state.cargoAvgCost) delete state.cargoAvgCost[goodId];
  }
  state.gold += totalGain;
  state.reputation += Math.max(1, Math.floor(actualQty / 6));
  state.stats.tradesCompleted++;
  state.stats.totalProfit += totalGain;
  return { ok: true, qty: actualQty, total: totalGain, unitPrice: Math.round(totalGain / actualQty), estProfit };
}

export function sellAllCargo(state, portId) {
  let totalQty = 0;
  let totalGain = 0;
  const sold = [];
  for (const g of GOODS) {
    const held = state.ship.cargo[g.id] || 0;
    if (held <= 0) continue;
    const res = sellGood(state, portId, g.id, held);
    if (res.ok) {
      totalQty += res.qty;
      totalGain += res.total;
      sold.push({ goodId: g.id, qty: res.qty, total: res.total, unitPrice: res.unitPrice });
    }
  }
  if (totalQty <= 0) return { ok: false, reason: 'Votre cale est vide.' };
  return { ok: true, qty: totalQty, total: totalGain, sold };
}

export function sellFromWarehouse(state, portId, goodId, quantity) {
  const held = state.warehouse[goodId] || 0;
  const market = state.markets[portId]?.[goodId];
  if (!market || held <= 0 || quantity <= 0) return { ok: false, reason: 'Rien en entrepôt.' };
  const actualQty = Math.min(quantity, held);
  let totalGain = 0;
  for (let i = 0; i < actualQty; i++) {
    totalGain += getPortPrice(state, portId, goodId, 'sell');
    market.stock += 1;
    market.demandShift = Math.max(0.62, market.demandShift - 0.016);
  }
  state.warehouse[goodId] = held - actualQty;
  if (state.warehouse[goodId] <= 0) delete state.warehouse[goodId];
  state.gold += totalGain;
  state.stats.tradesCompleted++;
  state.stats.totalProfit += totalGain;
  return { ok: true, qty: actualQty, total: totalGain, unitPrice: Math.round(totalGain / actualQty) };
}

export function transferWarehouse(state, goodId, quantity, direction) {
  if (direction === 'toWarehouse') {
    const qty = Math.min(state.ship.cargo[goodId] || 0, quantity);
    if (qty <= 0) return false;
    state.ship.cargo[goodId] -= qty;
    if (state.ship.cargo[goodId] <= 0) delete state.ship.cargo[goodId];
    state.warehouse[goodId] = (state.warehouse[goodId] || 0) + qty;
    return true;
  }
  const qty = Math.min(state.warehouse[goodId] || 0, quantity, getFreeCargoSpace(state));
  if (qty <= 0) return false;
  state.warehouse[goodId] -= qty;
  if (state.warehouse[goodId] <= 0) delete state.warehouse[goodId];
  state.ship.cargo[goodId] = (state.ship.cargo[goodId] || 0) + qty;
  return true;
}

const CONTRACT_PROFILES = [
  { id: 'merchant', badge: '⚖️ Marchand', minQty: 4, maxQty: 10, rewardMult: 0.95, rep: 14, dayPad: 28 },
  { id: 'express',  badge: '⚡ Express',  minQty: 4, maxQty: 8,  rewardMult: 1.25, rep: 18, dayPad: 18, earlyBonus: true },
  { id: 'shortage', badge: '🔥 Pénurie',  minQty: 6, maxQty: 12, rewardMult: 1.40, rep: 22, dayPad: 25 },
  { id: 'royal',    badge: '👑 Royal',    minQty: 9, maxQty: 16, rewardMult: 1.32, rep: 28, dayPad: 32 },
];

// Ne propose des contrats commerciaux que vers les régions déjà cartographiées !
export function refreshContracts(state, force = false) {
  ensureAllMarkets(state);
  if (force) {
    state.contracts = state.contracts.filter((c) => c.accepted && !c.completed && c.deadlineDay > state.dayCount);
  } else {
    state.contracts = state.contracts.filter((c) => !c.completed && c.deadlineDay > state.dayCount);
  }

  const unlockedPorts = PORTS.filter((p) => isRegionUnlocked(state, p.regionId));
  const curPort = PORTS_BY_ID[state.currentPortId] || PORTS_BY_ID[state.homePortId];
  const candidates = unlockedPorts.filter((p) => p.id !== curPort.id);
  if (candidates.length === 0) return;

  let guard = 0;
  while (state.contracts.length < 7 && guard < 80) {
    guard++;
    const target = candidates[Math.floor(Math.random() * candidates.length)];
    const wantedGoods = GOODS.filter((g) => (target.priceBias[g.id] || 1) >= 1.05);
    const pool = wantedGoods.length > 0 ? wantedGoods : GOODS.slice(0, 4);
    const good = pool[Math.floor(Math.random() * pool.length)];
    if (state.contracts.some((c) => c.targetPortId === target.id && c.goodId === good.id)) continue;

    const profile = CONTRACT_PROFILES[state.contracts.length % CONTRACT_PROFILES.length];
    const dist = Math.max(120, haversineNM(curPort.lon, curPort.lat, target.lon, target.lat));
    const qty = profile.minQty + Math.floor(Math.random() * (profile.maxQty - profile.minQty + 1));
    const sellTherePrice = getPortPrice(state, target.id, good.id, 'sell');
    const reward = Math.round(qty * sellTherePrice * profile.rewardMult + dist * 0.28);
    const days = Math.max(24, Math.round(dist / 105) + profile.dayPad);

    state.contracts.push({
      id: `ct_${Date.now()}_${guard}_${Math.floor(Math.random() * 999)}`,
      type: profile.id,
      badge: profile.badge,
      earlyBonus: Boolean(profile.earlyBonus),
      repReward: profile.rep,
      targetPortId: target.id,
      goodId: good.id,
      qty,
      reward,
      accepted: false,
      completed: false,
      createdDay: state.dayCount,
      deadlineDay: state.dayCount + days,
    });
  }
}

export function fulfillContract(state, contractId) {
  const ct = state.contracts.find((c) => c.id === contractId && c.accepted && !c.completed);
  if (!ct) return { ok: false, reason: 'Contrat introuvable.' };
  if (state.currentPortId !== ct.targetPortId) {
    return { ok: false, reason: `Vous devez être à ${PORTS_BY_ID[ct.targetPortId].name}.` };
  }
  const held = state.ship.cargo[ct.goodId] || 0;
  if (held < ct.qty) return { ok: false, reason: `Il vous faut ${ct.qty} t de ${GOODS_BY_ID[ct.goodId].name}.` };
  state.ship.cargo[ct.goodId] -= ct.qty;
  if (state.ship.cargo[ct.goodId] <= 0) {
    delete state.ship.cargo[ct.goodId];
    if (state.cargoAvgCost) delete state.cargoAvgCost[ct.goodId];
  }
  const totalSpan = Math.max(1, (ct.deadlineDay || state.dayCount) - (ct.createdDay || state.dayCount - 10));
  const remaining = Math.max(0, ct.deadlineDay - state.dayCount);
  const gotEarlyBonus = Boolean(ct.earlyBonus && remaining / totalSpan >= 0.35);
  const bonusGold = gotEarlyBonus ? Math.round(ct.reward * 0.25) : 0;
  const totalReward = ct.reward + bonusGold;
  const repGain = ct.repReward || 18;
  state.gold += totalReward;
  state.reputation += repGain;
  state.stats.contractsCompleted++;
  state.stats.totalProfit += totalReward;
  ct.completed = true;
  addLog(state, `Contrat honoré à ${PORTS_BY_ID[ct.targetPortId].name} (${ct.badge || 'Marchand'}) : +${totalReward} Écus${gotEarlyBonus ? ' (bonus rapidité +25 % !)' : ''} !`);
  refreshContracts(state);
  return { ok: true, reward: totalReward, bonusGold, repGain };
}

// ============================================================================
// REVENDICATION DES VILLES DÉCOUVERTES (COLONIES NON REVENDIQUÉES)
// ============================================================================

export function countOwnedColonies(state) {
  let n = 0;
  for (const p of PORTS) {
    if (p.regionId !== 'europe' && getPortOwner(state, p.id) === state.nationId) n++;
  }
  return n;
}

export function claimPort(state, portId, method = 'charter') {
  const port = PORTS_BY_ID[portId];
  if (!port) return { ok: false, reason: 'Port introuvable.' };
  const curOwner = getPortOwner(state, portId);
  if (curOwner === state.nationId) return { ok: false, reason: 'Cette ville appartient déjà à votre Royaume.' };
  if (curOwner !== 'unclaimed') {
    return { ok: false, reason: `Cette ville est déjà sous pavillon ${getPortOwnerMeta(curOwner).name}.` };
  }
  if (!state.portOwners) state.portOwners = {};
  const nation = NATIONS_BY_ID[state.nationId] || NATIONS_BY_ID.france;

  if (method === 'charter') {
    const cost = 220;
    if (state.gold < cost) return { ok: false, reason: `Il vous faut ${cost} Écus pour fonder un comptoir royal.` };
    state.gold -= cost;
    state.portOwners[portId] = state.nationId;
    state.reputation += 25;
    state.stats.coloniesClaimed = (state.stats.coloniesClaimed || 0) + 1;
    addLog(state, `${nation.flag} ${port.name} revendiquée pacifiquement pour ${nation.name} ! (+35 Éc./mois, -10% achats)`);
    return { ok: true, msg: `${nation.flag} ${port.name} rejoint ${nation.name} ! (+35 Écus/mois d’impôts, -10% sur les achats)` };
  }

  // Méthode par la force (navire armé)
  if (state.ship.cannons < 3 || state.ship.crew < 12) {
    return { ok: false, reason: 'Il faut au moins 3 canons et 12 marins pour prendre la ville par la force.' };
  }
  const dmg = Math.max(4, Math.min(20, 18 - state.ship.cannons));
  state.ship.hull = Math.max(10, state.ship.hull - dmg);
  state.portOwners[portId] = state.nationId;
  state.reputation += 35;
  state.stats.coloniesClaimed = (state.stats.coloniesClaimed || 0) + 1;
  addLog(state, `${nation.flag} ${port.name} conquise par la force pour ${nation.name} ! (coque -${dmg} PV)`);
  return { ok: true, msg: `${nation.flag} ${port.name} capturée pour ${nation.name} ! (Coque -${dmg} PV, +35 rép.)` };
}

// ============================================================================
// LIGNES COMMERCIALES AUTOMATIQUES ENTRE VILLES (CONVOIS)
// ============================================================================

export function getBestTradeGood(state, fromId, toId) {
  let bestId = GOODS[0].id;
  let bestMargin = -Infinity;
  for (const g of GOODS) {
    const buyP = getPortPrice(state, fromId, g.id, 'buy');
    const sellP = getPortPrice(state, toId, g.id, 'sell');
    const margin = sellP - buyP;
    if (margin > bestMargin) {
      bestMargin = margin;
      bestId = g.id;
    }
  }
  return bestId;
}

export function estimateTradeRouteProfit(state, portAId, portBId, goodAB, goodBA, shipTypeId) {
  const pA = PORTS_BY_ID[portAId];
  const pB = PORTS_BY_ID[portBId];
  const ship = CONVOY_SHIPS_BY_ID[shipTypeId];
  if (!pA || !pB || !ship || portAId === portBId) return { legAB: 0, legBA: 0, roundTrip: 0, daysRound: 1, distNM: 0 };

  const distNM = Math.max(120, Math.round(haversineNM(pA.lon, pA.lat, pB.lon, pB.lat)));
  const cap = ship.capacity;
  const buyAB = getPortPrice(state, portAId, goodAB, 'buy');
  const sellAB = getPortPrice(state, portBId, goodAB, 'sell');
  const buyBA = getPortPrice(state, portBId, goodBA, 'buy');
  const sellBA = getPortPrice(state, portAId, goodBA, 'sell');

  // Marge commerciale + prime de fret maritime minimum pour garantir la rentabilité d'un convoi
  const legAB = Math.max(Math.round(cap * 2.2), Math.round((sellAB - buyAB) * cap * 0.85 + cap * 2.5));
  const legBA = Math.max(Math.round(cap * 2.2), Math.round((sellBA - buyBA) * cap * 0.85 + cap * 2.5));
  const daysOneWay = Math.max(2, Math.round(distNM / (ship.speedKnots * 20)));
  return { legAB, legBA, roundTrip: legAB + legBA, daysRound: daysOneWay * 2, distNM };
}

export function createTradeRoute(state, portAId, portBId, goodAB, goodBA, shipTypeId) {
  if (!state.tradeRoutes) state.tradeRoutes = [];
  if (portAId === portBId) return { ok: false, reason: 'Choisissez deux villes différentes.' };
  const pA = PORTS_BY_ID[portAId];
  const pB = PORTS_BY_ID[portBId];
  const ship = CONVOY_SHIPS_BY_ID[shipTypeId];
  if (!pA || !pB || !ship) return { ok: false, reason: 'Paramètres de ligne invalides.' };
  if (!isRegionUnlocked(state, pA.regionId) || !isRegionUnlocked(state, pB.regionId)) {
    return { ok: false, reason: 'Les deux ports doivent être découverts sur votre carte.' };
  }
  const accA = canTradeWithPort(state, portAId);
  if (!accA.ok) return { ok: false, reason: `${pA.name} : ${accA.reason}` };
  const accB = canTradeWithPort(state, portBId);
  if (!accB.ok) return { ok: false, reason: `${pB.name} : ${accB.reason}` };
  if (state.gold < ship.cost) return { ok: false, reason: `Il vous faut ${ship.cost} Écus pour armer ce navire.` };

  state.gold -= ship.cost;
  const route = {
    id: `tr_${Date.now()}_${Math.floor(Math.random() * 999)}`,
    shipTypeId,
    shipName: `${ship.name} #${state.tradeRoutes.length + 1}`,
    portAId,
    portBId,
    goodAB,
    goodBA,
    progress: 0.05,
    dir: 1, // 1 = A->B, -1 = B->A
    active: true,
    totalProfit: 0,
    trips: 0,
  };
  state.tradeRoutes.push(route);
  addLog(state, `🚢 Ligne commerciale créée : ${pA.name} ↔ ${pB.name} (${ship.name}).`);
  return { ok: true, route };
}

export function deleteTradeRoute(state, routeId) {
  if (!state.tradeRoutes) return false;
  const idx = state.tradeRoutes.findIndex((r) => r.id === routeId);
  if (idx === -1) return false;
  const r = state.tradeRoutes[idx];
  const ship = CONVOY_SHIPS_BY_ID[r.shipTypeId];
  const refund = ship ? Math.round(ship.cost * 0.5) : 150;
  state.gold += refund;
  state.tradeRoutes.splice(idx, 1);
  addLog(state, `Ligne commerciale dissoute (${r.shipName}) : revente du navire +${refund} Écus.`);
  return refund;
}

export function tickTradeRoutes(state, seaHours) {
  const notices = [];
  if (!state.tradeRoutes || state.tradeRoutes.length === 0 || seaHours <= 0) return notices;

  for (const r of state.tradeRoutes) {
    if (!r.active) continue;
    if (!canTradeWithPort(state, r.portAId).ok || !canTradeWithPort(state, r.portBId).ok) continue;
    const pA = PORTS_BY_ID[r.portAId];
    const pB = PORTS_BY_ID[r.portBId];
    const ship = CONVOY_SHIPS_BY_ID[r.shipTypeId];
    if (!pA || !pB || !ship) continue;

    const distNM = Math.max(120, haversineNM(pA.lon, pA.lat, pB.lon, pB.lat));
    const step = (ship.speedKnots * 1.15 * seaHours) / distNM;
    r.progress += step * r.dir;

    if (r.progress >= 1 || r.progress <= 0) {
      const arrivedAtB = r.progress >= 1;
      r.progress = arrivedAtB ? 1 : 0;
      r.dir = arrivedAtB ? -1 : 1;
      r.trips = (r.trips || 0) + 1;

      const est = estimateTradeRouteProfit(state, r.portAId, r.portBId, r.goodAB, r.goodBA, r.shipTypeId);
      let gain = arrivedAtB ? est.legAB : est.legBA;

      // Léger risque pirate si le convoi n'est pas escorté (escortPower < 5)
      if (ship.escortPower < 5 && Math.random() < 0.09) {
        gain = Math.round(gain * 0.65);
        notices.push({
          type: 'warn',
          text: `🚢 ${r.shipName} harcelé par des pirates près de ${arrivedAtB ? pB.name : pA.name} (+${gain} Écus).`,
        });
      } else {
        const destName = (arrivedAtB ? pB.name : pA.name).split(' (')[0];
        const goodName = GOODS_BY_ID[arrivedAtB ? r.goodAB : r.goodBA]?.name || 'fret';
        notices.push({
          type: 'good',
          text: `🚢 Convoi arrivé à ${destName} (${goodName}) : +${gain} Écus !`,
        });
      }

      state.gold += gain;
      r.totalProfit = (r.totalProfit || 0) + gain;
      state.stats.totalProfit = (state.stats.totalProfit || 0) + gain;
    }
  }
  return notices;
}

export function advanceDay(state, atSea) {
  state.dayCount += 1;
  state.dayOfMonth += 1;
  const alerts = [];

  if (state.dayOfMonth > 30) {
    state.dayOfMonth = 1;
    state.monthIndex += 1;
    if (state.monthIndex >= 12) { state.monthIndex = 0; state.year += 1; }
    const colonies = countOwnedColonies(state);
    if (colonies > 0) {
      const tax = colonies * 35;
      state.gold += tax;
      addLog(state, `🏛️ Impôts coloniaux (${colonies} ville(s)) : +${tax} Écus.`);
      alerts.push({ type: 'good', text: `🏛️ Impôts coloniaux (${colonies} ville(s)) : +${tax} Écus !` });
    }
    refreshContracts(state);
  }

  // Avance les convois commerciaux si on est au port (en mer ils avancent en continu)
  if (!atSea) {
    const convNotices = tickTradeRoutes(state, 24);
    convNotices.forEach((n) => alerts.push(n));
  }

  PORTS.forEach((port) => {
    GOODS.forEach((g) => {
      const m = state.markets[port.id][g.id];
      const base = port.stockBase[g.id] ?? 15;
      if (m.stock < base) m.stock += 0.45;
      else if (m.stock > base) m.stock -= 0.25;
      m.stock = Math.round(m.stock * 10) / 10;
      m.demandShift += (1.0 - m.demandShift) * 0.03;
    });
  });

  if (!state.health) state.health = { scurvy: 0, fever: 0, freshWater: 100 };
  if (atSea) {
    const consumption = 0.85 + Math.max(0, state.ship.crew - 14) * 0.014;
    state.ship.provisions = Math.max(0, state.ship.provisions - consumption);
    state.health.freshWater = Math.max(0, state.health.freshWater - (1.8 + Math.max(0, state.ship.crew - 14) * 0.03));

    const hasWine = (state.ship.cargo.vin || 0) > 0;
    if (hasWine && state.health.scurvy > 0) {
      state.health.scurvy = Math.max(0, state.health.scurvy - 2.2);
    } else if (state.ship.provisions < 12 || state.health.freshWater < 20) {
      state.health.scurvy = Math.min(100, state.health.scurvy + 4.5);
    } else {
      state.health.scurvy = Math.min(100, state.health.scurvy + 0.9);
    }

    // Fièvres tropicales près des côtes équatoriales (Afrique de l'Ouest, Indes, Asie du Sud-Est)
    const curPort = PORTS_BY_ID[state.currentPortId];
    const inTropics = curPort && curPort.climate === 'tropical';
    if (inTropics) {
      state.health.fever = Math.min(100, state.health.fever + (state.health.freshWater < 30 ? 3.2 : 1.1));
    } else {
      state.health.fever = Math.max(0, state.health.fever - 1.5);
    }

    if (state.health.scurvy >= 70 && state.ship.crew > 4 && Math.random() < 0.22) {
      state.ship.crew -= 1;
      state.ship.morale = Math.max(5, state.ship.morale - 6);
      alerts.push({ type: 'bad', text: '⚠️ Scorbut sévère ! Un marin succombe (embarquez du Vin ou ralliez un port).' });
    }
    if (state.health.fever >= 70 && state.ship.crew > 4 && Math.random() < 0.18) {
      state.ship.crew -= 1;
      alerts.push({ type: 'bad', text: '🤒 Fièvres tropicales à bord ! Un marin est perdu.' });
    }
    if (state.ship.provisions <= 0 || state.health.freshWater <= 0) {
      state.ship.morale = Math.max(5, state.ship.morale - 5);
      if (state.ship.crew > 4 && Math.random() < 0.26) {
        state.ship.crew -= 1;
        alerts.push({ type: 'bad', text: 'Soif et famine à bord ! Un marin succombe !' });
      } else {
        alerts.push({ type: 'bad', text: 'Eau douce / vivres épuisés ! Ralliez un port au plus vite !' });
      }
    } else if (Math.ceil(state.ship.provisions) === 8) {
      alerts.push({ type: 'warn', text: 'Attention : plus que 8 jours de vivres en cale.' });
    }
  } else {
    state.ship.morale = Math.min(100, state.ship.morale + 1.5);
    state.health.scurvy = Math.max(0, state.health.scurvy - 8);
    state.health.fever = Math.max(0, state.health.fever - 6);
    state.health.freshWater = 100;
  }
  return alerts;
}

// ============================================================================
// RENCONTRES PIRATES NOMMÉES & ÉVÉNEMENTS OCÉANIQUES
// ============================================================================

export function buildPirateEvent(state, pirateName = 'Corsaire Barbaresque', difficulty = 1.0) {
  return {
    id: 'pirates',
    title: `☠️ Attaque de ${pirateName} !`,
    subtitle: 'Un vaisseau pirate hisse le pavillon noir et vous coupe la route.',
    description: `Capitaine ${state.captainName}, votre navire arme ${state.ship.cannons} canon(s) et ${state.ship.crew} marins. Le pirate approche à portée de mousquet !`,
    choices: [
      {
        label: '💣 Lâcher une bordée de canons',
        hint: `Combat d’artillerie (${state.ship.cannons} canons, ${state.ship.crew} marins). Prime + butin en cas de victoire.`,
        resolve: (s) => {
          const power = s.ship.cannons * 15 + s.ship.crew * 2.2;
          const winChance = Math.min(0.92, Math.max(0.28, power / (105 * difficulty)));
          if (Math.random() < winChance) {
            const loot = Math.round((120 + Math.floor(Math.random() * 140)) * difficulty);
            const dmg = 4 + Math.floor(Math.random() * 8);
            s.gold += loot;
            s.ship.hull = Math.max(10, s.ship.hull - dmg);
            s.reputation += 16;
            s.stats.piratesDefeated++;
            let extra = '';
            if (getFreeCargoSpace(s) >= 2) {
              s.ship.cargo.or = (s.ship.cargo.or || 0) + 1;
              extra = ' et 1 t d’Or pillé';
            }
            return { tone: 'good', msg: `${pirateName} vaincu ! Butin +${loot} Écus${extra}, coque -${dmg}%, rép. +16.` };
          }
          const loss = Math.min(s.gold, Math.round((90 + Math.floor(Math.random() * 90)) * difficulty));
          const dmg = 14 + Math.floor(Math.random() * 12);
          s.gold -= loss;
          s.ship.hull = Math.max(10, s.ship.hull - dmg);
          s.ship.morale = Math.max(10, s.ship.morale - 10);
          return { tone: 'bad', msg: `Combat rude contre ${pirateName} : vous perdez ${loss} Écus (coque -${dmg}%).` };
        },
      },
      {
        label: '⚔️ Tenter l’abordage au sabre',
        hint: `Favorise un équipage nombreux (${state.ship.crew} marins) et un fort moral (${Math.round(state.ship.morale)}%). Gros butin !`,
        resolve: (s) => {
          const score = s.ship.crew * 3.5 + s.ship.morale * 0.45;
          const winChance = Math.min(0.90, Math.max(0.25, score / (115 * difficulty)));
          if (Math.random() < winChance) {
            const loot = Math.round((170 + Math.floor(Math.random() * 160)) * difficulty);
            s.gold += loot;
            s.reputation += 22;
            s.stats.piratesDefeated++;
            if (s.ship.crew > 8 && Math.random() < 0.45) s.ship.crew -= 1;
            return { tone: 'good', msg: `Abordage victorieux sur ${pirateName} ! +${loot} Écus, +22 réputation !` };
          }
          const loss = Math.min(s.gold, Math.round(120 * difficulty));
          s.gold -= loss;
          if (s.ship.crew > 6) s.ship.crew -= 2;
          s.ship.morale = Math.max(10, s.ship.morale - 12);
          return { tone: 'bad', msg: `Abordage repoussé ! -${loss} Écus et -2 marins.` };
        },
      },
      {
        label: '🪙 Payer un tribut de passage (15% du trésor)',
        hint: 'Épargne votre coque et votre équipage.',
        resolve: (s) => {
          const ransom = Math.min(s.gold, Math.max(40, Math.round(s.gold * 0.15)));
          s.gold -= ransom;
          s.ship.morale = Math.max(15, s.ship.morale - 4);
          return { tone: 'warn', msg: `Vous cédez ${ransom} Écus à ${pirateName} pour poursuivre sans casse.` };
        },
      },
      {
        label: '⛵ Virer de bord et fuir sous le vent',
        hint: 'Idéal en Caravelle rapide ; risque quelques boulets.',
        resolve: (s) => {
          if (Math.random() < 0.65) return { tone: 'good', msg: `Votre manœuvre laisse ${pirateName} dans votre sillage !` };
          const dmg = 9 + Math.floor(Math.random() * 9);
          s.ship.hull = Math.max(10, s.ship.hull - dmg);
          return { tone: 'warn', msg: `Fuite réussie mais un boulet touche la coque (-${dmg}%).` };
        },
      },
    ],
  };
}

export function rollSeaEvent(state, forceId = null, pirateName = null) {
  if (forceId === 'pirates') return buildPirateEvent(state, pirateName || 'Corsaire des Mers');

  const pool = [
    buildPirateEvent(state, 'Frégate Pirate'),
    {
      id: 'storm',
      title: 'Tempête Océanique',
      subtitle: 'Des lames déferlantes secouent votre navire.',
      description: 'Les vergues ploient sous des rafales violentes. Vos gabiers attendent vos ordres.',
      choices: [
        {
          label: 'Affaler la voilure et mettre à la cape',
          hint: 'Dégâts légers (-3 à -8%), vivres -1,5j.',
          resolve: (s) => {
            const dmg = 3 + Math.floor(Math.random() * 6);
            s.ship.hull = Math.max(10, s.ship.hull - dmg);
            s.ship.provisions = Math.max(0, s.ship.provisions - 1.5);
            return { tone: 'warn', msg: `Voilure affalée. Coque -${dmg}%, vivres -1,5j.` };
          },
        },
        {
          label: 'Garder la toile haute pour filer devant le grain',
          hint: 'Risqué, mais +8% moral et +5 rép. si réussi.',
          resolve: (s) => {
            if (Math.random() < 0.54) { s.ship.morale = Math.min(100, s.ship.morale + 8); s.reputation += 5; return { tone: 'good', msg: 'Manœuvre magistrale ! (+8% moral, +5 rép.).' }; }
            const dmg = 14 + Math.floor(Math.random() * 14);
            s.ship.hull = Math.max(8, s.ship.hull - dmg);
            return { tone: 'bad', msg: `Lame déferlante ! Coque -${dmg}%.` };
          },
        },
      ],
    },
    {
      id: 'merchant',
      title: 'Rencontre d’un Navire Marchand',
      subtitle: 'Ravitaillement et nouvelles maritimes au grand large.',
      description: 'Le capitaine propose vivres frais ou marchandises rares contre des Écus.',
      choices: [
        {
          label: 'Acheter 18 jours de vivres et agrumes (60 Écus)',
          hint: '+18j vivres, +10% moral.',
          resolve: (s) => {
            if (s.gold < 60) return { tone: 'warn', msg: 'Fonds insuffisants.' };
            s.gold -= 60;
            s.ship.provisions = Math.min(s.ship.maxProvisions, s.ship.provisions + 18);
            s.ship.morale = Math.min(100, s.ship.morale + 10);
            return { tone: 'good', msg: '+18j vivres, +10% moral.' };
          },
        },
        {
          label: 'Acheter 3 t d’Épices rares (135 Écus)',
          hint: '3 t libres en cale requises.',
          resolve: (s) => {
            if (s.gold < 135 || getFreeCargoSpace(s) < 3) return { tone: 'warn', msg: 'Trésor ou cale insuffisant.' };
            s.gold -= 135;
            s.ship.cargo.epices = (s.ship.cargo.epices || 0) + 3;
            return { tone: 'good', msg: '+3 t d’Épices embarquées !' };
          },
        },
        {
          label: 'Saluer et échanger vos cartes',
          hint: 'Gratuit (+3 rép.).',
          resolve: (s) => { s.reputation += 3; return { tone: 'good', msg: 'Échange courtois (+3 réputation).' }; },
        },
      ],
    },
    {
      id: 'flotsam',
      title: 'Épave à la dérive',
      subtitle: 'Des coffres flottent dans le courant.',
      description: 'La vigie signale plusieurs caisses cerclées de fer flottant à tribord.',
      choices: [
        {
          label: 'Mettre la chaloupe à la mer',
          hint: 'Récupération d’Écus ou de marchandises.',
          resolve: (s) => {
            const g = 65 + Math.floor(Math.random() * 95);
            s.gold += g;
            if (getFreeCargoSpace(s) >= 2) { s.ship.cargo.sucre = (s.ship.cargo.sucre || 0) + 2; return { tone: 'good', msg: `Épave fouillée : +${g} Écus et +2 t de Sucre !` }; }
            return { tone: 'good', msg: `Coffre repêché : +${g} Écus !` };
          },
        },
        {
          label: 'Garder le cap',
          hint: 'Aucun risque.',
          resolve: () => ({ tone: 'warn', msg: 'Vous poursuivez votre route.' }),
        },
      ],
    },
  ];
  return pool[Math.floor(Math.random() * pool.length)];
}
