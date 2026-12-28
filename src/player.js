// ============================================================================
// SCÈNE PORT — VILLE FORTIFIÉE (LA ROCHELLE / VAUBAN) & NAVIGATEUR 4 DIR.
// ============================================================================

import { ASSETS, PORTS_BY_ID, drawNationFlag, getPortOwner } from './config.js';
import { drawCaravelSprite } from './ship.js';

export const PORT_WORLD = {
  width: 1200,
  height: 760,
  quayBottomY: 500, // Au-dessous de Y=500 : bassin portuaire / océan
};

export function createPortScene() {
  const buildings = [
    {
      id: 'bourse',
      name: 'La Bourse',
      subtitle: 'Marché & Contrats',
      x: 150,
      y: 175,
      w: 195,
      h: 125,
      roofColor: '#8d3625',
      trimColor: '#d9b563',
      doorX: 247,
      doorY: 312,
    },
    {
      id: 'taverne',
      name: 'La Taverne',
      subtitle: 'Équipage, Vivres & Rumeurs',
      x: 455,
      y: 165,
      w: 185,
      h: 125,
      roofColor: '#6f3e24',
      trimColor: '#c9a14a',
      doorX: 548,
      doorY: 302,
    },
    {
      id: 'chantier',
      name: 'Chantier Naval',
      subtitle: 'Coque, Cale, Canons & Flotte',
      x: 750,
      y: 175,
      w: 215,
      h: 130,
      roofColor: '#4c5661',
      trimColor: '#b99352',
      doorX: 857,
      doorY: 317,
    },
    {
      id: 'entrepot',
      name: 'Entrepôt',
      subtitle: 'Stockage (Port d’attache)',
      x: 160,
      y: 355,
      w: 165,
      h: 98,
      roofColor: '#7a4a2b',
      trimColor: '#b89452',
      doorX: 242,
      doorY: 462,
      homeOnly: true,
    },
  ];

  // Position de la caravelle amarrée au quai central
  const shipDock = {
    id: 'caravelle',
    name: 'Votre Navire',
    subtitle: 'Prendre la mer',
    x: 610,
    y: 562,
    interactX: 610,
    interactY: 486,
    radius: 78,
  };

  // Mouettes animées pour la vie du port
  const seagulls = Array.from({ length: 6 }, (_, i) => ({
    x: 150 + i * 190,
    y: 120 + (i % 3) * 180,
    vx: 22 + Math.random() * 18,
    vy: (Math.random() - 0.5) * 14,
    phase: Math.random() * Math.PI * 2,
  }));

  // Caisses et tonneaux décoratifs sur les quais
  const props = [
    { x: 375, y: 468, type: 'barrels' },
    { x: 405, y: 472, type: 'crate' },
    { x: 745, y: 465, type: 'barrels' },
    { x: 778, y: 470, type: 'crate' },
    { x: 965, y: 455, type: 'barrels' },
    { x: 398, y: 318, type: 'lamp' },
    { x: 705, y: 318, type: 'lamp' },
  ];

  const player = {
    x: 545,
    y: 418,
    radius: 15,
    speed: 195,
    dir: 'down', // 'down' | 'up' | 'left' | 'right'
    walkCycle: 0,
    moving: false,
    stepTimer: 0,
    targetPoint: null, // Pour déplacement au clic souris
    targetInteractId: null,
  };

  return {
    buildings,
    shipDock,
    seagulls,
    props,
    player,
    nearbyInteractable: null,
    time: 0,
  };
}

export function resetPlayerAtQuay(portScene) {
  portScene.player.x = 590;
  portScene.player.y = 385;
  portScene.player.dir = 'down';
  portScene.player.targetPoint = null;
  portScene.player.targetInteractId = null;
}

export function getPortInteractables(portScene, state) {
  const isHome = state.currentPortId === state.homePortId;
  const list = portScene.buildings
    .filter((b) => !b.homeOnly || isHome)
    .map((b) => ({
      id: b.id,
      name: b.name,
      subtitle: b.subtitle,
      x: b.doorX,
      y: b.doorY,
      rect: { x: b.x, y: b.y, w: b.w, h: b.h },
      radius: 68,
    }));

  list.push({
    id: 'caravelle',
    name: state.ship.name,
    subtitle: 'Embarquer & Prendre la Mer',
    x: portScene.shipDock.interactX,
    y: portScene.shipDock.interactY,
    rect: { x: portScene.shipDock.x - 66, y: portScene.shipDock.y - 36, w: 132, h: 72 },
    radius: 82,
  });

  return list;
}

export function handlePortClick(portScene, state, worldX, worldY, onInteract) {
  const items = getPortInteractables(portScene, state);
  for (const item of items) {
    const r = item.rect;
    if (worldX >= r.x - 10 && worldX <= r.x + r.w + 10 && worldY >= r.y - 10 && worldY <= r.y + r.h + 10) {
      const dist = Math.hypot(portScene.player.x - item.x, portScene.player.y - item.y);
      if (dist <= item.radius + 35) {
        onInteract(item.id);
      } else {
        portScene.player.targetPoint = { x: item.x, y: item.y };
        portScene.player.targetInteractId = item.id;
      }
      return;
    }
  }
  // Sinon, marcher vers l'endroit cliqué sur le quai
  if (worldY < PORT_WORLD.quayBottomY - 12 && worldY > 110 && worldX > 75 && worldX < PORT_WORLD.width - 75) {
    portScene.player.targetPoint = { x: worldX, y: worldY };
    portScene.player.targetInteractId = null;
  }
}

export function updatePortScene(portScene, state, keys, dt, audio, onInteract) {
  portScene.time += dt;
  const p = portScene.player;

  // Entrées clavier (ZQSD + WASD + Flèches)
  let dx = 0;
  let dy = 0;
  if (keys.has('KeyZ') || keys.has('KeyW') || keys.has('ArrowUp')) dy -= 1;
  if (keys.has('KeyS') || keys.has('ArrowDown')) dy += 1;
  if (keys.has('KeyQ') || keys.has('KeyA') || keys.has('ArrowLeft')) dx -= 1;
  if (keys.has('KeyD') || keys.has('ArrowRight')) dx += 1;

  if (dx !== 0 || dy !== 0) {
    p.targetPoint = null;
    p.targetInteractId = null;
  } else if (p.targetPoint) {
    const tx = p.targetPoint.x - p.x;
    const ty = p.targetPoint.y - p.y;
    const dist = Math.hypot(tx, ty);
    if (dist < 12) {
      const trigger = p.targetInteractId;
      p.targetPoint = null;
      p.targetInteractId = null;
      if (trigger && onInteract) onInteract(trigger);
    } else {
      dx = tx / dist;
      dy = ty / dist;
    }
  }

  p.moving = dx !== 0 || dy !== 0;
  if (p.moving) {
    const len = Math.hypot(dx, dy) || 1;
    dx /= len;
    dy /= len;

    if (Math.abs(dx) > Math.abs(dy)) {
      p.dir = dx < 0 ? 'left' : 'right';
    } else {
      p.dir = dy < 0 ? 'up' : 'down';
    }

    const nextX = p.x + dx * p.speed * dt;
    const nextY = p.y + dy * p.speed * dt;

    if (!collidesPort(nextX, p.y, portScene, state)) p.x = nextX;
    if (!collidesPort(p.x, nextY, portScene, state)) p.y = nextY;

    p.walkCycle += dt * 9;
    p.stepTimer -= dt;
    if (p.stepTimer <= 0) {
      p.stepTimer = 0.34;
      if (audio) audio.playStep();
    }
  }

  // Détection de l'élément interactif le plus proche
  const interactables = getPortInteractables(portScene, state);
  let nearest = null;
  let nearestDist = Infinity;
  for (const item of interactables) {
    const d = Math.hypot(p.x - item.x, p.y - item.y);
    if (d <= item.radius && d < nearestDist) {
      nearest = item;
      nearestDist = d;
    }
  }
  portScene.nearbyInteractable = nearest;

  // Mouettes
  for (const g of portScene.seagulls) {
    g.x += g.vx * dt;
    g.y += g.vy * dt;
    g.phase += dt * 6;
    if (g.x > PORT_WORLD.width + 60) g.x = -60;
    if (g.y < 30 || g.y > PORT_WORLD.height - 30) g.vy *= -1;
  }
}

function collidesPort(x, y, portScene, state) {
  const r = portScene.player.radius;
  // Limites des remparts et du bord du quai
  if (x - r < 72 || x + r > PORT_WORLD.width - 72) return true;
  if (y - r < 118 || y + r > PORT_WORLD.quayBottomY - 10) return true;

  const isHome = state.currentPortId === state.homePortId;
  for (const b of portScene.buildings) {
    if (b.homeOnly && !isHome) continue;
    if (x + r > b.x + 6 && x - r < b.x + b.w - 6 && y + r > b.y + 12 && y - r < b.y + b.h - 4) {
      return true;
    }
  }
  return false;
}

// ============================================================================
// RENDU DE LA SCÈNE PORT (Fortifications La Rochelle + Sprites ou Procédural)
// ============================================================================

export function getPortViewportTransform(canvas) {
  const scaleX = canvas.width / PORT_WORLD.width;
  const scaleY = canvas.height / PORT_WORLD.height;
  const scale = Math.max(scaleX, scaleY);
  const offsetX = (canvas.width - PORT_WORLD.width * scale) * 0.5;
  const offsetY = (canvas.height - PORT_WORLD.height * scale) * 0.5;
  return { scale, offsetX, offsetY };
}

export function renderPortScene(ctx, canvas, portScene, state) {
  const { scale, offsetX, offsetY } = getPortViewportTransform(canvas);
  const port = PORTS_BY_ID[state.currentPortId] || PORTS_BY_ID.la_rochelle;
  const t = portScene.time;

  ctx.save();
  ctx.fillStyle = '#0d2b40';
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  ctx.translate(offsetX, offsetY);
  ctx.scale(scale, scale);

  // 1. Fond : image custom carte_port_ocean.jpg si fournie, sinon port Vauban procédural
  if (ASSETS.carte_port_ocean.loaded && ASSETS.carte_port_ocean.img) {
    ctx.drawImage(ASSETS.carte_port_ocean.img, 0, 0, PORT_WORLD.width, PORT_WORLD.height);
    // Léger voile d'harmonisation sur le bassin
    ctx.fillStyle = 'rgba(13, 45, 68, 0.14)';
    ctx.fillRect(0, PORT_WORLD.quayBottomY, PORT_WORLD.width, PORT_WORLD.height - PORT_WORLD.quayBottomY);
  } else {
    drawProceduralHarborBackground(ctx, port, t);
  }

  // 2. Bâtiments interactifs
  const isHome = state.currentPortId === state.homePortId;
  for (const b of portScene.buildings) {
    if (b.homeOnly && !isHome) continue;
    const isNear = portScene.nearbyInteractable?.id === b.id;
    drawPortBuilding(ctx, b, isNear, port.roofColor);
  }

  // 3. Accessoires de quai (tonneaux, caisses, lanternes)
  for (const pr of portScene.props) {
    drawQuayProp(ctx, pr, t);
  }

  // 4. Caravelle amarrée (sprite sans voiles)
  const dock = portScene.shipDock;
  const bobY = Math.sin(t * 2.1) * 3.2;
  const bobAngle = Math.sin(t * 1.4) * 0.03;

  // Cordages d'amarrage vers le quai
  ctx.strokeStyle = '#6e5233';
  ctx.lineWidth = 2.2;
  ctx.beginPath();
  ctx.moveTo(dock.x - 42, PORT_WORLD.quayBottomY - 6);
  ctx.lineTo(dock.x - 36, dock.y + bobY - 12);
  ctx.moveTo(dock.x + 42, PORT_WORLD.quayBottomY - 6);
  ctx.lineTo(dock.x + 36, dock.y + bobY - 12);
  ctx.stroke();

  // Halo d'embarquement si le joueur est proche
  if (portScene.nearbyInteractable?.id === 'caravelle') {
    ctx.save();
    ctx.strokeStyle = 'rgba(245, 206, 108, 0.85)';
    ctx.lineWidth = 3;
    ctx.setLineDash([7, 5]);
    ctx.beginPath();
    ctx.ellipse(dock.x, dock.y + bobY, 72, 34, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }

  // Sillage doux & reflet ondulé de la coque dans le bassin
  ctx.save();
  const reflGrad = ctx.createRadialGradient(dock.x, dock.y + bobY + 14, 6, dock.x, dock.y + bobY + 14, 62);
  reflGrad.addColorStop(0, 'rgba(6, 20, 32, 0.45)');
  reflGrad.addColorStop(1, 'rgba(6, 20, 32, 0)');
  ctx.fillStyle = reflGrad;
  ctx.beginPath();
  ctx.ellipse(dock.x + Math.sin(t * 1.8) * 2.5, dock.y + bobY + 18, 56, 20, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = 'rgba(210, 238, 250, 0.30)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.ellipse(dock.x, dock.y + bobY + 4, 62 + Math.sin(t * 2.4) * 3, 24, 0, 0, Math.PI * 2);
  ctx.stroke();
  ctx.restore();

  // Drapeaux nationaux flottant sur les remparts du port
  const portOwner = getPortOwner(state, port.id);
  for (const fx of [112, PORT_WORLD.width - 134]) {
    ctx.strokeStyle = '#3b2412';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(fx, 118);
    ctx.lineTo(fx, 68);
    ctx.stroke();
    drawNationFlag(ctx, fx + 1, 69, 34, 22, portOwner, t * 4.2 + fx);
  }

  drawCaravelSprite(ctx, dock.x, dock.y + bobY, bobAngle, 0, state.shipClassIndex, 1.25, state.nationId, t, state.ship.cannons);

  // 5. Marqueur de destination souris
  if (portScene.player.targetPoint) {
    const tp = portScene.player.targetPoint;
    ctx.strokeStyle = 'rgba(235, 198, 108, 0.75)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(tp.x, tp.y, 8 + Math.sin(t * 8) * 2.5, 0, Math.PI * 2);
    ctx.stroke();
  }

  // 6. Navigateur (joueur 4 directions)
  drawNavigator(ctx, portScene.player);

  // 7. Mouettes en vol
  for (const g of portScene.seagulls) {
    const wing = Math.sin(g.phase) * 5;
    ctx.strokeStyle = 'rgba(255, 252, 244, 0.85)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(g.x - 8, g.y + wing);
    ctx.quadraticCurveTo(g.x - 3, g.y - 4, g.x, g.y);
    ctx.quadraticCurveTo(g.x + 3, g.y - 4, g.x + 8, g.y + wing);
    ctx.stroke();
  }

  // 8. Infobulle d'interaction [E] au-dessus de l'objet proche
  if (portScene.nearbyInteractable) {
    const near = portScene.nearbyInteractable;
    const label = `[E] ${near.name} — ${near.subtitle}`;
    ctx.font = 'bold 13px Georgia, serif';
    const textW = ctx.measureText(label).width;
    const bx = Math.max(20, Math.min(PORT_WORLD.width - textW - 44, near.x - textW / 2 - 12));
    const by = near.y - 54 + Math.sin(t * 5) * 2.5;

    ctx.fillStyle = 'rgba(34, 22, 13, 0.92)';
    ctx.strokeStyle = '#d9b15a';
    ctx.lineWidth = 1.8;
    roundRect(ctx, bx, by, textW + 24, 30, 5);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#faeccc';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText(label, bx + 12, by + 15);
  }

  ctx.restore();
}

function portHash(seed) {
  const x = Math.sin(seed * 91.7 + 157.3) * 43758.5453;
  return x - Math.floor(x);
}

function drawProceduralHarborBackground(ctx, port, t) {
  // Bassin océanique (sud) avec profondeur émeraude -> bleu cobalt
  const waterGrad = ctx.createLinearGradient(0, PORT_WORLD.quayBottomY, 0, PORT_WORLD.height);
  waterGrad.addColorStop(0, '#1e6e7a');
  waterGrad.addColorStop(0.22, '#15546b');
  waterGrad.addColorStop(0.65, '#0e3c54');
  waterGrad.addColorStop(1, '#082334');
  ctx.fillStyle = waterGrad;
  ctx.fillRect(0, PORT_WORLD.quayBottomY - 12, PORT_WORLD.width, PORT_WORLD.height - PORT_WORLD.quayBottomY + 12);

  // Ombre d'occlusion profonde projetée par le mur du quai dans l'eau
  const wallShadow = ctx.createLinearGradient(0, PORT_WORLD.quayBottomY, 0, PORT_WORLD.quayBottomY + 46);
  wallShadow.addColorStop(0, 'rgba(4, 14, 22, 0.58)');
  wallShadow.addColorStop(1, 'rgba(4, 14, 22, 0)');
  ctx.fillStyle = wallShadow;
  ctx.fillRect(0, PORT_WORLD.quayBottomY, PORT_WORLD.width, 46);

  // Caustiques solaires scintillantes dans le bassin peu profond
  ctx.save();
  ctx.strokeStyle = 'rgba(176, 238, 250, 0.14)';
  ctx.lineWidth = 2.0;
  for (let row = 0; row < 8; row++) {
    const wy = PORT_WORLD.quayBottomY + 20 + row * 31;
    for (let col = 0; col < 12; col++) {
      const wx = ((col * 128 + t * (10 + (row % 3) * 4) + (row % 2) * 58) % (PORT_WORLD.width + 120)) - 60;
      const sway = Math.sin(t * 1.6 + col + row) * 3.5;
      ctx.beginPath();
      ctx.moveTo(wx, wy + sway * 0.4);
      ctx.quadraticCurveTo(wx + 19, wy - 4.5 + sway, wx + 38, wy + sway * 0.3);
      ctx.stroke();
    }
  }
  ctx.restore();

  // Écume douce venant lécher le mur du quai
  ctx.strokeStyle = 'rgba(226, 248, 255, 0.34)';
  ctx.lineWidth = 2.2 + Math.sin(t * 2.2) * 0.8;
  ctx.beginPath();
  for (let x = 40; x <= PORT_WORLD.width - 40; x += 28) {
    const fy = PORT_WORLD.quayBottomY + 8 + Math.sin(t * 2.1 + x * 0.04) * 2.4;
    if (x === 40) ctx.moveTo(x, fy);
    else ctx.lineTo(x, fy);
  }
  ctx.stroke();

  // Esplanade pavée du port (teinte adaptée au climat du port)
  const quayGrad = ctx.createLinearGradient(0, 0, 0, PORT_WORLD.quayBottomY);
  const baseQuay = port.quayTint || '#cfc0a5';
  quayGrad.addColorStop(0, baseQuay);
  quayGrad.addColorStop(0.74, baseQuay);
  quayGrad.addColorStop(0.95, '#9d8e75');
  quayGrad.addColorStop(1, '#756854');
  ctx.fillStyle = quayGrad;
  ctx.fillRect(0, 0, PORT_WORLD.width, PORT_WORLD.quayBottomY);

  // Pavés anciens en quinconce (variations chaudes/froides déterministes)
  const rowH = 22;
  const colW = 40;
  for (let y = 108, row = 0; y < PORT_WORLD.quayBottomY - 12; y += rowH, row++) {
    const off = (row % 2) * (colW / 2);
    for (let x = 56 - off, col = 0; x < PORT_WORLD.width - 56; x += colW, col++) {
      const n = portHash(row * 31.7 + col * 17.1 + port.name.length);
      if (n > 0.62) {
        ctx.fillStyle = `rgba(255, 246, 224, ${(n - 0.62) * 0.28})`;
        ctx.fillRect(x + 1, y + 1, colW - 2, rowH - 2);
      } else if (n < 0.34) {
        ctx.fillStyle = `rgba(68, 52, 34, ${(0.34 - n) * 0.24})`;
        ctx.fillRect(x + 1, y + 1, colW - 2, rowH - 2);
      }
      ctx.strokeStyle = 'rgba(72, 56, 38, 0.14)';
      ctx.lineWidth = 0.85;
      ctx.strokeRect(x, y, colW, rowH);
    }
  }

  // Grand axe dallé clair vers le quai d'embarquement
  const pathGrad = ctx.createLinearGradient(540, 0, 675, 0);
  pathGrad.addColorStop(0, 'rgba(235, 223, 198, 0.16)');
  pathGrad.addColorStop(0.5, 'rgba(244, 232, 206, 0.42)');
  pathGrad.addColorStop(1, 'rgba(235, 223, 198, 0.16)');
  ctx.fillStyle = pathGrad;
  ctx.fillRect(538, 295, 139, PORT_WORLD.quayBottomY - 305);

  // Palmiers côtiers pour les ports tropicaux (Dakar, La Havane, Vera Cruz)
  if (port.climate === 'tropical') {
    [[118, 145], [1082, 145], [1080, 425], [102, 425]].forEach(([px, py]) => {
      ctx.save();
      ctx.translate(px, py);
      ctx.fillStyle = 'rgba(18, 14, 10, 0.26)';
      ctx.beginPath();
      ctx.ellipse(10, 12, 25, 13, 0, 0, Math.PI * 2);
      ctx.fill();
      for (let i = 0; i < 8; i++) {
        const a = (i * Math.PI * 2) / 8 + Math.sin(t * 1.4 + px) * 0.05;
        ctx.fillStyle = i % 2 === 0 ? '#2b6735' : '#3d8649';
        ctx.beginPath();
        ctx.ellipse(Math.cos(a) * 14, Math.sin(a) * 14, 16, 4.8, a, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.fillStyle = '#5c3c1e';
      ctx.beginPath();
      ctx.arc(0, 0, 4.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    });
  }

  // Ombre chaude de fin d'après-midi projetée par les remparts sur l'esplanade
  const rampShadow = ctx.createLinearGradient(0, 108, 0, 148);
  rampShadow.addColorStop(0, 'rgba(24, 16, 10, 0.34)');
  rampShadow.addColorStop(1, 'rgba(24, 16, 10, 0)');
  ctx.fillStyle = rampShadow;
  ctx.fillRect(68, 108, PORT_WORLD.width - 136, 40);

  // Remparts fortifiés (style Vauban / La Rochelle) au nord, ouest, est
  drawVaubanRamparts(ctx, port);

  // Bordure de quai en pierre de taille + bande d'algues/humidité marine
  ctx.fillStyle = '#857966';
  ctx.fillRect(50, PORT_WORLD.quayBottomY - 14, PORT_WORLD.width - 100, 16);
  ctx.strokeStyle = 'rgba(42, 34, 24, 0.35)';
  ctx.lineWidth = 1.2;
  for (let sx = 50; sx < PORT_WORLD.width - 50; sx += 34) {
    ctx.beginPath();
    ctx.moveTo(sx, PORT_WORLD.quayBottomY - 14);
    ctx.lineTo(sx, PORT_WORLD.quayBottomY + 2);
    ctx.stroke();
  }
  // Façade humide moussue au ras de l'eau
  ctx.fillStyle = '#484a3c';
  ctx.fillRect(50, PORT_WORLD.quayBottomY, PORT_WORLD.width - 100, 8);
  ctx.fillStyle = 'rgba(44, 78, 52, 0.55)';
  ctx.fillRect(50, PORT_WORLD.quayBottomY + 4, PORT_WORLD.width - 100, 4);

  // Ponton en bois devant la caravelle + ombre portée sur l'eau
  ctx.fillStyle = 'rgba(5, 16, 24, 0.42)';
  ctx.fillRect(551, PORT_WORLD.quayBottomY + 2, 132, 30);
  ctx.fillStyle = '#734d2c';
  ctx.fillRect(545, PORT_WORLD.quayBottomY - 6, 130, 32);
  ctx.strokeStyle = '#422914';
  ctx.lineWidth = 1.5;
  for (let px = 553; px < 672; px += 11) {
    ctx.beginPath();
    ctx.moveTo(px, PORT_WORLD.quayBottomY - 6);
    ctx.lineTo(px, PORT_WORLD.quayBottomY + 26);
    ctx.stroke();
  }
  // Pieux d'angle du ponton
  for (const [px, py] of [[547, PORT_WORLD.quayBottomY + 24], [673, PORT_WORLD.quayBottomY + 24]]) {
    ctx.fillStyle = '#3b2412';
    ctx.beginPath(); ctx.arc(px, py, 4.5, 0, Math.PI * 2); ctx.fill();
  }

  // Grue de port en bois (grue de chargement à filet près du ponton)
  drawHarborCrane(ctx, 492, PORT_WORLD.quayBottomY - 22, t);

  // Glènes de cordage près des bittes d'amarrage
  for (let bx = 130; bx <= 1070; bx += 115) {
    ctx.fillStyle = 'rgba(18, 12, 8, 0.35)';
    ctx.beginPath(); ctx.arc(bx + 2, PORT_WORLD.quayBottomY - 5, 5.5, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#2d2823';
    ctx.beginPath(); ctx.arc(bx, PORT_WORLD.quayBottomY - 7, 5, 0, Math.PI * 2); ctx.fill();
    if (bx % 230 === 130) {
      ctx.strokeStyle = '#c8af7c';
      ctx.lineWidth = 1.5;
      ctx.beginPath(); ctx.arc(bx + 14, PORT_WORLD.quayBottomY - 8, 5, 0, Math.PI * 2); ctx.stroke();
      ctx.beginPath(); ctx.arc(bx + 14, PORT_WORLD.quayBottomY - 8, 2.5, 0, Math.PI * 2); ctx.stroke();
    }
  }

  // Tours de garde de l'entrée du port (inspiration Tour Saint-Nicolas & Tour de la Chaîne)
  drawHarborTower(ctx, 92, PORT_WORLD.quayBottomY + 12, port.flagColor, t);
  drawHarborTower(ctx, PORT_WORLD.width - 92, PORT_WORLD.quayBottomY + 12, port.flagColor, t);

  // Chaîne tendue symbolique côté tour ouest
  ctx.strokeStyle = 'rgba(32, 28, 24, 0.65)';
  ctx.lineWidth = 2.4;
  ctx.setLineDash([4, 3.5]);
  ctx.beginPath();
  ctx.moveTo(128, PORT_WORLD.quayBottomY + 18);
  ctx.quadraticCurveTo(210, PORT_WORLD.quayBottomY + 34, 280, PORT_WORLD.quayBottomY + 10);
  ctx.stroke();
  ctx.setLineDash([]);
}

function drawHarborCrane(ctx, x, y, t) {
  ctx.save();
  ctx.translate(x, y);
  // Ombre au sol
  ctx.fillStyle = 'rgba(18, 12, 8, 0.28)';
  ctx.beginPath(); ctx.ellipse(12, 10, 26, 12, 0.25, 0, Math.PI * 2); ctx.fill();
  // Socle circulaire en pierre
  ctx.fillStyle = '#796e5d';
  ctx.strokeStyle = '#3f382f';
  ctx.lineWidth = 2;
  ctx.beginPath(); ctx.arc(0, 0, 14, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
  // Flèche en bois orientée vers le bassin
  const sway = Math.sin(t * 1.1) * 0.04;
  ctx.rotate(0.55 + sway);
  ctx.strokeStyle = '#5c3b1e';
  ctx.lineWidth = 6;
  ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(-10, 0); ctx.lineTo(44, 0); ctx.stroke();
  ctx.strokeStyle = '#8b5e34';
  ctx.lineWidth = 3;
  ctx.beginPath(); ctx.moveTo(-8, -1); ctx.lineTo(42, -1); ctx.stroke();
  // Filet de cargaison suspendu
  ctx.fillStyle = '#a07845';
  ctx.strokeStyle = '#3d2511';
  ctx.lineWidth = 1.2;
  ctx.beginPath(); ctx.arc(42, 0, 7, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
  ctx.strokeStyle = '#e5cfa0';
  ctx.beginPath();
  ctx.moveTo(36, -3); ctx.lineTo(48, 3);
  ctx.moveTo(36, 3); ctx.lineTo(48, -3);
  ctx.stroke();
  ctx.restore();
}

function drawVaubanRamparts(ctx, port) {
  // Herbe et glacis extérieur au nord avec dégradé naturel
  const grassGrad = ctx.createLinearGradient(0, 0, 0, 96);
  grassGrad.addColorStop(0, '#3a542d');
  grassGrad.addColorStop(1, '#587241');
  ctx.fillStyle = grassGrad;
  ctx.fillRect(0, 0, PORT_WORLD.width, 96);
  ctx.fillRect(0, 0, 56, PORT_WORLD.quayBottomY);
  ctx.fillRect(PORT_WORLD.width - 56, 0, 56, PORT_WORLD.quayBottomY);

  // Muraille en pierre étoilée avec face éclairée/ombrée
  const wallGrad = ctx.createLinearGradient(0, 48, 0, 108);
  wallGrad.addColorStop(0, '#a39986');
  wallGrad.addColorStop(0.55, '#8a806f');
  wallGrad.addColorStop(1, '#685f52');
  ctx.fillStyle = wallGrad;
  ctx.strokeStyle = '#433d34';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(42, PORT_WORLD.quayBottomY);
  ctx.lineTo(42, 82);
  ctx.lineTo(260, 58);
  ctx.lineTo(420, 88);
  ctx.lineTo(600, 48);
  ctx.lineTo(780, 88);
  ctx.lineTo(940, 58);
  ctx.lineTo(PORT_WORLD.width - 42, 82);
  ctx.lineTo(PORT_WORLD.width - 42, PORT_WORLD.quayBottomY);
  ctx.lineTo(PORT_WORLD.width - 68, PORT_WORLD.quayBottomY);
  ctx.lineTo(PORT_WORLD.width - 68, 108);
  ctx.lineTo(68, 108);
  ctx.lineTo(68, PORT_WORLD.quayBottomY);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Créneaux / chemin de ronde + ombres de merlons
  ctx.fillStyle = '#b0a591';
  ctx.fillRect(68, 92, PORT_WORLD.width - 136, 16);
  ctx.fillStyle = 'rgba(42, 36, 28, 0.35)';
  for (let mx = 80; mx < PORT_WORLD.width - 80; mx += 28) {
    ctx.fillRect(mx, 92, 12, 6);
  }

  // Nom de la cité gravé sur la porte nord
  ctx.fillStyle = '#4a4035';
  roundRect(ctx, 515, 76, 170, 32, 4);
  ctx.fill();
  ctx.strokeStyle = '#c8a258';
  ctx.lineWidth = 1.4;
  ctx.stroke();
  ctx.fillStyle = '#f8e9c7';
  ctx.font = 'bold 14px Georgia, serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(port.name.toUpperCase(), 600, 92);
}

function drawHarborTower(ctx, x, y, flagColor, t) {
  // Ombre portée sur l'eau et le quai
  ctx.fillStyle = 'rgba(10, 14, 18, 0.38)';
  ctx.beginPath();
  ctx.arc(x + 9, y + 11, 38, 0, Math.PI * 2);
  ctx.fill();

  // Base pierre circulaire dégradée (soleil NW)
  const tg = ctx.createRadialGradient(x - 10, y - 10, 6, x, y, 36);
  tg.addColorStop(0, '#9c9280');
  tg.addColorStop(0.65, '#786f5f');
  tg.addColorStop(1, '#4a4338');
  ctx.fillStyle = tg;
  ctx.strokeStyle = '#332d25';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(x, y, 36, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // Créneaux
  ctx.fillStyle = '#a89d89';
  ctx.beginPath();
  ctx.arc(x, y, 26, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = 'rgba(42, 36, 28, 0.45)';
  ctx.lineWidth = 1.5;
  ctx.stroke();

  // Toit ardoise conique
  const roofG = ctx.createRadialGradient(x - 5, y - 5, 2, x, y, 17);
  roofG.addColorStop(0, '#5a6b7a');
  roofG.addColorStop(1, '#2a3540');
  ctx.fillStyle = roofG;
  ctx.beginPath();
  ctx.arc(x, y, 17, 0, Math.PI * 2);
  ctx.fill();

  // Oriflamme au vent
  const wave = Math.sin(t * 4.2 + x) * 4;
  ctx.fillStyle = flagColor || '#1d4ed8';
  ctx.beginPath();
  ctx.moveTo(x, y - 4);
  ctx.lineTo(x + 26, y - 8 + wave);
  ctx.lineTo(x + 22, y + 3 + wave * 0.7);
  ctx.lineTo(x, y + 4);
  ctx.closePath();
  ctx.fill();
}

function drawPortBuilding(ctx, b, isNear, portRoofTint) {
  ctx.save();

  // Ombre portée directionnelle douce (soleil d'après-midi)
  ctx.fillStyle = 'rgba(18, 13, 8, 0.34)';
  roundRect(ctx, b.x + 11, b.y + 13, b.w, b.h, 6);
  ctx.fill();

  // Halo de surbrillance si le joueur est devant
  if (isNear) {
    ctx.strokeStyle = '#f3ca65';
    ctx.lineWidth = 4;
    roundRect(ctx, b.x - 4, b.y - 4, b.w + 8, b.h + 8, 8);
    ctx.stroke();
  }

  // Murs pierre calcaire + colombages
  ctx.fillStyle = '#e5d9c3';
  ctx.strokeStyle = '#534332';
  ctx.lineWidth = 2;
  roundRect(ctx, b.x, b.y, b.w, b.h, 5);
  ctx.fill();
  ctx.stroke();

  // Poutres de colombage discrètes sur la façade basse
  ctx.strokeStyle = 'rgba(84, 54, 28, 0.42)';
  ctx.lineWidth = 1.6;
  for (let tx = b.x + 24; tx < b.x + b.w - 16; tx += 36) {
    ctx.beginPath();
    ctx.moveTo(tx, b.y + b.h - 20);
    ctx.lineTo(tx, b.y + b.h - 2);
    ctx.stroke();
  }

  // Toiture tuiles XVIe siècle avec versants ombrés (soleil nord, ombre sud)
  const roofColor = b.id === 'bourse' && portRoofTint ? portRoofTint : b.roofColor;
  const rx = b.x + 6;
  const ry = b.y + 6;
  const rw = b.w - 12;
  const rh = b.h - 24;
  ctx.fillStyle = roofColor;
  roundRect(ctx, rx, ry, rw, rh, 4);
  ctx.fill();

  // Versant sud légèrement assombri
  ctx.fillStyle = 'rgba(18, 10, 6, 0.22)';
  ctx.fillRect(rx + 2, ry + rh / 2, rw - 4, rh / 2 - 2);

  // Rangées de tuiles subtiles
  ctx.strokeStyle = 'rgba(255, 240, 210, 0.14)';
  ctx.lineWidth = 1.0;
  for (let ty = ry + 8; ty < ry + rh - 4; ty += 9) {
    ctx.beginPath();
    ctx.moveTo(rx + 4, ty);
    ctx.lineTo(rx + rw - 4, ty);
    ctx.stroke();
  }

  // Faîtage central en pierre/tuiles faîtières
  ctx.strokeStyle = 'rgba(255, 240, 206, 0.52)';
  ctx.lineWidth = 3.2;
  ctx.beginPath();
  ctx.moveTo(rx + 8, ry + rh / 2);
  ctx.lineTo(rx + rw - 8, ry + rh / 2);
  ctx.stroke();

  // Cheminée en pierre
  ctx.fillStyle = '#8b7f6e';
  ctx.strokeStyle = '#3f382f';
  ctx.lineWidth = 1;
  ctx.fillRect(rx + rw - 24, ry + 8, 12, 10);
  ctx.strokeRect(rx + rw - 24, ry + 8, 12, 10);

  // Porte cintrée en bas du bâtiment
  ctx.fillStyle = '#472b15';
  ctx.fillRect(b.doorX - 16, b.y + b.h - 18, 32, 18);
  ctx.strokeStyle = b.trimColor;
  ctx.lineWidth = 2;
  ctx.strokeRect(b.doorX - 16, b.y + b.h - 18, 32, 18);

  // Enseigne en bois & laiton
  ctx.fillStyle = 'rgba(34, 22, 13, 0.90)';
  ctx.strokeStyle = b.trimColor;
  ctx.lineWidth = 1.4;
  roundRect(ctx, b.x + 18, b.y + 18, b.w - 36, 28, 4);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = '#f8e9c9';
  ctx.font = 'bold 13.5px Georgia, serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(b.name, b.x + b.w / 2, b.y + 32);

  ctx.restore();
}

function drawQuayProp(ctx, pr, t) {
  if (pr.type === 'barrels') {
    [
      [0, 0],
      [14, 3],
      [6, 13],
    ].forEach(([ox, oy]) => {
      ctx.fillStyle = 'rgba(18, 12, 8, 0.30)';
      ctx.beginPath(); ctx.arc(pr.x + ox + 3, pr.y + oy + 4, 7, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#7c512c';
      ctx.strokeStyle = '#36200d';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(pr.x + ox, pr.y + oy, 7, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.strokeStyle = '#2a2d32';
      ctx.lineWidth = 0.9;
      ctx.beginPath(); ctx.arc(pr.x + ox, pr.y + oy, 4.8, 0, Math.PI * 2); ctx.stroke();
    });
  } else if (pr.type === 'crate') {
    ctx.fillStyle = 'rgba(18, 12, 8, 0.30)';
    ctx.fillRect(pr.x + 4, pr.y + 5, 18, 16);
    ctx.fillStyle = '#a37743';
    ctx.strokeStyle = '#4a3117';
    ctx.lineWidth = 1.5;
    ctx.fillRect(pr.x, pr.y, 18, 16);
    ctx.strokeRect(pr.x, pr.y, 18, 16);
    ctx.beginPath();
    ctx.moveTo(pr.x, pr.y);
    ctx.lineTo(pr.x + 18, pr.y + 16);
    ctx.stroke();
  } else if (pr.type === 'lamp') {
    // Réverbère de quai en fer forgé chaleureux
    const glow = 0.28 + Math.sin(t * 4.8 + pr.x) * 0.05;
    const lg = ctx.createRadialGradient(pr.x, pr.y, 2, pr.x, pr.y, 34);
    lg.addColorStop(0, `rgba(255, 214, 118, ${glow + 0.14})`);
    lg.addColorStop(1, 'rgba(255, 192, 84, 0)');
    ctx.fillStyle = lg;
    ctx.beginPath();
    ctx.arc(pr.x, pr.y, 34, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#2c2723';
    ctx.beginPath();
    ctx.arc(pr.x, pr.y, 5.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#ffe599';
    ctx.beginPath();
    ctx.arc(pr.x, pr.y, 2.6, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawNavigator(ctx, p) {
  ctx.save();
  const bob = p.moving ? Math.sin(p.walkCycle) * 2.2 : 0;

  // Ombre au sol
  ctx.fillStyle = 'rgba(0, 0, 0, 0.32)';
  ctx.beginPath();
  ctx.ellipse(p.x, p.y + 12, 13, 6, 0, 0, Math.PI * 2);
  ctx.fill();

  // Sprite 4 directions personnalisé si chargé
  const sheet = ASSETS.navigateur_sheet;
  if (sheet.loaded && sheet.img) {
    const idx = Math.max(0, sheet.frameOrder.indexOf(p.dir));
    const img = sheet.img;
    let sx = 0;
    let sy = 0;
    let sw = img.width / 4;
    let sh = img.height;
    if (sheet.layout === 'grid2x2') {
      sw = img.width / 2;
      sh = img.height / 2;
      sx = (idx % 2) * sw;
      sy = Math.floor(idx / 2) * sh;
    } else {
      sx = idx * sw;
    }
    ctx.drawImage(img, sx, sy, sw, sh, p.x - 22, p.y - 24 + bob, 44, 44);
    ctx.restore();
    return;
  }

  // Rendu procédural détaillé du navigateur XVIe siècle en vue de dessus (4 directions)
  ctx.translate(p.x, p.y + bob);

  // Cape / manteau d'armateur (bleu marine bordé or)
  ctx.fillStyle = '#1d3c57';
  ctx.strokeStyle = '#d9b15a';
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.ellipse(0, 2, 13, 10, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // Épaules & bras animés
  const swing = p.moving ? Math.sin(p.walkCycle) * 3.5 : 0;
  ctx.fillStyle = '#7c2d12';
  if (p.dir === 'left' || p.dir === 'right') {
    ctx.beginPath();
    ctx.arc(p.dir === 'right' ? 6 : -6, swing, 4.2, 0, Math.PI * 2);
    ctx.fill();
  } else {
    ctx.beginPath();
    ctx.arc(-10, swing, 3.8, 0, Math.PI * 2);
    ctx.arc(10, -swing, 3.8, 0, Math.PI * 2);
    ctx.fill();
  }

  // Chapeau à plume XVIe (toque de navigateur)
  ctx.fillStyle = '#332216';
  ctx.strokeStyle = '#c9a14a';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.arc(0, -1, 9.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // Visage / orientation selon la direction
  const faceOffsets = {
    down: [0, 7],
    up: [0, -7],
    left: [-7, 0],
    right: [7, 0],
  };
  const [fx, fy] = faceOffsets[p.dir];
  if (p.dir !== 'up') {
    ctx.fillStyle = '#f1cca7';
    ctx.beginPath();
    ctx.arc(fx, fy, 4.2, 0, Math.PI * 2);
    ctx.fill();
  }

  // Plume blanche sur le chapeau
  ctx.strokeStyle = '#fff5dc';
  ctx.lineWidth = 2.2;
  ctx.beginPath();
  ctx.moveTo(2, -2);
  ctx.quadraticCurveTo(10, -8, 12, -12);
  ctx.stroke();

  ctx.restore();
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h - r);
  ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  ctx.lineTo(x + r, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}
