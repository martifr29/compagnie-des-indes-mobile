// ============================================================================
// INTERFACE PARCHEMIN — CHANTIER (MARCHAND/GUERRE), LIGNES, COLONIES & CARTE
// ============================================================================

import {
  ASSETS,
  CONVOY_SHIP_TYPES,
  CONVOY_SHIPS_BY_ID,
  CREATOR_EMAIL,
  GOODS,
  GOODS_BY_ID,
  NATIONS_BY_ID,
  PORTS,
  PORTS_BY_ID,
  RUMORS,
  SHIP_CLASSES,
  WORLD_REGIONS,
  formatBearing,
  formatGeoPosition,
  geoToWorld,
  getNationFlagSvg,
  getPortOwner,
  getPortOwnerMeta,
  getShipTierMultiplier,
  getShipTradeInValue,
  haversineNM,
  isRegionUnlocked,
  loadCustomAssetFile,
  renderShipBlueprintSvg,
} from './config.js';
import {
  EXPLORATION_EXPEDITIONS,
  MISSIONS_CATALOG,
  addLog,
  advanceTutorialAction,
  buyCargoInsurance,
  buyGood,
  canShipDockAtPort,
  canStartExpedition,
  claimPort,
  countOwnedColonies,
  createTradeRoute,
  deleteTradeRoute,
  ensureAllMarkets,
  ensureShipAmmo,
  estimateTradeRouteProfit,
  evaluateMissions,
  formatDate,
  fulfillContract,
  getAmmoRefillCost,
  getBestSellPortForGood,
  getBestTradeGood,
  getCargoDraftRatio,
  getCargoWeight,
  getCompanyRank,
  getEffectiveMaxKnots,
  getFreeCargoSpace,
  getInsuranceQuote,
  getPortDefenseSummary,
  getPortPrice,
  getPortTaxRate,
  getPriceAssessment,
  getSeasonInfo,
  getSeasonalPriceFactor,
  getShipClass,
  getTopTradeDeals,
  isPlayerWarship,
  isRivalNation,
  refillShipAmmo,
  refreshContracts,
  repairPortDefenses,
  resetTutorial,
  sellAllCargo,
  sellFromWarehouse,
  sellGood,
  transferWarehouse,
  upgradePortDefenses,
  canTradeWithPort,
} from './economy.js';
import {
  CHART_REGIONS,
  DEFAULT_SEA_ZOOM,
  MAX_SEA_ZOOM,
  MIN_SEA_ZOOM,
  findNearbyActiveBattle,
  getChartViewport,
  getEstimatedGeo,
  renderInteractiveChart,
} from './ship.js';

export class UIManager {
  constructor(callbacks) {
    this.cb = callbacks;
    this.activeModal = null; // 'bourse' | 'taverne' | 'chantier' | 'entrepot' | 'routes' | 'ledger' | 'missions' | 'event' | 'pause'
    this.activeTab = 'market';
    this.shipyardTab = 'upgrades'; // 'upgrades' | 'merchant' | 'warship'
    this.chartRegion = 'world';
    this.priceRegion = 'Europe';
    this.missionFilter = 'Expéditions';
    this.activeEvent = null;
    this.currentRumor = RUMORS[0];

    // État temporaire du formulaire de création de ligne commerciale
    this.routeDraft = {
      portAId: null,
      portBId: null,
      goodAB: 'vin',
      goodBA: 'draps',
      shipTypeId: 'barque_conv',
    };

    this.backdrop = document.getElementById('modal-backdrop');
    this.modalBox = document.getElementById('modal-window');
    this.toastContainer = document.getElementById('toast-container');

    this.backdrop.addEventListener('click', (e) => {
      if (e.target === this.backdrop && this.activeModal !== 'event') {
        this.closeModal();
      }
    });
  }

  isModalOpen() {
    return this.activeModal !== null;
  }

  showToast(message, tone = 'neutral') {
    const el = document.createElement('div');
    el.className = `toast ${tone === 'good' ? 'toast-good' : tone === 'warn' ? 'toast-warn' : tone === 'bad' ? 'toast-bad' : ''}`;
    el.textContent = message;
    this.toastContainer.appendChild(el);
    setTimeout(() => {
      el.style.opacity = '0';
      el.style.transition = 'opacity 0.25s ease';
      setTimeout(() => el.remove(), 260);
    }, 3800);
  }

  checkAndNotifyMissions(state) {
    const done = evaluateMissions(state);
    if (done.length > 0) {
      this.cb.audio.playBell();
      done.forEach((m) => {
        this.showToast(`🏆 Mission accomplie : ${m.title} (+${m.rewardGold} Écus, +${m.rewardRep} rép.) !`, 'good');
      });
    }
  }

  openModal(type, state, seaScene = null, extra = null) {
    this.activeModal = type;
    if (type === 'bourse') this.activeTab = 'market';
    else if (type === 'chantier') this.shipyardTab = extra?.tab || 'upgrades';
    else if (type === 'ledger') this.activeTab = 'chart';
    else if (type === 'taverne') this.currentRumor = RUMORS[Math.floor(Math.random() * RUMORS.length)];
    else if (type === 'event' || type === 'boarding_choice') this.activeEvent = extra;
    else if (type === 'routes') this._initRouteDraft(state);

    this.backdrop.classList.remove('hidden');
    this.renderModal(state, seaScene);
  }

  closeModal() {
    this.activeModal = null;
    this.activeEvent = null;
    this.backdrop.classList.add('hidden');
    this.modalBox.innerHTML = '';
  }

  _initRouteDraft(state) {
    const unlocked = PORTS.filter((p) => isRegionUnlocked(state, p.regionId));
    if (!this.routeDraft.portAId || !isRegionUnlocked(state, PORTS_BY_ID[this.routeDraft.portAId]?.regionId)) {
      this.routeDraft.portAId = state.currentPortId || unlocked[0]?.id;
    }
    if (
      !this.routeDraft.portBId ||
      this.routeDraft.portBId === this.routeDraft.portAId ||
      !isRegionUnlocked(state, PORTS_BY_ID[this.routeDraft.portBId]?.regionId)
    ) {
      const other = unlocked.find((p) => p.id !== this.routeDraft.portAId) || unlocked[0];
      this.routeDraft.portBId = other?.id;
    }
    if (this.routeDraft.portAId && this.routeDraft.portBId && this.routeDraft.portAId !== this.routeDraft.portBId) {
      this.routeDraft.goodAB = getBestTradeGood(state, this.routeDraft.portAId, this.routeDraft.portBId);
      this.routeDraft.goodBA = getBestTradeGood(state, this.routeDraft.portBId, this.routeDraft.portAId);
    }
  }

  updateHUD(state, seaScene) {
    const port = PORTS_BY_ID[state.currentPortId] || PORTS_BY_ID.la_rochelle;
    const nation = NATIONS_BY_ID[state.nationId] || NATIONS_BY_ID.france;
    const isSea = state.scene === 'sea';
    const curLon = isSea ? seaScene.lon : port.lon;
    const curLat = isSea ? seaScene.lat : port.lat;
    const portOwner = getPortOwner(state, port.id);
    const portOwnerMeta = getPortOwnerMeta(portOwner);

    const locEl = document.getElementById('hud-location');
    if (isSea) {
      const seaFlag = getNationFlagSvg(state.nationId, 20);
      locEl.innerHTML = seaScene.nearbyPort
        ? `${seaFlag} Rade de ${seaScene.nearbyPort.name}`
        : `${seaFlag} ${seaScene.windZone}${seaScene.currentName ? ` • ${seaScene.currentName}` : ''}`;
    } else {
      const portFlag = getNationFlagSvg(portOwner, 20);
      locEl.innerHTML = `${portFlag} ${port.name} (${portOwner === 'unclaimed' ? 'Libre — À revendiquer' : portOwnerMeta.name})`;
    }

    document.getElementById('hud-date').textContent = `${formatDate(state)}  •  ${formatGeoPosition(curLon, curLat)}`;
    document.getElementById('hud-gold').textContent = `${Math.floor(state.gold)} Écus`;
    document.getElementById('hud-rep').textContent = `${state.reputation} (${getCompanyRank(state.reputation)})`;
    document.getElementById('hud-scene-badge').textContent = `${isSea ? 'En Mer' : 'Au Port'} • Capt. ${state.captainName || 'Navigateur'}`;

    const unlockedCount = Object.keys(state.unlockedRegions || { europe: true }).length;
    const regEl = document.getElementById('hud-regions');
    if (regEl) regEl.textContent = `${unlockedCount}/7`;
    const colEl = document.getElementById('hud-colonies');
    if (colEl) colEl.textContent = `${countOwnedColonies(state)}`;

    const navLine = document.getElementById('hud-nav-target');
    if (navLine) {
      if (isSea && seaScene.inStorm) {
        navLine.textContent = `⛈️ TEMPÊTE (${seaScene.inStorm.name}) — ${seaScene.sailState === 2 ? 'DANGER COQUE & MARINS ! Mettez à l’Ancre !' : 'À la cape (dégâts réduits)'}`;
        navLine.style.color = '#93c5fd';
      } else if (isSea && seaScene.chasedByPirate) {
        navLine.textContent = `☠️ ALERTE PIRATE : ${seaScene.chasedByPirate.name} ! (Clic gauche / [Espace] : Combattre)`;
        navLine.style.color = '#fca5a5';
      } else if (state.activeBeacon) {
        const distNM = Math.round(haversineNM(curLon, curLat, state.activeBeacon.lon, state.activeBeacon.lat));
        const speedRef = isSea && seaScene.speedKnots > 0.8 ? seaScene.speedKnots : 6.2;
        const etaDays = Math.max(1, Math.round(distNM / (speedRef * 24)));
        navLine.textContent = `🧭 Expédition : ${state.activeBeacon.label} — ${distNM} NM (~${etaDays} j)`;
        navLine.style.color = '#fde68a';
      } else if (state.targetPortId && PORTS_BY_ID[state.targetPortId]) {
        const targetPort = PORTS_BY_ID[state.targetPortId];
        const distNM = Math.round(haversineNM(curLon, curLat, targetPort.lon, targetPort.lat));
        const lieues = Math.round(distNM / 3);
        const speedRef = isSea && seaScene.speedKnots > 0.8 ? seaScene.speedKnots : 6.2;
        const etaDays = Math.max(1, Math.round(distNM / (speedRef * 24)));
        navLine.textContent = `Cap : ${targetPort.name} — ${distNM} NM (${lieues} lieues, ~${etaDays} j)`;
        navLine.style.color = '#f0d797';
      } else {
        navLine.textContent = isSea ? 'Approchez un ennemi + Clic gauche / [Espace] : Combat naval • Molette : Zoom' : 'Lancez une Expédition (🎯) ou acceptez un Contrat (⚖️)';
        navLine.style.color = '#f0d797';
      }
    }

    // Objectif de progression vers le prochain navire & prochaine mission
    const goalLabelEl = document.getElementById('hud-goal-label');
    const goalPctEl = document.getElementById('hud-goal-pct');
    const goalFillEl = document.getElementById('hud-goal-fill');
    const missionLineEl = document.getElementById('hud-mission-line');
    if (goalLabelEl && goalFillEl) {
      const curClass = getShipClass(state);
      const curCost = curClass?.cost || 0;
      const tradeIn = getShipTradeInValue(curClass);
      const nextShip = SHIP_CLASSES
        .filter((s) => !s.removed && s.cost > curCost)
        .sort((a, b) => a.cost - b.cost)[0];
      if (nextShip) {
        const net = Math.max(1, nextShip.cost - tradeIn);
        const goldRatio = Math.min(1, Math.max(0, state.gold / net));
        const reqRep = nextShip.reqRep || 0;
        const repRatio = reqRep > 0 ? Math.min(1, Math.max(0, (state.reputation || 0) / reqRep)) : 1;
        const pct = Math.round(((goldRatio * 0.65) + (repRatio * 0.35)) * 100);
        const shortName = nextShip.name.split('—')[0].trim();
        goalLabelEl.textContent = `🎯 Prochain : ${shortName}`;
        if (goalPctEl) goalPctEl.textContent = `${pct}%`;
        goalFillEl.style.width = `${pct}%`;
      } else {
        goalLabelEl.textContent = '👑 Flotte ultime : HMS Victory !';
        if (goalPctEl) goalPctEl.textContent = '100%';
        goalFillEl.style.width = '100%';
      }
      if (missionLineEl) {
        const doneMap = state.completedMissions || {};
        const nextMission = MISSIONS_CATALOG.find((m) => !doneMap[m.id]);
        missionLineEl.textContent = nextMission
          ? `⭐ ${nextMission.title} (+${nextMission.rewardGold} Éc., +${nextMission.rewardRep} rép.)`
          : '🏆 Toutes les missions accomplies !';
      }
    }

    // Bouton Engager / Défier (pirate, navire de guerre rival ou capitaine en ligne à portée)
    const cannonBtn = document.getElementById('btn-cannons');
    if (cannonBtn) {
      const target = isSea ? seaScene.engageTarget : null;
      cannonBtn.style.display = target ? 'inline-flex' : 'none';
      if (target) {
        if (target.isRemotePlayer) {
          cannonBtn.textContent = `⚔️ Défier ${target.name} (PvP)`;
        } else {
          const label = target.type === 'pirate' ? 'Pirate' : target.type === 'warship' ? 'Navire rival' : 'Navire';
          cannonBtn.textContent = `⚔️ Engager : ${label}`;
        }
      }
    }

    // Boutons réalistes en mer : Courir au plus près [C] & Faux Pavillon [G]
    const chBtn = document.getElementById('btn-close-hauled');
    if (chBtn) {
      chBtn.style.display = isSea ? 'inline-flex' : 'none';
      chBtn.classList.toggle('active', Boolean(seaScene.closeHauledMode));
      chBtn.textContent = seaScene.closeHauledMode ? '⛵ Au plus près ✓' : '⛵ Près (C)';
    }
    const ffBtn = document.getElementById('btn-false-flag');
    if (ffBtn) {
      ffBtn.style.display = isSea ? 'inline-flex' : 'none';
      ffBtn.classList.toggle('active', Boolean(state.falseFlag));
      ffBtn.textContent = state.falseFlag ? '🏳️ Faux pavillon' : '🏴 Pavillon (G)';
    }

    // Bouton Rejoindre une bataille en cours
    const joinBtn = document.getElementById('btn-join-battle');
    if (joinBtn) {
      const nearBt = isSea ? findNearbyActiveBattle(seaScene) : null;
      joinBtn.style.display = nearBt ? 'inline-flex' : 'none';
      if (nearBt) {
        joinBtn.textContent = nearBt.type === 'siege'
          ? `🏰 Rejoindre siège (${nearBt.count || 1})`
          : `⚔️ Rejoindre (${nearBt.count || 1})`;
        joinBtn.dataset.battleId = nearBt.id;
      }
    }

    // Bouton Défenses du port (visible dans les ports de votre nation)
    const defBtn = document.getElementById('btn-port-defenses');
    if (defBtn) {
      const showDef = !isSea && portOwner === state.nationId;
      defBtn.style.display = showDef ? 'inline-flex' : 'none';
      if (showDef) {
        const dSum = getPortDefenseSummary(state, port.id);
        defBtn.textContent = `🛡️ Défenses Niv.${dSum.level}`;
      }
    }

    // Bouton Revendiquer visible si on est dans une ville découverte libre
    const claimBtn = document.getElementById('btn-claim-port');
    if (claimBtn) {
      const showClaim = !isSea && portOwner === 'unclaimed';
      claimBtn.style.display = showClaim ? 'inline-flex' : 'none';
      if (showClaim) claimBtn.textContent = `🏴 Revendiquer ${port.name.split(' (')[0]}`;
    }

    // Bouton Lignes Commerciales
    const routesBtn = document.getElementById('btn-routes');
    if (routesBtn) routesBtn.textContent = `🚢 Lignes (${(state.tradeRoutes || []).length})`;

    // Compteur Expéditions + Missions
    const expDone = Math.max(0, unlockedCount - 1);
    const missDone = Object.keys(state.completedMissions || {}).length;
    const totalMissions = EXPLORATION_EXPEDITIONS.length + MISSIONS_CATALOG.length;
    const mBtn = document.getElementById('btn-missions');
    if (mBtn) mBtn.textContent = `🎯 Missions (${expDone + missDone}/${totalMissions})`;

    const hullPct = Math.round((state.ship.hull / state.ship.maxHull) * 100);
    const foodPct = Math.round((state.ship.provisions / state.ship.maxProvisions) * 100);
    const moralePct = Math.round(state.ship.morale);
    const cargoUsed = getCargoWeight(state.ship.cargo);
    const cargoPct = Math.round((cargoUsed / state.ship.cargoCapacity) * 100);

    this._setBar('hull', hullPct, `${Math.round(state.ship.hull)} / ${state.ship.maxHull}`, hullPct < 30);
    this._setBar('food', foodPct, `${Math.ceil(state.ship.provisions)} j`, state.ship.provisions <= 8);
    this._setBar('morale', moralePct, `${moralePct}% (${state.ship.crew})`, moralePct < 35);
    this._setBar('cargo', cargoPct, `${cargoUsed}/${state.ship.cargoCapacity} t`, cargoPct >= 95);

    const healthEl = document.getElementById('hud-health-line');
    if (healthEl) {
      const h = state.health || { scurvy: 0, fever: 0, freshWater: 100 };
      const draftPct = Math.round(getCargoDraftRatio(state) * 100);
      const astro = isSea ? getEstimatedGeo(seaScene, state) : null;
      const parts = [
        `💧 ${Math.round(h.freshWater)}%`,
        `🍋 Scorbut ${Math.round(h.scurvy)}%`,
      ];
      if (h.fever > 5) parts.push(`🤒 Fièvre ${Math.round(h.fever)}%`);
      parts.push(`⚓ Tirant ${draftPct}%`);
      if (isPlayerWarship(state)) parts.push('⚔️ Guerre');
      if (astro) {
        parts.push(`🧭 Est. ${Math.abs(astro.estLat).toFixed(1)}°${astro.estLat >= 0 ? 'N' : 'S'} (${astro.latMargin})`);
      }
      if (state.bounty > 0) parts.push(`🎯 Prime ${state.bounty} Éc.`);
      healthEl.textContent = parts.join(' • ');
    }

    document.getElementById('wind-readout').innerHTML = isSea
      ? `V${Math.round(seaScene.windSpeed)} / A${Math.round(seaScene.apparentWindSpeed ?? seaScene.windSpeed)} nds<br>${seaScene.speedKnots.toFixed(1)} nds • ${formatBearing(seaScene.angle).split(' ')[1] || formatBearing(seaScene.angle)}${seaScene.luffing ? ' !' : ''}`
      : `Vent ${Math.round(seaScene.windSpeed)} nds<br>À quai`;

    document.getElementById('sail-controls').style.display = isSea ? 'flex' : 'none';
    [0, 1, 2].forEach((lvl) => {
      const btn = document.getElementById(`btn-sail-${lvl}`);
      if (btn) btn.classList.toggle('active', seaScene.sailState === lvl);
    });

    const switchBtn = document.getElementById('btn-toggle-scene');
    if (isSea) {
      if (seaScene.nearbyPort) {
        const dockCheck = canShipDockAtPort(state, seaScene.nearbyPort.id);
        if (!dockCheck.allowed) {
          switchBtn.textContent = `⚔️ Assiéger ${seaScene.nearbyPort.name}`;
          switchBtn.className = 'btn btn-primary';
          if (navLine) {
            navLine.textContent = `🚫 ${dockCheck.reason}`;
            navLine.style.color = '#fca5a5';
          }
        } else {
          switchBtn.textContent = `⚓ Accoster à ${seaScene.nearbyPort.name}`;
          switchBtn.className = 'btn btn-gold';
        }
      } else {
        switchBtn.textContent = `⚓ Retour à ${port.name}`;
        switchBtn.className = 'btn btn-sea';
      }
    } else {
      switchBtn.textContent = '⛵ Prendre la Mer';
      switchBtn.className = 'btn btn-primary';
    }
  }

  _setBar(key, pct, text, danger) {
    const val = document.getElementById(`bar-val-${key}`);
    const fill = document.getElementById(`bar-fill-${key}`);
    if (val) val.textContent = text;
    if (fill) {
      fill.style.width = `${Math.max(0, Math.min(100, pct))}%`;
      fill.classList.toggle('bar-danger', Boolean(danger));
    }
  }

  renderModal(state, seaScene = null) {
    if (!this.activeModal) return;
    if (this.activeModal === 'bourse') this._renderBourse(state, seaScene);
    else if (this.activeModal === 'taverne') this._renderTaverne(state, seaScene);
    else if (this.activeModal === 'chantier') this._renderChantier(state, seaScene);
    else if (this.activeModal === 'entrepot') this._renderEntrepot(state, seaScene);
    else if (this.activeModal === 'routes') this._renderRoutes(state, seaScene);
    else if (this.activeModal === 'ledger') this._renderLedger(state, seaScene);
    else if (this.activeModal === 'missions') this._renderMissions(state, seaScene);
    else if (this.activeModal === 'event') this._renderEvent(state, seaScene);
    else if (this.activeModal === 'boarding_choice') this._renderBoardingChoice(state, seaScene);
    else if (this.activeModal === 'pause') this._renderPause(state, seaScene);
    else if (this.activeModal === 'multiplayer') this._renderMultiplayer(state, seaScene);
  }

  _renderBoardingChoice(state, seaScene) {
    const info = this.activeEvent || {};
    const goodObj = GOODS_BY_ID[info.lootGood || 'epices'] || GOODS[0];
    this.modalBox.innerHTML = `
      ${this._renderHeader(`🏴 Abordage victorieux — ${info.enemyName || 'Navire'}`, info.surrendered ? 'L’ennemi a amené son pavillon (moral < 25 %).' : `Victoire au corps-à-corps (-${info.pLoss || 0} marins). Décidez de son sort !`, false)}
      <div class="modal-body">
        <div class="card-grid">
          <div class="parchment-box">
            <h4>💰 Piller la cargaison</h4>
            <p>Videz les cales ennemies (+${info.lootGold || 200} Écus et jusqu’à 3 t de ${goodObj.icon} ${goodObj.name}) et repartez.</p>
            <button class="btn btn-gold btn-sm" data-boarding-choice="loot">Piller (+${info.lootGold || 200} Éc.)</button>
          </div>
          <div class="parchment-box">
            <h4>🪙 Rançonner le capitaine</h4>
            <p>Libérez le vaisseau contre une rançon immédiate (+${info.ransomGold || 180} Écus, +15 réputation).</p>
            <button class="btn btn-sm" data-boarding-choice="ransom">Rançonner (+${info.ransomGold || 180} Éc.)</button>
          </div>
          <div class="parchment-box">
            <h4>🏴 Capturer le navire</h4>
            <p>Détachez un équipage de prise (6 marins min.) pour revendre ce navire au port (+${info.captureValue || 320} Écus, +25 réputation).</p>
            <button class="btn btn-primary btn-sm" data-boarding-choice="capture" ${!info.canCaptureShip ? 'disabled' : ''}>
              ${info.canCaptureShip ? `Capturer (+${info.captureValue || 320} Éc.)` : 'Équipage insuffisant (< 6)'}
            </button>
          </div>
        </div>
      </div>
    `;
    this.modalBox.querySelectorAll('[data-boarding-choice]').forEach((b) => {
      b.onclick = () => {
        const mode = b.dataset.boardingChoice;
        if (mode === 'loot') {
          state.gold += info.lootGold || 200;
          state.reputation += 12;
          const take = Math.min(3, getFreeCargoSpace(state));
          if (take > 0) state.ship.cargo[goodObj.id] = (state.ship.cargo[goodObj.id] || 0) + take;
          addLog(state, `💰 ${info.enemyName} pillé (+${info.lootGold || 200} Écus${take > 0 ? `, +${take} t ${goodObj.name}` : ''}).`);
          this.showToast(`💰 Cargaison pillée : +${info.lootGold || 200} Écus${take > 0 ? ` + ${take} t ${goodObj.name}` : ''} !`, 'good');
        } else if (mode === 'ransom') {
          state.gold += info.ransomGold || 180;
          state.reputation += 15;
          addLog(state, `🪙 ${info.enemyName} rançonné (+${info.ransomGold || 180} Écus, +15 rép.).`);
          this.showToast(`🪙 Rançon encaissée : +${info.ransomGold || 180} Écus, +15 rép. !`, 'good');
        } else if (mode === 'capture') {
          state.gold += info.captureValue || 320;
          state.reputation += 25;
          addLog(state, `🏴 ${info.enemyName} capturé et revendu en prise (+${info.captureValue || 320} Écus, +25 rép.) !`);
          this.showToast(`🏴 Navire capturé ! Prise revendue : +${info.captureValue || 320} Écus, +25 rép. !`, 'good');
        }
        this.cb.audio.playCoins();
        this.checkAndNotifyMissions(state);
        this.cb.onSave?.();
        this.closeModal();
      };
    });
  }

  _renderHeader(title, subtitle, closable = true) {
    return `
      <div class="modal-header">
        <div>
          <h2 class="modal-title">${title}</h2>
          <div class="modal-subtitle">${subtitle}</div>
        </div>
        ${closable ? '<button class="modal-close" data-action="close" title="Fermer">✕</button>' : ''}
      </div>
    `;
  }

  // --------------------------------------------------------------------------
  // LIGNES COMMERCIALES AUTOMATIQUES ENTRE VILLES (L / Bouton Lignes)
  // --------------------------------------------------------------------------
  _renderRoutes(state, seaScene) {
    this._initRouteDraft(state);
    const unlockedPorts = PORTS.filter((p) => isRegionUnlocked(state, p.regionId));
    const d = this.routeDraft;
    const est = estimateTradeRouteProfit(state, d.portAId, d.portBId, d.goodAB, d.goodBA, d.shipTypeId);
    const chosenShip = CONVOY_SHIPS_BY_ID[d.shipTypeId] || CONVOY_SHIP_TYPES[0];
    const routes = state.tradeRoutes || [];

    const portOptions = (selectedId) =>
      unlockedPorts
        .map((p) => {
          const om = getPortOwnerMeta(getPortOwner(state, p.id));
          return `<option value="${p.id}" ${p.id === selectedId ? 'selected' : ''}>${om.flag} ${p.name}</option>`;
        })
        .join('');

    const goodOptions = (selectedId) =>
      GOODS.map((g) => `<option value="${g.id}" ${g.id === selectedId ? 'selected' : ''}>${g.icon} ${g.name}</option>`).join('');

    const shipOptions = CONVOY_SHIP_TYPES.map(
      (s) => `<option value="${s.id}" ${s.id === d.shipTypeId ? 'selected' : ''}>${s.name} — ${s.cost} Éc. (${s.capacity} t, ${s.speedKnots} nds)</option>`
    ).join('');

    const activeRoutesHtml = routes
      .map((r) => {
        const pA = PORTS_BY_ID[r.portAId];
        const pB = PORTS_BY_ID[r.portBId];
        const ship = CONVOY_SHIPS_BY_ID[r.shipTypeId];
        const gAB = GOODS_BY_ID[r.goodAB];
        const gBA = GOODS_BY_ID[r.goodBA];
        const pct = Math.round(r.progress * 100);
        const heading = r.dir > 0 ? `→ ${pB?.name.split(' (')[0]}` : `→ ${pA?.name.split(' (')[0]}`;
        return `
          <div class="parchment-box" style="${r.active ? 'border-color:#2e6b43;' : 'opacity:0.75;'}">
            <div style="display:flex;justify-content:space-between;align-items:center;gap:6px;">
              <h4>🚢 ${r.shipName}</h4>
              <span class="badge-trend ${r.active ? 'badge-low' : 'badge-high'}">${r.active ? `En mer ${heading}` : 'En pause'}</span>
            </div>
            <p><strong>Route :</strong> ${pA?.name.split(' (')[0]} (${gAB?.icon}) ↔ ${pB?.name.split(' (')[0]} (${gBA?.icon})</p>
            <div style="background:rgba(43,29,18,0.14);height:7px;border-radius:4px;overflow:hidden;">
              <div style="height:100%;width:${pct}%;background:#2e6b43;"></div>
            </div>
            <p style="font-size:12px;">
              <strong>Trajets :</strong> ${r.trips || 0} &nbsp;|&nbsp;
              <strong>Profits cumulés :</strong> <span style="color:#1f6b3b;font-weight:700;">+${Math.round(r.totalProfit || 0)} Écus</span>
              ${ship?.escortPower >= 5 ? ' &nbsp;|&nbsp; 🛡️ Escorté' : ''}
            </p>
            <div class="trade-actions">
              <button class="btn btn-parchment btn-sm" data-toggle-route="${r.id}">${r.active ? '⏸️ Pause' : '▶️ Reprendre'}</button>
              <button class="btn btn-sm" data-delete-route="${r.id}">🗑️ Vendre (+${Math.round((ship?.cost || 300) * 0.5)} Éc.)</button>
            </div>
          </div>
        `;
      })
      .join('');

    this.modalBox.innerHTML = `
      ${this._renderHeader(
        `Lignes Commerciales Automatiques (${routes.length})`,
        'Armez des navires marchands au port pour relier deux villes et encaisser des profits automatiquement !'
      )}
      <div class="modal-body">
        <div class="modal-summary-strip">
          <span><strong>Trésor :</strong> ${Math.floor(state.gold)} Écus</span>
          <span><strong>Lignes actives :</strong> ${routes.filter((r) => r.active).length}</span>
          <span><strong>Ports débloqués :</strong> ${unlockedPorts.length} / ${PORTS.length}</span>
        </div>

        <div class="parchment-box" style="border-color:#9e6d24;background:rgba(255,248,230,0.85);">
          <h4>➕ Créer une nouvelle Ligne Commerciale</h4>
          <div class="route-form-grid">
            <label class="route-field">Ville de départ (A)
              <select id="sel-route-a" class="parchment-select">${portOptions(d.portAId)}</select>
            </label>
            <label class="route-field">Ville d’arrivée (B)
              <select id="sel-route-b" class="parchment-select">${portOptions(d.portBId)}</select>
            </label>
            <label class="route-field">Marchandise Aller (A → B)
              <select id="sel-route-gab" class="parchment-select">${goodOptions(d.goodAB)}</select>
            </label>
            <label class="route-field">Marchandise Retour (B → A)
              <select id="sel-route-gba" class="parchment-select">${goodOptions(d.goodBA)}</select>
            </label>
          </div>
          <label class="route-field" style="margin-top:4px;">Navire affecté à la ligne
            <select id="sel-route-ship" class="parchment-select">${shipOptions}</select>
          </label>
          <p style="font-size:12.5px;color:#3d2917;">
            <strong>Estimation :</strong> ${est.distNM} NM • Profit estimé
            <strong style="color:#1f6b3b;">+${est.legAB} Éc.</strong> (aller) /
            <strong style="color:#1f6b3b;">+${est.legBA} Éc.</strong> (retour) — total <strong>+${est.roundTrip} Écus</strong> par aller-retour (~${est.daysRound} j).
          </p>
          <div>
            <button class="btn btn-primary" data-create-route="1" ${state.gold < chosenShip.cost || d.portAId === d.portBId ? 'disabled' : ''}>
              🚢 Créer cette Ligne (${chosenShip.cost} Écus)
            </button>
          </div>
        </div>

        <h3 style="margin:2px 0 0;font-size:15px;color:#3a2618;">Vos Convois en Service</h3>
        <div class="card-grid">
          ${activeRoutesHtml || '<p style="font-size:13px;color:#5f4733;">Aucune ligne commerciale active pour le moment. Créez votre première liaison ci-dessus !</p>'}
        </div>
      </div>
    `;
    this._bindModalEvents(state, seaScene);
  }

  // --------------------------------------------------------------------------
  // EXPÉDITIONS D'EXPLORATION (DÉBLOCAGE CARTE) & MISSIONS (J)
  // --------------------------------------------------------------------------
  _renderMissions(state, seaScene) {
    const tabs = [
      { id: 'Expéditions', label: '🧭 Expéditions (Carte)' },
      { id: 'Corsaires', label: '☠️ Corsaires' },
      { id: 'Commerce', label: '🧭 Commerce' },
      { id: 'Compagnie', label: '👑 Compagnie' },
      { id: 'Toutes', label: 'Toutes' },
    ];
    const unlockedCount = Object.keys(state.unlockedRegions || { europe: true }).length;
    const completed = state.completedMissions || {};
    const doneTotal = Math.max(0, unlockedCount - 1) + Object.keys(completed).length;
    const totalCount = EXPLORATION_EXPEDITIONS.length + MISSIONS_CATALOG.length;

    const expCardsHtml = EXPLORATION_EXPEDITIONS.map((exp) => {
      const isUnlocked = Boolean(state.unlockedRegions?.[exp.unlockRegion]);
      const isActive = Boolean(state.activeExpeditions?.[exp.id]);
      const canStart = canStartExpedition(state, exp);
      const regionInfo = WORLD_REGIONS[exp.unlockRegion];
      const reqName = WORLD_REGIONS[exp.requires]?.name || exp.requires;
      const portCount = PORTS.filter((p) => p.regionId === exp.unlockRegion).length;

      let statusBadge = '<span class="badge-trend" style="background:rgba(100,116,139,0.2);color:#475569;">🔒 Verrouillée</span>';
      let cardStyle = 'opacity:0.82;';
      let actionHtml = `<span style="font-size:11.5px;color:#64748b;">Requiert : ${reqName}</span>`;

      if (isUnlocked) {
        statusBadge = '<span class="badge-trend badge-low">Cartographiée ✓</span>';
        cardStyle = 'border-color:#2e6b43;background:rgba(220,247,225,0.68);';
        actionHtml = `<span style="font-size:12px;color:#1f6b3b;font-weight:700;">✓ ${portCount} villes libres révélées</span>`;
      } else if (isActive) {
        statusBadge = '<span class="badge-trend" style="background:rgba(217,119,6,0.22);color:#92400e;">🧭 En cours</span>';
        cardStyle = 'border-color:#c98a1d;background:rgba(254,243,199,0.75);';
        actionHtml = `<button class="btn btn-gold btn-sm" data-focus-exp="${exp.id}">🧭 Suivre la balise</button>`;
      } else if (canStart) {
        statusBadge = '<span class="badge-trend badge-high">Disponible</span>';
        cardStyle = 'border-color:#9c6b22;';
        actionHtml = `<button class="btn btn-primary btn-sm" data-start-exp="${exp.id}">🧭 Lancer l’Expédition</button>`;
      }

      return `
        <div class="parchment-box" style="${cardStyle}">
          <div style="display:flex;justify-content:space-between;align-items:center;gap:6px;">
            <h4>${exp.icon} ${exp.title}</h4>
            ${statusBadge}
          </div>
          <p>${exp.description}</p>
          <p style="font-size:12px;color:#3d2917;"><strong>Région débloquée :</strong> ${regionInfo?.name || exp.unlockRegion} (${portCount} villes libres à revendiquer)</p>
          <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;margin-top:auto;padding-top:4px;flex-wrap:wrap;">
            <span style="font-size:12px;font-weight:700;color:#7a4e12;">🪙 +${exp.rewardGold} Éc. &nbsp; ⭐ +${exp.rewardRep}</span>
            ${actionHtml}
          </div>
        </div>
      `;
    }).join('');

    const filteredMissions = MISSIONS_CATALOG.filter((m) => this.missionFilter === 'Toutes' || m.category === this.missionFilter);
    const missionCardsHtml = filteredMissions
      .map((m) => {
        const isDone = Boolean(completed[m.id]);
        const target = m.targetPortId ? PORTS_BY_ID[m.targetPortId] : null;
        const targetUnlocked = target ? isRegionUnlocked(state, target.regionId) : false;

        let trackHtml = '';
        if (!isDone && target) {
          if (targetUnlocked) {
            trackHtml = `<button class="btn btn-gold btn-sm" data-track-mission="${m.id}">🧭 Cap : ${target.name.split(' (')[0]}</button>`;
          } else {
            const rName = WORLD_REGIONS[target.regionId]?.name || 'cette région';
            trackHtml = `<span style="font-size:11px;color:#64748b;">🔒 Explorez d’abord : ${rName.split(' ')[0]}</span>`;
          }
        }

        return `
          <div class="parchment-box" style="${isDone ? 'border-color:#2e6b43;background:rgba(220,247,225,0.68);' : ''}">
            <div style="display:flex;justify-content:space-between;align-items:center;gap:6px;">
              <h4>${m.icon} ${m.title}</h4>
              <span class="badge-trend ${isDone ? 'badge-low' : 'badge-high'}">${isDone ? 'Accomplie ✓' : m.category}</span>
            </div>
            <p>${m.description}</p>
            <p style="font-size:12px;color:#3d2917;"><strong>Progrès :</strong> ${m.progressText(state)}</p>
            <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;margin-top:auto;padding-top:4px;flex-wrap:wrap;">
              <span style="font-size:12px;font-weight:700;color:#7a4e12;">🪙 +${m.rewardGold} Éc. &nbsp; ⭐ +${m.rewardRep}</span>
              ${trackHtml}
            </div>
          </div>
        `;
      })
      .join('');

    const contentHtml =
      this.missionFilter === 'Expéditions'
        ? `<div style="font-size:13px;padding:8px 12px;background:rgba(139,38,29,0.09);border-left:3px solid #8b261d;border-radius:0 5px 5px 0;">
             <strong>Terra Incognita :</strong> Les villes découvertes par vos expéditions sont <strong>libres (🏳️)</strong> : accostez-y pour les <strong>revendiquer pour votre Royaume</strong> (impôts mensuels & -10% sur les prix) !
           </div>
           <div class="card-grid">${expCardsHtml}</div>`
        : this.missionFilter === 'Toutes'
        ? `<h3 style="margin:0;font-size:15px;color:#3a2618;">🧭 Expéditions d’Exploration (Déblocage de la Carte)</h3>
           <div class="card-grid">${expCardsHtml}</div>
           <h3 style="margin:6px 0 0;font-size:15px;color:#3a2618;">⚔️ Missions de la Compagnie</h3>
           <div class="card-grid">${missionCardsHtml}</div>`
        : `<div class="card-grid">${missionCardsHtml}</div>`;

    this.modalBox.innerHTML = `
      ${this._renderHeader(
        `Expéditions & Missions (${doneTotal} / ${totalCount})`,
        `Capitaine ${state.captainName} — Cartographiez le globe, revendiquez les comptoirs et coulez les pirates`
      )}
      <div class="modal-tabs">
        ${tabs
          .map((t) => `<button class="modal-tab ${this.missionFilter === t.id ? 'active' : ''}" data-mfilter="${t.id}">${t.label}</button>`)
          .join('')}
      </div>
      <div class="modal-body">
        <div class="modal-summary-strip">
          <span><strong>Carte :</strong> ${unlockedCount} / 7 régions</span>
          <span><strong>Colonies :</strong> ${countOwnedColonies(state)}</span>
          <span><strong>Pirates coulés :</strong> ${state.stats.piratesDefeated || 0}</span>
          <span><strong>Lignes :</strong> ${(state.tradeRoutes || []).length}</span>
        </div>
        ${contentHtml}
      </div>
    `;
    this._bindModalEvents(state, seaScene);
  }

  _renderBourse(state, seaScene) {
    ensureAllMarkets(state);
    const port = PORTS_BY_ID[state.currentPortId];
    const nation = NATIONS_BY_ID[state.nationId] || NATIONS_BY_ID.france;
    const owner = getPortOwner(state, port.id);
    const ownerMeta = getPortOwnerMeta(owner);
    const cargoUsed = getCargoWeight(state.ship.cargo);
    const readyContracts = state.contracts.filter(
      (c) => c.accepted && !c.completed && state.currentPortId === c.targetPortId && (state.ship.cargo[c.goodId] || 0) >= c.qty
    ).length;

    const tabs = [
      { id: 'market', label: 'Marché (9 Denrées)' },
      { id: 'contracts', label: `Contrats (${state.contracts.length})${readyContracts > 0 ? ` • ${readyContracts} prêt !` : ''}` },
      { id: 'open_routes', label: `🚢 Lignes (${(state.tradeRoutes || []).length})` },
    ];
    if (this.activeTab === 'bank') this.activeTab = 'market';

    const claimBannerHtml =
      owner === 'unclaimed'
        ? `<div class="claim-banner">
             <div>
               <strong>🏳️ Ville Libre — Non revendiquée !</strong><br />
               <span style="font-size:12px;color:#5f4733;">Prenez possession de ${port.name} pour ${nation.flag} ${nation.name} : +35 Écus/mois d’impôts et -10% sur les achats !</span>
             </div>
             <div class="trade-actions">
               <button class="btn btn-gold btn-sm" data-claim-port="charter" ${state.gold < 220 ? 'disabled' : ''}>📜 Comptoir Royal (220 Éc.)</button>
               <button class="btn btn-primary btn-sm" data-claim-port="force" ${state.ship.cannons < 3 || state.ship.crew < 12 ? 'disabled' : ''}>⚔️ Prendre par la Force (3 can.)</button>
             </div>
           </div>`
        : '';

    const season = getSeasonInfo(state.monthIndex);
    const insQuote = getInsuranceQuote(state, port.id);
    const activeIns = state.cargoInsurance;
    const insuranceHtml =
      this.activeTab === 'market'
        ? activeIns && activeIns.insuredValue >= insQuote.insuredValue && insQuote.insuredValue > 0
          ? `<div class="insurance-strip active">
               <div><strong>🛡️ Cargaison assurée</strong> — Indemnisation 70 % : <strong>${activeIns.payout} Écus</strong> en cas de naufrage.</div>
               <span style="font-size:11px;font-weight:700;">Active ✓</span>
             </div>`
          : `<div class="insurance-strip">
               <div>
                 <strong>🛡️ Assurance maritime (${Math.round(insQuote.rate * 100)} %)</strong> —
                 ${
                   insQuote.insuredValue > 0
                     ? `Prime : <strong>${insQuote.premium} Écus</strong> • Couvre 70 % de votre cale (<strong>${insQuote.payout} Écus</strong>).`
                     : 'Chargez une marchandise pour pouvoir assurer votre cargaison.'
                 }
               </div>
               <button class="btn btn-gold btn-sm" data-buy-insurance="1" ${insQuote.insuredValue <= 0 || state.gold < insQuote.premium ? 'disabled' : ''}>
                 Souscrire (${insQuote.premium} Éc.)
               </button>
             </div>`
        : '';

    const topDealsHtml =
      this.activeTab === 'market'
        ? (() => {
            const deals = getTopTradeDeals(state, port.id, 2);
            if (deals.length === 0) return '';
            return `
              <div class="insurance-strip" style="margin-top:-2px;border-color:rgba(22,101,52,0.38);background:linear-gradient(180deg,rgba(240,253,244,0.92),rgba(220,252,231,0.85));color:#14532d;">
                <div style="display:flex;gap:12px;flex-wrap:wrap;align-items:center;">
                  <strong>🔥 Meilleures affaires :</strong>
                  ${deals
                    .map(
                      (d) =>
                        `<span>${d.icon} <strong>${d.goodName}</strong> → ${d.portName.split(' (')[0]} <strong style="color:#166534;">(+${d.margin} Éc./t)</strong> <button class="btn btn-xs btn-parchment" data-set-target="${d.portId}" title="Tracer le cap vers ${d.portName}">📍</button></span>`
                    )
                    .join(' ')}
                </div>
              </div>
            `;
          })()
        : '';

    let bodyHtml = `
      ${claimBannerHtml}
      <div class="modal-summary-strip" style="justify-content:space-between;align-items:center;">
        <div style="display:flex;gap:14px;flex-wrap:wrap;">
          <span><strong>Trésor :</strong> ${Math.floor(state.gold)} Écus</span>
          <span><strong>Cale :</strong> ${cargoUsed} / ${state.ship.cargoCapacity} t</span>
          <span><strong>Pavillon :</strong> ${ownerMeta.flag} ${ownerMeta.name}${owner === state.nationId ? ' (-10% achats)' : ''}</span>
          <span><strong>Douane :</strong> ${Math.round(getPortTaxRate(state, port.id) * 100)} %${(state.bounty || 0) > 0 ? ' (×2 recherché)' : ''}</span>
          <span title="${season.desc}"><strong>${season.icon} ${season.label}</strong> (${season.desc})</span>
        </div>
        ${
          cargoUsed > 0 && this.activeTab === 'market'
            ? `<button class="btn btn-gold btn-sm" data-sell-all="1">💰 Tout vendre (cale : ${cargoUsed} t)</button>`
            : ''
        }
      </div>
      ${insuranceHtml}
      ${topDealsHtml}
    `;

    if (this.activeTab === 'market') {
      const rows = GOODS.map((g) => {
        const buyP = getPortPrice(state, port.id, g.id, 'buy');
        const sellP = getPortPrice(state, port.id, g.id, 'sell');
        const stock = Math.floor(state.markets[port.id][g.id].stock);
        const held = state.ship.cargo[g.id] || 0;
        const avgCost = held > 0 ? state.cargoAvgCost?.[g.id] || 0 : 0;
        const profitPerUnit = avgCost > 0 ? sellP - avgCost : 0;
        const heldHint =
          held > 0 && avgCost > 0
            ? `<div style="font-size:10px;font-weight:700;color:${profitPerUnit >= 0 ? '#166534' : '#991b1b'};">${profitPerUnit >= 0 ? '+' : ''}${profitPerUnit} Éc./t</div>`
            : '';
        const assess = getPriceAssessment(port.id, g.id, buyP);
        const sFactor = getSeasonalPriceFactor(state.monthIndex, g.id);
        const sPct = Math.round((sFactor - 1) * 100);
        const seasonBadge =
          sPct > 0
            ? `<span class="badge-season-up" title="Effet de saison (${season.label})">+${sPct}%</span>`
            : sPct < 0
            ? `<span class="badge-season-down" title="Effet de saison (${season.label})">${sPct}%</span>`
            : '';
        const trendBadge =
          assess === 'low'
            ? '<span class="badge-trend badge-low">Abondant</span>'
            : assess === 'high'
            ? '<span class="badge-trend badge-high">Recherché</span>'
            : '';
        const bestSell = getBestSellPortForGood(state, port.id, g.id);
        const bestSellCell =
          bestSell && bestSell.margin >= 6
            ? `<button class="btn btn-xs btn-parchment" data-set-target="${bestSell.portId}" title="Revendre à ${bestSell.portName} (${bestSell.distNM} NM) pour ~${bestSell.sellPrice} Éc./t">→ ${bestSell.portName.split(' (')[0]} <strong style="color:#166534;">+${bestSell.margin}</strong></button>`
            : '<span style="font-size:11px;color:#78654e;">—</span>';

        return `
          <tr>
            <td><strong>${g.icon} ${g.name}</strong>${trendBadge}${seasonBadge}</td>
            <td><span class="price-tag price-${assess}">${buyP} Éc.</span> / <strong style="color:#166534;">${sellP} Éc.</strong></td>
            <td>${stock} t</td>
            <td><strong>${held} t</strong>${heldHint}</td>
            <td>${bestSellCell}</td>
            <td>
              <div class="trade-actions">
                <button class="btn btn-parchment btn-sm" data-buy="${g.id}" data-qty="1" ${stock < 1 || state.gold < buyP ? 'disabled' : ''}>+1</button>
                <button class="btn btn-parchment btn-sm" data-buy="${g.id}" data-qty="5" ${stock < 1 || state.gold < buyP ? 'disabled' : ''}>+5</button>
                <button class="btn btn-parchment btn-sm" data-buy="${g.id}" data-qty="999" ${stock < 1 || state.gold < buyP ? 'disabled' : ''}>Max</button>
              </div>
            </td>
            <td>
              <div class="trade-actions">
                <button class="btn btn-gold btn-sm" data-sell="${g.id}" data-qty="1" ${held < 1 ? 'disabled' : ''}>Vendre 1</button>
                <button class="btn btn-gold btn-sm" data-sell="${g.id}" data-qty="5" ${held < 1 ? 'disabled' : ''}>-5</button>
                <button class="btn btn-primary btn-sm" data-sell="${g.id}" data-qty="999" ${held < 1 ? 'disabled' : ''}>Tout</button>
              </div>
            </td>
          </tr>
        `;
      }).join('');

      bodyHtml += `
        <table class="trade-table">
          <thead><tr><th>Marchandise</th><th>Achat / Vente</th><th>Stock</th><th>En cale</th><th>Meilleure vente</th><th>Acheter</th><th>Vendre 💰</th></tr></thead>
          <tbody>${rows}</tbody>
        </table>
      `;
    } else if (this.activeTab === 'contracts') {
      const cards = state.contracts.map((c) => {
        const target = PORTS_BY_ID[c.targetPortId];
        const good = GOODS_BY_ID[c.goodId];
        if (!target || !good) return '';
        const daysLeft = Math.max(0, c.deadlineDay - state.dayCount);
        const distNM = Math.round(haversineNM(port.lon, port.lat, target.lon, target.lat));
        const held = state.ship.cargo[c.goodId] || 0;
        const canDeliver = c.accepted && state.currentPortId === c.targetPortId && held >= c.qty;
        const bonusTxt = c.earlyBonus ? ' <em style="color:#b45309;">(+25% rapide)</em>' : '';

        return `
          <div class="parchment-box" style="${canDeliver ? 'border-color:#15803d;background:rgba(240,253,244,0.92);' : ''}">
            <div style="display:flex;justify-content:space-between;align-items:center;gap:6px;margin-bottom:4px;">
              <h4 style="margin:0;">${good.icon} ${c.qty} t de ${good.name}</h4>
              <span style="font-size:10.5px;font-weight:700;padding:2px 7px;border-radius:999px;background:rgba(154,117,51,0.18);color:#5c3d1e;">${c.badge || '⚖️ Marchand'}</span>
            </div>
            <p><strong>Destination :</strong> ${target.name} (${distNM} NM)</p>
            <p><strong>Prime :</strong> <strong style="color:#166534;">${c.reward} Écus</strong> (+${c.repReward || 18} rép.)${bonusTxt}</p>
            <p><strong>En cale :</strong> <strong style="color:${held >= c.qty ? '#166534' : '#7c5b2b'};">${held} / ${c.qty} t</strong> &nbsp;|&nbsp; <strong>Délai :</strong> ${daysLeft} j</p>
            <div class="trade-actions" style="margin-top:6px;">
              ${
                !c.accepted
                  ? `<button class="btn btn-gold btn-sm" data-accept-contract="${c.id}">📍 Signer &amp; Tracer</button>`
                  : canDeliver
                  ? `<button class="btn btn-primary btn-sm" data-deliver-contract="${c.id}">🚚 Livrer (+${c.reward} Éc.)</button>`
                  : `<button class="btn btn-parchment btn-sm" data-set-target="${target.id}">📍 Tracer → ${target.name.split(' (')[0]}</button>`
              }
            </div>
          </div>
        `;
      }).join('');
      bodyHtml += `
        <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:10px;gap:8px;flex-wrap:wrap;">
          <span style="font-size:12.5px;color:#4e3a28;"><strong>${state.contracts.length} contrats</strong> disponibles vers les <strong>${PORTS.filter((p) => isRegionUnlocked(state, p.regionId)).length} ports</strong> cartographiés.</span>
          <button class="btn btn-parchment btn-sm" data-refresh-contracts="1" ${state.gold < 25 ? 'disabled' : ''}>🔄 Nouveaux contrats (25 Éc.)</button>
        </div>
        <div class="card-grid">${cards || '<p>Aucun contrat disponible.</p>'}</div>
      `;
    }

    this.modalBox.innerHTML = `
      ${this._renderHeader(`La Bourse — ${port.name}`, port.description)}
      <div class="modal-tabs">${tabs.map((t) => `<button class="modal-tab ${this.activeTab === t.id ? 'active' : ''}" data-tab="${t.id}">${t.label}</button>`).join('')}</div>
      <div class="modal-body">${bodyHtml}</div>
    `;
    this._bindModalEvents(state, seaScene);
  }

  _renderTaverne(state, seaScene) {
    const port = PORTS_BY_ID[state.currentPortId];
    const missingCrew = state.ship.maxCrew - state.ship.crew;
    const missingFood = Math.max(0, Math.floor(state.ship.maxProvisions - state.ship.provisions));

    this.modalBox.innerHTML = `
      ${this._renderHeader(`Taverne « L’Ancre d’Or » — ${port.name}`, 'Recrutez vos marins, chargez vos vivres océaniques et écoutez les pilotes.')}
      <div class="modal-body">
        <div class="modal-summary-strip">
          <span><strong>Trésor :</strong> ${Math.floor(state.gold)} Écus</span>
          <span><strong>Équipage :</strong> ${state.ship.crew} / ${state.ship.maxCrew}</span>
          <span><strong>Vivres :</strong> ${Math.ceil(state.ship.provisions)} / ${state.ship.maxProvisions} jours</span>
          <span><strong>Moral :</strong> ${Math.round(state.ship.morale)}%</span>
        </div>

        <div class="card-grid">
          <div class="parchment-box">
            <h4>⚓ Marins (18 Éc./marin)</h4>
            <p>Essentiel pour la vitesse, les abordages et capturer des villes libres.</p>
            <div class="trade-actions">
              <button class="btn btn-gold btn-sm" data-hire="1" ${missingCrew < 1 || state.gold < 18 ? 'disabled' : ''}>+1 Marin</button>
              <button class="btn btn-gold btn-sm" data-hire="5" ${missingCrew < 1 || state.gold < 18 ? 'disabled' : ''}>+5 Marins</button>
            </div>
          </div>

          <div class="parchment-box">
            <h4>🥖 Vivres & Eau (3 Éc./jour)</h4>
            <p>Faites le plein avant chaque grande Expédition d’Exploration !</p>
            <div class="trade-actions">
              <button class="btn btn-gold btn-sm" data-food="20" ${missingFood < 1 || state.gold < 3 ? 'disabled' : ''}>+20 j (60 Éc.)</button>
              <button class="btn btn-primary btn-sm" data-food="max" ${missingFood < 1 || state.gold < 3 ? 'disabled' : ''}>Faire le plein</button>
            </div>
          </div>

          <div class="parchment-box">
            <h4>🍺 Offrir une Tournée (30 Écus)</h4>
            <p>Restaure +25% de moral à l’équipage.</p>
            <button class="btn btn-sm" data-rum="1" ${state.gold < 30 || state.ship.morale >= 100 ? 'disabled' : ''}>Payer la tournée</button>
          </div>
        </div>

        <div class="rumor-quote">
          <strong>Conseil de pilote :</strong> ${this.currentRumor}
          <div style="margin-top:8px;"><button class="btn btn-parchment btn-sm" data-rumor="1">Écouter une autre rumeur</button></div>
        </div>
      </div>
    `;
    this._bindModalEvents(state, seaScene);
  }

  // --------------------------------------------------------------------------
  // CHANTIER NAVAL — AMÉLIORATIONS + NAVIRES MARCHANDS + NAVIRES DE GUERRE
  // --------------------------------------------------------------------------
  _renderChantier(state, seaScene) {
    const port = PORTS_BY_ID[state.currentPortId];
    const shipClass = getShipClass(state);
    const tier = shipClass.tier || 1;
    const tierMult = getShipTierMultiplier(tier);
    const effKnots = getEffectiveMaxKnots(state).toFixed(1);
    const missingHull = Math.max(0, Math.ceil(state.ship.maxHull - state.ship.hull));
    const repairCost = missingHull * 2;
    const holdLvl = state.ship.cargoUpgradeLevel || 0;
    const sailLvl = state.ship.sailUpgradeLevel || 0;
    const hullLvl = state.ship.hullUpgradeLevel || 0;
    const holdCost = Math.round((170 + holdLvl * 140) * tierMult);
    const sailCost = Math.round((190 + sailLvl * 160) * tierMult);
    const hullCost = Math.round((180 + hullLvl * 150) * tierMult);
    const cannonCost = Math.round(120 * tierMult);
    const tradeInValue = getShipTradeInValue(shipClass);
    const merchantCount = SHIP_CLASSES.filter((x) => !x.removed && x.role === 'merchant').length;
    const warshipCount = SHIP_CLASSES.filter((x) => !x.removed && x.role === 'warship').length;

    const portOwner = getPortOwner(state, port.id);
    const tabs = [
      { id: 'upgrades', label: '🔧 Améliorer mon Navire' },
      { id: 'merchant', label: `📦 Navires Marchands (${merchantCount})` },
      { id: 'warship', label: `⚔️ Navires de Guerre (${warshipCount})` },
      { id: 'defenses', label: '🛡️ Défenses du Port' },
    ];

    let body = `
      <div class="modal-summary-strip">
        <span><strong>Trésor :</strong> ${Math.floor(state.gold).toLocaleString('fr-FR')} Écus</span>
        <span><strong>Rép. :</strong> ${Math.floor(state.reputation || 0)} pts</span>
        <span><strong>Rang :</strong> Niv. ${tier} (×${tierMult.toFixed(2)})</span>
        <span><strong>Coque :</strong> ${Math.round(state.ship.hull)} / ${state.ship.maxHull}</span>
        <span><strong>Vitesse :</strong> ${effKnots} nds</span>
        <span><strong>Cale :</strong> ${state.ship.cargoCapacity} t</span>
        <span><strong>Canons :</strong> ${state.ship.cannons} / ${state.ship.maxCannons}</span>
      </div>
    `;

    if (this.shipyardTab === 'defenses') {
      const def = getPortDefenseSummary(state, port.id);
      const isMine = portOwner === state.nationId;
      const fortCards = def.forts
        .map((f) => {
          const pct = Math.round((f.hp / Math.max(1, f.maxHp)) * 100);
          return `
            <div class="parchment-box">
              <h4>🏰 ${f.name}</h4>
              <p><strong>Intégrité :</strong> ${Math.round(f.hp)} / ${f.maxHp} PV (${pct}%) • <strong>Canons :</strong> ${f.cannons}</p>
              <div class="bar-track" style="height:8px;margin-top:4px;"><div class="bar-fill bar-hull" style="width:${pct}%"></div></div>
            </div>
          `;
        })
        .join('');
      body += `
        <div class="parchment-box" style="margin-bottom:10px;">
          <h4>🛡️ Fortifications de ${port.name} — Niveau ${def.level}/4 (${def.name})</h4>
          <p>
            <strong>PV totaux :</strong> ${Math.round(def.hp)} / ${def.maxHp} • <strong>Batteries :</strong> ${def.forts.length} • <strong>Artillerie :</strong> ${def.totalCannons} canons côtiers.<br />
            ${isMine ? 'Réparez les dégâts de siège ou améliorez vos bastions pour repousser les flottes ennemies.' : 'Ce port n’appartient pas à votre nation : vous ne pouvez pas modifier ses défenses.'}
          </p>
          <div class="trade-actions" style="margin-top:8px;">
            <button class="btn btn-gold btn-sm" data-repair-defenses="${port.id}" ${!isMine || def.missingHp <= 0 || state.gold < def.repairCost ? 'disabled' : ''}>
              ${def.missingHp <= 0 ? 'Fortifications intactes ✓' : `🔧 Réparer (${def.repairCost} Écus)`}
            </button>
            <button class="btn btn-primary btn-sm" data-upgrade-defenses="${port.id}" ${!isMine || !def.canUpgrade || state.gold < def.upgradeCost ? 'disabled' : ''}>
              ${!def.canUpgrade ? 'Niveau max atteint ✓' : `⬆️ Améliorer → ${def.nextTier.name} (${def.upgradeCost} Écus)`}
            </button>
          </div>
        </div>
        <div class="card-grid">${fortCards}</div>
      `;
    } else if (this.shipyardTab === 'upgrades') {
      body += `
        <div style="font-size:12px;color:#5c3d1e;background:rgba(196,158,86,0.16);border-left:3px solid #9a6b2f;padding:6px 10px;margin-bottom:10px;border-radius:4px;">
          <strong>Tarifs de chantier ajustés (Niv. ${tier} • ×${tierMult.toFixed(2)}) :</strong> entretenir et renforcer une frégate ou un 1ᵉʳ Rang du XVIIIᵉ siècle coûte plus cher qu’une caravelle. Reprise actuelle si vous changez de navire : <strong>${tradeInValue.toLocaleString('fr-FR')} Écus</strong> (50 %).
        </div>
        <div class="card-grid">
          <div class="parchment-box">
            <h4>🔨 Radoub / Réparation (2 Éc./PV)</h4>
            <p>Indispensable après une tempête ou un duel au canon.</p>
            <button class="btn btn-gold btn-sm" data-repair="1" ${missingHull <= 0 || state.gold < 2 ? 'disabled' : ''}>
              ${missingHull <= 0 ? 'Coque intacte' : `Réparer (${repairCost} Éc.)`}
            </button>
          </div>
          <div class="parchment-box">
            <h4>📦 Agrandir la Cale (+18 t • Niv. ${holdLvl}/4)</h4>
            <p>Transforme votre navire en véritable transporteur de fret.</p>
            <button class="btn btn-gold btn-sm" data-upgrade-hold="1" ${holdLvl >= 4 || state.gold < holdCost ? 'disabled' : ''}>
              ${holdLvl >= 4 ? 'Max atteint' : `Agrandir (${holdCost.toLocaleString('fr-FR')} Éc.)`}
            </button>
          </div>
          <div class="parchment-box">
            <h4>💣 Canons de Bordée (${cannonCost.toLocaleString('fr-FR')} Éc.)</h4>
            <p>Augmente le nombre et la puissance de vos boulets (Clic gauche / [Espace] en combat).</p>
            <button class="btn btn-gold btn-sm" data-buy-cannon="1" ${state.ship.cannons >= state.ship.maxCannons || state.gold < cannonCost ? 'disabled' : ''}>
              ${state.ship.cannons >= state.ship.maxCannons ? 'Sabords complets' : `+1 Canon (${cannonCost.toLocaleString('fr-FR')} Éc.)`}
            </button>
          </div>
          ${(() => {
            const a = ensureShipAmmo(state);
            const r = getAmmoRefillCost(state);
            return `
              <div class="parchment-box">
                <h4>🧨 Soute à munitions</h4>
                <p>Boulets : <strong>${Math.floor(a.boulet)}/60</strong> • Chaînés : <strong>${Math.floor(a.chaine)}/24</strong> • Mitraille : <strong>${Math.floor(a.mitraille)}/24</strong></p>
                <button class="btn btn-gold btn-sm" data-refill-ammo="1" ${r.cost <= 0 || state.gold < r.cost ? 'disabled' : ''}>
                  ${r.cost <= 0 ? 'Soute pleine ✓' : `Réapprovisionner (${r.cost} Éc.)`}
                </button>
              </div>
            `;
          })()}
          <div class="parchment-box">
            <h4>⛵ Voiles Renforcées (+0.85 nds • Niv. ${sailLvl}/3)</h4>
            <p>Accélère vos traversées et vous permet de distancer les pirates.</p>
            <button class="btn btn-gold btn-sm" data-upgrade-sails="1" ${sailLvl >= 3 || state.gold < sailCost ? 'disabled' : ''}>
              ${sailLvl >= 3 ? 'Voilure max' : `Améliorer (${sailCost.toLocaleString('fr-FR')} Éc.)`}
            </button>
          </div>
          <div class="parchment-box">
            <h4>🛡️ Doublage en Chêne (+25 PV • Niv. ${hullLvl}/3)</h4>
            <p>Renforce la résistance de la coque face aux boulets et aux tempêtes.</p>
            <button class="btn btn-gold btn-sm" data-upgrade-hull="1" ${hullLvl >= 3 || state.gold < hullCost ? 'disabled' : ''}>
              ${hullLvl >= 3 ? 'Blindage max' : `Renforcer (${hullCost.toLocaleString('fr-FR')} Éc.)`}
            </button>
          </div>
        </div>
      `;
    } else {
      const roleFilter = this.shipyardTab;
      const ships = SHIP_CLASSES.map((sc, idx) => ({ sc, idx }))
        .filter((x) => !x.sc.removed && x.sc.role === roleFilter)
        .sort((a, b) => (a.sc.tier || 1) - (b.sc.tier || 1) || a.sc.cost - b.sc.cost);
      const rep = Math.floor(state.reputation || 0);
      const cards = ships
        .map(({ sc, idx }) => {
          const isCurrent = state.shipClassIndex === idx;
          const scTier = sc.tier || 1;
          const reqRep = sc.reqRep || 0;
          const repLocked = !isCurrent && rep < reqRep;
          const netCost = isCurrent ? 0 : Math.max(0, sc.cost - tradeInValue);
          const canAfford = state.gold >= netCost;
          const blueprintSvg = renderShipBlueprintSvg(sc, state.nationId || 'france', { realScale: false, width: 360, height: 156 });
          const eraColor = sc.century === 18 ? 'background:#1e3a8a;color:#f8fafc;' : 'background:#78350f;color:#fef3c7;';
          const tierBadge = scTier === 5
            ? 'background:#d97706;color:#1a1204;'
            : scTier === 4
            ? 'background:#1d4ed8;color:#ffffff;'
            : 'background:#6b4423;color:#fef3c7;';
          const histLine = sc.year
            ? `<div style="font-size:11px;color:#5c3d1e;background:rgba(196,158,86,0.16);border-left:3px solid #9a6b2f;padding:5px 7px;margin:4px 0;border-radius:3px;">
                 <strong>📜 Fiche historique (${sc.year}) :</strong> ${sc.tonnage.toLocaleString('fr-FR')} tx • ${sc.lengthM} m × ${sc.beamM} m • tirant ${sc.draftM} m<br />
                 Équip. réel : ${sc.historicalCrew} • Artillerie : ${sc.historicalGuns} • Croisière : ~${sc.avgKnots} nds<br />
                 <em>${sc.historicalNote || ''}</em>
               </div>`
            : '';
          const priceLine = isCurrent
            ? ''
            : tradeInValue > 0
            ? `<div style="font-size:11px;color:#3d2917;margin-bottom:4px;">Brut : ${sc.cost.toLocaleString('fr-FR')} Éc. • Reprise 50 % : <strong>−${tradeInValue.toLocaleString('fr-FR')} Éc.</strong></div>`
            : `<div style="font-size:11px;color:#3d2917;margin-bottom:4px;">Prix du chantier : <strong>${sc.cost.toLocaleString('fr-FR')} Éc.</strong></div>`;
          return `
            <div class="parchment-box" style="${isCurrent ? 'border-color:#2e6b43;background:rgba(220,247,225,0.72);' : repLocked ? 'opacity:0.92;' : ''}">
              <div style="display:flex;justify-content:space-between;align-items:center;gap:6px;flex-wrap:wrap;margin-bottom:4px;">
                <div style="display:flex;gap:4px;align-items:center;">
                  <span style="font-size:10px;font-weight:700;padding:2px 6px;border-radius:4px;${tierBadge}">Niv. ${scTier}</span>
                  <span style="font-size:10px;font-weight:700;padding:2px 6px;border-radius:4px;${eraColor}">${sc.era || 'XVIᵉ'}</span>
                </div>
                <span class="badge-trend ${isCurrent ? 'badge-low' : repLocked ? 'badge-high' : 'badge-low'}">${isCurrent ? 'Actuel ✓' : repLocked ? `🔒 ${reqRep} rép.` : `✓ ${reqRep} rép.`}</span>
              </div>
              <h4 style="margin:2px 0 6px;min-height:2.5em;line-height:1.25;">${roleFilter === 'warship' ? '⚔️' : '📦'} ${sc.name}</h4>
              <div style="margin-bottom:6px;">${blueprintSvg}</div>
              <p style="margin:4px 0;">${sc.description}</p>
              ${histLine}
              <p style="font-size:12px;color:#3d2917;margin:4px 0;">
                <strong>Pointe :</strong> ${sc.maxKnots} nds • <strong>Coque :</strong> ${sc.maxHull} PV • <strong>Batteries :</strong> ${sc.gunDecks || 0}<br />
                <strong>Cale&nbsp;:</strong> ${sc.maxCargo} t • <strong>Canons&nbsp;:</strong> max ${sc.maxCannons}<br />
                <strong>Équipage&nbsp;:</strong> ${sc.maxCrew} • <strong>Vivres&nbsp;:</strong> ${sc.maxProvisions} j
                ${roleFilter === 'warship' ? '<br /><span style="color:#991b1b;font-weight:700;">⚠️ Interdit d’escale dans les ports ennemis (siège possible)</span>' : ''}
              </p>
              <div style="margin-top:auto;padding-top:4px;">
                ${priceLine}
                ${
                  isCurrent
                    ? '<span style="font-size:12px;font-weight:700;color:#1f6b3b;">Navire amiral actuel</span>'
                    : repLocked
                    ? `<button class="btn btn-parchment btn-sm" disabled>🔒 Nécessite ${reqRep} rép. (${rep}/${reqRep})</button>`
                    : `<button class="btn btn-primary btn-sm" data-buy-ship="${idx}" ${!canAfford ? 'disabled' : ''}>Acquérir (${netCost.toLocaleString('fr-FR')} Écus net)</button>`
                }
              </div>
            </div>
          `;
        })
        .join('');
      body += `<div class="card-grid">${cards}</div>`;
    }

    this.modalBox.innerHTML = `
      ${this._renderHeader(`Chantier Naval — ${port.name}`, `${state.ship.name} (Niv. ${tier} • ${shipClass.era || 'XVIᵉ'})`)}
      <div class="modal-tabs">${tabs.map((t) => `<button class="modal-tab ${this.shipyardTab === t.id ? 'active' : ''}" data-shipyard-tab="${t.id}">${t.label}</button>`).join('')}</div>
      <div class="modal-body">${body}</div>
    `;
    this._bindModalEvents(state, seaScene);
  }

  _renderEntrepot(state, seaScene) {
    const homePort = PORTS_BY_ID[state.homePortId] || PORTS_BY_ID.la_rochelle;
    const rows = GOODS.map((g) => {
      const inShip = state.ship.cargo[g.id] || 0;
      const inStore = state.warehouse[g.id] || 0;
      return `
        <tr>
          <td><strong>${g.icon} ${g.name}</strong></td>
          <td>${inShip} t</td>
          <td><strong>${inStore} t</strong></td>
          <td>
            <div class="trade-actions">
              <button class="btn btn-parchment btn-sm" data-wh-in="${g.id}" data-qty="5" ${inShip < 1 ? 'disabled' : ''}>Déposer 5t</button>
              <button class="btn btn-parchment btn-sm" data-wh-in="${g.id}" data-qty="999" ${inShip < 1 ? 'disabled' : ''}>Tout</button>
              <button class="btn btn-sm" data-wh-out="${g.id}" data-qty="5" ${inStore < 1 || getFreeCargoSpace(state) < 1 ? 'disabled' : ''}>Charger 5t</button>
              <button class="btn btn-sm" data-wh-out="${g.id}" data-qty="999" ${inStore < 1 || getFreeCargoSpace(state) < 1 ? 'disabled' : ''}>Tout</button>
              <button class="btn btn-gold btn-sm" data-wh-sell="${g.id}" data-qty="999" ${inStore < 1 ? 'disabled' : ''}>💰 Vendre</button>
            </div>
          </td>
        </tr>
      `;
    }).join('');

    this.modalBox.innerHTML = `
      ${this._renderHeader(`Entrepôt — ${homePort.name}`, 'Stockez vos marchandises entre deux expéditions.')}
      <div class="modal-body">
        <div class="modal-summary-strip">
          <span><strong>Cale :</strong> ${getCargoWeight(state.ship.cargo)} / ${state.ship.cargoCapacity} t</span>
          <span><strong>Entrepôt :</strong> ${getCargoWeight(state.warehouse)} t</span>
        </div>
        <table class="trade-table">
          <thead><tr><th>Marchandise</th><th>En cale</th><th>Entrepôt</th><th>Transfert</th></tr></thead>
          <tbody>${rows}</tbody>
        </table>
      </div>
    `;
    this._bindModalEvents(state, seaScene);
  }

  // --------------------------------------------------------------------------
  // PLANISPHÈRE INTERACTIF & LIVRE DE COMPTES
  // --------------------------------------------------------------------------
  _renderLedger(state, seaScene) {
    const unlockedPorts = PORTS.filter((p) => isRegionUnlocked(state, p.regionId));
    const unlockedRegionsCount = Object.keys(state.unlockedRegions || { europe: true }).length;
    const nation = NATIONS_BY_ID[state.nationId] || NATIONS_BY_ID.france;
    const homePort = PORTS_BY_ID[state.homePortId] || PORTS_BY_ID.la_rochelle;

    const tabs = [
      { id: 'chart', label: `🌍 Carte (${unlockedPorts.length}/${PORTS.length} ports)` },
      { id: 'prices', label: '📊 Cours Connus' },
      { id: 'log', label: '📜 Journal de Bord' },
      { id: 'fleet', label: '⛵ Compagnie & Cale' },
    ];

    const curPort = PORTS_BY_ID[state.currentPortId] || homePort;
    const curLon = state.scene === 'sea' && seaScene ? seaScene.lon : curPort.lon;
    const curLat = state.scene === 'sea' && seaScene ? seaScene.lat : curPort.lat;

    let body = '';
    if (this.activeTab === 'chart') {
      const target = state.targetPortId ? PORTS_BY_ID[state.targetPortId] : null;
      const targetDist = target ? Math.round(haversineNM(curLon, curLat, target.lon, target.lat)) : 0;
      const targetDays = target ? Math.max(1, Math.round(targetDist / (6.2 * 24))) : 0;

      const regionBtns = Object.entries(CHART_REGIONS)
        .map(([k, r]) => `<button class="btn ${this.chartRegion === k ? 'btn-gold' : 'btn-parchment'} btn-sm" data-chart-region="${k}">${r.label}</button>`)
        .join('');

      const visiblePorts = unlockedPorts.filter((p) => {
        if (this.chartRegion === 'world') return true;
        const reg = CHART_REGIONS[this.chartRegion];
        return p.lon >= reg.minLon && p.lon <= reg.maxLon && p.lat >= reg.minLat && p.lat <= reg.maxLat;
      });

      const portButtons = visiblePorts
        .map((p) => {
          const nm = Math.round(haversineNM(curLon, curLat, p.lon, p.lat));
          const om = getPortOwnerMeta(getPortOwner(state, p.id));
          return `<button class="btn ${state.targetPortId === p.id ? 'btn-gold' : 'btn-parchment'} btn-sm" data-set-target="${p.id}">${om.flag} ${p.name.split(' (')[0]} (${nm} NM)</button>`;
        })
        .join('');

      body = `
        <div class="modal-summary-strip" style="justify-content:space-between;align-items:center;">
          <span><strong>Régions :</strong> ${unlockedRegionsCount}/7 • <strong>Colonies :</strong> ${countOwnedColonies(state)} • <strong>Tempêtes</strong> (cercles bleus) • <strong>Lignes</strong> (vert)</span>
          ${
            unlockedRegionsCount < 7
              ? '<button class="btn btn-primary btn-sm" data-open-missions="1">🎯 Mission d’Exploration</button>'
              : ''
          }
        </div>
        <div class="modal-summary-strip">
          <span><strong>Position :</strong> ${formatGeoPosition(curLon, curLat)}</span>
          ${
            state.activeBeacon
              ? `<span><strong>🧭 Balise :</strong> ${state.activeBeacon.label} — ${Math.round(haversineNM(curLon, curLat, state.activeBeacon.lon, state.activeBeacon.lat))} NM</span>`
              : target
              ? `<span><strong>Cap :</strong> ${target.name} — <strong>${targetDist} NM</strong> (${Math.round(targetDist / 3)} lieues • ~${targetDays} j)</span>`
              : '<span>Cliquez sur un port révélé pour tracer votre cap</span>'
          }
        </div>
        <div class="trade-actions" style="justify-content:center;gap:6px;">${regionBtns}</div>
        <div style="text-align:center;">
          <canvas id="interactive-chart-canvas" width="800" height="330" style="width:100%;max-width:800px;height:auto;border:2px solid #7d5928;border-radius:6px;cursor:pointer;"></canvas>
        </div>
        <div class="trade-actions" style="justify-content:center;gap:5px;">
          ${portButtons || '<span style="font-size:12.5px;color:#5f4733;">🔒 Aucun port cartographié dans cette zone. Lancez une Mission d’Exploration (🎯) !</span>'}
        </div>
      `;
    } else if (this.activeTab === 'prices') {
      const conts = ['Europe', 'Afrique', 'Asie', 'Amériques'];
      const regionPorts = unlockedPorts.filter((p) => p.continent === this.priceRegion);

      let tableHtml = '';
      if (regionPorts.length === 0) {
        tableHtml = `
          <div class="parchment-box">
            <h4>🔒 Terra Incognita — ${this.priceRegion}</h4>
            <p>Cette partie du globe est encore grisée sur votre carte. Lancez les <strong>Missions d’Exploration (🎯)</strong> pour révéler ses villes.</p>
            <div><button class="btn btn-primary btn-sm" data-open-missions="1">🎯 Ouvrir les Expéditions</button></div>
          </div>
        `;
      } else {
        const headers = regionPorts.map((p) => `<th>${p.name.split(' (')[0]}</th>`).join('');
        const rows = GOODS.map((g) => {
          const cols = regionPorts
            .map((p) => {
              const price = getPortPrice(state, p.id, g.id, 'sell');
              const assess = getPriceAssessment(p.id, g.id, price);
              return `<td class="price-tag price-${assess}">${price} Éc.</td>`;
            })
            .join('');
          return `<tr><td><strong>${g.icon} ${g.name}</strong></td>${cols}</tr>`;
        }).join('');

        tableHtml = `
          <div style="overflow-x:auto;">
            <table class="trade-table" style="font-size:12.5px;">
              <thead><tr><th>Denrée</th>${headers}</tr></thead>
              <tbody>${rows}</tbody>
            </table>
          </div>
        `;
      }

      body = `
        <div class="trade-actions" style="gap:6px;">
          ${conts.map((c) => `<button class="btn ${this.priceRegion === c ? 'btn-gold' : 'btn-parchment'} btn-sm" data-price-region="${c}">${c}</button>`).join('')}
        </div>
        ${tableHtml}
      `;
    } else if (this.activeTab === 'log') {
      body = `
        <div class="parchment-box">
          <h4>Chroniques de Capitaine ${state.captainName} (${nation.flag} ${nation.name})</h4>
          <ul style="margin:0;padding-left:18px;font-size:13px;line-height:1.55;">
            ${state.log.map((entry) => `<li>${entry}</li>`).join('')}
          </ul>
        </div>
      `;
    } else {
      const shipClass = getShipClass(state);
      const cargoList = GOODS.filter((g) => (state.ship.cargo[g.id] || 0) > 0)
        .map((g) => `<li>${g.icon} ${g.name} : <strong>${state.ship.cargo[g.id]} t</strong></li>`)
        .join('');
      body = `
        <div class="card-grid">
          <div class="parchment-box">
            <h4>${nation.flag} Capitaine ${state.captainName}</h4>
            <p><strong>Royaume :</strong> ${nation.name}</p>
            <p><strong>Navire :</strong> ${state.ship.name} (${shipClass.name} — ${shipClass.roleLabel})</p>
            <p><strong>Vitesse max :</strong> ${getEffectiveMaxKnots(state).toFixed(1)} nds • <strong>Canons :</strong> ${state.ship.cannons}/${state.ship.maxCannons}</p>
            <p><strong>Rang :</strong> ${getCompanyRank(state.reputation)} (${state.reputation} rép.)</p>
          </div>
          <div class="parchment-box">
            <h4>Cale (${getCargoWeight(state.ship.cargo)}/${state.ship.cargoCapacity} t)</h4>
            <ul style="margin:0;padding-left:18px;font-size:13px;">${cargoList || '<li>Cale vide.</li>'}</ul>
          </div>
          <div class="parchment-box">
            <h4>Empire & Flotte</h4>
            <p>Régions cartographiées : <strong>${unlockedRegionsCount} / 7</strong></p>
            <p>Colonies revendiquées : <strong>${countOwnedColonies(state)}</strong> (+${countOwnedColonies(state) * 35} Éc./mois)</p>
            <p>Lignes commerciales : <strong>${(state.tradeRoutes || []).length}</strong> • Pirates coulés : <strong>${state.stats.piratesDefeated}</strong></p>
          </div>
        </div>
      `;
    }

    this.modalBox.innerHTML = `
      ${this._renderHeader(`Planisphère Maritime — ${nation.flag} Capitaine ${state.captainName}`, `${formatDate(state)} — Trésor : ${Math.floor(state.gold)} Écus`)}
      <div class="modal-tabs">${tabs.map((t) => `<button class="modal-tab ${this.activeTab === t.id ? 'active' : ''}" data-tab="${t.id}">${t.label}</button>`).join('')}</div>
      <div class="modal-body">${body}</div>
    `;

    const chartCanvas = document.getElementById('interactive-chart-canvas');
    if (chartCanvas && seaScene) {
      renderInteractiveChart(chartCanvas, seaScene, state, this.chartRegion);
      chartCanvas.onclick = (e) => {
        const rect = chartCanvas.getBoundingClientRect();
        const { x0, y0, vw, vh } = getChartViewport(this.chartRegion);
        const wx = x0 + ((e.clientX - rect.left) / rect.width) * vw;
        const wy = y0 + ((e.clientY - rect.top) / rect.height) * vh;

        for (const exp of EXPLORATION_EXPEDITIONS) {
          if (!state.activeExpeditions?.[exp.id] || state.unlockedRegions?.[exp.unlockRegion]) continue;
          const [bx, by] = geoToWorld(exp.beacon.lon, exp.beacon.lat);
          if (Math.hypot(wx - bx, wy - by) < vw * 0.05) {
            state.activeBeacon = { expId: exp.id, lon: exp.beacon.lon, lat: exp.beacon.lat, label: exp.title };
            state.targetPortId = null;
            this.showToast(`Cap fixé sur la balise : ${exp.title} !`, 'good');
            this.renderModal(state, seaScene);
            return;
          }
        }

        let best = null;
        let bestD = vw * 0.06;
        for (const p of unlockedPorts) {
          const d = Math.hypot(wx - p.x, wy - p.y);
          if (d < bestD) { best = p; bestD = d; }
        }
        if (best) {
          state.targetPortId = best.id;
          state.activeBeacon = null;
          this.showToast(`Cap tracé vers ${best.name} !`, 'good');
          this.renderModal(state, seaScene);
        }
      };
    }

    this._bindModalEvents(state, seaScene);
  }

  _renderEvent(state, seaScene) {
    const ev = this.activeEvent;
    if (!ev) return;
    this.modalBox.innerHTML = `
      ${this._renderHeader(`⚓ ${ev.title}`, ev.subtitle, false)}
      <div class="modal-body">
        <p style="margin:0;font-size:15px;line-height:1.5;">${ev.description}</p>
        <div class="event-choices">
          ${ev.choices
            .map(
              (c, idx) => `
              <button class="event-choice-btn" data-event-choice="${idx}">
                <strong>${c.label}</strong>
                <span class="event-choice-sub">${c.hint}</span>
              </button>
            `
            )
            .join('')}
        </div>
      </div>
    `;
    this._bindModalEvents(state, seaScene);
  }

  _renderMultiplayer(state, seaScene) {
    const mp = this.cb.getMultiplayerInfo ? this.cb.getMultiplayerInfo() : { connected: false, room: 'atlantique', serverUrl: '', players: [] };
    const isConnected = Boolean(mp.connected);
    const remotes = Array.isArray(mp.players) ? mp.players : [];
    const total = remotes.length + 1;
    const nation = NATIONS_BY_ID[state.nationId] || NATIONS_BY_ID.france;
    const selfShip = getShipClass(state);

    const statusBadge = isConnected
      ? `<span class="mp-badge mp-badge-online">🟢 En ligne • Serveur unique</span>`
      : `<span class="mp-badge mp-badge-offline">⚪ Mode Solo (hors-ligne)</span>`;

    const selfCard = `
      <div class="mp-player-card mp-player-self">
        <div class="mp-card-head">
          <div class="mp-flag">${getNationFlagSvg(state.nationId || 'france', 34)}</div>
          <div class="mp-head-info">
            <strong>${state.captainName || 'Vous'} (Vous)</strong>
            <div class="mp-meta">${state.ship.name} • ${selfShip.roleLabel}</div>
          </div>
          <span class="mp-badge mp-badge-self">${state.scene === 'sea' ? '⛵ En mer' : '⚓ Au port'}</span>
        </div>
        <div class="mp-meta">
          ${Math.floor(state.gold)} Écus • Rép. ${state.reputation} • ${state.ship.cannons} canons
          ${state.scene === 'port' ? `• ${PORTS_BY_ID[state.currentPortId]?.name || ''}` : `• ${formatGeoPosition(seaScene.lon, seaScene.lat)}`}
        </div>
      </div>
    `;

    const eventsBox = (() => {
      const disp = mp.dispatch;
      const conv = mp.convoy;
      if (!disp && !conv) return '';
      const dispHtml = disp
        ? `<div class="parchment-box" style="padding:9px 11px;">
             <strong>📨 Course de dépêche :</strong> ${disp.label} — Prime <strong style="color:#166534;">+${disp.reward} Écus</strong>
             ${
               state.scene === 'port' && state.currentPortId === disp.to && (state.ship.cargo[disp.goodId] || 0) >= disp.qty
                 ? ` <button class="btn btn-gold btn-sm" data-claim-dispatch="${disp.id}">Livrer (+${disp.reward} Éc.)</button>`
                 : ''
             }
           </div>`
        : '';
      const convHtml = conv && conv.active
        ? `<div class="parchment-box" style="padding:9px 11px;">
             <strong>👑 ${conv.name}</strong> (${conv.hp}/${conv.maxHp} PV) — Prime partagée <strong>+${conv.reward} Écus</strong>
             ${isConnected && state.scene === 'sea' ? `<button class="btn btn-primary btn-sm" data-attack-convoy="1" style="margin-left:6px;">⚔️ Attaquer</button>` : ''}
           </div>`
        : '';
      return `<div style="display:grid;gap:8px;margin-bottom:10px;">${dispHtml}${convHtml}</div>`;
    })();

    const marqueButtons = ['france', 'angleterre', 'espagne']
      .filter((nid) => nid !== state.nationId)
      .map((nid) => {
        const meta = NATIONS_BY_ID[nid];
        const active = state.letterOfMarque === nid;
        return `<button class="btn ${active ? 'btn-gold' : 'btn-parchment'} btn-sm" data-buy-marque="${nid}" ${active || state.gold < 120 ? 'disabled' : ''}>📜 ${meta.flag} ${meta.shortName}${active ? ' ✓' : ' (120 Éc.)'}</button>`;
      })
      .join('');

    const remoteCards = remotes
      .map((rp) => {
        const sc = SHIP_CLASSES[rp.shipClassIndex || 0] || SHIP_CLASSES[0];
        const distNM =
          rp.scene === 'sea' && state.scene === 'sea'
            ? Math.round(haversineNM(seaScene.lon, seaScene.lat, rp.lon || 0, rp.lat || 0))
            : null;
        const canChallenge =
          isConnected &&
          state.scene === 'sea' &&
          rp.scene === 'sea' &&
          !rp.inBattle &&
          distNM != null &&
          distNM <= 240;
        const locLabel = rp.inBattle
          ? '⚔️ En duel'
          : rp.scene === 'sea'
          ? `⛵ En mer${distNM != null ? ` (${distNM} NM)` : ''}`
          : `⚓ ${PORTS_BY_ID[rp.portId]?.name || 'Au port'}`;
        const bountyBadge = rp.bounty > 0 ? `<span class="mp-badge" style="background:#ffedd5;color:#9a3412;border-color:#fb923c;">🎯 Prime ${rp.bounty} Éc.</span>` : '';

        return `
          <div class="mp-player-card">
            <div class="mp-card-head">
              <div class="mp-flag">${getNationFlagSvg(rp.falseFlag ? 'neutral' : rp.nationId || 'france', 34)}</div>
              <div class="mp-head-info">
                <strong>${rp.name || 'Capitaine'}</strong>
                <div class="mp-meta">${rp.shipName || 'Navire'} • ${sc.roleLabel}${isRivalNation(state.nationId, rp.nationId) ? ' • ⚔️ Rival' : ''}</div>
              </div>
              <span class="mp-badge mp-badge-online">${locLabel}</span>
            </div>
            <div class="mp-meta" style="display:flex;gap:8px;flex-wrap:wrap;align-items:center;">
              <span>${Math.floor(rp.gold || 0)} Écus • Rép. ${rp.reputation || 0} • ${rp.cannons || 0} canons</span>
              ${bountyBadge}
            </div>
            <div class="mp-actions">
              <button class="btn btn-primary btn-sm" data-pvp-challenge="${rp.id}" ${canChallenge ? '' : 'disabled'}>
                ⚔️ Défier en duel PvP
              </button>
              <button class="btn btn-parchment btn-sm" data-propose-escort="${rp.id}" ${isConnected ? '' : 'disabled'}>
                🛡️ Escorte (140 Éc.)
              </button>
              ${!canChallenge && rp.scene === 'sea' && state.scene === 'sea' && !rp.inBattle ? '<span class="mp-meta">Rapprochez-vous (&lt; 240 NM)</span>' : ''}
            </div>
          </div>
        `;
      })
      .join('');

    const liveBattles = Array.isArray(mp.battles) ? mp.battles : [];
    const liveBattlesBox = liveBattles.length
      ? `<div class="parchment-box" style="margin-bottom:10px;border-color:#b91c1c;background:rgba(254,226,226,0.55);">
           <div style="font-weight:700;color:#7f1d1d;margin-bottom:6px;">⚔️ Batailles en cours (${liveBattles.length}) — Naviguez manuellement jusqu’à la zone pour rejoindre !</div>
           <div style="display:grid;gap:6px;">
             ${liveBattles
               .map((bt) => {
                 const distPx =
                   state.scene === 'sea' && Number.isFinite(bt.x) && Number.isFinite(bt.y)
                     ? Math.hypot(seaScene.shipX - bt.x, seaScene.shipY - bt.y)
                     : Infinity;
                 const inRange = state.scene === 'sea' && distPx <= 240;
                 return `
               <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;">
                 <span style="font-size:12px;">
                   <strong>${bt.type === 'siege' ? '🏰' : '⚔️'} ${bt.label}</strong> (${bt.count || 1} navire(s))
                   ${inRange ? '<em style="color:#166534;"> • À portée ✓</em>' : '<em style="color:#7c5b2b;"> • Déplacement requis</em>'}
                 </span>
                 <div class="trade-actions">
                   ${
                     inRange
                       ? `<button class="btn btn-primary btn-sm" data-join-battle="${bt.id}" data-join-side="attacker" ${isConnected ? '' : 'disabled'}>⚔️ Rejoindre</button>
                          ${bt.type === 'siege' ? `<button class="btn btn-sea btn-sm" data-join-battle="${bt.id}" data-join-side="defender" ${isConnected ? '' : 'disabled'}>🛡️ Défendre</button>` : ''}`
                       : bt.portId
                       ? `<button class="btn btn-gold btn-sm" data-set-target="${bt.portId}">📍 Tracer le cap</button>`
                       : `<button class="btn btn-parchment btn-sm" data-join-battle="${bt.id}" data-join-side="attacker" disabled>Hors de portée</button>`
                   }
                 </div>
               </div>`;
               })
               .join('')}
           </div>
         </div>`
      : '';

    this.modalBox.innerHTML = `
      ${this._renderHeader(
        '🌐 Multijoueur — Capitaines en Ligne',
        `${nation.flag} ${nation.name} • ${total} capitaine(s) sur le serveur unique`
      )}
      <div class="modal-body">
        <div class="modal-summary-strip" style="justify-content:space-between;align-items:center;">
          ${statusBadge}
          <span class="mp-meta"><strong>Serveur :</strong> ${mp.serverUrl || 'Aucun (lancez <code>npm start</code>)'}</span>
        </div>
        ${liveBattlesBox}
        ${eventsBox}
        <div class="parchment-box" style="margin-bottom:10px;display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px;">
          <span style="font-size:12px;"><strong>📜 Lettre de Marque :</strong> autorise à couler les navires d’une nation rivale sans perte de réputation.</span>
          <div class="trade-actions">${marqueButtons}</div>
        </div>
        <div class="mp-grid">
          ${selfCard}
          ${remoteCards || '<div class="parchment-box"><p>Aucun autre capitaine connecté pour l’instant. Partagez simplement le lien du jeu : tout le monde rejoint le même serveur unique !</p></div>'}
        </div>
      </div>
    `;
    this._bindModalEvents(state, seaScene);
  }

  _renderPause(state, seaScene) {
    const nation = NATIONS_BY_ID[state.nationId] || NATIONS_BY_ID.france;
    const zoomVal = (seaScene?.cameraZoom || DEFAULT_SEA_ZOOM).toFixed(1);
    const muted = Boolean(this.cb.audio?.muted);
    const creatorEmail = (this.cb.getCreatorEmail ? this.cb.getCreatorEmail() : CREATOR_EMAIL) || '';
    const safeEmail = creatorEmail.replace(/"/g, '&quot;');

    const assetRows = [
      { key: 'caravelle_sans_voiles', label: 'caravelle_sans_voiles.png' },
      { key: 'caravelle_avec_voiles', label: 'caravelle_avec_voiles.png' },
      { key: 'navigateur_sheet', label: 'navigateur_sheet.png (4 dir.)' },
      { key: 'carte_port_ocean', label: 'carte_port_ocean.jpg' },
    ]
      .map((a) => {
        const entry = ASSETS[a.key];
        const status = entry.loaded
          ? `<span style="color:#1f6b3b;font-weight:700;">Chargé (${entry.customName || entry.src})</span>`
          : '<span style="color:#7c5b2b;">Procédural actif</span>';
        return `
          <tr>
            <td><strong>${a.label}</strong></td>
            <td>${status}</td>
            <td><input type="file" accept="image/*" data-upload-asset="${a.key}" style="font-size:11px;max-width:170px;" /></td>
          </tr>
        `;
      })
      .join('');

    this.modalBox.innerHTML = `
      ${this._renderHeader('Paramètres & Menu', `${nation.flag} Capitaine ${state.captainName} — ${nation.name}`)}
      <div class="modal-body">
        <div class="trade-actions" style="gap:8px;flex-wrap:wrap;">
          <button class="btn btn-primary" data-action="close">⛵ Reprendre</button>
          <button class="btn btn-gold" data-save="1">💾 Sauvegarder</button>
          <button class="btn" data-replay-tutorial="1">🎓 Tutoriel</button>
          <button class="btn" data-main-menu="1">🏠 Menu Principal</button>
          <button class="btn" data-reset="1">🔄 Nouvelle Partie</button>
        </div>

        <div class="parchment-box">
          <h4>⚙️ Réglages</h4>
          <div class="settings-list" style="margin-bottom:0;">
            <div class="settings-row">
              <div><strong>🔊 Son &amp; ambiance</strong></div>
              <button type="button" class="btn btn-gold btn-sm" data-pause-mute="1">${muted ? '🔇 Son coupé' : '🔊 Son activé'}</button>
            </div>
            <div class="settings-row">
              <div>
                <strong>🔍 Zoom caméra en mer : <span id="pause-zoom-val">×${zoomVal}</span></strong>
                <div class="settings-sub">Aussi réglable à la molette en mer (×${MIN_SEA_ZOOM} à ×${MAX_SEA_ZOOM})</div>
              </div>
              <input type="range" class="settings-slider" data-pause-zoom="1" min="${MIN_SEA_ZOOM}" max="${MAX_SEA_ZOOM}" step="0.1" value="${zoomVal}" />
            </div>
          </div>
        </div>

        <div class="parchment-box">
          <h4>✉️ Envoyer un message au créateur (Gmail)</h4>
          <div class="contact-form">
            <div class="contact-row-two">
              <label class="contact-field">
                <span>Adresse Gmail du créateur :</span>
                <input id="pause-creator-email" class="contact-input" type="email" value="${safeEmail}" placeholder="adresse.createur@gmail.com" />
              </label>
              <label class="contact-field">
                <span>Objet :</span>
                <input id="pause-msg-subject" class="contact-input" type="text" value="Message joueur — Compagnie des Indes" maxlength="90" />
              </label>
            </div>
            <label class="contact-field">
              <span>Votre message :</span>
              <textarea id="pause-player-msg" class="contact-textarea" rows="3" placeholder="Écrivez quelques mots au créateur (avis, idée, bug)..."></textarea>
            </label>
            <div class="contact-actions">
              <button type="button" class="btn btn-primary btn-sm" data-pause-send="gmail">✉️ Envoyer via Gmail</button>
              <button type="button" class="btn btn-gold btn-sm" data-pause-send="mailto">📧 Application Mail</button>
              <span id="pause-msg-status" class="contact-status"></span>
            </div>
          </div>
        </div>

        <div class="parchment-box">
          <h4>🎨 Sprites PNG / JPG (Objet ASSETS)</h4>
          <table class="trade-table">
            <thead><tr><th>Asset</th><th>État</th><th>Fichier local</th></tr></thead>
            <tbody>${assetRows}</tbody>
          </table>
        </div>
      </div>
    `;
    this._bindModalEvents(state, seaScene);
  }

  _bindModalEvents(state, seaScene) {
    this.modalBox.querySelectorAll('[data-action="close"]').forEach((b) => (b.onclick = () => this.closeModal()));
    this.modalBox.querySelectorAll('[data-tab]').forEach((b) => {
      b.onclick = () => {
        if (b.dataset.tab === 'open_routes') {
          this.openModal('routes', state, seaScene);
          return;
        }
        this.activeTab = b.dataset.tab;
        this.renderModal(state, seaScene);
      };
    });
    this.modalBox.querySelectorAll('[data-shipyard-tab]').forEach((b) => {
      b.onclick = () => {
        this.shipyardTab = b.dataset.shipyardTab;
        this.renderModal(state, seaScene);
      };
    });
    this.modalBox.querySelectorAll('[data-open-missions]').forEach((b) => {
      b.onclick = () => {
        this.missionFilter = 'Expéditions';
        this.openModal('missions', state, seaScene);
      };
    });
    this.modalBox.querySelectorAll('[data-mfilter]').forEach((b) => {
      b.onclick = () => {
        this.missionFilter = b.dataset.mfilter;
        this.renderModal(state, seaScene);
      };
    });

    // Revendication de ville découverte libre
    this.modalBox.querySelectorAll('[data-claim-port]').forEach((b) => {
      b.onclick = () => {
        const res = claimPort(state, state.currentPortId, b.dataset.claimPort);
        if (res.ok) {
          this.cb.audio.playBell();
          this.showToast(res.msg, 'good');
          this.cb.onPortClaimed?.(state.currentPortId, state.nationId);
          this.checkAndNotifyMissions(state);
          this.cb.onSave();
        } else {
          this.showToast(res.reason, 'warn');
        }
        this.renderModal(state, seaScene);
      };
    });

    // Défi PvP multijoueur depuis la fenêtre des capitaines en ligne
    this.modalBox.querySelectorAll('[data-pvp-challenge]').forEach((b) => {
      b.onclick = () => {
        const targetId = b.dataset.pvpChallenge;
        if (targetId && this.cb.onPvPChallenge) {
          this.closeModal();
          this.cb.onPvPChallenge(targetId);
        }
      };
    });

    // Formulaire Lignes Commerciales
    const selA = this.modalBox.querySelector('#sel-route-a');
    const selB = this.modalBox.querySelector('#sel-route-b');
    const selGAB = this.modalBox.querySelector('#sel-route-gab');
    const selGBA = this.modalBox.querySelector('#sel-route-gba');
    const selShip = this.modalBox.querySelector('#sel-route-ship');
    if (selA && selB) {
      selA.onchange = () => {
        this.routeDraft.portAId = selA.value;
        if (this.routeDraft.portAId !== this.routeDraft.portBId) {
          this.routeDraft.goodAB = getBestTradeGood(state, this.routeDraft.portAId, this.routeDraft.portBId);
          this.routeDraft.goodBA = getBestTradeGood(state, this.routeDraft.portBId, this.routeDraft.portAId);
        }
        this.renderModal(state, seaScene);
      };
      selB.onchange = () => {
        this.routeDraft.portBId = selB.value;
        if (this.routeDraft.portAId !== this.routeDraft.portBId) {
          this.routeDraft.goodAB = getBestTradeGood(state, this.routeDraft.portAId, this.routeDraft.portBId);
          this.routeDraft.goodBA = getBestTradeGood(state, this.routeDraft.portBId, this.routeDraft.portAId);
        }
        this.renderModal(state, seaScene);
      };
      selGAB.onchange = () => { this.routeDraft.goodAB = selGAB.value; this.renderModal(state, seaScene); };
      selGBA.onchange = () => { this.routeDraft.goodBA = selGBA.value; this.renderModal(state, seaScene); };
      selShip.onchange = () => { this.routeDraft.shipTypeId = selShip.value; this.renderModal(state, seaScene); };
    }
    const createRouteBtn = this.modalBox.querySelector('[data-create-route]');
    if (createRouteBtn) {
      createRouteBtn.onclick = () => {
        const d = this.routeDraft;
        const res = createTradeRoute(state, d.portAId, d.portBId, d.goodAB, d.goodBA, d.shipTypeId);
        if (res.ok) {
          this.cb.audio.playBell();
          this.showToast(`🚢 Ligne commerciale créée ! Votre convoi prend la mer.`, 'good');
          this.checkAndNotifyMissions(state);
          this.cb.onSave();
        } else {
          this.showToast(res.reason, 'warn');
        }
        this.renderModal(state, seaScene);
      };
    }
    this.modalBox.querySelectorAll('[data-toggle-route]').forEach((b) => {
      b.onclick = () => {
        const r = (state.tradeRoutes || []).find((x) => x.id === b.dataset.toggleRoute);
        if (r) { r.active = !r.active; this.renderModal(state, seaScene); }
      };
    });
    this.modalBox.querySelectorAll('[data-delete-route]').forEach((b) => {
      b.onclick = () => {
        const refund = deleteTradeRoute(state, b.dataset.deleteRoute);
        if (refund) {
          this.cb.audio.playCoins();
          this.showToast(`Ligne supprimée (+${refund} Écus de revente).`, 'good');
          this.renderModal(state, seaScene);
        }
      };
    });

    // Expéditions d'Exploration
    this.modalBox.querySelectorAll('[data-start-exp]').forEach((b) => {
      b.onclick = () => {
        const exp = EXPLORATION_EXPEDITIONS.find((e) => e.id === b.dataset.startExp);
        if (!exp || !canStartExpedition(state, exp)) return;
        if (!state.activeExpeditions) state.activeExpeditions = {};
        state.activeExpeditions[exp.id] = true;
        state.activeBeacon = { expId: exp.id, lon: exp.beacon.lon, lat: exp.beacon.lat, label: exp.title };
        state.targetPortId = null;
        this.cb.audio.playBell();
        addLog(state, `🧭 Expédition lancée : ${exp.title} ! Cap vers la balise dorée.`);
        this.showToast(`🧭 ${exp.title} lancée ! Suivez la ligne dorée en mer pour dévoiler la région.`, 'good');
        this.cb.onSave();
        this.closeModal();
      };
    });
    this.modalBox.querySelectorAll('[data-focus-exp]').forEach((b) => {
      b.onclick = () => {
        const exp = EXPLORATION_EXPEDITIONS.find((e) => e.id === b.dataset.focusExp);
        if (!exp) return;
        state.activeBeacon = { expId: exp.id, lon: exp.beacon.lon, lat: exp.beacon.lat, label: exp.title };
        state.targetPortId = null;
        this.showToast(`Cap fixé sur la balise : ${exp.title} !`, 'good');
        this.closeModal();
      };
    });
    this.modalBox.querySelectorAll('[data-track-mission]').forEach((b) => {
      b.onclick = () => {
        const m = MISSIONS_CATALOG.find((x) => x.id === b.dataset.trackMission);
        if (m && m.targetPortId && isRegionUnlocked(state, PORTS_BY_ID[m.targetPortId]?.regionId)) {
          state.activeMissionId = m.id;
          state.targetPortId = m.targetPortId;
          state.activeBeacon = null;
          this.showToast(`Cap tracé pour « ${m.title} » → ${PORTS_BY_ID[m.targetPortId].name}`, 'good');
          this.closeModal();
        }
      };
    });

    // Carte & Marché
    this.modalBox.querySelectorAll('[data-chart-region]').forEach((b) => {
      b.onclick = () => { this.chartRegion = b.dataset.chartRegion; this.renderModal(state, seaScene); };
    });
    this.modalBox.querySelectorAll('[data-price-region]').forEach((b) => {
      b.onclick = () => { this.priceRegion = b.dataset.priceRegion; this.renderModal(state, seaScene); };
    });
    this.modalBox.querySelectorAll('[data-set-target]').forEach((b) => {
      b.onclick = () => {
        state.targetPortId = b.dataset.setTarget;
        state.activeBeacon = null;
        this.showToast(`Cap tracé vers ${PORTS_BY_ID[state.targetPortId].name} !`, 'good');
        this.renderModal(state, seaScene);
      };
    });
    this.modalBox.querySelectorAll('[data-buy-insurance]').forEach((b) => {
      b.onclick = () => {
        const res = buyCargoInsurance(state, state.currentPortId);
        if (res.ok) {
          this.cb.audio.playBell();
          this.showToast(`🛡️ Assurance maritime souscrite (-${res.premium} Écus, couvre ${res.payout} Écus) !`, 'good');
          this.cb.onTutorialAction?.('insure');
          this.cb.onSave?.();
        } else {
          this.showToast(res.reason, 'warn');
        }
        this.renderModal(state, seaScene);
      };
    });
    this.modalBox.querySelectorAll('[data-buy]').forEach((b) => {
      b.onclick = () => {
        const res = buyGood(state, state.currentPortId, b.dataset.buy, Number(b.dataset.qty));
        if (res.ok) {
          this.cb.audio.playCoins();
          this.cb.onMarketTrade?.('buy', state.currentPortId, b.dataset.buy, res.qty, res.unitPrice);
          this.showToast(`Acheté ${res.qty} t de ${GOODS_BY_ID[b.dataset.buy].name} (-${res.total} Écus).`, 'good');
          this.cb.onTutorialAction?.('buy');
          this.cb.onSave?.();
        } else this.showToast(res.reason, 'warn');
        this.renderModal(state, seaScene);
      };
    });
    this.modalBox.querySelectorAll('[data-sell]').forEach((b) => {
      b.onclick = () => {
        const res = sellGood(state, state.currentPortId, b.dataset.sell, Number(b.dataset.qty));
        if (res.ok) {
          this.cb.audio.playCoins();
          this.cb.onMarketTrade?.('sell', state.currentPortId, b.dataset.sell, res.qty, res.unitPrice);
          this.showToast(`Vendu ${res.qty} t de ${GOODS_BY_ID[b.dataset.sell].name} (+${res.total} Écus) !`, 'good');
          this.cb.onTutorialAction?.('sell');
          this.checkAndNotifyMissions(state);
          this.cb.onSave?.();
        } else this.showToast(res.reason, 'warn');
        this.renderModal(state, seaScene);
      };
    });
    this.modalBox.querySelectorAll('[data-sell-all]').forEach((b) => {
      b.onclick = () => {
        const res = sellAllCargo(state, state.currentPortId);
        if (res.ok) {
          this.cb.audio.playCoins();
          for (const item of res.sold) {
            this.cb.onMarketTrade?.('sell', state.currentPortId, item.goodId, item.qty, item.unitPrice);
          }
          this.showToast(`💰 Cale vendue (${res.qty} t) : +${res.total} Écus !`, 'good');
          this.cb.onTutorialAction?.('sell');
          this.checkAndNotifyMissions(state);
          this.cb.onSave?.();
        } else this.showToast(res.reason, 'warn');
        this.renderModal(state, seaScene);
      };
    });
    this.modalBox.querySelectorAll('[data-wh-sell]').forEach((b) => {
      b.onclick = () => {
        const res = sellFromWarehouse(state, state.currentPortId, b.dataset.whSell, Number(b.dataset.qty));
        if (res.ok) {
          this.cb.audio.playCoins();
          this.cb.onMarketTrade?.('sell', state.currentPortId, b.dataset.whSell, res.qty, res.unitPrice);
          this.showToast(`Vendu depuis l’entrepôt : ${res.qty} t (+${res.total} Écus) !`, 'good');
          this.cb.onSave?.();
        } else this.showToast(res.reason, 'warn');
        this.renderModal(state, seaScene);
      };
    });
    this.modalBox.querySelectorAll('[data-buy-marque]').forEach((b) => {
      b.onclick = () => {
        const target = b.dataset.buyMarque;
        if (!target || state.gold < 120) return;
        state.gold -= 120;
        state.letterOfMarque = target;
        this.cb.onBuyLetterOfMarque?.(target);
        this.cb.audio.playBell();
        this.showToast(`📜 Lettre de Marque obtenue contre ${NATIONS_BY_ID[target]?.shortName || target} !`, 'good');
        this.cb.onSave?.();
        this.renderModal(state, seaScene);
      };
    });
    this.modalBox.querySelectorAll('[data-propose-escort]').forEach((b) => {
      b.onclick = () => {
        this.cb.onProposeEscort?.(b.dataset.proposeEscort, state.targetPortId || 'lisbonne', 140);
        this.showToast('🛡️ Contrat d’escorte proposé au capitaine !', 'good');
      };
    });
    this.modalBox.querySelectorAll('[data-claim-dispatch]').forEach((b) => {
      b.onclick = () => {
        this.cb.onClaimDispatch?.(b.dataset.claimDispatch);
      };
    });
    this.modalBox.querySelectorAll('[data-join-battle]').forEach((b) => {
      b.onclick = () => {
        this.cb.onJoinBattle?.(b.dataset.joinBattle, b.dataset.joinSide || null);
      };
    });
    this.modalBox.querySelectorAll('[data-repair-defenses]').forEach((b) => {
      b.onclick = () => {
        const pid = b.dataset.repairDefenses;
        const res = repairPortDefenses(state, pid);
        if (res.ok) {
          this.cb.onRepairPortDefenses?.(pid);
          this.cb.audio.playCoins();
          this.showToast(`🛡️ Défenses réparées (-${res.cost} Écus) !`, 'good');
          this.cb.onSave();
        } else {
          this.showToast(res.reason, 'warn');
        }
        this.renderModal(state, seaScene);
      };
    });
    this.modalBox.querySelectorAll('[data-upgrade-defenses]').forEach((b) => {
      b.onclick = () => {
        const pid = b.dataset.upgradeDefenses;
        const res = upgradePortDefenses(state, pid);
        if (res.ok) {
          this.cb.onUpgradePortDefenses?.(pid);
          this.cb.audio.playBell();
          this.showToast(`🛡️ Fortifications améliorées : ${res.tier.name} (Niv. ${res.tier.level}) !`, 'good');
          this.cb.onSave();
        } else {
          this.showToast(res.reason, 'warn');
        }
        this.renderModal(state, seaScene);
      };
    });
    this.modalBox.querySelectorAll('[data-attack-convoy]').forEach((b) => {
      b.onclick = () => {
        this.cb.onAttackConvoy?.();
        this.cb.audio.playCannon?.();
      };
    });
    this.modalBox.querySelectorAll('[data-accept-contract]').forEach((b) => {
      b.onclick = () => {
        const ct = state.contracts.find((c) => c.id === b.dataset.acceptContract);
        if (ct) {
          ct.accepted = true;
          state.targetPortId = ct.targetPortId;
          state.activeBeacon = null;
          this.cb.audio.playBell();
          this.showToast(`Contrat signé ! Cap sur ${PORTS_BY_ID[ct.targetPortId].name}.`, 'good');
          this.cb.onSave?.();
          this.renderModal(state, seaScene);
        }
      };
    });
    this.modalBox.querySelectorAll('[data-refresh-contracts]').forEach((b) => {
      b.onclick = () => {
        if (state.gold < 25) return;
        state.gold -= 25;
        refreshContracts(state, true);
        this.cb.audio.playBell();
        this.showToast('🔄 Nouveaux contrats publiés à la Bourse (-25 Écus) !', 'good');
        this.cb.onSave?.();
        this.renderModal(state, seaScene);
      };
    });
    this.modalBox.querySelectorAll('[data-deliver-contract]').forEach((b) => {
      b.onclick = () => {
        const res = fulfillContract(state, b.dataset.deliverContract);
        if (res.ok) {
          this.cb.audio.playCoins();
          this.showToast(
            `Contrat honoré ! +${res.reward} Écus (+${res.repGain || 18} rép.)${res.bonusGold ? ` dont +${res.bonusGold} bonus rapidité !` : ''}`,
            'good'
          );
          this.checkAndNotifyMissions(state);
          this.cb.onSave?.();
        } else this.showToast(res.reason, 'warn');
        this.renderModal(state, seaScene);
      };
    });

    // Taverne
    this.modalBox.querySelectorAll('[data-hire]').forEach((b) => {
      b.onclick = () => {
        const can = Math.min(Number(b.dataset.hire), state.ship.maxCrew - state.ship.crew, Math.floor(state.gold / 18));
        if (can > 0) { state.ship.crew += can; state.gold -= can * 18; this.cb.audio.playCoins(); this.cb.onSave?.(); this.renderModal(state, seaScene); }
      };
    });
    this.modalBox.querySelectorAll('[data-food]').forEach((b) => {
      b.onclick = () => {
        const missing = Math.floor(state.ship.maxProvisions - state.ship.provisions);
        const want = b.dataset.food === 'max' ? missing : Number(b.dataset.food);
        const can = Math.min(want, missing, Math.floor(state.gold / 3));
        if (can > 0) { state.ship.provisions += can; state.gold -= can * 3; this.cb.audio.playCoins(); this.cb.onSave?.(); this.renderModal(state, seaScene); }
      };
    });
    this.modalBox.querySelectorAll('[data-rum]').forEach((b) => {
      b.onclick = () => {
        if (state.gold >= 30) { state.gold -= 30; state.ship.morale = Math.min(100, state.ship.morale + 25); this.cb.audio.playCoins(); this.cb.onSave?.(); this.renderModal(state, seaScene); }
      };
    });
    this.modalBox.querySelectorAll('[data-rumor]').forEach((b) => {
      b.onclick = () => { this.currentRumor = RUMORS[Math.floor(Math.random() * RUMORS.length)]; this.renderModal(state, seaScene); };
    });

    // Chantier Naval (Améliorations & Achat Navires Marchands / Guerre)
    this.modalBox.querySelectorAll('[data-repair]').forEach((b) => {
      b.onclick = () => {
        const affordable = Math.min(Math.ceil(state.ship.maxHull - state.ship.hull), Math.floor(state.gold / 2));
        if (affordable > 0) { state.ship.hull = Math.min(state.ship.maxHull, state.ship.hull + affordable); state.gold -= affordable * 2; this.cb.audio.playCoins(); this.cb.onSave?.(); this.renderModal(state, seaScene); }
      };
    });
    this.modalBox.querySelectorAll('[data-upgrade-hold]').forEach((b) => {
      b.onclick = () => {
        const lvl = state.ship.cargoUpgradeLevel || 0;
        const mult = getShipTierMultiplier(getShipClass(state).tier || 1);
        const cost = Math.round((170 + lvl * 140) * mult);
        if (lvl < 4 && state.gold >= cost) {
          state.gold -= cost;
          state.ship.cargoUpgradeLevel = lvl + 1;
          state.ship.cargoCapacity += 18;
          this.cb.audio.playBell();
          this.showToast(`Cale agrandie (+18 t, -${cost.toLocaleString('fr-FR')} Éc.) !`, 'good');
          this.cb.onSave?.();
          this.renderModal(state, seaScene);
        }
      };
    });
    this.modalBox.querySelectorAll('[data-upgrade-sails]').forEach((b) => {
      b.onclick = () => {
        const lvl = state.ship.sailUpgradeLevel || 0;
        const mult = getShipTierMultiplier(getShipClass(state).tier || 1);
        const cost = Math.round((190 + lvl * 160) * mult);
        if (lvl < 3 && state.gold >= cost) {
          state.gold -= cost;
          state.ship.sailUpgradeLevel = lvl + 1;
          this.cb.audio.playBell();
          this.showToast(`Voiles renforcées (+0.85 nds, -${cost.toLocaleString('fr-FR')} Éc.) !`, 'good');
          this.cb.onSave?.();
          this.renderModal(state, seaScene);
        }
      };
    });
    this.modalBox.querySelectorAll('[data-upgrade-hull]').forEach((b) => {
      b.onclick = () => {
        const lvl = state.ship.hullUpgradeLevel || 0;
        const mult = getShipTierMultiplier(getShipClass(state).tier || 1);
        const cost = Math.round((180 + lvl * 150) * mult);
        if (lvl < 3 && state.gold >= cost) {
          state.gold -= cost;
          state.ship.hullUpgradeLevel = lvl + 1;
          state.ship.maxHull += 25;
          state.ship.hull = Math.min(state.ship.maxHull, state.ship.hull + 25);
          this.cb.audio.playBell();
          this.showToast(`Doublage en chêne posé (+25 PV coque, -${cost.toLocaleString('fr-FR')} Éc.) !`, 'good');
          this.cb.onSave?.();
          this.renderModal(state, seaScene);
        }
      };
    });
    this.modalBox.querySelectorAll('[data-buy-cannon]').forEach((b) => {
      b.onclick = () => {
        const mult = getShipTierMultiplier(getShipClass(state).tier || 1);
        const cost = Math.round(120 * mult);
        if (state.ship.cannons < state.ship.maxCannons && state.gold >= cost) {
          state.gold -= cost;
          state.ship.cannons++;
          this.cb.audio.playBell();
          this.showToast(`Canon installé (${state.ship.cannons}/${state.ship.maxCannons}, -${cost.toLocaleString('fr-FR')} Éc.) !`, 'good');
          this.cb.onSave?.();
          this.renderModal(state, seaScene);
        }
      };
    });
    this.modalBox.querySelectorAll('[data-refill-ammo]').forEach((b) => {
      b.onclick = () => {
        const res = refillShipAmmo(state);
        if (res.ok) {
          this.cb.audio.playCoins();
          this.showToast(`🧨 Soute à munitions pleine (-${res.cost} Écus) !`, 'good');
          this.cb.onSave?.();
        } else {
          this.showToast(res.reason, 'warn');
        }
        this.renderModal(state, seaScene);
      };
    });
    this.modalBox.querySelectorAll('[data-buy-ship]').forEach((b) => {
      b.onclick = () => {
        const idx = Number(b.dataset.buyShip);
        const next = SHIP_CLASSES[idx];
        const curClass = getShipClass(state);
        const tradeIn = getShipTradeInValue(curClass);
        const netCost = next ? Math.max(0, next.cost - tradeIn) : Infinity;
        const reqRep = next?.reqRep || 0;
        if (!next || idx === state.shipClassIndex) return;
        if (Math.floor(state.reputation || 0) < reqRep) {
          this.showToast(`🔒 Réputation insuffisante (${Math.floor(state.reputation || 0)}/${reqRep} rép.).`, 'warn');
          return;
        }
        if (state.gold >= netCost) {
          state.gold -= netCost;
          state.shipClassIndex = idx;
          state.ship.name = next.name;
          state.ship.maxHull = next.maxHull + (state.ship.hullUpgradeLevel || 0) * 25;
          state.ship.hull = state.ship.maxHull;
          state.ship.cargoCapacity = next.maxCargo + (state.ship.cargoUpgradeLevel || 0) * 18;
          state.ship.maxCrew = next.maxCrew;
          state.ship.crew = Math.min(next.maxCrew, Math.max(state.ship.crew, Math.min(next.maxCrew, 16)));
          state.ship.maxCannons = next.maxCannons;
          state.ship.cannons = Math.min(next.maxCannons, Math.max(state.ship.cannons, next.role === 'warship' ? Math.ceil(next.maxCannons * 0.5) : 2));
          state.ship.maxProvisions = next.maxProvisions;
          state.ship.provisions = Math.min(next.maxProvisions, Math.max(state.ship.provisions, Math.round(next.maxProvisions * 0.6)));
          state.reputation += 25 + (next.tier || 1) * 5;
          const repriseMsg = tradeIn > 0 ? ` (reprise ${tradeIn.toLocaleString('fr-FR')} Éc.)` : '';
          addLog(state, `Mise à flot d’un nouveau vaisseau : ${next.name} (${next.roleLabel}, Niv. ${next.tier || 1}) — ${netCost.toLocaleString('fr-FR')} Éc. net${repriseMsg} !`);
          this.cb.audio.playBell();
          this.showToast(`⛵ Vous commandez désormais : ${next.name} !`, 'good');
          this.checkAndNotifyMissions(state);
          this.cb.onSave();
          this.renderModal(state, seaScene);
        }
      };
    });

    // Entrepôt, Événements & Pause
    this.modalBox.querySelectorAll('[data-wh-in]').forEach((b) => {
      b.onclick = () => { if (transferWarehouse(state, b.dataset.whIn, Number(b.dataset.qty), 'toWarehouse')) { this.cb.onSave?.(); this.renderModal(state, seaScene); } };
    });
    this.modalBox.querySelectorAll('[data-wh-out]').forEach((b) => {
      b.onclick = () => { if (transferWarehouse(state, b.dataset.whOut, Number(b.dataset.qty), 'toShip')) { this.cb.onSave?.(); this.renderModal(state, seaScene); } };
    });
    this.modalBox.querySelectorAll('[data-event-choice]').forEach((b) => {
      b.onclick = () => {
        const choice = this.activeEvent.choices[Number(b.dataset.eventChoice)];
        const result = choice.resolve(state);
        addLog(state, result.msg);
        this.closeModal();
        this.showToast(result.msg, result.tone);
        this.checkAndNotifyMissions(state);
      };
    });
    const saveBtn = this.modalBox.querySelector('[data-save]');
    if (saveBtn) saveBtn.onclick = () => { this.cb.onSave(); this.showToast('Partie sauvegardée.', 'good'); };
    const replayTutBtn = this.modalBox.querySelector('[data-replay-tutorial]');
    if (replayTutBtn) {
      replayTutBtn.onclick = () => {
        resetTutorial(state);
        this.cb.onTutorialReset?.();
        this.cb.onSave?.();
        this.closeModal();
        this.showToast('🎓 Tutoriel du 1ᵉʳ voyage relancé !', 'good');
      };
    }
    const mainMenuBtn = this.modalBox.querySelector('[data-main-menu]');
    if (mainMenuBtn) mainMenuBtn.onclick = () => { this.closeModal(); if (this.cb.onOpenMainMenu) this.cb.onOpenMainMenu(); };
    const resetBtn = this.modalBox.querySelector('[data-reset]');
    if (resetBtn) resetBtn.onclick = () => { this.closeModal(); this.cb.onReset(); };

    const pauseMuteBtn = this.modalBox.querySelector('[data-pause-mute]');
    if (pauseMuteBtn) {
      pauseMuteBtn.onclick = () => {
        if (this.cb.onMuteToggle) this.cb.onMuteToggle();
        this.renderModal(state, seaScene);
      };
    }
    const pauseZoomSlider = this.modalBox.querySelector('[data-pause-zoom]');
    if (pauseZoomSlider) {
      pauseZoomSlider.oninput = () => {
        const val = Number(pauseZoomSlider.value);
        if (this.cb.onZoomChange) this.cb.onZoomChange(val);
        const lbl = this.modalBox.querySelector('#pause-zoom-val');
        if (lbl) lbl.textContent = `×${(seaScene?.cameraZoom || val).toFixed(1)}`;
      };
    }
    const pauseEmailInput = this.modalBox.querySelector('#pause-creator-email');
    if (pauseEmailInput) {
      pauseEmailInput.onchange = () => {
        if (this.cb.setCreatorEmail) this.cb.setCreatorEmail(pauseEmailInput.value);
      };
    }
    this.modalBox.querySelectorAll('[data-pause-send]').forEach((b) => {
      b.onclick = () => {
        const to = this.modalBox.querySelector('#pause-creator-email')?.value || '';
        const subj = this.modalBox.querySelector('#pause-msg-subject')?.value || '';
        const msg = this.modalBox.querySelector('#pause-player-msg')?.value || '';
        const statusEl = this.modalBox.querySelector('#pause-msg-status');
        if (this.cb.onSendCreatorMessage) {
          const res = this.cb.onSendCreatorMessage(b.dataset.pauseSend, to, subj, msg);
          if (statusEl) {
            statusEl.textContent = res.msg;
            statusEl.style.color = res.ok ? '#1f6b3b' : '#9c2219';
          }
          this.showToast(res.msg, res.ok ? 'good' : 'warn');
        }
      };
    });

    this.modalBox.querySelectorAll('[data-upload-asset]').forEach((input) => {
      input.onchange = () => {
        const file = input.files?.[0];
        if (!file) return;
        loadCustomAssetFile(input.dataset.uploadAsset, file, (ok) => {
          this.showToast(ok ? `Sprite ${file.name} chargé !` : 'Erreur de chargement.', ok ? 'good' : 'bad');
          this.renderModal(state, seaScene);
        });
      };
    });
  }
}
