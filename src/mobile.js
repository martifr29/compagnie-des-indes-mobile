// ============================================================================
// CONTRÔLES TACTILES MOBILES — PORT (JOYSTICK), MER, ARÈNE 2D & TIROIR ☰
// ============================================================================

export function isMobileMode() {
  if (typeof window === 'undefined') return false;
  try {
    const qp = new URLSearchParams(window.location.search);
    if (qp.get('mobile') === '1') return true;
    if (qp.get('mobile') === '0') return false;
  } catch {}
  const coarse = Boolean(window.matchMedia && window.matchMedia('(pointer: coarse)').matches);
  const narrow = window.innerWidth <= 960 || window.innerHeight <= 520;
  return coarse || narrow || 'ontouchstart' in window;
}

export function initMobileControls({ canvas, keys, callbacks }) {
  const mobile = isMobileMode();
  document.body.classList.toggle('is-mobile', mobile);

  const root = document.getElementById('mobile-controls');
  const drawerBackdrop = document.getElementById('mobile-drawer-backdrop');
  const drawerBtn = document.getElementById('btn-mobile-drawer');
  const drawerCloseBtn = document.getElementById('btn-mobile-drawer-close');
  const rotateBanner = document.getElementById('mobile-rotate-banner');
  const rotateClose = document.getElementById('btn-rotate-dismiss');
  const chatBox = document.getElementById('mp-chat-box');
  const chatToggle = document.getElementById('btn-chat-toggle');

  let rotateDismissed = false;
  let lastSceneKey = '';

  // Replier le chat par défaut sur mobile pour ne pas masquer le navire
  if (mobile && chatBox && !chatBox.classList.contains('collapsed')) {
    chatBox.classList.add('collapsed');
    if (chatToggle) chatToggle.textContent = '▸';
  }

  // Bouton tiroir ☰
  const closeDrawer = () => drawerBackdrop?.classList.add('hidden');
  const toggleDrawer = () => drawerBackdrop?.classList.toggle('hidden');
  drawerBtn?.addEventListener('click', (e) => { e.stopPropagation(); toggleDrawer(); });
  drawerCloseBtn?.addEventListener('click', closeDrawer);
  drawerBackdrop?.addEventListener('click', (e) => {
    if (e.target === drawerBackdrop) closeDrawer();
  });
  document.querySelectorAll('[data-mobile-menu]').forEach((btn) => {
    btn.addEventListener('click', () => {
      closeDrawer();
      callbacks.onMenuAction?.(btn.dataset.mobileMenu);
    });
  });

  rotateClose?.addEventListener('click', () => {
    rotateDismissed = true;
    rotateBanner?.classList.add('hidden');
  });

  // Helper pour maintenir une touche virtuelle tant que le doigt appuie
  const bindHoldKey = (el, keyCodes) => {
    if (!el) return;
    const codes = Array.isArray(keyCodes) ? keyCodes : [keyCodes];
    let activePointer = null;
    const down = (e) => {
      e.preventDefault();
      e.stopPropagation();
      activePointer = e.pointerId;
      el.classList.add('pressed');
      codes.forEach((c) => keys.add(c));
      try { el.setPointerCapture(e.pointerId); } catch {}
    };
    const up = (e) => {
      if (activePointer !== null && e.pointerId !== activePointer) return;
      activePointer = null;
      el.classList.remove('pressed');
      codes.forEach((c) => keys.delete(c));
    };
    el.addEventListener('pointerdown', down);
    el.addEventListener('pointerup', up);
    el.addEventListener('pointercancel', up);
    el.addEventListener('lostpointercapture', up);
  };

  // Joystick virtuel (Port)
  const joyBase = document.getElementById('mobile-joystick');
  const joyKnob = document.getElementById('mobile-joystick-knob');
  if (joyBase && joyKnob) {
    let joyPointer = null;
    const joyKeys = ['KeyW', 'KeyS', 'KeyA', 'KeyD'];
    const clearJoy = () => {
      joyKeys.forEach((k) => keys.delete(k));
      joyKnob.style.transform = 'translate(0px, 0px)';
    };
    const updateJoy = (clientX, clientY) => {
      const rect = joyBase.getBoundingClientRect();
      const cx = rect.left + rect.width / 2;
      const cy = rect.top + rect.height / 2;
      const maxR = Math.max(24, rect.width * 0.36);
      const dx = clientX - cx;
      const dy = clientY - cy;
      const dist = Math.hypot(dx, dy);
      const scale = dist > maxR ? maxR / dist : 1;
      const nx = dx * scale;
      const ny = dy * scale;
      joyKnob.style.transform = `translate(${nx.toFixed(1)}px, ${ny.toFixed(1)}px)`;
      const dead = maxR * 0.28;
      if (dy < -dead) keys.add('KeyW'); else keys.delete('KeyW');
      if (dy > dead) keys.add('KeyS'); else keys.delete('KeyS');
      if (dx < -dead) keys.add('KeyA'); else keys.delete('KeyA');
      if (dx > dead) keys.add('KeyD'); else keys.delete('KeyD');
    };
    joyBase.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      e.stopPropagation();
      joyPointer = e.pointerId;
      try { joyBase.setPointerCapture(e.pointerId); } catch {}
      updateJoy(e.clientX, e.clientY);
    });
    joyBase.addEventListener('pointermove', (e) => {
      if (e.pointerId !== joyPointer) return;
      e.preventDefault();
      updateJoy(e.clientX, e.clientY);
    });
    const endJoy = (e) => {
      if (e.pointerId !== joyPointer) return;
      joyPointer = null;
      clearJoy();
    };
    joyBase.addEventListener('pointerup', endJoy);
    joyBase.addEventListener('pointercancel', endJoy);
    joyBase.addEventListener('lostpointercapture', endJoy);
  }

  // Bindings Port
  document.getElementById('btn-m-interact')?.addEventListener('click', (e) => {
    e.stopPropagation();
    callbacks.onInteract?.();
  });

  // Bindings Mer
  bindHoldKey(document.getElementById('btn-m-sea-left'), 'KeyA');
  bindHoldKey(document.getElementById('btn-m-sea-right'), 'KeyD');
  document.getElementById('btn-m-sea-sail-up')?.addEventListener('click', (e) => { e.stopPropagation(); callbacks.onSeaSailDelta?.(+1); });
  document.getElementById('btn-m-sea-sail-down')?.addEventListener('click', (e) => { e.stopPropagation(); callbacks.onSeaSailDelta?.(-1); });
  document.getElementById('btn-m-sea-ch')?.addEventListener('click', (e) => { e.stopPropagation(); callbacks.onToggleCloseHauled?.(); });
  document.getElementById('btn-m-sea-ff')?.addEventListener('click', (e) => { e.stopPropagation(); callbacks.onToggleFalseFlag?.(); });
  document.getElementById('btn-m-sea-engage')?.addEventListener('click', (e) => { e.stopPropagation(); callbacks.onSeaEngage?.(); });
  document.getElementById('btn-m-sea-dock')?.addEventListener('click', (e) => { e.stopPropagation(); callbacks.onSeaDock?.(); });
  document.getElementById('btn-m-zoom-in')?.addEventListener('click', (e) => { e.stopPropagation(); callbacks.onZoom?.(+0.35); });
  document.getElementById('btn-m-zoom-out')?.addEventListener('click', (e) => { e.stopPropagation(); callbacks.onZoom?.(-0.35); });

  // Bindings Arène de Combat 2D
  bindHoldKey(document.getElementById('btn-m-btl-left'), 'KeyA');
  bindHoldKey(document.getElementById('btn-m-btl-right'), 'KeyD');
  document.getElementById('btn-m-btl-sail-up')?.addEventListener('click', (e) => { e.stopPropagation(); callbacks.onBattleSailDelta?.(+1); });
  document.getElementById('btn-m-btl-sail-down')?.addEventListener('click', (e) => { e.stopPropagation(); callbacks.onBattleSailDelta?.(-1); });
  document.getElementById('btn-m-fire-port')?.addEventListener('click', (e) => { e.stopPropagation(); callbacks.onBattleFire?.('left', false); });
  document.getElementById('btn-m-fire-stbd')?.addEventListener('click', (e) => { e.stopPropagation(); callbacks.onBattleFire?.('right', false); });
  document.getElementById('btn-m-fire-test')?.addEventListener('click', (e) => { e.stopPropagation(); callbacks.onBattleFire?.(null, true); });
  document.getElementById('btn-m-btl-board')?.addEventListener('click', (e) => { e.stopPropagation(); callbacks.onBattleBoard?.(); });
  document.getElementById('btn-m-btl-fire')?.addEventListener('click', (e) => { e.stopPropagation(); callbacks.onBattleFightFire?.(); });
  document.getElementById('btn-m-btl-pump')?.addEventListener('click', (e) => { e.stopPropagation(); callbacks.onBattlePump?.(); });
  document.getElementById('btn-m-btl-pause')?.addEventListener('click', (e) => { e.stopPropagation(); callbacks.onBattlePause?.(); });
  document.querySelectorAll('[data-m-ammo]').forEach((btn) => {
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      callbacks.onBattleAmmo?.(btn.dataset.mAmmo);
    });
  });

  // Pinch-to-zoom sur le canvas (mer & arène 2D)
  if (canvas) {
    let pinchDist = null;
    canvas.addEventListener('touchstart', (e) => {
      if (e.touches.length === 2) {
        const dx = e.touches[0].clientX - e.touches[1].clientX;
        const dy = e.touches[0].clientY - e.touches[1].clientY;
        pinchDist = Math.hypot(dx, dy);
      }
    }, { passive: true });
    canvas.addEventListener('touchmove', (e) => {
      if (e.touches.length === 2 && pinchDist !== null) {
        e.preventDefault();
        const dx = e.touches[0].clientX - e.touches[1].clientX;
        const dy = e.touches[0].clientY - e.touches[1].clientY;
        const nextDist = Math.hypot(dx, dy);
        const diff = nextDist - pinchDist;
        if (Math.abs(diff) > 10) {
          callbacks.onZoom?.(diff > 0 ? 0.16 : -0.16);
          pinchDist = nextDist;
        }
      }
    }, { passive: false });
    canvas.addEventListener('touchend', () => { pinchDist = null; }, { passive: true });
  }

  // Mise à jour dynamique à chaque frame / redimensionnement
  const portPad = document.getElementById('m-pad-port');
  const seaPad = document.getElementById('m-pad-sea');
  const btlPad = document.getElementById('m-pad-battle');
  const btnInteract = document.getElementById('btn-m-interact');
  const btnSeaEngage = document.getElementById('btn-m-sea-engage');
  const btnSeaDock = document.getElementById('btn-m-sea-dock');
  const btnSeaCh = document.getElementById('btn-m-sea-ch');
  const btnSeaFf = document.getElementById('btn-m-sea-ff');
  const btnFirePort = document.getElementById('btn-m-fire-port');
  const btnFireStbd = document.getElementById('btn-m-fire-stbd');
  const btnBoard = document.getElementById('btn-m-btl-board');
  const btnFightFire = document.getElementById('btn-m-btl-fire');
  const btnPump = document.getElementById('btn-m-btl-pump');

  let wasMobile = mobile;
  const syncClass = () => {
    const active = isMobileMode();
    document.body.classList.toggle('is-mobile', active);
    if (active && !wasMobile && chatBox && !chatBox.classList.contains('collapsed')) {
      chatBox.classList.add('collapsed');
      if (chatToggle) chatToggle.textContent = '▸';
    }
    wasMobile = active;
    return active;
  };
  window.addEventListener('resize', syncClass);
  window.addEventListener('orientationchange', syncClass);

  return {
    isMobile: () => syncClass(),
    update({ started, modalOpen, scene, battle, portScene, seaScene, state }) {
      const active = document.body.classList.contains('is-mobile');
      if (!root) return;
      const showControls = active && started && !modalOpen;
      root.classList.toggle('hidden', !showControls);

      if (rotateBanner) {
        const isPortraitNarrow = active && window.innerHeight > window.innerWidth && window.innerWidth <= 760;
        rotateBanner.classList.toggle('hidden', !showControls || !battle || !isPortraitNarrow || rotateDismissed);
      }

      if (!showControls) return;

      const mode = battle ? 'battle' : scene === 'sea' ? 'sea' : 'port';
      if (mode !== lastSceneKey) {
        lastSceneKey = mode;
        portPad?.classList.toggle('hidden', mode !== 'port');
        seaPad?.classList.toggle('hidden', mode !== 'sea');
        btlPad?.classList.toggle('hidden', mode !== 'battle');
      }

      if (mode === 'port' && btnInteract) {
        const canInt = Boolean(portScene?.nearbyInteractable);
        btnInteract.classList.toggle('hidden', !canInt);
        if (canInt) btnInteract.textContent = `✋ ${portScene.nearbyInteractable.label || 'Ouvrir'}`;
      }

      if (mode === 'sea') {
        const hasTarget = Boolean(seaScene?.engageTarget);
        const hasPort = Boolean(seaScene?.nearbyPort);
        btnSeaEngage?.classList.toggle('hidden', !hasTarget);
        btnSeaDock?.classList.toggle('hidden', !hasPort);
        btnSeaCh?.classList.toggle('active', Boolean(seaScene?.closeHauledMode));
        btnSeaFf?.classList.toggle('active', Boolean(state?.falseFlag));
      }

      if (mode === 'battle' && battle?.player) {
        const p = battle.player;
        const rl = p.reloadLeft || 0;
        const rr = p.reloadRight || 0;
        if (btnFirePort) {
          btnFirePort.textContent = rl > 0 ? `◀ ${rl.toFixed(1)}s` : '◀ Bâbord';
          btnFirePort.classList.toggle('reloading', rl > 0);
        }
        if (btnFireStbd) {
          btnFireStbd.textContent = rr > 0 ? `${rr.toFixed(1)}s ▶` : 'Tribord ▶';
          btnFireStbd.classList.toggle('reloading', rr > 0);
        }
        document.querySelectorAll('[data-m-ammo]').forEach((b) => {
          b.classList.toggle('active', (p.ammo || 'boulet') === b.dataset.mAmmo);
        });
        if (btnBoard && battle.enemy && !battle.isSiege) {
          const dist = Math.hypot(battle.enemy.x - p.x, battle.enemy.y - p.y);
          btnBoard.classList.toggle('hidden', dist > 230 || battle.finished);
        } else {
          btnBoard?.classList.add('hidden');
        }
        if (btnFightFire) btnFightFire.classList.toggle('active', Boolean(p.fightingFire));
        if (btnPump) btnPump.classList.toggle('active', Boolean(p.pumping));
      }
    },
  };
}
