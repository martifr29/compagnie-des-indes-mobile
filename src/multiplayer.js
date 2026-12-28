// ============================================================================
// CLIENT MULTIJOUEUR WEBSOCKET — NAVIGATION, CHAT, COLONIES & DUELS PvP
// ============================================================================

function mpNormAngle(a) {
  let out = a;
  while (out > Math.PI) out -= Math.PI * 2;
  while (out < -Math.PI) out += Math.PI * 2;
  return out;
}

function mpResolveWsUrl(customUrl = '') {
  const raw = String(customUrl || '').trim();
  if (raw) {
    if (raw.startsWith('ws://') || raw.startsWith('wss://')) return raw;
    if (raw.startsWith('https://')) return 'wss://' + raw.slice(8);
    if (raw.startsWith('http://')) return 'ws://' + raw.slice(7);
    return `ws://${raw}`;
  }
  if (typeof window !== 'undefined' && (window.location.protocol === 'http:' || window.location.protocol === 'https:')) {
    const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    return `${proto}//${window.location.host}`;
  }
  return '';
}

function mpResolveHttpBase(customUrl = '') {
  const raw = String(customUrl || '').trim().replace(/\/+$/, '');
  if (raw) {
    if (raw.startsWith('http://') || raw.startsWith('https://')) return raw;
    if (raw.startsWith('wss://')) return 'https://' + raw.slice(6);
    if (raw.startsWith('ws://')) return 'http://' + raw.slice(5);
    return `http://${raw}`;
  }
  if (typeof window !== 'undefined' && (window.location.protocol === 'http:' || window.location.protocol === 'https:')) {
    return window.location.origin;
  }
  return '';
}

export class MultiplayerClient {
  constructor(callbacks = {}) {
    this.cb = callbacks;
    this.ws = null;
    this.transport = null;
    this.connected = false;
    this.selfId = null;
    this.authToken = null;
    this.room = 'monde';
    this.serverUrl = '';
    this.remotePlayers = new Map();
    this.activeBattles = [];
    this.dispatch = null;
    this.convoy = null;
    this.wrecks = [];
    this.blockades = {};
    this._lastStateSend = 0;
    this._manualClose = false;
    this._httpSid = null;
    this._httpBase = '';
    this._pollTimer = null;
    this._joinProfile = null;
  }

  connect({ serverUrl = '', authToken = null, profile = {} } = {}) {
    this.disconnect();
    this._manualClose = false;
    this.authToken = authToken || null;
    this.room = 'monde';
    const wsUrl = mpResolveWsUrl(serverUrl);
    this._httpBase = mpResolveHttpBase(serverUrl);
    this._joinProfile = { ...profile, authToken: this.authToken };
    this.serverUrl = wsUrl;

    if (!wsUrl || typeof WebSocket === 'undefined') {
      if (this._httpBase && typeof fetch !== 'undefined') {
        this._connectHttpFallback();
        return true;
      }
      this.connected = false;
      this.cb.onStatus?.({ connected: false, room: this.room, serverUrl: '', count: 1 });
      return false;
    }

    let socket;
    try {
      socket = new WebSocket(wsUrl);
    } catch {
      if (this._httpBase && typeof fetch !== 'undefined') {
        this._connectHttpFallback();
        return true;
      }
      this.connected = false;
      this.cb.onStatus?.({ connected: false, room: this.room, serverUrl: wsUrl, count: 1 });
      return false;
    }

    this.ws = socket;
    let opened = false;

    socket.addEventListener('open', () => {
      if (this.ws !== socket) return;
      opened = true;
      this.transport = 'ws';
      this.connected = true;
      this._send({ type: 'join', room: this.room, ...this._joinProfile });
      this.cb.onStatus?.({ connected: true, room: this.room, serverUrl: wsUrl, count: this.remotePlayers.size + 1 });
    });

    socket.addEventListener('message', (evt) => {
      if (this.ws !== socket) return;
      let msg;
      try {
        msg = JSON.parse(String(evt.data));
      } catch {
        return;
      }
      if (!msg || typeof msg.type !== 'string') return;
      this._handleMessage(msg);
    });

    socket.addEventListener('close', () => {
      if (this.ws !== socket) return;
      this.ws = null;
      if (!opened && !this._manualClose && this._httpBase && typeof fetch !== 'undefined') {
        this._connectHttpFallback();
        return;
      }
      this.transport = null;
      this.connected = false;
      this.selfId = null;
      this.remotePlayers.clear();
      this.cb.onStatus?.({ connected: false, room: this.room, serverUrl: wsUrl, count: 1 });
      if (!this._manualClose) {
        this.cb.onToast?.('Connexion au serveur multijoueur interrompue (mode Solo actif).', 'warn');
      }
    });

    socket.addEventListener('error', () => {
      // L'événement close suit systématiquement
    });

    return true;
  }

  async _connectHttpFallback() {
    if (this._manualClose || !this._httpBase) return;
    try {
      const res = await fetch(`${this._httpBase}/api/mp/join`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ room: this.room, ...(this._joinProfile || {}) }),
      });
      if (!res.ok) throw new Error('HTTP join failed');
      const data = await res.json();
      if (!data || !data.ok || !data.sid) throw new Error('Invalid join response');
      if (this._manualClose) {
        fetch(`${this._httpBase}/api/mp/leave`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ sid: data.sid }),
          keepalive: true,
        }).catch(() => {});
        return;
      }
      this.transport = 'http';
      this.connected = true;
      this._httpSid = data.sid;
      this.serverUrl = `${this._httpBase} (HTTP)`;
      for (const evt of data.events || []) this._handleMessage(evt);
      this.cb.onStatus?.({
        connected: true,
        room: this.room,
        serverUrl: this.serverUrl,
        count: this.remotePlayers.size + 1,
      });
      this._scheduleHttpPoll();
    } catch {
      this.transport = null;
      this.connected = false;
      this._httpSid = null;
      this.cb.onStatus?.({ connected: false, room: this.room, serverUrl: this.serverUrl, count: 1 });
      if (!this._manualClose) {
        this.cb.onToast?.('Serveur multijoueur inaccessible (mode Solo actif).', 'warn');
      }
    }
  }

  _scheduleHttpPoll() {
    if (this._pollTimer) clearTimeout(this._pollTimer);
    if (this._manualClose || this.transport !== 'http' || !this._httpSid) return;
    const activeSid = this._httpSid;
    this._pollTimer = setTimeout(async () => {
      if (this._manualClose || this.transport !== 'http' || this._httpSid !== activeSid) return;
      try {
        const res = await fetch(`${this._httpBase}/api/mp/poll?sid=${encodeURIComponent(activeSid)}`, {
          cache: 'no-store',
        });
        if (!res.ok) throw new Error('Poll failed');
        const data = await res.json();
        if (this._httpSid !== activeSid) return;
        for (const evt of data.events || []) this._handleMessage(evt);
        this._scheduleHttpPoll();
      } catch {
        if (this._httpSid !== activeSid) return;
        this.transport = null;
        this.connected = false;
        this._httpSid = null;
        this.selfId = null;
        this.remotePlayers.clear();
        this.cb.onStatus?.({ connected: false, room: this.room, serverUrl: this.serverUrl, count: 1 });
        if (!this._manualClose) {
          this.cb.onToast?.('Connexion au serveur multijoueur interrompue (mode Solo actif).', 'warn');
        }
      }
    }, 140);
  }

  disconnect() {
    this._manualClose = true;
    if (this._pollTimer) {
      clearTimeout(this._pollTimer);
      this._pollTimer = null;
    }
    if (this._httpSid && this._httpBase && typeof fetch !== 'undefined') {
      const sid = this._httpSid;
      const base = this._httpBase;
      fetch(`${base}/api/mp/leave`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ sid }),
        keepalive: true,
      }).catch(() => {});
    }
    this._httpSid = null;
    if (this.ws) {
      try {
        this.ws.close();
      } catch {}
      this.ws = null;
    }
    this.transport = null;
    this.connected = false;
    this.selfId = null;
    this.remotePlayers.clear();
    this.cb.onStatus?.({ connected: false, room: this.room, serverUrl: this.serverUrl, count: 1 });
  }

  _send(payload) {
    if (this.transport === 'ws' && this.ws && this.ws.readyState === WebSocket.OPEN) {
      this.ws.send(JSON.stringify(payload));
      return;
    }
    if (this.transport === 'http' && this._httpSid && this._httpBase && typeof fetch !== 'undefined') {
      const sid = this._httpSid;
      fetch(`${this._httpBase}/api/mp/send`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ sid, msg: payload }),
      })
        .then((r) => (r.ok ? r.json() : null))
        .then((data) => {
          if (!data || this._httpSid !== sid) return;
          for (const evt of data.events || []) this._handleMessage(evt);
        })
        .catch(() => {});
    }
  }

  _upsertPlayers(list) {
    const seen = new Set();
    for (const p of list || []) {
      if (!p || !p.id || p.id === this.selfId) continue;
      seen.add(p.id);
      const cur = this.remotePlayers.get(p.id);
      if (cur) {
        Object.assign(cur, p, {
          tx: p.x,
          ty: p.y,
          tAngle: p.angle,
        });
      } else {
        this.remotePlayers.set(p.id, {
          ...p,
          isRemotePlayer: true,
          tx: p.x,
          ty: p.y,
          tAngle: p.angle,
        });
      }
    }
    for (const id of this.remotePlayers.keys()) {
      if (!seen.has(id)) this.remotePlayers.delete(id);
    }
    this.cb.onStatus?.({
      connected: this.connected,
      room: this.room,
      serverUrl: this.serverUrl,
      count: this.remotePlayers.size + 1,
    });
  }

  _handleMessage(msg) {
    switch (msg.type) {
      case 'welcome':
        this.selfId = msg.selfId;
        this.room = msg.room || this.room;
        if (Array.isArray(msg.battles)) this.activeBattles = msg.battles;
        if (msg.dispatch) this.dispatch = msg.dispatch;
        if (msg.convoy) this.convoy = msg.convoy;
        if (Array.isArray(msg.wrecks)) this.wrecks = msg.wrecks;
        if (msg.blockades) this.blockades = msg.blockades;
        this._upsertPlayers(msg.players || []);
        this.cb.onWelcome?.(msg);
        break;
      case 'auth_required':
        this.cb.onAuthRequired?.(msg.reason || 'Connexion au compte requise.');
        break;
      case 'world':
        if (Array.isArray(msg.battles)) this.activeBattles = msg.battles;
        if (msg.dispatch) this.dispatch = msg.dispatch;
        if (msg.convoy) this.convoy = msg.convoy;
        if (Array.isArray(msg.wrecks)) this.wrecks = msg.wrecks;
        if (msg.blockades) this.blockades = msg.blockades;
        this._upsertPlayers(msg.players || []);
        break;
      case 'events_update':
        if (msg.dispatch) this.dispatch = msg.dispatch;
        if (msg.convoy) this.convoy = msg.convoy;
        if (Array.isArray(msg.wrecks)) this.wrecks = msg.wrecks;
        if (msg.blockades) this.blockades = msg.blockades;
        this.cb.onEventsUpdate?.(msg);
        break;
      case 'market_shift':
        this.cb.onMarketShift?.(msg);
        break;
      case 'wreck_spawned':
        if (msg.wreck) this.wrecks.push(msg.wreck);
        break;
      case 'wreck_removed':
        this.wrecks = this.wrecks.filter((w) => w.id !== msg.wreckId);
        break;
      case 'wreck_reward':
        this.cb.onWreckReward?.(msg.wreck);
        break;
      case 'convoy_reward':
        this.cb.onConvoyReward?.(msg);
        break;
      case 'dispatch_claimed':
        this.cb.onDispatchClaimed?.(msg);
        break;
      case 'pvp_reward':
        this.cb.onPvPReward?.(msg);
        break;
      case 'player_joined':
        if (msg.player && msg.player.id !== this.selfId) {
          this._upsertPlayers([...this.getRemotePlayersList(), msg.player]);
        }
        break;
      case 'player_left':
        if (msg.id) this.remotePlayers.delete(msg.id);
        this.cb.onStatus?.({
          connected: this.connected,
          room: this.room,
          serverUrl: this.serverUrl,
          count: this.remotePlayers.size + 1,
        });
        break;
      case 'chat':
        if (msg.message) this.cb.onChat?.(msg.message);
        break;
      case 'port_claimed':
        this.cb.onPortClaimed?.(msg);
        break;
      case 'port_defense_update':
        this.cb.onPortDefenseUpdate?.(msg);
        break;
      case 'port_defense_error':
        this.cb.onToast?.(msg.reason || 'Action de fortification impossible.', 'warn');
        break;
      case 'battle_init':
        this.cb.onBattleInit?.(msg);
        break;
      case 'siege_alert':
        this.cb.onSiegeAlert?.(msg);
        break;
      case 'battle_participant_joined':
        this.cb.onBattleParticipantJoined?.(msg);
        break;
      case 'battle_rejected':
        this.cb.onToast?.(msg.reason || 'Impossible de lancer cette bataille.', 'warn');
        break;
      case 'battle_state':
        this.cb.onBattleState?.(msg);
        break;
      case 'battle_fire':
        this.cb.onBattleFire?.(msg);
        break;
      case 'battle_hit':
        this.cb.onBattleHit?.(msg);
        break;
      case 'fort_hit':
        this.cb.onFortHit?.(msg);
        break;
      case 'battle_end':
        this.cb.onBattleEnd?.(msg);
        break;
      case 'battle_opponent_left':
        this.cb.onBattleOpponentLeft?.(msg);
        break;
      default:
        break;
    }
  }

  step(dt) {
    const k = Math.min(1, dt * 8.5);
    for (const rp of this.remotePlayers.values()) {
      if (Number.isFinite(rp.tx) && Number.isFinite(rp.ty)) {
        if (Math.hypot(rp.tx - rp.x, rp.ty - rp.y) > 450) {
          rp.x = rp.tx;
          rp.y = rp.ty;
        } else {
          rp.x += (rp.tx - rp.x) * k;
          rp.y += (rp.ty - rp.y) * k;
        }
      }
      if (Number.isFinite(rp.tAngle)) {
        const diff = mpNormAngle(rp.tAngle - (rp.angle || 0));
        rp.angle = mpNormAngle((rp.angle || 0) + diff * k);
      }
    }
  }

  getRemotePlayersList() {
    return Array.from(this.remotePlayers.values());
  }

  sendState(payload) {
    if (!this.connected) return;
    const now = typeof performance !== 'undefined' ? performance.now() : Date.now();
    const minInterval = this.transport === 'http' ? 160 : 85;
    if (now - this._lastStateSend < minInterval) return;
    this._lastStateSend = now;
    this._send({ type: 'state', ...payload });
  }

  sendChat(text) {
    if (!this.connected) return false;
    const clean = String(text || '').trim().slice(0, 220);
    if (!clean) return false;
    this._send({ type: 'chat', text: clean });
    return true;
  }

  sendMarketTrade(mode, portId, goodId, qty, unitPrice) {
    if (!this.connected) return;
    this._send({ type: 'market_trade', mode, portId, goodId, qty, unitPrice });
  }

  sendBuyLetterOfMarque(targetNation) {
    if (!this.connected) return;
    this._send({ type: 'buy_letter_of_marque', targetNation });
  }

  sendCollectWreck(wreckId) {
    if (!this.connected) return;
    this._send({ type: 'collect_wreck', wreckId });
  }

  sendSpawnWreck(payload) {
    if (!this.connected) return;
    this._send({ type: 'spawn_wreck', ...payload });
  }

  sendProposeEscort(targetId, portId, reward = 140) {
    if (!this.connected) return;
    this._send({ type: 'propose_escort', targetId, portId, reward });
  }

  sendClaimDispatch(dispatchId) {
    if (!this.connected) return;
    this._send({ type: 'claim_dispatch', dispatchId });
  }

  sendAttackConvoy(damage = 28) {
    if (!this.connected) return;
    this._send({ type: 'attack_convoy', damage });
  }

  sendClaimPort(portId, nationId) {
    if (!this.connected) return;
    this._send({ type: 'claim_port', portId, nationId });
  }

  startPvPBattle(targetId, opts = {}) {
    if (!this.connected || !targetId) return false;
    this._send({
      type: 'battle_start',
      targetId,
      windAngle: opts.windAngle ?? 0.5,
      windSpeed: opts.windSpeed ?? 13,
      env: { isOpenSea: true, biome: 'temperate', sectors: [] },
    });
    return true;
  }

  sendBattleState(battleId, payload) {
    if (!this.connected || !battleId) return;
    this._send({ type: 'battle_state', battleId, ...payload });
  }

  sendBattleFire(battleId, payload) {
    if (!this.connected || !battleId) return;
    this._send({ type: 'battle_fire', battleId, ...payload });
  }

  sendBattleHit(battleId, payload) {
    if (!this.connected || !battleId) return;
    this._send({ type: 'battle_hit', battleId, ...payload });
  }

  startSiege(payload) {
    if (!this.connected || !payload?.portId) return false;
    this._send({ type: 'siege_start', ...payload });
    return true;
  }

  joinBattle(battleId, side = null) {
    if (!this.connected || !battleId) return false;
    this._send({ type: 'join_battle', battleId, side });
    return true;
  }

  sendFortHit(battleId, payload) {
    if (!this.connected || !battleId) return;
    this._send({ type: 'fort_hit', battleId, ...payload });
  }

  sendRepairPortDefenses(portId) {
    if (!this.connected || !portId) return;
    this._send({ type: 'repair_port_defenses', portId });
  }

  sendUpgradePortDefenses(portId) {
    if (!this.connected || !portId) return;
    this._send({ type: 'upgrade_port_defenses', portId });
  }

  sendBattleEnd(battleId, result = 'fled') {
    if (!this.connected || !battleId) return;
    this._send({ type: 'battle_end', battleId, result });
  }
}
