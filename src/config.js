// ============================================================================
// CONFIGURATION MONDIALE — 34 PORTS, 3 NATIONS, TERRA INCOGNITA & CARTE 18000px
// ============================================================================

import { NE_WORLD_POLYS } from './worldgeo.js';

export const ASSETS = {
  caravelle_sans_voiles: { src: null, img: null, loaded: false, rotationOffset: Math.PI / 2 },
  caravelle_avec_voiles: { src: null, img: null, loaded: false, rotationOffset: Math.PI / 2 },
  navigateur_sheet:      { src: null, img: null, loaded: false, layout: 'horizontal', frameOrder: ['down', 'up', 'left', 'right'] },
  carte_port_ocean:      { src: null, img: null, loaded: false },
};

export const CREATOR_EMAIL = ''; // Mets ton adresse Gmail ici pour pré-remplir le bouton « Envoyer un message » !
export const PC_SERVER_URL = 'https://compagnie-des-indes.onrender.com';

export function getSharedServerUrl() {
  try {
    if (typeof window !== 'undefined' && window.location) {
      const qp = new URLSearchParams(window.location.search);
      const override = (qp.get('server') || '').trim().replace(/\/+$/, '');
      if (override) return override;
    }
  } catch {}
  return PC_SERVER_URL;
}

export function loadAssets(onUpdate) {
  Object.keys(ASSETS).forEach((key) => {
    const entry = ASSETS[key];
    if (!entry.src) return;
    const img = new Image();
    img.onload = () => { entry.img = img; entry.loaded = true; if (onUpdate) onUpdate(key, true); };
    img.onerror = () => { entry.img = null; entry.loaded = false; if (onUpdate) onUpdate(key, false); };
    img.src = entry.src;
  });
}

export function loadCustomAssetFile(key, file, onDone) {
  const entry = ASSETS[key];
  if (!entry || !file) return;
  const reader = new FileReader();
  reader.onload = () => {
    const img = new Image();
    img.onload = () => { entry.img = img; entry.loaded = true; entry.customName = file.name; if (onDone) onDone(true); };
    img.onerror = () => { if (onDone) onDone(false); };
    img.src = reader.result;
  };
  reader.readAsDataURL(file);
}

// ============================================================================
// 3 NATIONS DE DÉPART (FRANCE, ANGLETERRE, ESPAGNE)
// ============================================================================

export const STARTING_NATIONS = [
  {
    id: 'france',
    name: 'Royaume de France',
    shortName: 'France',
    flag: '🇫🇷',
    color: '#1d4ed8',
    homePortId: 'la_rochelle',
    shipName: 'La Petite Hermine',
    startGold: 320,
    hullBonus: 0,
    cannonsStart: 1,
    startCargo: { vin: 8, draps: 4 },
    bonusText: 'Port : La Rochelle • 320 Écus • Barque de base + Vin & Draps.',
  },
  {
    id: 'angleterre',
    name: 'Royaume d’Angleterre',
    shortName: 'Angleterre',
    flag: '🏴󠁧󠁢󠁥󠁮󠁧󠁿',
    color: '#b91c1c',
    homePortId: 'plymouth',
    shipName: 'The Little Hind',
    startGold: 280,
    hullBonus: 15,
    cannonsStart: 2,
    startCargo: { draps: 6, bois: 6 },
    bonusText: 'Port : Plymouth • 280 Écus • Coque +15 & 2 canons dès le départ.',
  },
  {
    id: 'espagne',
    name: 'Couronne d’Espagne',
    shortName: 'Espagne',
    flag: '🇪🇸',
    color: '#ca8a04',
    homePortId: 'seville',
    shipName: 'La Niña',
    startGold: 400,
    hullBonus: 0,
    cannonsStart: 1,
    startCargo: { vin: 5, ble: 6 },
    bonusText: 'Port : Cadix (Séville) • 400 Écus • Route courte vers les Canaries.',
  },
];

export const NATIONS_BY_ID = Object.fromEntries(STARTING_NATIONS.map((n) => [n.id, n]));

// ============================================================================
// PUISSANCES DIPLOMATIQUES (ALLIANCES COMMERCIALES & GUERRES)
// ============================================================================

export const DIPLOMACY_POWERS = [
  {
    id: 'france',
    name: 'Royaume de France',
    shortName: 'France',
    flag: '🇫🇷',
    allianceCost: 140,
    peaceCost: 180,
    description: 'Puissance atlantique et méditerranéenne : vins, blé et draps.',
    patrol: { name: 'Frégate Royale de France', lon: -3.8, lat: 46.4, rLon: 1.4, rLat: 0.9, phase: 0.6 },
  },
  {
    id: 'angleterre',
    name: 'Royaume d’Angleterre',
    shortName: 'Angleterre',
    flag: '🏴󠁧󠁢󠁥󠁮󠁧󠁿',
    allianceCost: 140,
    peaceCost: 180,
    description: 'Arsenaux de la Manche et chantiers navals : draps fins et bois de marine.',
    patrol: { name: 'Galion de la Couronne', lon: -5.2, lat: 49.4, rLon: 1.5, rLat: 0.85, phase: 2.1 },
  },
  {
    id: 'espagne',
    name: 'Couronne d’Espagne',
    shortName: 'Espagne',
    flag: '🇪🇸',
    allianceCost: 150,
    peaceCost: 200,
    description: 'Flotte des Indes à Cadix et porte de Gibraltar vers les Amériques.',
    patrol: { name: 'Galion d’Espagne', lon: -8.3, lat: 35.8, rLon: 1.4, rLat: 0.8, phase: 3.7 },
  },
  {
    id: 'independent',
    name: 'Ligue des Cités Libres',
    shortName: 'Cités Libres',
    flag: '🏛️',
    allianceCost: 100,
    peaceCost: 150,
    description: 'Lisbonne, Amsterdam et Venise : grands comptoirs d’épices, de soie et de banque.',
    patrol: { name: 'Caraque de Lisbonne', lon: -11.2, lat: 38.6, rLon: 1.4, rLat: 1.0, phase: 5.0 },
  },
];

export const DIPLOMACY_BY_ID = Object.fromEntries(DIPLOMACY_POWERS.map((p) => [p.id, p]));

// ============================================================================
// RÉGIONS DU GLOBE (BROUILLARD DE GUERRE / TERRA INCOGNITA)
// ============================================================================
// Au début de la partie, seule 'europe' est révélée. Toutes les autres régions
// sont grisées jusqu'à l'accomplissement de leur Mission d'Exploration !

export const WORLD_REGIONS = {
  europe: {
    id: 'europe',
    name: 'Europe & Méditerranée',
    unlockedByDefault: true,
    fogBoxes: [{ minLon: -14, maxLon: 38, minLat: 33, maxLat: 62 }],
  },
  west_africa: {
    id: 'west_africa',
    name: 'Îles Atlantiques & Afrique de l’Ouest',
    unlockedByDefault: false,
    beacon: { lon: -16.1, lat: 28.5, label: 'Cap vers les Canaries' },
    fogBoxes: [
      { minLon: -34, maxLon: -14, minLat: 33, maxLat: 62 },
      { minLon: -34, maxLon: 38, minLat: 0, maxLat: 33, label: true },
    ],
  },
  americas_north: {
    id: 'americas_north',
    name: 'Amérique du Nord & Caraïbes',
    unlockedByDefault: false,
    beacon: { lon: -66.0, lat: 22.0, label: 'Route du Nouveau Monde' },
    fogBoxes: [{ minLon: -108, maxLon: -34, minLat: 0, maxLat: 62, label: true }],
  },
  south_africa: {
    id: 'south_africa',
    name: 'Atlantique Sud, Brésil & Cap',
    unlockedByDefault: false,
    beacon: { lon: 14.0, lat: -32.0, label: 'Route du Cap des Tempêtes' },
    fogBoxes: [{ minLon: -58, maxLon: 48, minLat: -58, maxLat: 0, label: true }],
  },
  indian_ocean: {
    id: 'indian_ocean',
    name: 'Océan Indien & Indes Orientales',
    unlockedByDefault: false,
    beacon: { lon: 68.0, lat: 14.0, label: 'Route des Indes (Goa)' },
    fogBoxes: [
      { minLon: 38, maxLon: 105, minLat: 0, maxLat: 62, label: true },
      { minLon: 48, maxLon: 105, minLat: -58, maxLat: 0 },
    ],
  },
  east_asia: {
    id: 'east_asia',
    name: 'Chine, Japon & Îles aux Épices',
    unlockedByDefault: false,
    beacon: { lon: 113.8, lat: 19.0, label: 'Mers de Chine & Cipangu' },
    fogBoxes: [{ minLon: 105, maxLon: 152, minLat: -14, maxLat: 62, label: true }],
  },
  pacific_south: {
    id: 'pacific_south',
    name: 'Pacifique, Pérou & Terra Australis',
    unlockedByDefault: false,
    beacon: { lon: -102.0, lat: 14.0, label: 'Traversée du Pacifique' },
    fogBoxes: [
      { minLon: -180, maxLon: -108, minLat: -58, maxLat: 62, label: true },
      { minLon: -108, maxLon: -58, minLat: -58, maxLat: 0 },
      { minLon: 105, maxLon: 152, minLat: -58, maxLat: -14 },
      { minLon: 152, maxLon: 180, minLat: -58, maxLat: 62, label: true },
    ],
  },
};

export function isRegionUnlocked(state, regionId) {
  if (regionId === 'europe') return true;
  return Boolean(state?.unlockedRegions?.[regionId]);
}

export function isPointRevealed(state, lon, lat) {
  if (!state?.unlockedRegions) return true;
  for (const [id, reg] of Object.entries(WORLD_REGIONS)) {
    if (!isRegionUnlocked(state, id)) continue;
    for (const b of reg.fogBoxes) {
      if (lon >= b.minLon && lon <= b.maxLon && lat >= b.minLat && lat <= b.maxLat) return true;
    }
  }
  return false;
}

// ============================================================================
// PROJECTION DE MERCATOR MONDIALE AGRANDIE (10800 x 4500)
// ============================================================================

export const GEO_BOUNDS = { minLon: -180.0, maxLon: 180.0, minLat: -58.0, maxLat: 62.0 };
export const SEA_WORLD = { width: 18000, height: 7500 }; // 50 px / degré lon — vastes océans !

export function mercatorY(latDeg) {
  const rad = (latDeg * Math.PI) / 180;
  return Math.log(Math.tan(Math.PI / 4 + rad / 2));
}
export const MERC_MIN_Y = mercatorY(GEO_BOUNDS.minLat);
export const MERC_MAX_Y = mercatorY(GEO_BOUNDS.maxLat);

export function wrapLon(lon) {
  let l = lon;
  while (l > 180) l -= 360;
  while (l < -180) l += 360;
  return l;
}

export function wrapWorldX(x) {
  return ((x % SEA_WORLD.width) + SEA_WORLD.width) % SEA_WORLD.width;
}

export function shortestDeltaX(fromX, toX) {
  let dx = toX - fromX;
  if (dx > SEA_WORLD.width / 2) dx -= SEA_WORLD.width;
  if (dx < -SEA_WORLD.width / 2) dx += SEA_WORLD.width;
  return dx;
}

export function geoToWorld(lon, lat) {
  const x = ((lon - GEO_BOUNDS.minLon) / 360.0) * SEA_WORLD.width;
  const clampedLat = Math.max(GEO_BOUNDS.minLat, Math.min(GEO_BOUNDS.maxLat, lat));
  const my = mercatorY(clampedLat);
  const y = ((MERC_MAX_Y - my) / (MERC_MAX_Y - MERC_MIN_Y)) * SEA_WORLD.height;
  return [Math.round(x * 10) / 10, Math.round(y * 10) / 10];
}

export function worldToGeo(x, y) {
  const wx = wrapWorldX(x);
  const lon = GEO_BOUNDS.minLon + (wx / SEA_WORLD.width) * 360.0;
  const my = MERC_MAX_Y - (y / SEA_WORLD.height) * (MERC_MAX_Y - MERC_MIN_Y);
  const lat = ((2 * Math.atan(Math.exp(my)) - Math.PI / 2) * 180) / Math.PI;
  return { lon, lat };
}

export function haversineNM(lon1, lat1, lon2, lat2) {
  const R_NM = 3440.065;
  const toRad = Math.PI / 180;
  const dLat = (lat2 - lat1) * toRad;
  const dLon = wrapLon(lon2 - lon1) * toRad;
  const a = Math.sin(dLat / 2) ** 2 + Math.cos(lat1 * toRad) * Math.cos(lat2 * toRad) * Math.sin(dLon / 2) ** 2;
  return 2 * R_NM * Math.asin(Math.min(1, Math.sqrt(a)));
}

export function pixelsPerNM(latDeg) {
  const pxPerDegLon = SEA_WORLD.width / 360.0; // 50 px/deg
  const cosLat = Math.max(0.32, Math.cos((latDeg * Math.PI) / 180));
  return pxPerDegLon / (60 * cosLat);
}

export function formatCoord(val, posHem, negHem) {
  const hem = val >= 0 ? posHem : negHem;
  const abs = Math.abs(val);
  const deg = Math.floor(abs);
  const min = Math.floor((abs - deg) * 60);
  return `${deg}°${String(min).padStart(2, '0')}' ${hem}`;
}

export function formatGeoPosition(lon, lat) {
  return `${formatCoord(lat, 'N', 'S')}, ${formatCoord(lon, 'E', 'O')}`;
}

export function formatBearing(angleRad) {
  const deg = Math.round(((angleRad * 180) / Math.PI + 90 + 360) % 360);
  const dirs = ['N', 'NE', 'E', 'SE', 'S', 'SO', 'O', 'NO'];
  return `${String(deg).padStart(3, '0')}° ${dirs[Math.round(deg / 45) % 8]}`;
}

export function getPrevailingWind(lon, lat, timePhase = 0, monthIndex = 3) {
  const drift = Math.sin(timePhase * 0.08 + lon * 0.04) * 0.22;
  if (lat >= 35) return { zone: 'Vents d’Ouest (Nord)', angle: -0.15 + drift, knots: 17 + Math.sin(timePhase * 0.1 + lat * 0.1) * 4 };
  if (lat >= 26) return { zone: 'Calmes subtropicaux N', angle: 0.8 + Math.sin(timePhase * 0.14 + lon * 0.06) * 1.1, knots: 8 + Math.cos(timePhase * 0.12) * 3 };
  if (lat >= -2) {
    if (lon > 42 && lon < 118) {
      const isSummerMonsoon = monthIndex >= 4 && monthIndex <= 8; // Mai → Septembre : Mousson du Sud-Ouest
      if (isSummerMonsoon) {
        return { zone: 'Mousson d’Été (SO → Indes)', angle: -0.78 + drift * 0.4, knots: 20 + Math.sin(timePhase * 0.1) * 3.5 };
      }
      return { zone: 'Mousson d’Hiver (NE → Afrique)', angle: 2.38 + drift * 0.4, knots: 18 + Math.sin(timePhase * 0.1) * 3 };
    }
    if (lat >= 5) {
      return { zone: 'Alizés du Nord-Est', angle: Math.PI * 0.85 + drift * 0.6, knots: 17.5 + Math.sin(timePhase * 0.09 + lon * 0.05) * 3.5 };
    }
  }
  if (lat >= -5) return { zone: 'Pot-au-Noir (Équateur)', angle: Math.PI + Math.sin(timePhase * 0.15 + lon * 0.08) * 1.3, knots: 6.5 + Math.cos(timePhase * 0.11) * 2.5 };
  if (lat >= -26) return { zone: 'Alizés du Sud-Est', angle: -Math.PI * 0.85 + drift * 0.6, knots: 17.5 + Math.sin(timePhase * 0.09 + lon * 0.05) * 3.5 };
  if (lat >= -35) return { zone: 'Calmes subtropicaux S', angle: -0.7 + Math.sin(timePhase * 0.13 + lon * 0.06) * 1.0, knots: 8.5 + Math.cos(timePhase * 0.1) * 3 };
  return { zone: 'Quarantièmes Rugissants', angle: 0.12 + drift * 0.5, knots: 23 + Math.sin(timePhase * 0.12 + lon * 0.05) * 5 };
}

export function getOceanCurrent(lon, lat) {
  if (lon > -82 && lon < -20 && lat > 24 && lat < 45) {
    const dist = Math.abs(lat - (25 + ((lon + 82) / 62) * 18));
    if (dist < 4.5) { const s = (1 - dist / 4.5) * 1.9; return { vxKnots: s * 0.88, vyKnots: -s * 0.45, name: 'Gulf Stream' }; }
  }
  if (lon > -22 && lon < -10 && lat > 12 && lat < 35) return { vxKnots: -0.45, vyKnots: 0.8, name: 'Courant des Canaries' };
  if (lon > 16 && lon < 42 && lat > -38 && lat < -20) return { vxKnots: -1.1, vyKnots: 0.75, name: 'Courant des Aiguilles' };
  if (lon > 125 && lon < 178 && lat > 24 && lat < 42) return { vxKnots: 1.5, vyKnots: -0.45, name: 'Courant Kuroshio' };
  if (lat > 9 && lat < 21 && (lon < -20 || lon > 125)) return { vxKnots: -1.05, vyKnots: 0, name: 'Courant Équatorial' };
  if (lat < -38) return { vxKnots: 1.6, vyKnots: 0, name: 'Courant Austral' };
  return { vxKnots: 0, vyKnots: 0, name: null };
}

// ============================================================================
// 9 MARCHANDISES HISTORIQUES
// ============================================================================

export const GOODS = [
  { id: 'vin',    name: 'Vin de Bordeaux',   basePrice: 24,  weight: 1, icon: '🍷', category: 'Europe' },
  { id: 'ble',    name: 'Blé & Farine',      basePrice: 14,  weight: 1, icon: '🌾', category: 'Europe' },
  { id: 'draps',  name: 'Draps & Tissus',    basePrice: 36,  weight: 1, icon: '🧵', category: 'Europe' },
  { id: 'bois',   name: 'Bois de Chêne',     basePrice: 20,  weight: 1, icon: '🪵', category: 'Europe' },
  { id: 'sucre',  name: 'Sucre & Cacao',     basePrice: 52,  weight: 1, icon: '🍯', category: 'Amériques' },
  { id: 'epices', name: 'Épices des Indes',  basePrice: 70,  weight: 1, icon: '🌶️', category: 'Indes' },
  { id: 'the',    name: 'Thé & Café',        basePrice: 64,  weight: 1, icon: '🍵', category: 'Orient' },
  { id: 'soie',   name: 'Soie & Porcelaine', basePrice: 108, weight: 1, icon: '🏮', category: 'Asie' },
  { id: 'or',     name: 'Or & Argent',       basePrice: 125, weight: 1, icon: '🪙', category: 'Trésors' },
];
export const GOODS_BY_ID = Object.fromEntries(GOODS.map((g) => [g.id, g]));

export const SHIP_CLASSES = [
  {
    id: 'barque', role: 'starter', blueprint: 'caravel_lateen', roleLabel: 'Caravelle Latine', name: 'La Niña (1492) — Caravelle Latine', cost: 0,
    tier: 1, tierLabel: 'Niv. 1 — Départ', era: 'XVIᵉ', century: 16, reqRep: 0,
    year: 1492, tonnage: 60, lengthM: 21, beamM: 6.2, draftM: 2.1, avgKnots: 4.5,
    historicalCrew: '20–24 marins', historicalGuns: '2–4 fauconneaux',
    historicalNote: 'Dite Santa Clara : coque lisse à franc-bord, 3 mâts latins très rapides au près.',
    gunDecks: 0, gunPortsSide: 2, mastCount: 3, rigType: 'lateen',
    hullColor: '#7a4f2b', stripeColor: '#9b6b3f', trimColor: '#5c381c', lowerColor: '#3a2415',
    copperBottom: false, sternStyle: 'low', bowStyle: 'short',
    maxHull: 75, maxCargo: 42, maxCrew: 22, maxCannons: 4, maxProvisions: 48,
    maxKnots: 8.0, closeHauledBonus: 0.92, turnRate: 1.08, hullScale: 0.88,
    description: 'Authentique caravelle ibérique à voiles latines triangulaires (1492) : excellente remontée au vent et tirant d’eau réduit.',
  },
  {
    id: 'caravelle', role: 'merchant', blueprint: 'carrack', roleLabel: 'Caraque', name: 'La Grande Hermine (1535) — Caraque', cost: 1400,
    tier: 2, tierLabel: 'Niv. 2 — Apprenti', era: 'XVIᵉ', century: 16, reqRep: 30,
    year: 1535, tonnage: 120, lengthM: 35, beamM: 7.5, draftM: 3.1, avgKnots: 4.2,
    historicalCrew: '40–60 hommes', historicalGuns: '6–8 pièces',
    historicalNote: 'Nef-caraque malouine de Jacques Cartier, 120 tonneaux, utilisée pour remonter le Saint-Laurent.',
    gunDecks: 1, gunPortsSide: 4, mastCount: 3, rigType: 'carrack',
    hullColor: '#6f4524', stripeColor: '#a67a44', trimColor: '#c89c4d', lowerColor: '#352011',
    copperBottom: false, sternStyle: 'castle_med', bowStyle: 'carrack',
    maxHull: 125, maxCargo: 95, maxCrew: 40, maxCannons: 8, maxProvisions: 95,
    maxKnots: 7.0, closeHauledBonus: 0.80, turnRate: 0.90, hullScale: 1.02,
    description: 'Caraque malouine de Jacques Cartier (120 tx) : 3 mâts (carrés + artimon latin), château arrière surélevé.',
  },
  {
    id: 'flute', role: 'merchant', blueprint: 'fluyt', roleLabel: 'Flûte', name: 'De Halve Maen (1608) — Flûte / Vlieboot', cost: 3800,
    tier: 3, tierLabel: 'Niv. 3 — Armateur', era: 'XVIIᵉ', century: 17, reqRep: 80,
    year: 1608, tonnage: 220, lengthM: 26, beamM: 5.5, draftM: 2.7, avgKnots: 4.0,
    historicalCrew: '18–24 marins', historicalGuns: '4–8 pièces de 3 lb',
    historicalNote: 'Inspirée du vlieboot/flûte néerlandaise : pont étroit pour réduire le péage du Sund et équipage réduit.',
    gunDecks: 1, gunPortsSide: 4, mastCount: 3, rigType: 'fluyt',
    hullColor: '#724822', stripeColor: '#2f5d3f', trimColor: '#d09b44', lowerColor: '#362111',
    copperBottom: false, sternStyle: 'fluyt', bowStyle: 'blunt',
    maxHull: 160, maxCargo: 180, maxCrew: 26, maxCannons: 8, maxProvisions: 140,
    maxKnots: 6.8, closeHauledBonus: 0.78, turnRate: 0.74, hullScale: 1.14,
    description: 'Cargo hollandais ventru à équipage économe : reine historique du fret océanique.',
  },
  {
    id: 'caraque', role: 'merchant', blueprint: 'grand_carrack', roleLabel: 'Grande Nau', name: 'Madre de Deus (1589) — Grande Nau', cost: 8800,
    tier: 3, tierLabel: 'Niv. 3 — Compagnie', era: 'XVIᵉ', century: 16, reqRep: 120,
    year: 1589, tonnage: 1450, lengthM: 50, beamM: 14.0, draftM: 6.5, avgKnots: 4.0,
    historicalCrew: '600–700 hommes', historicalGuns: '32 canons',
    historicalNote: 'Géante portugaise des Indes (quille 30,5 m, 7 ponts) : jusqu’à 500 t d’épices, soie et or en cale.',
    gunDecks: 2, gunPortsSide: 8, mastCount: 4, rigType: 'four_mast',
    hullColor: '#663c1d', stripeColor: '#b97b35', trimColor: '#e0bc66', lowerColor: '#2d190c',
    copperBottom: false, sternStyle: 'castle_huge', bowStyle: 'carrack',
    maxHull: 255, maxCargo: 320, maxCrew: 85, maxCannons: 32, maxProvisions: 200,
    maxKnots: 5.5, closeHauledBonus: 0.72, turnRate: 0.58, hullScale: 1.32,
    description: 'Colossale caraque portugaise à 4 mâts (1 450 tx, quille 30,5 m) : forteresse marchande des Indes Orientales.',
  },
  {
    id: 'brigantin', role: 'warship', blueprint: 'galleon', roleLabel: 'Galion de Course', name: 'Golden Hind (1577) — Galion de Course', cost: 2200,
    tier: 2, tierLabel: 'Niv. 2 — Corsaire', era: 'XVIᵉ', century: 16, reqRep: 45,
    year: 1577, tonnage: 300, lengthM: 31, beamM: 6.1, draftM: 3.0, avgKnots: 5.0,
    historicalCrew: '80–85 hommes', historicalGuns: '22 canons',
    historicalNote: 'Ex-Pelican de Sir Francis Drake (150 tx burthen, 300 t déplaç.), circumnavigation 1577–1580.',
    gunDecks: 1, gunPortsSide: 7, mastCount: 3, rigType: 'galleon',
    hullColor: '#5c381c', stripeColor: '#b5843c', trimColor: '#dbb258', lowerColor: '#2c1a0e',
    copperBottom: false, sternStyle: 'galleon', bowStyle: 'beak',
    maxHull: 175, maxCargo: 60, maxCrew: 80, maxCannons: 22, maxProvisions: 95,
    maxKnots: 8.0, closeHauledBonus: 0.88, turnRate: 1.04, hullScale: 1.06,
    description: 'Galion corsaire de Francis Drake (31 m, 22 canons, 8 nds) : profil bas taillé pour la chasse et l’abordage.',
  },
  {
    id: 'fregate', role: 'warship', blueprint: 'royal_galleon', roleLabel: 'Galion Royal', name: 'San Martín (1580) — Galion Royal', cost: 6500, removed: true,
    tier: 3, tierLabel: 'Niv. 3 — Capitaine', era: 'XVIᵉ', century: 16, reqRep: 100,
    year: 1580, tonnage: 1000, lengthM: 55, beamM: 12.0, draftM: 4.8, avgKnots: 4.4,
    historicalCrew: '470 hommes', historicalGuns: '48 canons',
    historicalNote: 'São Martinho, navire amiral de l’Invincible Armada (1588) : 55 m hors tout, 12 m de maître-bau.',
    gunDecks: 2, gunPortsSide: 10, mastCount: 3, rigType: 'galleon',
    hullColor: '#563119', stripeColor: '#9e2a2b', trimColor: '#e2bc63', lowerColor: '#28160c',
    copperBottom: false, sternStyle: 'galleon_royal', bowStyle: 'beak',
    maxHull: 310, maxCargo: 105, maxCrew: 140, maxCannons: 48, maxProvisions: 165,
    maxKnots: 7.2, closeHauledBonus: 0.82, turnRate: 0.78, hullScale: 1.24,
    description: 'Navire amiral ibérique de 1588 (55 m, 48 canons) : double pont d’artillerie lourde et proue éperonnée.',
  },
  {
    id: 'galion', role: 'warship', blueprint: 'royal_flagship', roleLabel: 'Vaisseau Tudor', name: 'Mary Rose (1511) — Vaisseau Royal', cost: 11500,
    tier: 3, tierLabel: 'Niv. 3 — Amiral XVIᵉ', era: 'XVIᵉ', century: 16, reqRep: 140,
    year: 1511, tonnage: 600, lengthM: 43, beamM: 12.2, draftM: 4.6, avgKnots: 4.2,
    historicalCrew: '400 hommes', historicalGuns: '90 pièces (16 lourds)',
    historicalNote: 'Grande caraque d’Henri VIII (refonte 1536) : pionnière des sabords de batterie basse pour bordées.',
    gunDecks: 2, gunPortsSide: 10, mastCount: 4, rigType: 'four_mast',
    hullColor: '#572f18', stripeColor: '#b91c1c', trimColor: '#e5c158', lowerColor: '#2a160c',
    copperBottom: false, sternStyle: 'castle_huge', bowStyle: 'carrack',
    maxHull: 420, maxCargo: 160, maxCrew: 180, maxCannons: 56, maxProvisions: 220,
    maxKnots: 6.4, closeHauledBonus: 0.76, turnRate: 0.64, hullScale: 1.40,
    description: 'Vaisseau royal Tudor à 4 mâts (43 m, 90 pièces dont couleuvrines de bronze) : citadelle flottante.',
  },
  // --- NAVIRES DU XVIIIᵉ SIÈCLE (Niv. 4 & Niv. 5 Prestige) ---
  {
    id: 'hermione_1779', role: 'warship', blueprint: 'frigate_18', roleLabel: 'Frégate de 12', name: 'L’Hermione (1779) — Frégate XVIIIᵉ', cost: 16500,
    tier: 4, tierLabel: 'Niv. 4 — XVIIIᵉ', era: 'XVIIIᵉ', century: 18, reqRep: 180,
    year: 1779, tonnage: 1166, lengthM: 65, beamM: 11.2, draftM: 4.8, avgKnots: 6.5,
    historicalCrew: '316 hommes', historicalGuns: '26×12 lb + 6×6 lb (32)',
    historicalNote: 'Frégate de classe Concorde (La Fayette, 1780) : lignes fines, coque doublée de cuivre, voiles carrées hautes + focs et brigantine.',
    gunDecks: 1, gunPortsSide: 13, mastCount: 3, rigType: 'ship_18',
    hullColor: '#1e1b18', stripeColor: '#d9a441', trimColor: '#e9c46a', lowerColor: '#8d5336',
    copperBottom: true, sternStyle: 'gallery_18', bowStyle: 'jibboom',
    maxHull: 360, maxCargo: 95, maxCrew: 165, maxCannons: 32, maxProvisions: 190,
    maxKnots: 11.5, closeHauledBonus: 0.90, turnRate: 0.98, hullScale: 1.30,
    description: 'Frégate rapide du XVIIIᵉ siècle doublée de cuivre : chasse impitoyable, virements vifs et batterie de 32 canons.',
  },
  {
    id: 'indiaman_18', role: 'merchant', blueprint: 'east_indiaman', roleLabel: 'East Indiaman', name: 'Götheborg (1738) — East Indiaman', cost: 21000,
    tier: 4, tierLabel: 'Niv. 4 — XVIIIᵉ', era: 'XVIIIᵉ', century: 18, reqRep: 220,
    year: 1738, tonnage: 788, lengthM: 58.5, beamM: 11.0, draftM: 5.2, avgKnots: 5.2,
    historicalCrew: '140 marins', historicalGuns: '30 canons (8 lb)',
    historicalNote: 'Vaisseau de la Compagnie des Indes orientales suédoise : immense cale camouflée avec une batterie complète d’autodéfense.',
    gunDecks: 1, gunPortsSide: 10, mastCount: 3, rigType: 'ship_18',
    hullColor: '#2c221b', stripeColor: '#c9973e', trimColor: '#e2bc63', lowerColor: '#5c4b39',
    copperBottom: false, sternStyle: 'gallery_18', bowStyle: 'jibboom',
    maxHull: 380, maxCargo: 420, maxCrew: 110, maxCannons: 30, maxProvisions: 260,
    maxKnots: 8.2, closeHauledBonus: 0.80, turnRate: 0.68, hullScale: 1.34,
    description: 'Roi du commerce XVIIIᵉ : 420 t de cale marchande et 30 canons pour traverser les routes les plus dangereuses.',
  },
  {
    id: 'temeraire_74', role: 'warship', blueprint: 'ship_of_line_74', roleLabel: 'Vaisseau de 74', name: 'Le Téméraire (1782) — Vaisseau de 74', cost: 32000,
    tier: 4, tierLabel: 'Niv. 4 — Ligne XVIIIᵉ', era: 'XVIIIᵉ', century: 18, reqRep: 300,
    year: 1782, tonnage: 2900, lengthM: 56, beamM: 14.5, draftM: 6.5, avgKnots: 5.0,
    historicalCrew: '650–700 hommes', historicalGuns: '74 canons (36/18/8 lb)',
    historicalNote: 'Archétype français (plans Sané-Borda) : la meilleure synthèse maniabilité / puissance de feu du XVIIIᵉ siècle, double batterie.',
    gunDecks: 2, gunPortsSide: 14, mastCount: 3, rigType: 'ship_18_heavy',
    hullColor: '#1d1b18', stripeColor: '#d49d3a', trimColor: '#f1cc6b', lowerColor: '#8d5336',
    copperBottom: true, sternStyle: 'gallery_double_18', bowStyle: 'jibboom',
    maxHull: 560, maxCargo: 140, maxCrew: 260, maxCannons: 74, maxProvisions: 280,
    maxKnots: 8.6, closeHauledBonus: 0.80, turnRate: 0.62, hullScale: 1.48,
    description: 'Vaisseau de ligne de 74 canons à double pont percé : conçu pour écraser flottes et forteresses côtières.',
  },
  {
    id: 'victory_1765', role: 'warship', blueprint: 'first_rate_100', roleLabel: '1ᵉʳ Rang 104 canons', name: 'HMS Victory (1765) — 1ᵉʳ Rang', cost: 55000,
    tier: 5, tierLabel: 'Niv. 5 — Prestige', era: 'XVIIIᵉ', century: 18, reqRep: 480,
    year: 1765, tonnage: 3556, lengthM: 69.3, beamM: 15.8, draftM: 8.8, avgKnots: 4.5,
    historicalCrew: '850 hommes', historicalGuns: '104 canons (3 batteries)',
    historicalNote: 'Vaisseau de 1ᵉʳ rang à 3 ponts complets (bandes ocre-noir Nelson, coque cuivre, triple galerie dorée à 3 fanaux).',
    gunDecks: 3, gunPortsSide: 15, mastCount: 3, rigType: 'first_rate',
    hullColor: '#181818', stripeColor: '#e1ab3b', trimColor: '#f6d470', lowerColor: '#8f5236',
    copperBottom: true, sternStyle: 'gallery_triple_18', bowStyle: 'jibboom',
    maxHull: 780, maxCargo: 180, maxCrew: 360, maxCannons: 104, maxProvisions: 340,
    maxKnots: 7.4, closeHauledBonus: 0.74, turnRate: 0.50, hullScale: 1.62,
    description: 'Citadelle royale suprême à 3 batteries (104 canons) : l’objectif ultime des plus grands amiraux.',
  },
];

export function getShipTierMultiplier(tier = 1) {
  return +(1 + (Math.max(1, Number(tier) || 1) - 1) * 0.65).toFixed(2);
}

export function getShipTradeInValue(currentShipClass) {
  return Math.round(((currentShipClass && currentShipClass.cost) || 0) * 0.5);
}

export function renderShipBlueprintSvg(s, nationId = 'france', { realScale = false, width = 360, height = 166 } = {}) {
  if (!s) return '';
  const W = width;
  const H = height;
  const wl = Math.round(H * 0.76);
  const century = s.century || (s.year >= 1700 ? 18 : 16);
  const lenM = s.lengthM || 32;
  const draftM = s.draftM || 3.2;
  const gunDecks = s.gunDecks ?? (s.maxCannons >= 60 ? 2 : s.maxCannons >= 8 ? 1 : 0);
  const gunPortsSide = s.gunPortsSide || Math.max(2, Math.min(14, Math.ceil((s.maxCannons || 4) / Math.max(1, gunDecks * 2 || 2))));
  const mastCount = s.mastCount || (s.blueprint === 'grand_carrack' || s.blueprint === 'royal_flagship' ? 4 : 3);
  const rigType = s.rigType || (s.blueprint === 'caravel_lateen' ? 'lateen' : century === 18 ? 'ship_18' : 'galleon');
  const sternStyle = s.sternStyle || (century === 18 ? 'gallery_18' : 'castle_med');
  const bowStyle = s.bowStyle || (century === 18 ? 'jibboom' : 'beak');
  const hullColor = s.hullColor || '#663c1d';
  const stripeColor = s.stripeColor || '#c9973e';
  const trimColor = s.trimColor || '#e2bc63';
  const lowerColor = s.lowerColor || '#321e11';

  const baseScale = realScale
    ? (W / 118)
    : ((W * 0.62) / Math.max(24, lenM * 0.92));

  const hullL = lenM * (century === 18 ? 0.78 : 0.86) * baseScale;
  const bowExtra = bowStyle === 'jibboom' ? hullL * 0.34 : bowStyle === 'beak' ? hullL * 0.24 : bowStyle === 'carrack' ? hullL * 0.20 : hullL * 0.14;
  const cx = W * 0.49;
  const sternX = cx - hullL * 0.50;
  const bowX = cx + hullL * 0.50;
  const freeboard = (gunDecks === 3 ? 7.6 : gunDecks === 2 ? 6.0 : sternStyle === 'castle_huge' ? 5.6 : 4.0)
    * (realScale ? Math.max(0.72, lenM / 55) : 1) * (H * 0.015) / (century === 18 ? 1 : 1.05);
  const fb = Math.max(12, Math.min(H * 0.20, freeboard));
  const draftPx = Math.max(7, draftM * (H * 0.012) * (realScale ? 1 : Math.min(1.4, 48 / lenM)));

  const sternLift = sternStyle === 'castle_huge' ? fb * 1.10
    : sternStyle === 'castle_med' ? fb * 0.90
    : sternStyle === 'galleon_royal' ? fb * 0.85
    : sternStyle === 'galleon' ? fb * 0.70
    : sternStyle === 'fluyt' ? fb * 0.80
    : sternStyle === 'gallery_triple_18' ? fb * 0.60
    : sternStyle === 'gallery_double_18' ? fb * 0.54
    : fb * 0.42;
  const bowLift = (sternStyle === 'castle_huge' || sternStyle === 'castle_med') ? fb * 0.62
    : century === 18 ? fb * 0.24 : fb * 0.40;

  const deckY = wl - fb;
  const sternTopY = deckY - sternLift;
  const bowTopY = deckY - bowLift;

  const flagMarkup = (() => {
    const fx = sternX - 18;
    const fy = sternTopY - 21;
    const fw = 16;
    const fh = 10;
    if (nationId === 'france') {
      return `<g transform="translate(${fx},${fy})"><rect width="${fw / 3}" height="${fh}" fill="#002654"/><rect x="${fw / 3}" width="${fw / 3}" height="${fh}" fill="#ffffff"/><rect x="${fw * 2 / 3}" width="${fw / 3}" height="${fh}" fill="#ce1126"/><rect width="${fw}" height="${fh}" fill="none" stroke="#1f2937" stroke-width="0.6"/></g>`;
    }
    if (nationId === 'angleterre') {
      return `<g transform="translate(${fx},${fy})"><rect width="${fw}" height="${fh}" fill="#ffffff"/><rect x="${fw * 0.4}" width="${fw * 0.2}" height="${fh}" fill="#ce1126"/><rect y="${fh * 0.37}" width="${fw}" height="${fh * 0.26}" fill="#ce1126"/><rect width="${fw}" height="${fh}" fill="none" stroke="#1f2937" stroke-width="0.6"/></g>`;
    }
    return `<g transform="translate(${fx},${fy})"><rect width="${fw}" height="${fh}" fill="#aa151b"/><rect y="${fh * 0.25}" width="${fw}" height="${fh * 0.5}" fill="#f1bf00"/><rect width="${fw}" height="${fh}" fill="none" stroke="#1f2937" stroke-width="0.6"/></g>`;
  })();

  let out = '';
  // Fond parchemin architectural + grille discrète + eau
  out += `<rect x="0" y="0" width="${W}" height="${wl}" fill="#f5ecd2"/>`;
  for (let gx = 20; gx < W; gx += 20) out += `<line x1="${gx}" y1="0" x2="${gx}" y2="${H}" stroke="rgba(120,82,38,0.08)" stroke-width="1"/>`;
  for (let gy = 20; gy < H; gy += 20) out += `<line x1="0" y1="${gy}" x2="${W}" y2="${gy}" stroke="rgba(120,82,38,0.08)" stroke-width="1"/>`;
  out += `<rect x="0" y="${wl}" width="${W}" height="${H - wl}" fill="rgba(26,94,128,0.22)"/>`;
  out += `<line x1="8" y1="${wl}" x2="${W - 8}" y2="${wl}" stroke="#1d5f80" stroke-width="1.1" stroke-dasharray="4,3"/>`;

  // Œuvres vives (cuivre XVIIIe ou bois sombre)
  const keelLeft = sternX + hullL * 0.08;
  const keelRight = bowX - hullL * 0.14;
  out += `<path d="M ${sternX + 2} ${wl} C ${sternX - 2} ${wl + draftPx * 0.8}, ${keelLeft - 5} ${wl + draftPx}, ${keelLeft + 6} ${wl + draftPx} L ${keelRight} ${wl + draftPx} C ${bowX - 2} ${wl + draftPx * 0.82}, ${bowX + hullL * 0.02} ${wl + draftPx * 0.25}, ${bowX + 2} ${wl} Z" fill="${lowerColor}" stroke="#23160d" stroke-width="0.9"/>`;
  if (s.copperBottom) {
    out += `<path d="M ${sternX + 5} ${wl + 2} L ${bowX - 2} ${wl + 2} C ${bowX - 5} ${wl + draftPx * 0.72}, ${keelRight} ${wl + draftPx - 1}, ${keelRight} ${wl + draftPx - 1} L ${keelLeft + 6} ${wl + draftPx - 1} Z" fill="#a86441" opacity="0.72"/>`;
  }
  out += `<path d="M ${sternX + 1} ${wl - 2} L ${sternX - 4} ${wl - 1} L ${sternX - 5} ${wl + draftPx * 0.86} L ${sternX + 3} ${wl + draftPx * 0.84} Z" fill="#2c1c11"/>`;

  // Œuvres mortes
  const waistX1 = sternX + hullL * 0.34;
  const waistX2 = bowX - hullL * (century === 18 ? 0.12 : 0.26);
  out += `<path d="M ${sternX} ${wl} L ${sternX - (century === 18 ? 2 : 3.5)} ${sternTopY} L ${sternX + hullL * (sternStyle === 'castle_huge' ? 0.31 : 0.27)} ${sternTopY + sternLift * 0.20} L ${waistX1} ${deckY} L ${waistX2} ${deckY} L ${bowX - hullL * (century === 18 ? 0.01 : 0.15)} ${bowTopY} L ${bowX + (bowStyle === 'carrack' ? hullL * 0.06 : 2)} ${bowTopY + (bowStyle === 'carrack' ? 0 : bowLift * 0.18)} C ${bowX + hullL * 0.07} ${deckY + fb * 0.32}, ${bowX + hullL * 0.04} ${wl - 2}, ${bowX + 2} ${wl} Z" fill="${hullColor}" stroke="#1b120c" stroke-width="1"/>`;

  // Bandes & sabords
  const stripeCount = gunDecks === 3 ? 3 : gunDecks === 2 ? 2 : 1;
  for (let d = 0; d < stripeCount; d++) {
    const bandH = century === 18 ? Math.max(3.8, fb * 0.20) : Math.max(3, fb * 0.16);
    const by = wl - 4 - d * (bandH + 3.2) - bandH;
    const bx1 = sternX + hullL * 0.04;
    const bx2 = bowX - hullL * 0.04;
    out += `<rect x="${bx1}" y="${by}" width="${bx2 - bx1}" height="${bandH}" fill="${stripeColor}" opacity="${century === 18 ? 0.96 : 0.72}"/>`;
    const ports = Math.max(2, gunPortsSide - (d === 2 ? 2 : 0));
    const span = Math.max(12, bx2 - bx1 - 10);
    const pw = Math.max(2.2, span / (ports * 2.2));
    const ph = Math.max(2.2, bandH * 0.64);
    for (let p = 0; p < ports; p++) {
      const px = bx1 + 5 + (span / Math.max(1, ports - 1)) * p - pw / 2;
      const py = by + (bandH - ph) / 2;
      out += `<rect x="${px}" y="${py}" width="${pw}" height="${ph}" fill="#14110f"/>`;
    }
  }
  out += `<line x1="${sternX + 2}" y1="${deckY + 1}" x2="${bowX - 2}" y2="${deckY + 1}" stroke="${trimColor}" stroke-width="0.9" opacity="0.85"/>`;

  // Galeries de poupe vitrées XVIIIe & fanaux
  if (sternStyle.startsWith('gallery_')) {
    const tiers = sternStyle === 'gallery_triple_18' ? 3 : sternStyle === 'gallery_double_18' ? 2 : 1;
    const gw = Math.max(10, hullL * 0.12);
    for (let t = 0; t < tiers; t++) {
      const gy = deckY - (t + 1) * 5.2;
      out += `<rect x="${sternX - 2}" y="${gy}" width="${gw}" height="4" rx="0.8" fill="#e8c35f" stroke="#2e1e0f" stroke-width="0.6"/>`;
      for (let i = 0; i < 3; i++) {
        out += `<rect x="${sternX - 1 + (gw - 2) * (i / 3) + 0.6}" y="${gy + 0.8}" width="${(gw / 3) * 0.7}" height="2.3" fill="#93c5fd"/>`;
      }
    }
    const lCount = tiers === 3 ? 3 : tiers === 2 ? 2 : 1;
    for (let l = 0; l < lCount; l++) {
      out += `<rect x="${sternX - 2 + l * 3.5}" y="${sternTopY - 3.2}" width="2.8" height="3.5" rx="0.8" fill="#fef08a" stroke="#713f12" stroke-width="0.6"/>`;
    }
  } else {
    out += `<rect x="${sternX - 1.5}" y="${sternTopY - 3.2}" width="2.8" height="3.2" rx="0.8" fill="#fde68a" stroke="#5c381c" stroke-width="0.6"/>`;
  }

  // Beaupré & figure de proue
  const bowAngle = century === 18 ? -0.34 : -0.46;
  const bowTipX = bowX + Math.cos(bowAngle) * bowExtra;
  const bowTipY = bowTopY + Math.sin(bowAngle) * bowExtra;
  out += `<line x1="${bowX - hullL * 0.06}" y1="${bowTopY + 2.5}" x2="${bowTipX}" y2="${bowTipY}" stroke="#3e2412" stroke-width="1.5"/>`;
  if (bowStyle === 'beak' || bowStyle === 'jibboom') {
    out += `<path d="M ${bowX} ${deckY + 3.5} Q ${bowX + bowExtra * 0.44} ${deckY + 1.5} ${bowX + bowExtra * 0.40} ${bowTopY + 3.5} L ${bowX - 2} ${bowTopY + 2.5} Z" fill="${trimColor}" opacity="0.9"/>`;
  }

  // Mâts plafonnés pour ne jamais rogner en haut
  const maxMastRoom = Math.max(38, deckY - 18);
  const mastH = Math.min(maxMastRoom / 1.02, hullL * (century === 18 ? 0.68 : 0.62));
  let masts;
  if (mastCount === 4) {
    masts = [
      { x: sternX + hullL * 0.12, h: mastH * 0.56, rig: 'lateen', w: hullL * 0.17 },
      { x: sternX + hullL * 0.27, h: mastH * 0.72, rig: 'lateen', w: hullL * 0.20 },
      { x: cx + hullL * 0.02,     h: mastH * 1.00, rig: 'square', w: hullL * 0.28, tiers: 3 },
      { x: bowX - hullL * 0.20,   h: mastH * 0.80, rig: 'square', w: hullL * 0.23, tiers: 2 },
    ];
  } else if (rigType === 'lateen') {
    masts = [
      { x: sternX + hullL * 0.20, h: mastH * 0.66, rig: 'lateen', w: hullL * 0.24 },
      { x: cx,                    h: mastH * 0.96, rig: 'lateen', w: hullL * 0.30 },
      { x: bowX - hullL * 0.22,   h: mastH * 0.76, rig: 'lateen', w: hullL * 0.25 },
    ];
  } else if (century === 18) {
    const tiersMain = rigType === 'first_rate' ? 4 : 3;
    masts = [
      { x: sternX + hullL * 0.20, h: mastH * 0.78, rig: 'square_spanker', w: hullL * 0.21, tiers: 3 },
      { x: cx,                    h: mastH * 1.02, rig: 'square', w: hullL * 0.29, tiers: tiersMain },
      { x: bowX - hullL * 0.20,   h: mastH * 0.88, rig: 'square', w: hullL * 0.25, tiers: 3 },
    ];
  } else {
    masts = [
      { x: sternX + hullL * 0.20, h: mastH * 0.66, rig: 'lateen', w: hullL * 0.20 },
      { x: cx,                    h: mastH * 0.98, rig: 'square', w: hullL * 0.28, tiers: s.blueprint === 'royal_galleon' ? 3 : 2 },
      { x: bowX - hullL * 0.21,   h: mastH * 0.78, rig: 'square', w: hullL * 0.22, tiers: 2 },
    ];
  }

  const fore = masts[masts.length - 1];
  out += `<line x1="${fore.x}" y1="${deckY - fore.h * 0.65}" x2="${bowTipX}" y2="${bowTipY}" stroke="rgba(45,30,18,0.48)" stroke-width="0.7"/>`;
  if (century === 18) {
    out += `<polygon points="${fore.x},${deckY - fore.h * 0.65} ${bowTipX},${bowTipY} ${bowX + bowExtra * 0.36},${bowTopY + Math.sin(bowAngle) * bowExtra * 0.36 + 2}" fill="#fcf6e8" stroke="#856e4d" stroke-width="0.65" opacity="0.9"/>`;
    out += `<polygon points="${fore.x},${deckY - fore.h * 0.42} ${bowX + bowExtra * 0.56},${bowTopY + Math.sin(bowAngle) * bowExtra * 0.56} ${bowX + 5},${bowTopY + 1}" fill="#f7edd5" stroke="#856e4d" stroke-width="0.65" opacity="0.9"/>`;
  } else {
    const spritX = bowX + bowExtra * 0.48;
    const spritY = bowTopY + Math.sin(bowAngle) * bowExtra * 0.48;
    out += `<path d="M ${spritX - 5} ${spritY} Q ${spritX + 3} ${spritY + 8} ${spritX + 7} ${spritY + 10} L ${spritX - 3} ${spritY + 10} Z" fill="#f7edd5" stroke="#7d6443" stroke-width="0.55" opacity="0.88"/>`;
  }

  masts.forEach((m, mi) => {
    const baseY = mi === 0 ? sternTopY + sternLift * 0.25 : deckY;
    const topY = deckY - m.h;
    if (mi > 0) {
      const prev = masts[mi - 1];
      out += `<line x1="${m.x}" y1="${topY + m.h * 0.22}" x2="${prev.x}" y2="${deckY - prev.h * 0.16}" stroke="rgba(45,30,18,0.34)" stroke-width="0.6"/>`;
    }
    out += `<line x1="${m.x}" y1="${baseY}" x2="${m.x}" y2="${topY}" stroke="#3e2412" stroke-width="1.6"/>`;
    out += `<rect x="${m.x - 2.8}" y="${deckY - m.h * 0.46}" width="5.6" height="2" fill="#4a2b14"/>`;
    if (m.rig === 'lateen') {
      const yx1 = m.x + m.w * 0.38, yy1 = deckY - m.h * 0.26;
      const yx2 = m.x - m.w * 0.56, yy2 = topY + m.h * 0.04;
      out += `<path d="M ${yx1} ${yy1} L ${yx2} ${yy2} Q ${m.x - m.w * 0.10} ${deckY - m.h * 0.22} ${yx1} ${yy1} Z" fill="#fffaf0" stroke="#7b6345" stroke-width="0.7" opacity="0.95"/>`;
      out += `<line x1="${yx1}" y1="${yy1}" x2="${yx2}" y2="${yy2}" stroke="#3b2210" stroke-width="1"/>`;
    } else {
      const bands = [
        { y0: deckY - m.h * 0.14, y1: deckY - m.h * 0.44, wf: 1.00 },
        { y0: deckY - m.h * 0.48, y1: deckY - m.h * 0.73, wf: 0.76 },
        { y0: deckY - m.h * 0.76, y1: deckY - m.h * 0.92, wf: 0.52 },
        { y0: deckY - m.h * 0.94, y1: topY + 2,           wf: 0.36 },
      ].slice(0, m.tiers || 2);
      bands.forEach((b, bi) => {
        const hw = (m.w * b.wf) / 2;
        const belly = hw * 0.44;
        out += `<path d="M ${m.x - hw} ${b.y1} L ${m.x + hw} ${b.y1} Q ${m.x + hw + belly * 0.72} ${(b.y0 + b.y1) / 2} ${m.x + hw * 0.94} ${b.y0} Q ${m.x} ${b.y0 - (bi === 0 ? 3.5 : 1.5)} ${m.x - hw * 0.94} ${b.y0} Q ${m.x - hw + belly * 0.32} ${(b.y0 + b.y1) / 2} ${m.x - hw} ${b.y1} Z" fill="${bi % 2 === 0 ? '#fdf6e4' : '#f4e7c8'}" stroke="#79603f" stroke-width="0.6" opacity="0.96"/>`;
        out += `<line x1="${m.x - hw - 1}" y1="${b.y1}" x2="${m.x + hw + 1}" y2="${b.y1}" stroke="#3e2412" stroke-width="0.9"/>`;
      });
      if (m.rig === 'square_spanker') {
        const gx = m.x - m.w * 0.92;
        out += `<polygon points="${m.x},${deckY - m.h * 0.45} ${gx},${deckY - m.h * 0.56} ${gx - 5},${sternTopY - 2} ${m.x},${deckY - m.h * 0.14}" fill="#fcf5e3" stroke="#79603f" stroke-width="0.65" opacity="0.95"/>`;
      }
    }
    if (mi === (mastCount === 4 ? 2 : 1)) {
      const pc = nationId === 'france' ? '#002654' : nationId === 'angleterre' ? '#ce1126' : '#aa151b';
      out += `<path d="M ${m.x} ${topY} L ${m.x - 16} ${topY + 2.5} L ${m.x} ${topY + 4.5} Z" fill="${pc}" opacity="0.88"/>`;
    }
  });

  // Mât de pavillon arrière + drapeau
  out += `<line x1="${sternX - 1.5}" y1="${sternTopY}" x2="${sternX - 1.5}" y2="${sternTopY - 22}" stroke="#2f1c0e" stroke-width="1"/>`;
  out += flagMarkup;

  // Légende discrète
  out += `<text x="10" y="15" font-size="10.5" font-weight="700" fill="#4a3118">${s.year || ''} • ${lenM} m • ${gunDecks === 0 ? 'Pont léger' : `${gunDecks} batt.`}</text>`;
  out += `<text x="${W - 14}" y="${H - 7}" text-anchor="end" font-size="9.5" fill="#1e4963">${mastCount} mâts • ${s.era || ''}</text>`;

  return `<svg viewBox="0 0 ${W} ${H}" class="ship-blueprint-svg" role="img" aria-label="Plan historique de ${s.name}" style="width:100%;height:auto;display:block;border-radius:6px;border:1px solid rgba(110,78,42,0.42);">${out}</svg>`;
}

// Niveaux de fortifications portuaires (réparables & améliorables)
export const PORT_DEFENSE_TIERS = [
  { level: 1, name: 'Fortin de bois',      fortCount: 2, hpPerFort: 100, cannonsPerFort: 2, upgradeCost: 350 },
  { level: 2, name: 'Bastion en pierre',   fortCount: 2, hpPerFort: 160, cannonsPerFort: 4, upgradeCost: 700 },
  { level: 3, name: 'Citadelle XVIᵉ',      fortCount: 3, hpPerFort: 200, cannonsPerFort: 5, upgradeCost: 1200 },
  { level: 4, name: 'Forteresse royale',   fortCount: 4, hpPerFort: 240, cannonsPerFort: 6, upgradeCost: 0 },
];

export const CONVOY_SHIP_TYPES = [
  { id: 'barque_conv', name: 'Barque de Convoi', cost: 420, capacity: 28, speedKnots: 7.4, escortPower: 1, desc: 'Petit convoi bon marché pour relier deux ports proches.' },
  { id: 'caravelle_conv', name: 'Caravelle de Ligne', cost: 1050, capacity: 65, speedKnots: 9.2, escortPower: 2, desc: 'Rapide et rentable sur les routes européennes et africaines.' },
  { id: 'flute_conv', name: 'Flûte Marchande', cost: 2200, capacity: 135, speedKnots: 8.6, escortPower: 3, desc: 'Gros volume de fret : profits massifs à chaque traversée.' },
  { id: 'fregate_conv', name: 'Convoi Escorté (Guerre)', cost: 3600, capacity: 165, speedKnots: 10.0, escortPower: 6, desc: 'Escorté par une frégate : rapide et immunisé aux pertes pirates.' },
];
export const CONVOY_SHIPS_BY_ID = Object.fromEntries(CONVOY_SHIP_TYPES.map((c) => [c.id, c]));

// ============================================================================
// 34 PORTS HISTORIQUES RÉPARTIS DANS LES 7 RÉGIONS DU GLOBE
// ============================================================================
// Les villes d'Europe appartiennent déjà à leur royaume (ou cité indépendante).
// Toutes les 25 villes découvertes par Expéditions sont NON REVENDIQUÉES ('unclaimed') :
// le joueur doit aller les récupérer pour son pays !

const EUROPEAN_OWNERS = {
  la_rochelle: 'france',
  bordeaux: 'france',
  nantes: 'france',
  brest: 'france',
  saint_malo: 'france',
  marseille: 'france',
  plymouth: 'angleterre',
  bristol: 'angleterre',
  londres: 'angleterre',
  portsmouth: 'angleterre',
  liverpool: 'angleterre',
  seville: 'espagne',
  la_corogne: 'espagne',
  barcelone: 'espagne',
  valence: 'espagne',
  naples: 'espagne',
  lisbonne: 'independent',
  porto: 'independent',
  amsterdam: 'independent',
  anvers: 'independent',
  hambourg: 'independent',
  genes: 'independent',
  venise: 'independent',
};

const RAW_PORTS = [
  // --- 1. EUROPE (23 ports — visibles dès le début) ---
  { id:'la_rochelle', name:'La Rochelle', regionId:'europe', continent:'Europe', region:'Royaume de France', lon:-1.15, lat:46.16, launchLon:-2.05, launchLat:46.05, dockRadius:36, flagColor:'#1d4ed8', roofColor:'#9e472d', quayTint:'#c8bba1', climate:'temperate', description:'Cité fortifiée du Golfe de Gascogne, bastion maritime de France.', priceBias:{vin:0.68,ble:0.76,draps:0.76,bois:0.84,sucre:1.38,epices:1.46,the:1.42,soie:1.54,or:1.44}, stockBase:{vin:52,ble:56,draps:38,bois:44,sucre:8,epices:6,the:6,soie:4,or:3} },
  { id:'bordeaux', name:'Bordeaux', regionId:'europe', continent:'Europe', region:'Royaume de France (Aquitaine)', lon:-1.18, lat:45.55, launchLon:-2.10, launchLat:45.45, dockRadius:34, flagColor:'#1d4ed8', roofColor:'#8e3b29', quayTint:'#d4c6a8', climate:'temperate', description:'Port de la Lune : premier marché européen de vin et de pastel.', priceBias:{vin:0.60,ble:0.78,draps:0.86,bois:0.88,sucre:1.36,epices:1.42,the:1.38,soie:1.50,or:1.40}, stockBase:{vin:68,ble:48,draps:28,bois:34,sucre:8,epices:7,the:6,soie:4,or:3} },
  { id:'nantes', name:'Nantes (Loire)', regionId:'europe', continent:'Europe', region:'Royaume de France (Bretagne)', lon:-2.15, lat:47.20, launchLon:-3.00, launchLat:47.10, dockRadius:35, flagColor:'#1d4ed8', roofColor:'#6e4933', quayTint:'#c6bea9', climate:'temperate', description:'Grand port de l’estuaire de la Loire : blé, vin nantais, bois et sucre colonial.', priceBias:{vin:0.74,ble:0.66,draps:0.88,bois:0.72,sucre:1.26,epices:1.40,the:1.34,soie:1.48,or:1.38}, stockBase:{vin:42,ble:62,draps:28,bois:52,sucre:14,epices:8,the:7,soie:4,or:4} },
  { id:'brest', name:'Brest (Bretagne)', regionId:'europe', continent:'Europe', region:'Royaume de France (Armorique)', lon:-4.55, lat:48.35, launchLon:-5.45, launchLat:48.20, dockRadius:36, flagColor:'#1d4ed8', roofColor:'#4f5d6b', quayTint:'#bdb7a9', climate:'temperate', description:'Arsenal royal à la pointe de Bretagne : bois de mâture et munitions de marine.', priceBias:{vin:1.06,ble:0.82,draps:0.88,bois:0.62,sucre:1.34,epices:1.44,the:1.40,soie:1.52,or:1.38}, stockBase:{vin:22,ble:44,draps:26,bois:64,sucre:10,epices:8,the:8,soie:4,or:4} },
  { id:'saint_malo', name:'Saint-Malo', regionId:'europe', continent:'Europe', region:'Royaume de France (Manche)', lon:-2.05, lat:48.68, launchLon:-2.35, launchLat:49.15, dockRadius:34, flagColor:'#1d4ed8', roofColor:'#5c534a', quayTint:'#c2b9a8', climate:'temperate', description:'Cité corsaire fortifiée sur la Manche : armements rapides et goût pour les prises d’épices.', priceBias:{vin:0.96,ble:0.84,draps:0.80,bois:0.76,sucre:1.30,epices:1.48,the:1.44,soie:1.56,or:1.40}, stockBase:{vin:26,ble:42,draps:36,bois:46,sucre:12,epices:8,the:8,soie:5,or:6} },
  { id:'plymouth', name:'Plymouth', regionId:'europe', continent:'Europe', region:'Royaume d’Angleterre', lon:-4.14, lat:50.36, launchLon:-4.35, launchLat:49.75, dockRadius:36, flagColor:'#b91c1c', roofColor:'#535c68', quayTint:'#beb6a6', climate:'temperate', description:'Grand arsenal de la Manche d’où appareillent les explorateurs anglais.', priceBias:{vin:1.18,ble:0.84,draps:0.70,bois:0.76,sucre:1.34,epices:1.48,the:1.46,soie:1.56,or:1.42}, stockBase:{vin:18,ble:40,draps:52,bois:48,sucre:10,epices:8,the:10,soie:5,or:5} },
  { id:'portsmouth', name:'Portsmouth', regionId:'europe', continent:'Europe', region:'Royaume d’Angleterre (Manche)', lon:-1.10, lat:50.72, launchLon:-1.10, launchLat:50.25, dockRadius:36, flagColor:'#b91c1c', roofColor:'#4b5563', quayTint:'#beb6a5', climate:'temperate', description:'Base navale royale face à la Normandie : draps, bois et ravitaillement de guerre.', priceBias:{vin:1.24,ble:0.82,draps:0.72,bois:0.70,sucre:1.32,epices:1.46,the:1.44,soie:1.54,or:1.38}, stockBase:{vin:16,ble:42,draps:50,bois:58,sucre:10,epices:8,the:10,soie:5,or:5} },
  { id:'bristol', name:'Bristol', regionId:'europe', continent:'Europe', region:'Royaume d’Angleterre (Ouest)', lon:-3.15, lat:51.40, launchLon:-4.45, launchLat:51.30, dockRadius:34, flagColor:'#b91c1c', roofColor:'#62544a', quayTint:'#c2b9a7', climate:'temperate', description:'Port marchand de l’Ouest anglais, berceau des expéditions vers Terre-Neuve.', priceBias:{vin:1.22,ble:0.80,draps:0.74,bois:0.78,sucre:1.30,epices:1.44,the:1.40,soie:1.52,or:1.38}, stockBase:{vin:16,ble:44,draps:46,bois:44,sucre:12,epices:8,the:8,soie:5,or:4} },
  { id:'liverpool', name:'Liverpool', regionId:'europe', continent:'Europe', region:'Royaume d’Angleterre (Mer d’Irlande)', lon:-3.10, lat:53.45, launchLon:-3.95, launchLat:53.65, dockRadius:34, flagColor:'#b91c1c', roofColor:'#57534e', quayTint:'#bbb4a5', climate:'temperate', description:'Port montant de la mer d’Irlande : lainages abondants, forte demande en vin et sucre.', priceBias:{vin:1.36,ble:0.78,draps:0.64,bois:0.74,sucre:1.38,epices:1.52,the:1.48,soie:1.58,or:1.40}, stockBase:{vin:14,ble:48,draps:66,bois:46,sucre:10,epices:7,the:9,soie:4,or:4} },
  { id:'londres', name:'Londres (Tamise)', regionId:'europe', continent:'Europe', region:'Royaume d’Angleterre', lon:0.90, lat:51.50, launchLon:1.85, launchLat:51.60, dockRadius:37, flagColor:'#b91c1c', roofColor:'#4b5563', quayTint:'#c5bca8', climate:'temperate', description:'Cœur marchand de la Couronne anglaise : draps fins à bas prix, thé et épices hors de prix.', priceBias:{vin:1.30,ble:0.92,draps:0.62,bois:0.86,sucre:1.36,epices:1.56,the:1.58,soie:1.62,or:1.42}, stockBase:{vin:16,ble:36,draps:72,bois:34,sucre:10,epices:7,the:12,soie:5,or:7} },
  { id:'amsterdam', name:'Amsterdam', regionId:'europe', continent:'Europe', region:'Provinces-Unies (Mer du Nord)', lon:4.60, lat:52.46, launchLon:3.70, launchLat:52.55, dockRadius:36, flagColor:'#ea580c', roofColor:'#8f3a27', quayTint:'#bfb8a8', climate:'temperate', description:'Bourse florissante de la Mer du Nord : draps fins et soif d’épices d’Orient.', priceBias:{vin:1.16,ble:0.82,draps:0.72,bois:0.78,sucre:1.34,epices:1.52,the:1.48,soie:1.58,or:1.38}, stockBase:{vin:20,ble:42,draps:48,bois:45,sucre:10,epices:12,the:10,soie:6,or:6} },
  { id:'anvers', name:'Anvers (Escaut)', regionId:'europe', continent:'Europe', region:'Pays-Bas (Flandre)', lon:3.45, lat:51.40, launchLon:2.75, launchLat:51.75, dockRadius:36, flagColor:'#d97706', roofColor:'#8b432b', quayTint:'#cbc0a8', climate:'temperate', description:'Grande place financière du XVIᵉ : draps flamands, or et épices d’Orient.', priceBias:{vin:1.24,ble:0.88,draps:0.66,bois:0.94,sucre:1.32,epices:1.54,the:1.44,soie:1.52,or:1.28}, stockBase:{vin:18,ble:36,draps:64,bois:28,sucre:12,epices:14,the:9,soie:8,or:9} },
  { id:'hambourg', name:'Hambourg (Elbe)', regionId:'europe', continent:'Europe', region:'Ligue Hanséatique', lon:8.55, lat:53.85, launchLon:7.65, launchLat:54.05, dockRadius:35, flagColor:'#64748b', roofColor:'#7c3f2c', quayTint:'#c1b8a4', climate:'temperate', description:'Port hanséatique du Nord : abondance de bois de marine et de blé, grand besoin de vin.', priceBias:{vin:1.42,ble:0.64,draps:0.84,bois:0.58,sucre:1.38,epices:1.50,the:1.42,soie:1.54,or:1.36}, stockBase:{vin:12,ble:66,draps:32,bois:76,sucre:10,epices:8,the:8,soie:5,or:5} },
  { id:'porto', name:'Porto (Douro)', regionId:'europe', continent:'Europe', region:'Royaume de Portugal (Nord)', lon:-8.70, lat:41.15, launchLon:-9.55, launchLat:41.15, dockRadius:34, flagColor:'#15803d', roofColor:'#a8472a', quayTint:'#d6c7a4', climate:'iberian', description:'Vignobles du Douro : vin abondant à prix imbattable contre draps et blé du Nord.', priceBias:{vin:0.56,ble:1.22,draps:1.18,bois:0.92,sucre:1.14,epices:1.10,the:1.22,soie:1.40,or:1.26}, stockBase:{vin:74,ble:18,draps:18,bois:28,sucre:18,epices:14,the:10,soie:6,or:8} },
  { id:'lisbonne', name:'Lisbonne', regionId:'europe', continent:'Europe', region:'Royaume de Portugal', lon:-9.20, lat:38.68, launchLon:-10.10, launchLat:38.62, dockRadius:36, flagColor:'#15803d', roofColor:'#b9532b', quayTint:'#d8caa9', climate:'iberian', description:'Casa da Índia sur le Tage : plaque tournante des routes africaines et indiennes.', priceBias:{vin:0.84,ble:1.14,draps:0.90,bois:1.04,sucre:1.12,epices:0.98,the:1.14,soie:1.36,or:1.24}, stockBase:{vin:34,ble:24,draps:26,bois:24,sucre:20,epices:24,the:14,soie:10,or:10} },
  { id:'la_corogne', name:'La Corogne (Galice)', regionId:'europe', continent:'Europe', region:'Couronne d’Espagne (Galice)', lon:-8.42, lat:43.38, launchLon:-9.20, launchLat:43.70, dockRadius:35, flagColor:'#ca8a04', roofColor:'#a9552c', quayTint:'#d5c7a7', climate:'iberian', description:'Havre atlantique de Galice : refuge des flottes d’Espagne face au Golfe de Gascogne.', priceBias:{vin:0.88,ble:1.12,draps:1.06,bois:0.86,sucre:1.18,epices:1.28,the:1.30,soie:1.46,or:1.30}, stockBase:{vin:30,ble:24,draps:22,bois:34,sucre:18,epices:12,the:9,soie:6,or:10} },
  { id:'seville', name:'Cadix (Séville)', regionId:'europe', continent:'Europe', region:'Couronne d’Espagne', lon:-6.30, lat:36.52, launchLon:-7.15, launchLat:36.25, dockRadius:36, flagColor:'#ca8a04', roofColor:'#c4632c', quayTint:'#dfd0ae', climate:'iberian', description:'Casa de Contratación : grand port espagnol de la Flotte des Indes.', priceBias:{vin:0.86,ble:1.18,draps:1.08,bois:1.20,sucre:1.06,epices:1.22,the:1.26,soie:1.44,or:1.32}, stockBase:{vin:32,ble:22,draps:22,bois:18,sucre:24,epices:15,the:10,soie:8,or:14} },
  { id:'barcelone', name:'Barcelone (Catalogne)', regionId:'europe', continent:'Europe', region:'Couronne d’Espagne (Catalogne)', lon:2.22, lat:41.36, launchLon:2.85, launchLat:41.15, dockRadius:35, flagColor:'#ca8a04', roofColor:'#bd5b2f', quayTint:'#e0cea8', climate:'iberian', description:'Grand port catalan : draps de laine, vin et commerce méditerranéen vers l’Italie.', priceBias:{vin:0.76,ble:1.14,draps:0.86,bois:1.24,sucre:1.16,epices:1.34,the:1.30,soie:1.40,or:1.30}, stockBase:{vin:44,ble:24,draps:34,bois:16,sucre:18,epices:14,the:11,soie:12,or:8} },
  { id:'valence', name:'Valence (Levant)', regionId:'europe', continent:'Europe', region:'Couronne d’Espagne (Méditerranée)', lon:-0.25, lat:39.45, launchLon:0.55, launchLat:39.35, dockRadius:34, flagColor:'#ca8a04', roofColor:'#c26832', quayTint:'#e1cfa8', climate:'iberian', description:'Port du Levant espagnol : soieries locales, sucre et agrumes prisés dans tout le Nord.', priceBias:{vin:0.80,ble:1.10,draps:1.12,bois:1.28,sucre:0.86,epices:1.18,the:1.24,soie:0.88,or:1.26}, stockBase:{vin:38,ble:26,draps:20,bois:14,sucre:36,epices:14,the:10,soie:22,or:8} },
  { id:'marseille', name:'Marseille', regionId:'europe', continent:'Europe', region:'France (Méditerranée)', lon:5.36, lat:43.29, launchLon:5.10, launchLat:42.65, dockRadius:34, flagColor:'#1d4ed8', roofColor:'#b55532', quayTint:'#dfd0b2', climate:'iberian', description:'Porte méditerranéenne de la France, carrefour du Levant et de l’Italie.', priceBias:{vin:0.78,ble:0.94,draps:0.84,bois:1.08,sucre:1.28,epices:1.34,the:1.30,soie:1.46,or:1.34}, stockBase:{vin:40,ble:30,draps:34,bois:22,sucre:14,epices:16,the:12,soie:10,or:8} },
  { id:'genes', name:'Gênes (Ligurie)', regionId:'europe', continent:'Europe', region:'République de Gênes', lon:8.92, lat:44.38, launchLon:8.92, launchLat:43.75, dockRadius:34, flagColor:'#dc2626', roofColor:'#b64d2c', quayTint:'#e0d1b0', climate:'iberian', description:'République bancaire rivale de Venise : gros appétit pour blé, bois, épices et or.', priceBias:{vin:0.90,ble:1.24,draps:0.88,bois:1.22,sucre:1.30,epices:1.42,the:1.34,soie:1.38,or:1.20}, stockBase:{vin:28,ble:16,draps:34,bois:16,sucre:12,epices:16,the:12,soie:14,or:12} },
  { id:'naples', name:'Naples', regionId:'europe', continent:'Europe', region:'Couronne d’Espagne (Italie)', lon:14.15, lat:40.82, launchLon:13.35, launchLat:40.55, dockRadius:34, flagColor:'#ca8a04', roofColor:'#be5d31', quayTint:'#e3d2ae', climate:'iberian', description:'Rade prospère du Sud italien : grand exportateur de blé, acheteur avide de draps et d’épices.', priceBias:{vin:0.82,ble:0.72,draps:1.28,bois:1.18,sucre:1.24,epices:1.46,the:1.36,soie:1.44,or:1.32}, stockBase:{vin:36,ble:58,draps:16,bois:18,sucre:14,epices:10,the:8,soie:10,or:7} },
  { id:'venise', name:'Venise', regionId:'europe', continent:'Europe', region:'République Sérénissime', lon:12.38, lat:45.40, launchLon:13.05, launchLat:44.65, dockRadius:34, flagColor:'#991b1b', roofColor:'#b4482a', quayTint:'#e3d5b7', climate:'iberian', description:'Reine de l’Adriatique : ses marchands achètent à prix d’or soie et épices.', priceBias:{vin:0.92,ble:1.06,draps:0.82,bois:1.18,sucre:1.32,epices:1.48,the:1.36,soie:1.60,or:1.36}, stockBase:{vin:28,ble:24,draps:40,bois:18,sucre:12,epices:18,the:14,soie:12,or:10} },

  // --- 2. AFRIQUE DE L'OUEST & ÎLES ATLANTIQUES (5 ports — Expédition I) ---
  { id:'acores', name:'Angra (Açores)', regionId:'west_africa', continent:'Afrique', region:'Archipel des Açores', lon:-27.20, lat:38.45, launchLon:-27.20, launchLat:37.55, dockRadius:34, flagColor:'#94a3b8', roofColor:'#7b432b', quayTint:'#b8b1a3', climate:'volcanic', description:'Halte de la Volta do Mar au cœur de l’Atlantique Nord.', priceBias:{vin:1.12,ble:1.04,draps:1.16,bois:1.02,sucre:1.04,epices:1.08,the:1.12,soie:1.24,or:1.10}, stockBase:{vin:20,ble:28,draps:16,bois:24,sucre:18,epices:14,the:10,soie:6,or:10} },
  { id:'madere', name:'Funchal (Madère)', regionId:'west_africa', continent:'Afrique', region:'Archipel de Madère', lon:-16.95, lat:32.55, launchLon:-17.65, launchLat:32.30, dockRadius:34, flagColor:'#94a3b8', roofColor:'#a84d2c', quayTint:'#cfc0a3', climate:'volcanic', description:'Île au vin doux et aux premières plantations de canne à sucre atlantiques.', priceBias:{vin:0.82,ble:1.18,draps:1.14,bois:0.92,sucre:0.74,epices:1.02,the:1.10,soie:1.26,or:1.12}, stockBase:{vin:36,ble:18,draps:16,bois:28,sucre:38,epices:14,the:10,soie:6,or:8} },
  { id:'canaries', name:'Tenerife (Canaries)', regionId:'west_africa', continent:'Afrique', region:'Archipel des Canaries', lon:-16.10, lat:28.50, launchLon:-15.20, launchLat:28.00, dockRadius:36, flagColor:'#94a3b8', roofColor:'#a6502d', quayTint:'#c9b394', climate:'volcanic', description:'Escale clé pour capter les Alizés vers les Amériques ou descendre vers le Cap.', priceBias:{vin:1.06,ble:1.16,draps:1.14,bois:1.10,sucre:0.78,epices:0.98,the:1.05,soie:1.22,or:1.08}, stockBase:{vin:24,ble:22,draps:18,bois:18,sucre:34,epices:16,the:12,soie:6,or:10} },
  { id:'dakar', name:'Gorée (Cap-Vert)', regionId:'west_africa', continent:'Afrique', region:'Afrique de l’Ouest', lon:-17.65, lat:14.65, launchLon:-18.65, launchLat:14.50, dockRadius:36, flagColor:'#94a3b8', roofColor:'#a66b38', quayTint:'#d9c095', climate:'tropical', description:'Comptoir d’Afrique occidentale : or, ivoire et épices contre vin et tissus.', priceBias:{vin:1.46,ble:1.32,draps:1.44,bois:1.12,sucre:0.84,epices:0.68,the:0.94,soie:1.18,or:0.62}, stockBase:{vin:8,ble:12,draps:10,bois:20,sucre:24,epices:38,the:14,soie:6,or:30} },
  { id:'elmina', name:'Elmina (Côte de l’Or)', regionId:'west_africa', continent:'Afrique', region:'Golfe de Guinée', lon:-1.35, lat:4.75, launchLon:-1.35, launchLat:3.90, dockRadius:34, flagColor:'#94a3b8', roofColor:'#9e6334', quayTint:'#dcc395', climate:'tropical', description:'Forteresse côtière : principal comptoir d’or et de poivre de Guinée.', priceBias:{vin:1.52,ble:1.36,draps:1.48,bois:1.04,sucre:0.86,epices:0.64,the:0.92,soie:1.24,or:0.54}, stockBase:{vin:6,ble:10,draps:8,bois:24,sucre:20,epices:40,the:12,soie:5,or:44} },

  // --- 3. AMÉRIQUE DU NORD & CARAÏBES (5 ports — Expédition II) ---
  { id:'quebec', name:'Québec (Saint-Laurent)', regionId:'americas_north', continent:'Amériques', region:'Fleuve Saint-Laurent', lon:-64.20, lat:48.50, launchLon:-63.00, launchLat:48.20, dockRadius:36, flagColor:'#94a3b8', roofColor:'#535c68', quayTint:'#c2bca8', climate:'temperate', description:'Comptoir du Nord sur le Saint-Laurent : bois de marine, fourrures et morue.', priceBias:{vin:1.48,ble:1.12,draps:1.42,bois:0.54,sucre:1.26,epices:1.44,the:1.36,soie:1.52,or:1.16}, stockBase:{vin:8,ble:24,draps:10,bois:68,sucre:12,epices:8,the:8,soie:4,or:12} },
  { id:'havane', name:'La Havane (Cuba)', regionId:'americas_north', continent:'Amériques', region:'Grandes Antilles', lon:-82.36, lat:23.32, launchLon:-82.36, launchLat:24.25, dockRadius:36, flagColor:'#94a3b8', roofColor:'#b85c32', quayTint:'#e2d2b0', climate:'tropical', description:'Rade stratégique des Caraïbes au départ du Gulf Stream.', priceBias:{vin:1.50,ble:1.38,draps:1.46,bois:0.86,sucre:0.54,epices:0.86,the:0.96,soie:1.38,or:0.72}, stockBase:{vin:7,ble:10,draps:9,bois:36,sucre:56,epices:20,the:16,soie:8,or:22} },
  { id:'saint_domingue', name:'Saint-Domingue', regionId:'americas_north', continent:'Amériques', region:'Hispaniola (Antilles)', lon:-70.00, lat:17.90, launchLon:-70.00, launchLat:17.10, dockRadius:34, flagColor:'#94a3b8', roofColor:'#b55f32', quayTint:'#e4d0a6', climate:'tropical', description:'Riche île tropicale des Antilles : sucre, cacao et bois précieux.', priceBias:{vin:1.46,ble:1.34,draps:1.42,bois:0.88,sucre:0.52,epices:0.88,the:0.92,soie:1.36,or:0.76}, stockBase:{vin:8,ble:12,draps:10,bois:30,sucre:58,epices:18,the:16,soie:7,or:20} },
  { id:'veracruz', name:'Vera Cruz', regionId:'americas_north', continent:'Amériques', region:'Golfe du Mexique', lon:-95.85, lat:19.22, launchLon:-94.85, launchLat:19.50, dockRadius:36, flagColor:'#94a3b8', roofColor:'#b57b42', quayTint:'#dec89d', climate:'tropical', description:'Port atlantique du Mexique : or, argent et cacao ; les denrées d’Europe y valent fortune.', priceBias:{vin:1.62,ble:1.44,draps:1.54,bois:0.88,sucre:0.58,epices:0.92,the:1.04,soie:1.42,or:0.56}, stockBase:{vin:5,ble:8,draps:7,bois:34,sucre:48,epices:16,the:14,soie:8,or:38} },
  { id:'carthagene', name:'Carthagène des Indes', regionId:'americas_north', continent:'Amériques', region:'Terre Ferme (Colombie)', lon:-75.75, lat:10.55, launchLon:-76.45, launchLat:11.15, dockRadius:36, flagColor:'#94a3b8', roofColor:'#b35a2f', quayTint:'#e4cfa2', climate:'tropical', description:'Baie protégée des Caraïbes où transitent l’or des Andes et les émeraudes.', priceBias:{vin:1.56,ble:1.40,draps:1.50,bois:0.84,sucre:0.60,epices:0.90,the:0.94,soie:1.44,or:0.52}, stockBase:{vin:6,ble:10,draps:8,bois:34,sucre:44,epices:16,the:16,soie:7,or:44} },

  // --- 4. ATLANTIQUE SUD, BRÉSIL & CAP (4 ports — Expédition III) ---
  { id:'bahia', name:'Salvador de Bahia', regionId:'south_africa', continent:'Amériques', region:'Côte du Brésil', lon:-38.30, lat:-13.10, launchLon:-37.30, launchLat:-13.20, dockRadius:36, flagColor:'#94a3b8', roofColor:'#b85a32', quayTint:'#e2c99b', climate:'tropical', description:'Baie de Tous les Saints : bois-brésil, sucre de canne et escale vers le Sud.', priceBias:{vin:1.48,ble:1.34,draps:1.46,bois:0.58,sucre:0.52,epices:0.88,the:0.96,soie:1.34,or:0.78}, stockBase:{vin:8,ble:12,draps:10,bois:60,sucre:62,epices:18,the:14,soie:8,or:22} },
  { id:'rio', name:'Rio de Janeiro', regionId:'south_africa', continent:'Amériques', region:'Baie de Guanabara (Brésil)', lon:-42.90, lat:-23.30, launchLon:-42.20, launchLat:-24.00, dockRadius:36, flagColor:'#94a3b8', roofColor:'#ad532e', quayTint:'#dfc89c', climate:'tropical', description:'Rade spectaculaire du Sud brésilien, tremplin vers le détroit de Magellan.', priceBias:{vin:1.50,ble:1.30,draps:1.44,bois:0.62,sucre:0.56,epices:0.92,the:0.90,soie:1.36,or:0.74}, stockBase:{vin:8,ble:14,draps:10,bois:54,sucre:54,epices:16,the:18,soie:8,or:24} },
  { id:'le_cap', name:'Le Cap (Bonne-Espérance)', regionId:'south_africa', continent:'Afrique', region:'Afrique Australe', lon:18.15, lat:-34.05, launchLon:17.20, launchLat:-34.60, dockRadius:38, flagColor:'#94a3b8', roofColor:'#7a4d32', quayTint:'#c8bc9e', climate:'volcanic', description:'Porte de l’Océan Indien : ravitaillement vital avant Goa ou Malacca.', priceBias:{vin:1.22,ble:0.96,draps:1.28,bois:1.16,sucre:0.96,epices:0.88,the:0.92,soie:1.12,or:0.84}, stockBase:{vin:18,ble:32,draps:14,bois:22,sucre:20,epices:24,the:18,soie:10,or:18} },
  { id:'zanzibar', name:'Zanzibar (Kilwa)', regionId:'south_africa', continent:'Afrique', region:'Côte Swahilie (Océan Indien)', lon:39.65, lat:-6.20, launchLon:40.65, launchLat:-6.20, dockRadius:36, flagColor:'#94a3b8', roofColor:'#9c6236', quayTint:'#dfca9f', climate:'tropical', description:'Comptoir d’Afrique orientale célèbre pour son or et ses clous de girofle.', priceBias:{vin:1.52,ble:1.26,draps:1.40,bois:1.06,sucre:0.86,epices:0.60,the:0.78,soie:0.96,or:0.64}, stockBase:{vin:6,ble:14,draps:12,bois:22,sucre:22,epices:48,the:24,soie:12,or:28} },

  // --- 5. OCÉAN INDIEN & INDES ORIENTALES (4 ports — Expédition IV) ---
  { id:'mascate', name:'Mascate (Ormuz)', regionId:'indian_ocean', continent:'Asie', region:'Mer d’Arabie', lon:58.80, lat:23.65, launchLon:59.75, launchLat:24.10, dockRadius:36, flagColor:'#94a3b8', roofColor:'#b57b45', quayTint:'#e3cfa6', climate:'tropical', description:'Verrou du Golfe Persique : café d’Arabie, perles, épices et soieries.', priceBias:{vin:1.48,ble:1.30,draps:1.32,bois:1.40,sucre:0.92,epices:0.72,the:0.56,soie:0.88,or:0.94}, stockBase:{vin:6,ble:12,draps:16,bois:8,sucre:20,epices:34,the:52,soie:24,or:18} },
  { id:'goa', name:'Goa (Indes)', regionId:'indian_ocean', continent:'Asie', region:'Côte de Malabar (Indes)', lon:73.55, lat:15.45, launchLon:72.55, launchLat:15.30, dockRadius:38, flagColor:'#94a3b8', roofColor:'#ad492b', quayTint:'#d9c297', climate:'tropical', description:'Comptoir convoité des Indes : poivre noir, cannelle et cotonnades.', priceBias:{vin:1.54,ble:1.24,draps:1.36,bois:1.08,sucre:0.86,epices:0.52,the:0.66,soie:0.82,or:1.12}, stockBase:{vin:6,ble:16,draps:16,bois:24,sucre:26,epices:64,the:38,soie:28,or:14} },
  { id:'colombo', name:'Colombo (Ceylan)', regionId:'indian_ocean', continent:'Asie', region:'Île de Ceylan', lon:79.45, lat:6.95, launchLon:78.60, launchLat:6.80, dockRadius:34, flagColor:'#94a3b8', roofColor:'#9e4e2a', quayTint:'#dec89c', climate:'tropical', description:'Perle de l’Océan Indien : royaume de la cannelle, du thé et des gemmes.', priceBias:{vin:1.56,ble:1.26,draps:1.38,bois:0.96,sucre:0.84,epices:0.50,the:0.54,soie:0.84,or:1.08}, stockBase:{vin:5,ble:14,draps:14,bois:26,sucre:24,epices:66,the:56,soie:22,or:16} },
  { id:'malacca', name:'Malacca', regionId:'indian_ocean', continent:'Asie', region:'Détroit des Épices', lon:102.25, lat:2.18, launchLon:101.85, launchLat:1.92, dockRadius:36, flagColor:'#94a3b8', roofColor:'#8c4b2b', quayTint:'#d6c198', climate:'tropical', description:'Carrefour maritime entre Inde et Chine : muscade, girofle et épices.', priceBias:{vin:1.60,ble:1.28,draps:1.46,bois:0.82,sucre:0.80,epices:0.48,the:0.68,soie:0.72,or:0.96}, stockBase:{vin:5,ble:14,draps:10,bois:36,sucre:28,epices:70,the:34,soie:34,or:18} },

  // --- 6. ASIE & EXTRÊME-ORIENT (4 ports — Expédition V) ---
  { id:'batavia', name:'Batavia (Java)', regionId:'east_asia', continent:'Asie', region:'Archipel de Java', lon:106.85, lat:-5.85, launchLon:106.85, launchLat:-5.15, dockRadius:36, flagColor:'#94a3b8', roofColor:'#9e4b2b', quayTint:'#dbc69b', climate:'tropical', description:'Porte de la route des Moluques : poivre, muscade, café et bois précieux.', priceBias:{vin:1.58,ble:1.26,draps:1.44,bois:0.78,sucre:0.74,epices:0.46,the:0.58,soie:0.74,or:1.02}, stockBase:{vin:5,ble:16,draps:12,bois:40,sucre:34,epices:74,the:46,soie:26,or:14} },
  { id:'macao', name:'Macao (Canton)', regionId:'east_asia', continent:'Asie', region:'Côte de Chine', lon:113.65, lat:21.95, launchLon:113.80, launchLat:20.95, dockRadius:38, flagColor:'#94a3b8', roofColor:'#992b22', quayTint:'#d9cca9', climate:'tropical', description:'Porte de la Chine impériale : soie, porcelaines Ming et thés contre argent.', priceBias:{vin:1.64,ble:1.22,draps:1.42,bois:1.05,sucre:0.90,epices:0.82,the:0.50,soie:0.46,or:1.46}, stockBase:{vin:4,ble:20,draps:14,bois:20,sucre:22,epices:24,the:62,soie:60,or:8} },
  { id:'manille', name:'Manille (Philippines)', regionId:'east_asia', continent:'Asie', region:'Archipel des Philippines', lon:120.55, lat:14.55, launchLon:119.55, launchLat:14.40, dockRadius:36, flagColor:'#94a3b8', roofColor:'#a65331', quayTint:'#decba3', climate:'tropical', description:'Carrefour du Pacifique : soieries d’Asie et épices des îles.', priceBias:{vin:1.56,ble:1.28,draps:1.44,bois:0.84,sucre:0.74,epices:0.64,the:0.66,soie:0.58,or:1.18}, stockBase:{vin:6,ble:14,draps:10,bois:36,sucre:32,epices:42,the:38,soie:44,or:14} },
  { id:'nagasaki', name:'Nagasaki (Japon)', regionId:'east_asia', continent:'Asie', region:'Archipel de Cipangu', lon:129.55, lat:32.65, launchLon:128.60, launchLat:32.40, dockRadius:36, flagColor:'#94a3b8', roofColor:'#475569', quayTint:'#c9c2b2', climate:'temperate', description:'Comptoir de Cipangu : argent japonais et laques contre soie et vin.', priceBias:{vin:1.68,ble:1.18,draps:1.48,bois:0.96,sucre:1.22,epices:1.14,the:0.58,soie:0.76,or:0.68}, stockBase:{vin:4,ble:22,draps:12,bois:28,sucre:12,epices:14,the:48,soie:32,or:34} },

  // --- 7. PACIFIQUE & CÔTE OUEST DES AMÉRIQUES (3 ports — Expédition VI) ---
  { id:'acapulco', name:'Acapulco', regionId:'pacific_south', continent:'Amériques', region:'Côte Pacifique (Mexique)', lon:-99.95, lat:16.65, launchLon:-100.30, launchLat:15.70, dockRadius:38, flagColor:'#94a3b8', roofColor:'#b86835', quayTint:'#e3cda3', climate:'tropical', description:'Havre pacifique de l’argent contre les soieries venues d’Asie.', priceBias:{vin:1.56,ble:1.36,draps:1.50,bois:0.96,sucre:0.68,epices:1.16,the:1.26,soie:1.64,or:0.54}, stockBase:{vin:6,ble:12,draps:8,bois:26,sucre:36,epices:16,the:12,soie:10,or:46} },
  { id:'lima', name:'Callao (Lima)', regionId:'pacific_south', continent:'Amériques', region:'Côte du Pérou', lon:-77.35, lat:-12.15, launchLon:-78.35, launchLat:-12.20, dockRadius:38, flagColor:'#94a3b8', roofColor:'#b56e35', quayTint:'#dcc69e', climate:'volcanic', description:'Débouché de l’argent des Andes sur la Mer du Sud.', priceBias:{vin:1.58,ble:1.26,draps:1.56,bois:1.18,sucre:0.82,epices:1.08,the:1.12,soie:1.58,or:0.48}, stockBase:{vin:6,ble:16,draps:8,bois:18,sucre:26,epices:14,the:12,soie:6,or:52} },
  { id:'valparaiso', name:'Valparaíso', regionId:'pacific_south', continent:'Amériques', region:'Chili (Porte de Magellan)', lon:-71.95, lat:-33.05, launchLon:-72.90, launchLat:-33.10, dockRadius:36, flagColor:'#94a3b8', roofColor:'#9e5332', quayTint:'#d4c2a1', climate:'volcanic', description:'Dernière escale pacifique avant le détroit de Magellan.', priceBias:{vin:1.18,ble:0.92,draps:1.48,bois:0.96,sucre:1.06,epices:1.24,the:1.20,soie:1.52,or:0.64}, stockBase:{vin:20,ble:34,draps:10,bois:28,sucre:18,epices:12,the:10,soie:6,or:34} },
];

export const PORTS = RAW_PORTS.map((p) => {
  const [x, y] = geoToWorld(p.lon, p.lat);
  const [launchX, launchY] = geoToWorld(p.launchLon, p.launchLat);
  const initialOwner = EUROPEAN_OWNERS[p.id] || 'unclaimed';
  return { ...p, x, y, launchX, launchY, initialOwner };
});

export const PORTS_BY_ID = Object.fromEntries(PORTS.map((p) => [p.id, p]));

export function getPortOwner(state, portId) {
  if (state?.portOwners && state.portOwners[portId]) return state.portOwners[portId];
  return PORTS_BY_ID[portId]?.initialOwner || 'unclaimed';
}

export function getPortOwnerMeta(ownerId) {
  if (ownerId === 'france') return { flag: '🇫🇷', name: 'France', color: '#2563eb' };
  if (ownerId === 'angleterre') return { flag: '🏴󠁧󠁢󠁥󠁮󠁧󠁿', name: 'Angleterre', color: '#dc2626' };
  if (ownerId === 'espagne') return { flag: '🇪🇸', name: 'Espagne', color: '#eab308' };
  if (ownerId === 'independent') return { flag: '🏛️', name: 'Cité Libre', color: '#d97706' };
  return { flag: '🏳️', name: 'Non revendiquée', color: '#cbd5e1' };
}

export function drawNationFlag(ctx, x, y, w, h, ownerId, wavePhase = 0) {
  ctx.save();
  const dy = Math.sin(wavePhase) * Math.min(2.2, h * 0.14);
  ctx.translate(x, y);

  // Forme ondulée légère du pavillon
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.quadraticCurveTo(w * 0.5, dy, w, -dy * 0.6);
  ctx.lineTo(w, h - dy * 0.6);
  ctx.quadraticCurveTo(w * 0.5, h + dy, 0, h);
  ctx.closePath();
  ctx.clip();

  if (ownerId === 'france') {
    ctx.fillStyle = '#002654'; ctx.fillRect(0, -4, w / 3 + 0.5, h + 8);
    ctx.fillStyle = '#ffffff'; ctx.fillRect(w / 3, -4, w / 3 + 0.5, h + 8);
    ctx.fillStyle = '#ce1126'; ctx.fillRect((2 * w) / 3, -4, w / 3 + 1, h + 8);
  } else if (ownerId === 'angleterre') {
    ctx.fillStyle = '#f8fafc'; ctx.fillRect(0, -4, w, h + 8);
    ctx.fillStyle = '#dc2626';
    const barW = Math.max(2, w * 0.2);
    const barH = Math.max(2, h * 0.24);
    ctx.fillRect((w - barW) / 2, -4, barW, h + 8);
    ctx.fillRect(0, (h - barH) / 2, w, barH);
  } else if (ownerId === 'espagne') {
    ctx.fillStyle = '#c81e1e'; ctx.fillRect(0, -4, w, h * 0.27 + 4);
    ctx.fillStyle = '#facc15'; ctx.fillRect(0, h * 0.27, w, h * 0.46);
    ctx.fillStyle = '#c81e1e'; ctx.fillRect(0, h * 0.73, w, h * 0.27 + 4);
    ctx.fillStyle = '#991b1b';
    ctx.fillRect(w * 0.26, h * 0.34, Math.max(2.2, w * 0.17), Math.max(2.2, h * 0.32));
  } else if (ownerId === 'independent') {
    ctx.fillStyle = '#b45309'; ctx.fillRect(0, -4, w, h + 8);
    ctx.fillStyle = '#fde68a';
    ctx.beginPath();
    ctx.moveTo(w * 0.5, h * 0.14); ctx.lineTo(w * 0.82, h * 0.5);
    ctx.lineTo(w * 0.5, h * 0.86); ctx.lineTo(w * 0.18, h * 0.5);
    ctx.closePath();
    ctx.fill();
  } else {
    // Non revendiquée : drapeau neutre blanc/gris
    ctx.fillStyle = '#e2e8f0'; ctx.fillRect(0, -4, w, h + 8);
    ctx.fillStyle = '#64748b';
    ctx.fillRect(w * 0.38, h * 0.38, w * 0.24, h * 0.24);
  }

  ctx.restore();
  // Contour fin du drapeau
  ctx.save();
  ctx.translate(x, y);
  ctx.strokeStyle = 'rgba(28, 18, 10, 0.78)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.quadraticCurveTo(w * 0.5, dy, w, -dy * 0.6);
  ctx.lineTo(w, h - dy * 0.6);
  ctx.quadraticCurveTo(w * 0.5, h + dy, 0, h);
  ctx.closePath();
  ctx.stroke();
  ctx.restore();
}

export function getNationFlagSvg(ownerId, w = 22) {
  const h = Math.round(w * 0.66);
  const s = `width="${w}" height="${h}" viewBox="0 0 30 20" style="vertical-align:-2px;border-radius:2px;box-shadow:0 1px 2px rgba(0,0,0,0.45);display:inline-block;flex-shrink:0;"`;
  if (ownerId === 'france') {
    return `<svg ${s}><rect width="10" height="20" fill="#002654"/><rect x="10" width="10" height="20" fill="#ffffff"/><rect x="20" width="10" height="20" fill="#ce1126"/></svg>`;
  }
  if (ownerId === 'angleterre') {
    return `<svg ${s}><rect width="30" height="20" fill="#f8fafc"/><rect x="12" width="6" height="20" fill="#dc2626"/><rect y="7.5" width="30" height="5" fill="#dc2626"/></svg>`;
  }
  if (ownerId === 'espagne') {
    return `<svg ${s}><rect width="30" height="5.5" fill="#c81e1e"/><rect y="5.5" width="30" height="9" fill="#facc15"/><rect y="14.5" width="30" height="5.5" fill="#c81e1e"/><rect x="8" y="7" width="4.5" height="6" rx="1" fill="#991b1b"/></svg>`;
  }
  if (ownerId === 'independent') {
    return `<svg ${s}><rect width="30" height="20" fill="#b45309"/><polygon points="15,3 25,10 15,17 5,10" fill="#fde68a"/></svg>`;
  }
  return `<svg ${s}><rect width="30" height="20" fill="#e2e8f0"/><rect x="11" y="7" width="8" height="6" fill="#64748b"/></svg>`;
}

// ============================================================================
// TOUTE LA TERRE — TRAITS DE CÔTE RÉELS NATURAL EARTH 1:50m (233 POLYGONES)
// ============================================================================

function inferLandRegion(lon, lat) {
  for (const [id, reg] of Object.entries(WORLD_REGIONS)) {
    for (const b of reg.fogBoxes) {
      if (lon >= b.minLon && lon <= b.maxLon && lat >= b.minLat && lat <= b.maxLat) return id;
    }
  }
  return 'europe';
}

export const LANDMASSES = NE_WORLD_POLYS.map((geo, idx) => {
  const points = geo.map(([lon, lat]) => geoToWorld(lon, lat));
  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;
  let sumLon = 0;
  let sumLat = 0;
  for (let i = 0; i < points.length; i++) {
    const px = points[i][0];
    const py = points[i][1];
    if (px < minX) minX = px;
    if (px > maxX) maxX = px;
    if (py < minY) minY = py;
    if (py > maxY) maxY = py;
    sumLon += geo[i][0];
    sumLat += geo[i][1];
  }
  const cLon = sumLon / Math.max(1, geo.length);
  const cLat = sumLat / Math.max(1, geo.length);
  return {
    name: `land_${idx}`,
    regionId: inferLandRegion(cLon, cLat),
    geo,
    points,
    minX,
    maxX,
    minY,
    maxY,
  };
});

export const CONTINENT_LABELS = [
  { text: 'EUROPE', regionId: 'europe', lon: 10, lat: 50.5 },
  { text: 'AFRIQUE', regionId: 'west_africa', lon: 19, lat: 6 },
  { text: 'ASIE', regionId: 'indian_ocean', lon: 92, lat: 42 },
  { text: 'JAPON', regionId: 'east_asia', lon: 138.5, lat: 36.5 },
  { text: 'TERRA AUSTRALIS', regionId: 'pacific_south', lon: 134, lat: -25 },
  { text: 'AMÉRIQUE DU NORD', regionId: 'americas_north', lon: -100, lat: 42 },
  { text: 'AMÉRIQUE DU SUD', regionId: 'south_africa', lon: -58, lat: -14 },
].map((c) => ({ ...c, pos: geoToWorld(c.lon, c.lat) }));

export const SEA_LABELS = [
  { text: 'OCÉAN ATLANTIQUE NORD', lon: -42, lat: 31.5, size: 34, regionId: 'west_africa' },
  { text: 'OCÉAN ATLANTIQUE SUD', lon: -16, lat: -22.0, size: 34, regionId: 'south_africa' },
  { text: 'OCÉAN INDIEN', lon: 78, lat: -16.0, size: 38, regionId: 'indian_ocean' },
  { text: 'OCÉAN PACIFIQUE (MER DU SUD)', lon: -138, lat: -12.0, size: 38, regionId: 'pacific_south' },
  { text: 'OCÉAN PACIFIQUE NORD', lon: -150, lat: 29.0, size: 34, regionId: 'pacific_south' },
  { text: 'MER DES CARAÏBES', lon: -75.5, lat: 14.8, size: 20, regionId: 'americas_north' },
  { text: 'MER MÉDITERRANÉE', lon: 17.0, lat: 35.2, size: 18, regionId: 'europe' },
  { text: 'GOLFE DE GASCOGNE', lon: -5.2, lat: 45.2, size: 16, regionId: 'europe' },
  { text: 'MER DE CHINE', lon: 115.0, lat: 14.0, size: 20, regionId: 'east_asia' },
  { text: 'CAP DE BONNE-ESPÉRANCE', lon: 19.0, lat: -38.5, size: 16, regionId: 'south_africa' },
  { text: 'DÉTROIT DE MAGELLAN', lon: -68.0, lat: -56.5, size: 16, regionId: 'pacific_south' },
];

export const RUMORS = [
  '« Les terres grises sur votre carte sont des Terres Inconnues : acceptez une Mission d’Exploration (🎯) et naviguez vers la balise dorée pour les cartographier ! »',
  '« Méfiez-vous des navires pirates à pavillon noir : si vous passez trop près, ils vous prennent en chasse ! Utilisez le vent ou vos canons. »',
  '« À Macao et Nagasaki, la Soie & Porcelaine s’achètent à prix bas et se revendent 3 fois plus cher à Venise ou Amsterdam. »',
  '« Les Barbaresques écument le détroit de Gibraltar et les flibustiers rôdent autour de Cuba et Carthagène ! »',
  '« Les navires de guerre ne peuvent pas accoster dans les ports ennemis : approchez-vous pour lancer un siège et détruire les défenses côtières ! »',
];

export const MONTHS_FR = [
  'Janvier', 'Février', 'Mars', 'Avril', 'Mai', 'Juin',
  'Juillet', 'Août', 'Septembre', 'Octobre', 'Novembre', 'Décembre',
];
