// ============================================================================
// MOTEUR DE TUILES CARTOGRAPHIQUES WEB MERCATOR (SATELLITE HD, RELIEF, PLAN)
// ============================================================================

import { MERC_MAX_Y, MERC_MIN_Y, SEA_WORLD } from './config.js';

export const MAP_STYLES = {
  satellite: {
    id: 'satellite',
    label: 'Satellite',
    icon: '🛰️',
    maxZoom: 8,
    url: (z, x, y) => `https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/${z}/${y}/${x}`,
  },
  ocean: {
    id: 'ocean',
    label: 'Océan',
    icon: '🌊',
    maxZoom: 8,
    url: (z, x, y) => `https://server.arcgisonline.com/ArcGIS/rest/services/Ocean/World_Ocean_Base/MapServer/tile/${z}/${y}/${x}`,
  },
  carto: {
    id: 'carto',
    label: 'Plan',
    icon: '🗺️',
    maxZoom: 8,
    url: (z, x, y) => `https://server.arcgisonline.com/ArcGIS/rest/services/World_Topo_Map/MapServer/tile/${z}/${y}/${x}`,
  },
  offline: {
    id: 'offline',
    label: 'Hors-ligne',
    icon: '📜',
    maxZoom: 0,
    url: null,
  },
};

const MAX_CACHE_ENTRIES = 320;
const MAX_CONCURRENT_FETCHES = 14;
const MERC_SPAN = MERC_MAX_Y - MERC_MIN_Y;

const _tileCache = new Map();
let _activeFetches = 0;

function tileClamp(v, min, max) {
  return Math.max(min, Math.min(max, v));
}

function tileMercAtWorldY(wy) {
  return MERC_MAX_Y - (wy / SEA_WORLD.height) * MERC_SPAN;
}

function tileWorldYFromMerc(merc) {
  return ((MERC_MAX_Y - merc) / MERC_SPAN) * SEA_WORLD.height;
}

function tileMercFromYIndex(ty, n) {
  return Math.PI * (1 - (2 * ty) / n);
}

function tileKey(styleId, z, x, y) {
  return `${styleId}/${z}/${x}/${y}`;
}

function tileTouchLRU(key, entry) {
  _tileCache.delete(key);
  _tileCache.set(key, entry);
  if (_tileCache.size > MAX_CACHE_ENTRIES) {
    // Éjecte les tuiles chargées/échouées les plus anciennes en priorité
    for (const [k, v] of _tileCache) {
      if (v.status !== 'loading') {
        _tileCache.delete(k);
        if (_tileCache.size <= MAX_CACHE_ENTRIES) break;
      }
    }
  }
}

function requestTile(styleId, z, x, y) {
  const style = MAP_STYLES[styleId];
  if (!style || !style.url || typeof Image === 'undefined') return null;
  const key = tileKey(styleId, z, x, y);
  const existing = _tileCache.get(key);
  if (existing) {
    tileTouchLRU(key, existing);
    return existing;
  }
  if (_activeFetches >= MAX_CONCURRENT_FETCHES) return null;

  const img = new Image();
  img.crossOrigin = 'anonymous';
  img.referrerPolicy = 'no-referrer';
  const entry = { img, status: 'loading', z, x, y };
  _tileCache.set(key, entry);
  _activeFetches += 1;

  img.onload = () => {
    _activeFetches = Math.max(0, _activeFetches - 1);
    entry.status = 'loaded';
    tileTouchLRU(key, entry);
  };
  img.onerror = () => {
    _activeFetches = Math.max(0, _activeFetches - 1);
    entry.status = 'failed';
    entry.img = null;
  };
  img.src = style.url(z, x, y);
  return entry;
}

function drawAncestorFallback(ctx, styleId, tz, wrappedTx, ty, n, dx, dy, dw, dh, pad) {
  for (let az = tz - 1; az >= 2; az--) {
    const scale = 1 << (tz - az);
    const ax = Math.floor(wrappedTx / scale);
    const ay = Math.floor(ty / scale);
    const aEntry = _tileCache.get(tileKey(styleId, az, ax, ay));
    if (aEntry && aEntry.status === 'loaded' && aEntry.img) {
      const subSize = 256 / scale;
      const sx = (wrappedTx - ax * scale) * subSize;
      const sy = (ty - ay * scale) * subSize;
      ctx.drawImage(aEntry.img, sx, sy, subSize, subSize, dx - pad * 0.5, dy - pad * 0.5, dw + pad, dh + pad);
      return true;
    }
  }
  return false;
}

/**
 * Superpose les tuiles Web Mercator en espace monde (`SEA_WORLD`).
 * Retourne `true` si au moins une tuile haute résolution (ou ancêtre) est affichée.
 */
export function drawMapTiles(ctx, styleId, bounds, scaleX, maxZoomCap = 8) {
  const style = MAP_STYLES[styleId];
  if (!style || style.id === 'offline' || !style.url || typeof Image === 'undefined') {
    return false;
  }

  const targetZ = Math.round(Math.log2((SEA_WORLD.width * Math.max(0.005, scaleX)) / 256));
  const tz = tileClamp(targetZ, 2, Math.min(style.maxZoom, maxZoomCap));
  const n = 1 << tz;
  const tileW = SEA_WORLD.width / n;

  const txMin = Math.floor(bounds.minX / tileW);
  const txMax = Math.floor(bounds.maxX / tileW);

  const mercTopBound = tileMercAtWorldY(bounds.minY);
  const mercBotBound = tileMercAtWorldY(bounds.maxY);
  const tyMin = tileClamp(Math.floor(((1 - mercTopBound / Math.PI) * 0.5) * n), 0, n - 1);
  const tyMax = tileClamp(Math.floor(((1 - mercBotBound / Math.PI) * 0.5) * n), 0, n - 1);

  const pad = 0.85 / Math.max(0.02, scaleX);
  let anyLoaded = false;

  ctx.save();
  ctx.beginPath();
  ctx.rect(bounds.minX - tileW, 0, bounds.maxX - bounds.minX + tileW * 2, SEA_WORLD.height);
  ctx.clip();

  for (let ty = tyMin; ty <= tyMax; ty++) {
    const mercTop = tileMercFromYIndex(ty, n);
    const mercBot = tileMercFromYIndex(ty + 1, n);
    const y0 = tileWorldYFromMerc(mercTop);
    const y1 = tileWorldYFromMerc(mercBot);
    const dh = y1 - y0;
    if (dh <= 0) continue;

    for (let tx = txMin; tx <= txMax; tx++) {
      const wrappedTx = ((tx % n) + n) % n;
      const x0 = tx * tileW;
      const entry = requestTile(styleId, tz, wrappedTx, ty);

      if (entry && entry.status === 'loaded' && entry.img) {
        ctx.drawImage(entry.img, x0 - pad * 0.5, y0 - pad * 0.5, tileW + pad, dh + pad);
        anyLoaded = true;
      } else {
        if (drawAncestorFallback(ctx, styleId, tz, wrappedTx, ty, n, x0, y0, tileW, dh, pad)) {
          anyLoaded = true;
        }
        // Pré-charge un ancêtre z-1 si jamais aucune tuile ancêtre n'est encore prête
        if (tz > 2) {
          requestTile(styleId, tz - 1, Math.floor(wrappedTx / 2), Math.floor(ty / 2));
        }
      }
    }
  }

  ctx.restore();
  return anyLoaded;
}
