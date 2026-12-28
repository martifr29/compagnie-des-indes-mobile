// ============================================================================
// SERVEUR MULTIJOUEUR NODE.JS + WEBSOCKET + COMPTES & VALIDATION SERVEUR
// COMPAGNIE DES INDES (XVIe SIÈCLE)
// ============================================================================

import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { WebSocketServer, WebSocket } from 'ws';

const __filename = fileURLToPath(import.meta.url);
const ROOT = path.dirname(__filename);
const DATA_DIR = path.join(ROOT, 'data');
const ACCOUNTS_FILE = path.join(DATA_DIR, 'accounts.json');
const PORT = Number(process.env.PORT || 8080);
const START_TS = Date.now();

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.ico': 'image/x-icon',
};

const VALID_NATIONS = new Set(['france', 'angleterre', 'espagne']);
const GOOD_BASE_PRICES = {
  vin: 24,
  ble: 14,
  draps: 36,
  bois: 20,
  sucre: 52,
  epices: 70,
  the: 64,
  soie: 108,
  or: 125,
};
const VALID_GOODS = new Set(Object.keys(GOOD_BASE_PRICES));

const DISPATCH_ROUTES = [
  { from: 'la_rochelle', to: 'lisbonne', goodId: 'vin', qty: 4, reward: 320, label: 'Dépêche de La Rochelle à Lisbonne (4 t Vin)' },
  { from: 'lisbonne', to: 'seville', goodId: 'draps', qty: 3, reward: 290, label: 'Dépêche de Lisbonne à Cadix (3 t Draps)' },
  { from: 'plymouth', to: 'amsterdam', goodId: 'bois', qty: 4, reward: 310, label: 'Dépêche de Plymouth à Amsterdam (4 t Bois)' },
  { from: 'seville', to: 'marseille', goodId: 'ble', qty: 5, reward: 300, label: 'Dépêche de Cadix à Marseille (5 t Blé)' },
  { from: 'porto', to: 'hambourg', goodId: 'vin', qty: 5, reward: 410, label: 'Dépêche de Porto à Hambourg (5 t Vin)' },
  { from: 'londres', to: 'anvers', goodId: 'draps', qty: 4, reward: 280, label: 'Dépêche de Londres à Anvers (4 t Draps)' },
  { from: 'valence', to: 'genes', goodId: 'soie', qty: 3, reward: 390, label: 'Dépêche de Valence à Gênes (3 t Soie)' },
  { from: 'naples', to: 'venise', goodId: 'ble', qty: 6, reward: 340, label: 'Dépêche de Naples à Venise (6 t Blé)' },
  { from: 'brest', to: 'portsmouth', goodId: 'bois', qty: 5, reward: 330, label: 'Dépêche de Brest à Portsmouth (5 t Bois)' },
  { from: 'saint_malo', to: 'liverpool', goodId: 'vin', qty: 4, reward: 360, label: 'Dépêche de Saint-Malo à Liverpool (4 t Vin)' },
  { from: 'la_corogne', to: 'barcelone', goodId: 'bois', qty: 5, reward: 390, label: 'Dépêche de La Corogne à Barcelone (5 t Bois)' },
];

// ================= STOCKAGE PERSISTANT DES COMPTES =================
if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });

/** @type {Map<string, { username: string, displayName: string, nationId: string, salt: string, hash: string, createdAt: number, save: any }>} */
const accounts = new Map();
/** @type {Map<string, { token: string, username: string, createdAt: number }>} */
const authTokens = new Map();

function loadAccounts() {
  try {
    if (!fs.existsSync(ACCOUNTS_FILE)) return;
    const raw = JSON.parse(fs.readFileSync(ACCOUNTS_FILE, 'utf8'));
    if (!raw || typeof raw !== 'object') return;
    for (const [k, v] of Object.entries(raw)) {
      if (v && v.username && v.salt && v.hash) accounts.set(k, v);
    }
  } catch {
    // Repartir d'une base vierge si illisible
  }
}

function persistAccounts() {
  try {
    const obj = Object.fromEntries(accounts.entries());
    fs.writeFileSync(ACCOUNTS_FILE, JSON.stringify(obj, null, 2), 'utf8');
  } catch {}
}

loadAccounts();

function hashPassword(password, salt) {
  return crypto.scryptSync(String(password), String(salt), 64).toString('hex');
}

function sanitizeUsername(raw) {
  return String(raw || '')
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9_.-]/g, '')
    .slice(0, 24);
}

const SINGLE_ROOM_ID = 'monde';

function sanitizeRoom(_raw) {
  // Serveur unique : tous les joueurs rejoignent toujours le même monde partagé
  return SINGLE_ROOM_ID;
}

function sanitizeText(raw, maxLen = 220) {
  return String(raw || '')
    .replace(/[\u0000-\u001f\u007f]/g, ' ')
    .trim()
    .slice(0, maxLen);
}

function getAuthAccount(token) {
  if (!token) return null;
  const sess = authTokens.get(String(token));
  if (!sess) return null;
  return accounts.get(sess.username) || null;
}

// ================= SALONS, ÉVÉNEMENTS COURTS, ÉPAVES & MARCHÉS =================
/** @type {Map<string, any>} */
const rooms = new Map();
/** @type {Map<string, { sid: string, queue: any[], lastSeen: number, conn: any }>} */
const httpSessions = new Map();

function createDispatchEvent() {
  const pick = DISPATCH_ROUTES[Math.floor(Math.random() * DISPATCH_ROUTES.length)];
  return {
    id: `disp_${crypto.randomUUID().slice(0, 6)}`,
    ...pick,
    expiresAt: Date.now() + 8 * 60 * 1000,
    claimedBy: null,
  };
}

function createRoyalConvoy() {
  return {
    id: `conv_${crypto.randomUUID().slice(0, 6)}`,
    name: 'Convoi Royal du Trésor',
    nationId: ['france', 'angleterre', 'espagne'][Math.floor(Math.random() * 3)],
    hp: 160,
    maxHp: 160,
    reward: 420,
    lon: -6.5,
    lat: 44.2,
    phase: Math.random() * Math.PI * 2,
    active: true,
    attackedBy: [],
    escortedBy: [],
  };
}

const PORT_DEFENSE_TIERS = [
  { level: 1, name: 'Fortin de bois',    fortCount: 2, hpPerFort: 100, cannonsPerFort: 2, upgradeCost: 350 },
  { level: 2, name: 'Bastion en pierre', fortCount: 2, hpPerFort: 160, cannonsPerFort: 4, upgradeCost: 700 },
  { level: 3, name: 'Citadelle XVIᵉ',    fortCount: 3, hpPerFort: 200, cannonsPerFort: 5, upgradeCost: 1200 },
  { level: 4, name: 'Forteresse royale', fortCount: 4, hpPerFort: 240, cannonsPerFort: 6, upgradeCost: 0 },
];

const PORT_INITIAL_OWNERS = {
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
  amsterdam: 'independent',
  anvers: 'independent',
  hambourg: 'independent',
  lisbonne: 'independent',
  porto: 'independent',
  genes: 'independent',
  venise: 'independent',
};

function buildServerForts(level = 1, keepRatio = 1.0) {
  const tier = PORT_DEFENSE_TIERS[Math.max(0, Math.min(PORT_DEFENSE_TIERS.length - 1, level - 1))];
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

function ensureRoomPortDefense(room, portId) {
  if (!room.portDefenses) room.portDefenses = {};
  if (!room.portDefenses[portId] || !Array.isArray(room.portDefenses[portId].forts)) {
    room.portDefenses[portId] = { level: 1, forts: buildServerForts(1, 1.0) };
  }
  return room.portDefenses[portId];
}

function getOrCreateRoom(roomId) {
  const id = sanitizeRoom(roomId);
  let room = rooms.get(id);
  if (!room) {
    room = {
      id,
      players: new Map(),
      portOwners: {},
      portDefenses: {},
      marketShifts: {}, // `${portId}:${goodId}` -> float delta [-0.30, +0.45]
      chat: [],
      battles: new Map(),
      wrecks: [],
      escorts: [], // { id, merchantId, escortId, reward, portId }
      dispatch: createDispatchEvent(),
      convoy: createRoyalConvoy(),
    };
    rooms.set(id, room);
  }
  return room;
}

function computeRoomMarketShift(room, portId, goodId) {
  const key = `${portId}:${goodId}`;
  return room.marketShifts[key] || 0;
}

function adjustRoomMarketShift(room, portId, goodId, delta) {
  const key = `${portId}:${goodId}`;
  const cur = room.marketShifts[key] || 0;
  room.marketShifts[key] = Math.max(-0.32, Math.min(0.48, cur + delta));
}

function computePortBlockades(room) {
  const blockades = {};
  for (const p of room.players.values()) {
    if (p.scene === 'sea' && p.bounty > 0 && p.nearPortId) {
      blockades[p.nearPortId] = (blockades[p.nearPortId] || 0) + 1;
    }
  }
  return blockades;
}

function publicPlayerList(room) {
  const list = [];
  for (const p of room.players.values()) {
    list.push({
      id: p.id,
      username: p.username,
      name: p.name,
      nationId: p.nationId,
      falseFlag: Boolean(p.falseFlag),
      letterOfMarque: p.letterOfMarque || null,
      bounty: Math.round(p.bounty || 0),
      scene: p.scene,
      portId: p.portId,
      x: p.x,
      y: p.y,
      lon: p.lon,
      lat: p.lat,
      angle: p.angle,
      sailState: p.sailState,
      speedKnots: p.speedKnots,
      shipClassIndex: p.shipClassIndex,
      shipName: p.shipName,
      hull: p.hull,
      maxHull: p.maxHull,
      cannons: p.cannons,
      crew: p.crew,
      maxCrew: p.maxCrew,
      gold: Math.floor(p.gold),
      reputation: Math.floor(p.reputation),
      inBattle: p.inBattle,
    });
  }
  return list;
}

function roomEventsSnapshot(room) {
  if (!room.dispatch || room.dispatch.expiresAt < Date.now() || room.dispatch.claimedBy) {
    room.dispatch = createDispatchEvent();
  }
  return {
    dispatch: room.dispatch,
    convoy: room.convoy,
    wrecks: room.wrecks,
    blockades: computePortBlockades(room),
    marketShifts: room.marketShifts,
    escorts: room.escorts,
  };
}

function sendJson(conn, payload) {
  if (conn && typeof conn.send === 'function') {
    conn.send(JSON.stringify(payload));
  }
}

function broadcastRoom(room, payload, excludeId = null) {
  const encoded = JSON.stringify(payload);
  for (const p of room.players.values()) {
    if (excludeId && p.id === excludeId) continue;
    if (p.conn && typeof p.conn.send === 'function') {
      p.conn.send(encoded);
    }
  }
}

function pushSystemChat(room, text) {
  const msg = {
    id: crypto.randomUUID().slice(0, 8),
    system: true,
    name: 'Amirauté',
    nationId: null,
    text,
    ts: Date.now(),
  };
  room.chat.push(msg);
  if (room.chat.length > 40) room.chat.shift();
  broadcastRoom(room, { type: 'chat', message: msg });
}

function spawnWreckInRoom(room, x, y, lon, lat, goldAmount, cargo, causeName) {
  const wreck = {
    id: `wrk_${crypto.randomUUID().slice(0, 6)}`,
    x: Number(x) || 8897,
    y: Number(y) || 1368,
    lon: Number(lon) || -2.1,
    lat: Number(lat) || 46.0,
    gold: Math.max(40, Math.min(450, Math.round(goldAmount || 110))),
    cargo: cargo && typeof cargo === 'object' ? cargo : { epices: 1 },
    label: sanitizeText(causeName, 36) || 'Épave',
    expiresAt: Date.now() + 5 * 60 * 1000,
  };
  room.wrecks.push(wreck);
  if (room.wrecks.length > 10) room.wrecks.shift();
  broadcastRoom(room, { type: 'wreck_spawned', wreck });
}

function playerBattleSnapshot(p, side = 'attacker') {
  return {
    id: p.id,
    side,
    name: p.name,
    nationId: p.nationId,
    falseFlag: Boolean(p.falseFlag),
    bounty: Math.round(p.bounty || 0),
    shipName: p.shipName,
    shipClassIndex: p.shipClassIndex,
    hull: p.hull,
    maxHull: p.maxHull,
    cannons: p.cannons,
    crew: p.crew,
    maxCrew: p.maxCrew,
  };
}

function publicBattlesList(room) {
  const list = [];
  for (const bt of room.battles.values()) {
    const count = bt.participants instanceof Map ? bt.participants.size : 0;
    if (count <= 0) continue;
    list.push({
      id: bt.id,
      type: bt.type || 'pvp',
      portId: bt.portId || null,
      portOwner: bt.portOwner || null,
      label: bt.label || 'Bataille navale',
      x: bt.x,
      y: bt.y,
      lon: bt.lon,
      lat: bt.lat,
      windAngle: bt.windAngle,
      windSpeed: bt.windSpeed,
      count,
      participants: Array.from(bt.participants.values()).map((pt) => ({ id: pt.id, name: pt.name, nationId: pt.nationId, side: pt.side })),
    });
  }
  return list;
}

function endBattleInRoom(room, battleId, reason = 'ended', notifyIds = null) {
  const battle = room.battles.get(battleId);
  if (!battle) return;
  room.battles.delete(battleId);
  const pids = battle.participants instanceof Map ? Array.from(battle.participants.keys()) : [battle.hostId, battle.guestId];
  for (const pid of pids) {
    const p = room.players.get(pid);
    if (p && p.inBattle === battleId) p.inBattle = null;
    if (p && (!notifyIds || notifyIds.includes(pid))) {
      sendJson(p.conn, { type: 'battle_end', battleId, reason });
    }
  }
}

function removePlayerFromBattle(room, player) {
  if (!player?.inBattle) return;
  const battle = room.battles.get(player.inBattle);
  const battleId = player.inBattle;
  player.inBattle = null;
  if (!battle || !(battle.participants instanceof Map)) return;
  battle.participants.delete(player.id);
  for (const pid of battle.participants.keys()) {
    const other = room.players.get(pid);
    if (other) sendJson(other.conn, { type: 'battle_opponent_left', battleId, id: player.id, name: player.name });
  }
  if (battle.participants.size === 0 || (battle.type === 'pvp' && battle.participants.size < 2)) {
    // Pour PvP classique, si un seul reste, on le libère en victoire/fuite; pour siège, on ferme seulement si 0
    if (battle.type === 'pvp' && battle.participants.size === 1) {
      const lastId = battle.participants.keys().next().value;
      const last = room.players.get(lastId);
      if (last) last.inBattle = null;
    }
    room.battles.delete(battleId);
  }
}

function handleDisconnect(conn) {
  if (!conn) return;
  const info = conn._playerRef;
  if (!info) return;
  conn._playerRef = null;
  const room = rooms.get(info.roomId);
  if (!room) return;
  const player = room.players.get(info.id);
  if (!player) return;

  removePlayerFromBattle(room, player);

  room.players.delete(player.id);
  broadcastRoom(room, { type: 'player_left', id: player.id, name: player.name });
  pushSystemChat(room, `${player.name} a quitté les eaux.`);
  if (room.players.size === 0 && room.battles.size === 0 && room.id !== 'atlantique') {
    rooms.delete(room.id);
  }
}

function handleClientMessage(conn, msg) {
  if (!conn || !msg || typeof msg.type !== 'string') return;

  if (msg.type === 'join') {
    const acct = getAuthAccount(msg.authToken);
    if (!acct) {
      sendJson(conn, { type: 'auth_required', reason: 'Veuillez vous connecter avec un compte pour rejoindre le serveur.' });
      return;
    }

    if (conn._playerRef) handleDisconnect(conn);
    const room = getOrCreateRoom(msg.room);
    const id = crypto.randomUUID().slice(0, 10);
    const nationId = VALID_NATIONS.has(msg.nationId) ? msg.nationId : VALID_NATIONS.has(acct.nationId) ? acct.nationId : 'france';
    const name = sanitizeText(acct.displayName || msg.name, 26) || 'Capitaine';

    const player = {
      id,
      username: acct.username,
      roomId: room.id,
      conn,
      name,
      nationId,
      falseFlag: false,
      letterOfMarque: VALID_NATIONS.has(msg.letterOfMarque) ? msg.letterOfMarque : null,
      bounty: Math.max(0, Math.min(2000, Number(msg.bounty) || 0)),
      scene: msg.scene === 'sea' ? 'sea' : 'port',
      portId: sanitizeText(msg.portId, 32) || 'la_rochelle',
      nearPortId: null,
      x: Number(msg.x) || 0,
      y: Number(msg.y) || 0,
      lon: Number(msg.lon) || -2,
      lat: Number(msg.lat) || 46,
      angle: Number(msg.angle) || 0,
      sailState: Math.max(0, Math.min(2, Number(msg.sailState) || 0)),
      speedKnots: Number(msg.speedKnots) || 0,
      shipClassIndex: Math.max(0, Math.min(6, Number(msg.shipClassIndex) || 0)),
      shipName: sanitizeText(msg.shipName, 36) || 'Caravelle',
      hull: Math.max(1, Number(msg.hull) || 70),
      maxHull: Math.max(1, Number(msg.maxHull) || 70),
      cannons: Math.max(0, Number(msg.cannons) || 0),
      crew: Math.max(1, Number(msg.crew) || 10),
      maxCrew: Math.max(1, Number(msg.maxCrew) || 14),
      gold: Math.max(0, Number(msg.gold) || 0),
      reputation: Math.max(0, Number(msg.reputation) || 0),
      inBattle: null,
    };

    room.players.set(id, player);
    conn._playerRef = { id, roomId: room.id, username: acct.username };

    sendJson(conn, {
      type: 'welcome',
      selfId: id,
      room: room.id,
      players: publicPlayerList(room),
      battles: publicBattlesList(room),
      portOwners: room.portOwners,
      portDefenses: room.portDefenses,
      chat: room.chat,
      ...roomEventsSnapshot(room),
    });
    broadcastRoom(room, { type: 'player_joined', player: publicPlayerList(room).find((p) => p.id === id) }, id);
    pushSystemChat(room, `${name} (${nationId}) a rejoint le serveur.`);
    return;
  }

  const ref = conn._playerRef;
  if (!ref) return;
  const room = rooms.get(ref.roomId);
  if (!room) return;
  const self = room.players.get(ref.id);
  if (!self) return;

  if (msg.type === 'state') {
    self.scene = msg.scene === 'sea' ? 'sea' : 'port';
    if (msg.portId) self.portId = sanitizeText(msg.portId, 32);
    self.nearPortId = msg.nearPortId ? sanitizeText(msg.nearPortId, 32) : null;
    if (Number.isFinite(msg.x)) self.x = msg.x;
    if (Number.isFinite(msg.y)) self.y = msg.y;
    if (Number.isFinite(msg.lon)) self.lon = msg.lon;
    if (Number.isFinite(msg.lat)) self.lat = msg.lat;
    if (Number.isFinite(msg.angle)) self.angle = msg.angle;
    if (Number.isFinite(msg.sailState)) self.sailState = Math.max(0, Math.min(2, msg.sailState));
    if (Number.isFinite(msg.speedKnots)) self.speedKnots = msg.speedKnots;
    if (Number.isFinite(msg.shipClassIndex)) self.shipClassIndex = Math.max(0, Math.min(10, msg.shipClassIndex));
    if (msg.shipName) self.shipName = sanitizeText(msg.shipName, 36);
    if (Number.isFinite(msg.hull)) self.hull = Math.max(0, msg.hull);
    if (Number.isFinite(msg.maxHull)) self.maxHull = Math.max(1, msg.maxHull);
    if (Number.isFinite(msg.cannons)) self.cannons = Math.max(0, msg.cannons);
    if (Number.isFinite(msg.crew)) self.crew = Math.max(0, msg.crew);
    if (Number.isFinite(msg.maxCrew)) self.maxCrew = Math.max(1, msg.maxCrew);
    if (Number.isFinite(msg.reputation)) self.reputation = Math.max(0, msg.reputation);
    if (typeof msg.falseFlag === 'boolean') self.falseFlag = msg.falseFlag;
    if (msg.letterOfMarque === null || VALID_NATIONS.has(msg.letterOfMarque)) self.letterOfMarque = msg.letterOfMarque;
    if (Number.isFinite(msg.bounty)) self.bounty = Math.max(0, Math.min(2000, msg.bounty));
    if (msg.nationId && VALID_NATIONS.has(msg.nationId)) self.nationId = msg.nationId;
    // Anti-triche : limiter la dérive instantanée de l'or envoyée par le client
    if (Number.isFinite(msg.gold)) {
      const targetGold = Math.max(0, Math.floor(msg.gold));
      const maxJump = 600;
      if (targetGold <= self.gold + maxJump) self.gold = targetGold;
    }
    return;
  }

  if (msg.type === 'chat') {
    const text = sanitizeText(msg.text, 220);
    if (!text) return;
    const entry = {
      id: crypto.randomUUID().slice(0, 8),
      system: false,
      senderId: self.id,
      name: self.name,
      nationId: self.nationId,
      text,
      ts: Date.now(),
    };
    room.chat.push(entry);
    if (room.chat.length > 40) room.chat.shift();
    broadcastRoom(room, { type: 'chat', message: entry });
    return;
  }

  // Validation serveur des achats/ventes + impact sur les cours partagés du salon
  if (msg.type === 'market_trade') {
    const portId = sanitizeText(msg.portId, 32);
    const goodId = sanitizeText(msg.goodId, 20);
    const mode = msg.mode === 'sell' ? 'sell' : 'buy';
    const qty = Math.max(1, Math.min(200, Math.floor(Number(msg.qty) || 0)));
    const clientUnit = Math.max(5, Math.min(500, Math.floor(Number(msg.unitPrice) || GOOD_BASE_PRICES[goodId] || 20)));
    if (!portId || !VALID_GOODS.has(goodId) || qty <= 0) return;

    const base = GOOD_BASE_PRICES[goodId];
    const clampedUnit = Math.max(Math.round(base * 0.4), Math.min(Math.round(base * 2.4), clientUnit));
    const total = clampedUnit * qty;

    if (mode === 'buy') {
      if (self.gold < total) {
        sendJson(conn, { type: 'trade_ack', ok: false, reason: 'Fonds insuffisants (validé serveur).' });
        return;
      }
      self.gold -= total;
      adjustRoomMarketShift(room, portId, goodId, Math.min(0.18, qty * 0.012));
    } else {
      self.gold += total;
      adjustRoomMarketShift(room, portId, goodId, -Math.min(0.20, qty * 0.014));
    }

    broadcastRoom(room, {
      type: 'market_shift',
      portId,
      goodId,
      shift: computeRoomMarketShift(room, portId, goodId),
    });
    sendJson(conn, { type: 'trade_ack', ok: true, mode, portId, goodId, qty, total, gold: self.gold });
    return;
  }

  if (msg.type === 'claim_port') {
    const portId = sanitizeText(msg.portId, 32);
    const nationId = VALID_NATIONS.has(msg.nationId) ? msg.nationId : self.nationId;
    if (!portId) return;
    room.portOwners[portId] = nationId;
    broadcastRoom(room, { type: 'port_claimed', portId, nationId, by: self.name });
    pushSystemChat(room, `${self.name} a revendiqué le port ${portId} pour ${nationId} !`);
    return;
  }

  if (msg.type === 'buy_letter_of_marque') {
    const targetNation = sanitizeText(msg.targetNation, 24);
    if (!VALID_NATIONS.has(targetNation) || targetNation === self.nationId) return;
    if (self.gold < 120) return;
    self.gold -= 120;
    self.letterOfMarque = targetNation;
    pushSystemChat(room, `📜 ${self.name} obtient une Lettre de Marque contre ${targetNation} !`);
    sendJson(conn, { type: 'letter_of_marque_ok', targetNation, gold: self.gold });
    return;
  }

  if (msg.type === 'spawn_wreck') {
    spawnWreckInRoom(room, msg.x, msg.y, msg.lon, msg.lat, msg.gold, msg.cargo, msg.label || self.shipName);
    return;
  }

  if (msg.type === 'collect_wreck') {
    const wreckId = sanitizeText(msg.wreckId, 24);
    const idx = room.wrecks.findIndex((w) => w.id === wreckId);
    if (idx < 0) return;
    const wreck = room.wrecks.splice(idx, 1)[0];
    self.gold += wreck.gold;
    broadcastRoom(room, { type: 'wreck_removed', wreckId });
    sendJson(conn, { type: 'wreck_reward', wreck });
    pushSystemChat(room, `💎 ${self.name} a récupéré l’épave « ${wreck.label} » (+${wreck.gold} Écus) !`);
    return;
  }

  if (msg.type === 'propose_escort') {
    const target = room.players.get(String(msg.targetId || ''));
    if (!target || target.id === self.id) return;
    const reward = Math.max(80, Math.min(300, Math.floor(Number(msg.reward) || 140)));
    const portId = sanitizeText(msg.portId, 32) || 'lisbonne';
    const contract = {
      id: `esc_${crypto.randomUUID().slice(0, 6)}`,
      merchantId: self.id,
      merchantName: self.name,
      escortId: target.id,
      escortName: target.name,
      portId,
      reward,
      status: 'active',
    };
    room.escorts.push(contract);
    if (room.escorts.length > 15) room.escorts.shift();
    broadcastRoom(room, { type: 'escort_update', contract });
    pushSystemChat(room, `🛡️ Contrat d’escorte : ${self.name} engage ${target.name} vers ${portId} (${reward} Écus).`);
    return;
  }

  if (msg.type === 'claim_dispatch') {
    if (!room.dispatch || room.dispatch.claimedBy || room.dispatch.id !== msg.dispatchId) return;
    room.dispatch.claimedBy = self.name;
    self.gold += room.dispatch.reward;
    self.reputation += 22;
    broadcastRoom(room, { type: 'dispatch_claimed', dispatchId: room.dispatch.id, by: self.name, reward: room.dispatch.reward });
    pushSystemChat(room, `📨 Course de dépêche remportée par ${self.name} (+${room.dispatch.reward} Écus) !`);
    room.dispatch = createDispatchEvent();
    broadcastRoom(room, { type: 'events_update', ...roomEventsSnapshot(room) });
    return;
  }

  if (msg.type === 'attack_convoy') {
    if (!room.convoy || !room.convoy.active) return;
    const dmg = Math.max(5, Math.min(45, Number(msg.damage) || 20));
    room.convoy.hp = Math.max(0, room.convoy.hp - dmg);
    if (!room.convoy.attackedBy.includes(self.id)) room.convoy.attackedBy.push(self.id);
    if (room.convoy.hp <= 0) {
      room.convoy.active = false;
      const share = Math.round(room.convoy.reward / Math.max(1, room.convoy.attackedBy.length));
      for (const pid of room.convoy.attackedBy) {
        const attacker = room.players.get(pid);
        if (attacker) {
          attacker.gold += share;
          attacker.bounty = Math.min(2000, (attacker.bounty || 0) + 120);
          sendJson(attacker.conn, { type: 'convoy_reward', share, label: room.convoy.name });
        }
      }
      pushSystemChat(room, `⚔️ Le ${room.convoy.name} a été pillé ! Butin partagé (${share} Écus chacun).`);
      setTimeout(() => {
        room.convoy = createRoyalConvoy();
        broadcastRoom(room, { type: 'events_update', ...roomEventsSnapshot(room) });
      }, 60000);
    }
    broadcastRoom(room, { type: 'events_update', ...roomEventsSnapshot(room) });
    return;
  }

  if (msg.type === 'repair_port_defenses') {
    const portId = sanitizeText(msg.portId, 32);
    if (!portId) return;
    const owner = room.portOwners[portId] || PORT_INITIAL_OWNERS[portId] || 'unclaimed';
    if (owner !== self.nationId) {
      sendJson(conn, { type: 'port_defense_error', reason: 'Seule la nation propriétaire peut réparer ces défenses.' });
      return;
    }
    const def = ensureRoomPortDefense(room, portId);
    const missing = def.forts.reduce((s, f) => s + Math.max(0, (f.maxHp || 100) - (f.hp || 0)), 0);
    if (missing <= 0) return;
    const cost = Math.ceil(missing * 1.5);
    if (self.gold < cost) {
      sendJson(conn, { type: 'port_defense_error', reason: `Fonds insuffisants (${cost} Écus).` });
      return;
    }
    self.gold -= cost;
    def.forts.forEach((f) => { f.hp = f.maxHp; });
    broadcastRoom(room, { type: 'port_defense_update', portId, defense: def });
    pushSystemChat(room, `🛡️ ${self.name} a réparé les défenses de ${portId}.`);
    return;
  }

  if (msg.type === 'upgrade_port_defenses') {
    const portId = sanitizeText(msg.portId, 32);
    if (!portId) return;
    const owner = room.portOwners[portId] || PORT_INITIAL_OWNERS[portId] || 'unclaimed';
    if (owner !== self.nationId) {
      sendJson(conn, { type: 'port_defense_error', reason: 'Seule la nation propriétaire peut améliorer ces défenses.' });
      return;
    }
    const def = ensureRoomPortDefense(room, portId);
    if (def.level >= PORT_DEFENSE_TIERS.length) return;
    const tier = PORT_DEFENSE_TIERS[def.level - 1];
    const cost = tier.upgradeCost;
    if (self.gold < cost) {
      sendJson(conn, { type: 'port_defense_error', reason: `Fonds insuffisants (${cost} Écus).` });
      return;
    }
    self.gold -= cost;
    const nextLevel = def.level + 1;
    const nextDef = { level: nextLevel, forts: buildServerForts(nextLevel, 1.0) };
    room.portDefenses[portId] = nextDef;
    broadcastRoom(room, { type: 'port_defense_update', portId, defense: nextDef });
    pushSystemChat(room, `🛡️ ${self.name} a renforcé ${portId} au Niv. ${nextLevel} (${PORT_DEFENSE_TIERS[nextLevel - 1].name}) !`);
    return;
  }

  if (msg.type === 'siege_start') {
    const portId = sanitizeText(msg.portId, 32);
    if (!portId || self.inBattle) return;
    const portName = sanitizeText(msg.portName, 36) || portId;
    const portOwner = room.portOwners[portId] || sanitizeText(msg.portOwner, 24) || 'espagne';
    const def = ensureRoomPortDefense(room, portId);
    if (def.forts.every((f) => f.hp <= 0)) def.forts[0].hp = Math.max(40, Math.round(def.forts[0].maxHp * 0.4));

    const battleId = crypto.randomUUID().slice(0, 12);
    const selfSnap = playerBattleSnapshot(self, 'attacker');
    const participants = new Map([[self.id, selfSnap]]);
    room.battles.set(battleId, {
      id: battleId,
      type: 'siege',
      hostId: self.id,
      guestId: null,
      portId,
      portName,
      portOwner,
      label: `Siège de ${portName}`,
      x: self.x,
      y: self.y,
      lon: self.lon,
      lat: self.lat,
      windAngle: Number.isFinite(msg.windAngle) ? msg.windAngle : 0.5,
      windSpeed: Number.isFinite(msg.windSpeed) ? msg.windSpeed : 13,
      participants,
      forts: def.forts,
      startedAt: Date.now(),
    });
    self.inBattle = battleId;
    sendJson(self.conn, {
      type: 'battle_init',
      battleId,
      mode: 'siege',
      role: 'host',
      selfSide: 'attacker',
      portId,
      portName,
      portOwner,
      defenseState: def,
      windAngle: Number.isFinite(msg.windAngle) ? msg.windAngle : 0.5,
      windSpeed: Number.isFinite(msg.windSpeed) ? msg.windSpeed : 13,
      participants: [],
    });
    pushSystemChat(room, `🏰 ${self.name} assiège le port de ${portName} ! Les capitaines proches peuvent rejoindre.`);
    broadcastRoom(room, {
      type: 'siege_alert',
      battleId,
      portId,
      portName,
      portOwner,
      attackerId: self.id,
      attackerName: self.name,
      attackerNation: self.nationId,
      startedAt: Date.now(),
    });
    return;
  }

  if (msg.type === 'battle_start') {
    const target = room.players.get(String(msg.targetId || ''));
    if (!target || target.id === self.id) return;
    if (self.inBattle || target.inBattle) {
      sendJson(conn, { type: 'battle_rejected', reason: 'L’un des capitaines est déjà en combat.' });
      return;
    }
    // Zones protégées autour des ports de départ (La Rochelle, Plymouth, Cadix)
    const PROTECTED_PORTS = [
      { id: 'la_rochelle', name: 'La Rochelle', lon: -1.15, lat: 46.16 },
      { id: 'plymouth', name: 'Plymouth', lon: -4.14, lat: 50.37 },
      { id: 'seville', name: 'Cadix', lon: -6.29, lat: 36.53 },
    ];
    if ((target.bounty || 0) <= 0 && Number.isFinite(target.lon) && Number.isFinite(target.lat)) {
      const safePort = PROTECTED_PORTS.find((p) => Math.hypot(target.lon - p.lon, target.lat - p.lat) < 0.72);
      if (safePort) {
        sendJson(conn, { type: 'battle_rejected', reason: `Les forts royaux protègent les eaux de ${safePort.name} !` });
        return;
      }
    }
    // Statut de pirate / recherché si attaque sous faux pavillon ou contre sa propre nation
    if (self.falseFlag || (self.nationId && self.nationId === target.nationId)) {
      self.falseFlag = false;
      self.bounty = Math.min(2000, (self.bounty || 0) + 150);
      sendJson(self.conn, { type: 'bounty_update', bounty: self.bounty, reason: 'Attaque déloyale (faux pavillon ou même nation)' });
      pushSystemChat(room, `☠️ ${self.name} est désormais RECHERCHÉ (+150 Éc. de prime) pour attaque sous faux pavillon ou trahison !`);
    }
    const battleId = crypto.randomUUID().slice(0, 12);
    const selfSnap = playerBattleSnapshot(self, 'attacker');
    const targetSnap = playerBattleSnapshot(target, 'defender');
    const participants = new Map([
      [self.id, selfSnap],
      [target.id, targetSnap],
    ]);
    room.battles.set(battleId, {
      id: battleId,
      type: 'pvp',
      hostId: self.id,
      guestId: target.id,
      label: `${self.name} vs ${target.name}`,
      x: (self.x + target.x) * 0.5,
      y: (self.y + target.y) * 0.5,
      lon: (self.lon + target.lon) * 0.5,
      lat: (self.lat + target.lat) * 0.5,
      windAngle: Number.isFinite(msg.windAngle) ? msg.windAngle : 0.5,
      windSpeed: Number.isFinite(msg.windSpeed) ? msg.windSpeed : 13,
      participants,
      fireState: new Map(), // playerId -> { left, right }
      startedAt: Date.now(),
    });
    self.inBattle = battleId;
    target.inBattle = battleId;

    const shared = {
      battleId,
      mode: 'pvp',
      windAngle: Number.isFinite(msg.windAngle) ? msg.windAngle : 0.5,
      windSpeed: Number.isFinite(msg.windSpeed) ? msg.windSpeed : 13,
      env: { isOpenSea: true, biome: 'temperate', sectors: [] },
    };

    sendJson(self.conn, { type: 'battle_init', ...shared, role: 'host', selfSide: 'attacker', opponent: targetSnap, participants: [targetSnap] });
    sendJson(target.conn, { type: 'battle_init', ...shared, role: 'guest', selfSide: 'defender', opponent: selfSnap, participants: [selfSnap] });
    pushSystemChat(room, `⚔️ Bataille PvP engagée : ${self.name} vs ${target.name} ! Les autres navires peuvent rejoindre.`);
    return;
  }

  if (msg.type === 'join_battle') {
    const battleId = sanitizeText(msg.battleId, 24);
    const battle = room.battles.get(battleId);
    if (!battle || !(battle.participants instanceof Map)) {
      sendJson(conn, { type: 'battle_rejected', reason: 'Cette bataille est terminée.' });
      return;
    }
    if (self.inBattle) {
      sendJson(conn, { type: 'battle_rejected', reason: 'Vous êtes déjà dans une bataille.' });
      return;
    }
    if (self.scene !== 'sea') {
      sendJson(conn, { type: 'battle_rejected', reason: 'Prenez la mer et naviguez manuellement jusqu’à la zone de siège pour rejoindre.' });
      return;
    }
    if (Number.isFinite(battle.x) && Number.isFinite(battle.y) && Number.isFinite(self.x) && Number.isFinite(self.y)) {
      const dist = Math.hypot(self.x - battle.x, self.y - battle.y);
      if (dist > 280) {
        sendJson(conn, { type: 'battle_rejected', reason: 'Trop loin du combat ! Naviguez manuellement jusqu’à la zone de siège pour rejoindre.' });
        return;
      }
    }
    const side = msg.side === 'defender' || msg.side === 'attacker'
      ? msg.side
      : battle.type === 'siege'
      ? (self.nationId === battle.portOwner ? 'defender' : 'attacker')
      : 'attacker';
    const joinSnap = playerBattleSnapshot(self, side);
    const existingList = Array.from(battle.participants.values());
    battle.participants.set(self.id, joinSnap);
    self.inBattle = battleId;

    // Notifie tous les participants déjà dans l'arène
    for (const pid of battle.participants.keys()) {
      if (pid === self.id) continue;
      const other = room.players.get(pid);
      if (other) sendJson(other.conn, { type: 'battle_participant_joined', battleId, participant: joinSnap });
    }

    const oppSnap = existingList.find((p) => p.side !== side) || existingList[0] || null;
    sendJson(self.conn, {
      type: 'battle_init',
      battleId,
      mode: battle.type,
      role: 'guest',
      selfSide: side,
      portId: battle.portId || null,
      portName: battle.portName || null,
      portOwner: battle.portOwner || null,
      defenseState: battle.type === 'siege' ? ensureRoomPortDefense(room, battle.portId) : null,
      windAngle: battle.windAngle,
      windSpeed: battle.windSpeed,
      env: { isOpenSea: battle.type !== 'siege', biome: 'temperate', sectors: [] },
      opponent: oppSnap,
      participants: existingList,
    });
    pushSystemChat(room, `⚔️ ${self.name} rejoint la bataille « ${battle.label} » (${side === 'defender' ? 'Défenseur' : 'Attaquant'}) !`);
    return;
  }

  if (
    msg.type === 'battle_state' ||
    msg.type === 'battle_fire' ||
    msg.type === 'battle_hit' ||
    msg.type === 'fort_hit' ||
    msg.type === 'battle_board_result'
  ) {
    const battleId = self.inBattle || String(msg.battleId || '');
    const battle = room.battles.get(battleId);
    if (!battle || !(battle.participants instanceof Map)) return;
    if (!battle.participants.has(self.id)) return;
    const senderPart = battle.participants.get(self.id);

    // Suivi autoritaire de la position/état pour vérifications de tir
    if (msg.type === 'battle_state' && senderPart) {
      if (Number.isFinite(msg.x)) senderPart.x = msg.x;
      if (Number.isFinite(msg.y)) senderPart.y = msg.y;
      if (Number.isFinite(msg.angle)) senderPart.angle = msg.angle;
      if (Number.isFinite(msg.hull)) senderPart.hull = msg.hull;
      if (Number.isFinite(msg.sails)) senderPart.sails = msg.sails;
      if (Number.isFinite(msg.crew)) senderPart.crew = msg.crew;
    }

    // Validation serveur du cooldown de bordée & du type de munition
    if (msg.type === 'battle_fire') {
      const side = msg.side === 'left' || msg.side === 'port' ? 'left' : 'right';
      const ammoId = msg.ammoId === 'chaine' || msg.ammoId === 'mitraille' ? msg.ammoId : 'boulet';
      const isSingle = Boolean(msg.single);
      if (!battle.fireState) battle.fireState = new Map();
      const fs = battle.fireState.get(self.id) || { left: 0, right: 0, ranging: 0 };
      const nowMs = Date.now();
      const minReloadMs = isSingle ? 950 : Math.max(4000, Math.min(8500, 8800 - Math.min(36, self.cannons || 4) * 120)) * 0.82;
      const lastKey = isSingle ? 'ranging' : side;
      if (nowMs - (fs[lastKey] || 0) < minReloadMs) {
        sendJson(self.conn, { type: 'battle_fire_rejected', battleId, side, reason: 'cooldown' });
        return;
      }
      fs[lastKey] = nowMs;
      battle.fireState.set(self.id, fs);
      msg.side = side;
      msg.ammoId = ammoId;
    }

    if (msg.type === 'fort_hit' && battle.type === 'siege' && battle.portId) {
      const def = ensureRoomPortDefense(room, battle.portId);
      const f = def.forts.find((x) => x.id === msg.fortId);
      if (f) {
        const cappedDmg = Math.max(0, Math.min(48, Number(msg.dmg || 0)));
        f.hp = msg.hp != null ? Math.max(0, Math.min(f.maxHp, Math.max(f.hp - cappedDmg, Number(msg.hp)))) : Math.max(0, f.hp - cappedDmg);
      }
    }

    if (msg.type === 'battle_hit' && msg.targetId) {
      const tgt = room.players.get(String(msg.targetId));
      if (tgt && battle.participants.has(tgt.id)) {
        const safeHit = {
          ...msg,
          battleId,
          fromId: self.id,
          hullDmg: Math.max(0, Math.min(60, Number(msg.hullDmg) || 0)),
          sailDmg: Math.max(0, Math.min(55, Number(msg.sailDmg) || 0)),
          crewDmg: Math.max(0, Math.min(18, Number(msg.crewDmg) || 0)),
        };
        sendJson(tgt.conn, safeHit);
      }
      return;
    }

    const extra = msg.type === 'battle_state' ? { side: senderPart?.side || msg.side || null } : {};
    // Fan-out vers tous les autres navires dans la bataille
    for (const pid of battle.participants.keys()) {
      if (pid === self.id) continue;
      const other = room.players.get(pid);
      if (other) sendJson(other.conn, { ...msg, ...extra, battleId, fromId: self.id });
    }
    return;
  }

  if (msg.type === 'battle_end') {
    const battleId = self.inBattle || String(msg.battleId || '');
    const battle = room.battles.get(battleId);
    if (!battle) return;
    const result = sanitizeText(msg.result, 24) || 'ended';

    if (battle.type === 'siege' && battle.portId) {
      if (result === 'port_captured') {
        const newOwner = self.nationId;
        room.portOwners[battle.portId] = newOwner;
        room.portDefenses[battle.portId] = { level: 1, forts: buildServerForts(1, 0.35) };
        broadcastRoom(room, { type: 'port_claimed', portId: battle.portId, nationId: newOwner, by: self.name });
        broadcastRoom(room, { type: 'port_defense_update', portId: battle.portId, defense: room.portDefenses[battle.portId] });
        self.gold += 350;
        self.reputation += 45;
        sendJson(self.conn, { type: 'pvp_reward', gold: 350, bounty: 0, defeated: battle.portName || battle.portId });
        pushSystemChat(room, `🏰 ${self.name} a conquis le port de ${battle.portName || battle.portId} pour ${newOwner} !`);
        endBattleInRoom(room, battleId, 'port_captured');
      } else {
        removePlayerFromBattle(room, self);
      }
      return;
    }

    if ((result === 'defeat' || result === 'sunk') && !battle.rewarded) {
      const partIds = battle.participants instanceof Map ? Array.from(battle.participants.keys()) : [];
      const selfPart = battle.participants instanceof Map ? battle.participants.get(self.id) : null;
      const oppIds = partIds.filter((id) => {
        if (id === self.id) return false;
        const pPart = battle.participants instanceof Map ? battle.participants.get(id) : null;
        return !selfPart?.side || !pPart?.side || pPart.side !== selfPart.side;
      });
      const opp = oppIds.length ? room.players.get(oppIds[0]) : null;
      const winner = result === 'sunk' ? self : opp;
      const loser = result === 'sunk' ? opp : self;
      if (winner && loser) {
        battle.rewarded = true;
        const bountyBonus = Math.round(loser.bounty || 0);
        const reward = 240 + bountyBonus;
        winner.gold += reward;
        winner.reputation += 28;
        loser.bounty = 0;
        spawnWreckInRoom(room, loser.x, loser.y, loser.lon, loser.lat, 120, { or: 1, epices: 1 }, loser.shipName);
        sendJson(winner.conn, { type: 'pvp_reward', gold: reward, bounty: bountyBonus, defeated: loser.name });
      }
    }
    if (battle.participants instanceof Map && battle.participants.size > 2 && result === 'fled') {
      removePlayerFromBattle(room, self);
    } else {
      endBattleInRoom(room, battleId, result);
    }
  }
}

function createHttpSession() {
  const sid = crypto.randomUUID().slice(0, 14);
  const session = {
    sid,
    queue: [],
    lastSeen: Date.now(),
    conn: null,
  };
  session.conn = {
    _playerRef: null,
    isHttp: true,
    send(encoded) {
      let parsed;
      try {
        parsed = JSON.parse(encoded);
      } catch {
        return;
      }
      if (parsed && parsed.type === 'world') {
        const idx = session.queue.findIndex((e) => e && e.type === 'world');
        if (idx >= 0) {
          session.queue[idx] = parsed;
          return;
        }
      }
      if (session.queue.length >= 120) session.queue.shift();
      session.queue.push(parsed);
    },
  };
  httpSessions.set(sid, session);
  return session;
}

function readJsonBody(req, maxBytes = 131072) {
  return new Promise((resolve, reject) => {
    let size = 0;
    const chunks = [];
    req.on('data', (chunk) => {
      size += chunk.length;
      if (size > maxBytes) {
        reject(new Error('Payload too large'));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => {
      if (chunks.length === 0) return resolve({});
      try {
        resolve(JSON.parse(Buffer.concat(chunks).toString('utf8')));
      } catch (err) {
        reject(err);
      }
    });
    req.on('error', reject);
  });
}

function sendApiJson(res, status, data) {
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Headers': 'Content-Type, Authorization',
    'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
  });
  res.end(JSON.stringify(data));
}

function extractBearerToken(req, body) {
  const hdr = String(req.headers.authorization || '');
  if (hdr.startsWith('Bearer ')) return hdr.slice(7).trim();
  return body && body.token ? String(body.token) : '';
}

// ================= SERVEUR HTTP + AUTH + /api/mp/* + FICHIERS STATIQUES =================
const server = http.createServer(async (req, res) => {
  const reqUrl = new URL(req.url || '/', `http://${req.headers.host || 'localhost'}`);

  if (reqUrl.pathname.startsWith('/api/')) {
    if (req.method === 'OPTIONS') {
      res.writeHead(204, {
        'Access-Control-Allow-Origin': '*',
        'Access-Control-Allow-Headers': 'Content-Type, Authorization',
        'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
      });
      res.end();
      return;
    }

    // ---------- AUTHENTIFICATION / COMPTES ----------
    if (reqUrl.pathname === '/api/auth/register' && req.method === 'POST') {
      try {
        const body = await readJsonBody(req);
        const username = sanitizeUsername(body.username);
        const password = String(body.password || '');
        const nationId = VALID_NATIONS.has(body.nationId) ? body.nationId : 'france';
        const displayName = sanitizeText(body.displayName || body.username, 24) || username;
        if (username.length < 3) {
          sendApiJson(res, 400, { ok: false, error: 'Identifiant trop court (3 caractères minimum).' });
          return;
        }
        if (password.length < 4) {
          sendApiJson(res, 400, { ok: false, error: 'Mot de passe trop court (4 caractères minimum).' });
          return;
        }
        if (accounts.has(username)) {
          sendApiJson(res, 409, { ok: false, error: 'Ce nom de compte existe déjà.' });
          return;
        }
        const salt = crypto.randomBytes(16).toString('hex');
        const hash = hashPassword(password, salt);
        const acct = {
          username,
          displayName,
          nationId,
          salt,
          hash,
          createdAt: Date.now(),
          save: null,
        };
        accounts.set(username, acct);
        persistAccounts();

        const token = crypto.randomBytes(24).toString('hex');
        authTokens.set(token, { token, username, createdAt: Date.now() });
        sendApiJson(res, 200, {
          ok: true,
          token,
          user: { username: acct.username, displayName: acct.displayName, nationId: acct.nationId, save: null },
        });
      } catch {
        sendApiJson(res, 400, { ok: false, error: 'Requête JSON invalide' });
      }
      return;
    }

    if (reqUrl.pathname === '/api/auth/login' && req.method === 'POST') {
      try {
        const body = await readJsonBody(req);
        const username = sanitizeUsername(body.username);
        const password = String(body.password || '');
        const acct = accounts.get(username);
        if (!acct) {
          sendApiJson(res, 401, { ok: false, error: 'Compte introuvable ou mot de passe incorrect.' });
          return;
        }
        const computed = hashPassword(password, acct.salt);
        if (!crypto.timingSafeEqual(Buffer.from(computed, 'hex'), Buffer.from(acct.hash, 'hex'))) {
          sendApiJson(res, 401, { ok: false, error: 'Compte introuvable ou mot de passe incorrect.' });
          return;
        }
        const token = crypto.randomBytes(24).toString('hex');
        authTokens.set(token, { token, username, createdAt: Date.now() });
        sendApiJson(res, 200, {
          ok: true,
          token,
          user: { username: acct.username, displayName: acct.displayName, nationId: acct.nationId, save: acct.save || null },
        });
      } catch {
        sendApiJson(res, 400, { ok: false, error: 'Requête JSON invalide' });
      }
      return;
    }

    if (reqUrl.pathname === '/api/auth/me' && req.method === 'GET') {
      const token = extractBearerToken(req, null) || String(reqUrl.searchParams.get('token') || '');
      const acct = getAuthAccount(token);
      if (!acct) {
        sendApiJson(res, 401, { ok: false, error: 'Session invalide' });
        return;
      }
      sendApiJson(res, 200, {
        ok: true,
        user: { username: acct.username, displayName: acct.displayName, nationId: acct.nationId, save: acct.save || null },
      });
      return;
    }

    if (reqUrl.pathname === '/api/auth/save' && req.method === 'POST') {
      try {
        const body = await readJsonBody(req, 262144);
        const token = extractBearerToken(req, body);
        const acct = getAuthAccount(token);
        if (!acct) {
          sendApiJson(res, 401, { ok: false, error: 'Connexion requise' });
          return;
        }
        if (body.save && typeof body.save === 'object') {
          acct.save = body.save;
          if (body.save.state?.nationId && VALID_NATIONS.has(body.save.state.nationId)) {
            acct.nationId = body.save.state.nationId;
          }
          persistAccounts();
        }
        sendApiJson(res, 200, { ok: true });
      } catch {
        sendApiJson(res, 400, { ok: false, error: 'Sauvegarde invalide' });
      }
      return;
    }

    if (reqUrl.pathname === '/api/auth/logout' && req.method === 'POST') {
      try {
        const body = await readJsonBody(req);
        const token = extractBearerToken(req, body);
        if (token) authTokens.delete(token);
      } catch {}
      sendApiJson(res, 200, { ok: true });
      return;
    }

    // ---------- FALLBACK MULTIJOUEUR HTTP ----------
    if (reqUrl.pathname === '/api/mp/join' && req.method === 'POST') {
      try {
        const body = await readJsonBody(req);
        const session = createHttpSession();
        handleClientMessage(session.conn, { ...body, type: 'join' });
        const events = session.queue.splice(0);
        if (events.some((e) => e.type === 'auth_required')) {
          httpSessions.delete(session.sid);
          sendApiJson(res, 401, { ok: false, error: 'Compte requis pour rejoindre le serveur.', events });
          return;
        }
        sendApiJson(res, 200, { ok: true, sid: session.sid, events });
      } catch {
        sendApiJson(res, 400, { ok: false, error: 'Requête JSON invalide' });
      }
      return;
    }

    if (reqUrl.pathname === '/api/mp/send' && req.method === 'POST') {
      try {
        const body = await readJsonBody(req);
        const session = httpSessions.get(String(body.sid || ''));
        if (!session) {
          sendApiJson(res, 404, { ok: false, error: 'Session expirée' });
          return;
        }
        session.lastSeen = Date.now();
        if (body.msg && typeof body.msg === 'object') {
          handleClientMessage(session.conn, body.msg);
        }
        sendApiJson(res, 200, { ok: true, events: session.queue.splice(0) });
      } catch {
        sendApiJson(res, 400, { ok: false, error: 'Requête JSON invalide' });
      }
      return;
    }

    if (reqUrl.pathname === '/api/mp/poll' && req.method === 'GET') {
      const sid = String(reqUrl.searchParams.get('sid') || '');
      const session = httpSessions.get(sid);
      if (!session) {
        sendApiJson(res, 404, { ok: false, error: 'Session expirée' });
        return;
      }
      session.lastSeen = Date.now();
      sendApiJson(res, 200, { ok: true, events: session.queue.splice(0) });
      return;
    }

    if (reqUrl.pathname === '/api/mp/leave' && req.method === 'POST') {
      try {
        const body = await readJsonBody(req);
        const sid = String(body.sid || '');
        const session = httpSessions.get(sid);
        if (session) {
          handleDisconnect(session.conn);
          httpSessions.delete(sid);
        }
      } catch {}
      sendApiJson(res, 200, { ok: true });
      return;
    }

    if (reqUrl.pathname === '/api/status') {
      let totalPlayers = 0;
      const roomSummary = [];
      for (const r of rooms.values()) {
        totalPlayers += r.players.size;
        if (r.players.size > 0) roomSummary.push({ id: r.id, players: r.players.size });
      }
      sendApiJson(res, 200, {
        ok: true,
        mode: 'single_server',
        room: SINGLE_ROOM_ID,
        rooms: 1,
        players: totalPlayers,
        accounts: accounts.size,
        uptimeSec: Math.floor((Date.now() - START_TS) / 1000),
      });
      return;
    }

    sendApiJson(res, 404, { ok: false, error: 'Route API inconnue' });
    return;
  }

  let relPath = decodeURIComponent(reqUrl.pathname);
  if (relPath === '/') relPath = '/index.html';
  const filePath = path.resolve(ROOT, '.' + relPath);

  if (!filePath.startsWith(ROOT + path.sep) && filePath !== ROOT) {
    res.writeHead(403, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('Accès refusé');
    return;
  }

  fs.stat(filePath, (err, stats) => {
    if (err || !stats.isFile()) {
      res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
      res.end('Introuvable');
      return;
    }
    const ext = path.extname(filePath).toLowerCase();
    const base = path.basename(filePath).toLowerCase();
    const noCache = ext === '.html' || ext === '.css' || ext === '.js' || base === 'manifest.json';
    res.writeHead(200, {
      'Content-Type': MIME_TYPES[ext] || 'application/octet-stream',
      'Cache-Control': noCache ? 'no-cache, must-revalidate' : 'public, max-age=300',
    });
    fs.createReadStream(filePath).pipe(res);
  });
});

// ================= SERVEUR WEBSOCKET MULTIJOUEUR =================
const wss = new WebSocketServer({ server });

wss.on('connection', (ws) => {
  ws.isAlive = true;
  const conn = {
    _playerRef: null,
    isHttp: false,
    send(encoded) {
      if (ws.readyState === WebSocket.OPEN) ws.send(encoded);
    },
  };
  ws.on('pong', () => {
    ws.isAlive = true;
  });

  ws.on('message', (raw) => {
    let msg;
    try {
      msg = JSON.parse(String(raw));
    } catch {
      return;
    }
    handleClientMessage(conn, msg);
  });

  ws.on('close', () => handleDisconnect(conn));
  ws.on('error', () => handleDisconnect(conn));
});

// Diffusion monde + événements + nettoyage épaves à 10 Hz
setInterval(() => {
  const now = Date.now();
  for (const room of rooms.values()) {
    if (room.players.size === 0) continue;
    room.wrecks = room.wrecks.filter((w) => w.expiresAt > now);
    if (room.convoy && room.convoy.active) {
      room.convoy.phase += 0.008;
      room.convoy.lon = -6.5 + Math.cos(room.convoy.phase) * 3.0;
      room.convoy.lat = 44.2 + Math.sin(room.convoy.phase * 0.7) * 1.4;
    }
    broadcastRoom(room, {
      type: 'world',
      players: publicPlayerList(room),
      battles: publicBattlesList(room),
      convoy: room.convoy,
      wrecks: room.wrecks,
      dispatch: room.dispatch,
      blockades: computePortBlockades(room),
    });
  }
}, 100);

// Heartbeat 25s
setInterval(() => {
  for (const ws of wss.clients) {
    if (ws.isAlive === false) {
      ws.terminate();
      continue;
    }
    ws.isAlive = false;
    ws.ping();
  }
  const now = Date.now();
  for (const [sid, session] of httpSessions.entries()) {
    if (now - session.lastSeen > 25000) {
      handleDisconnect(session.conn);
      httpSessions.delete(sid);
    }
  }
}, 25000);

server.listen(PORT, '0.0.0.0', () => {
  console.log(`Compagnie des Indes Multijoueur — serveur prêt sur http://localhost:${PORT}`);
});
