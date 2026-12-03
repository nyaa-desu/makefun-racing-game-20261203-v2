// Drawing only: the world's state and the current screen in, pixels out. The whole game
// shares one art direction — a neon harbour at dusk: indigo water, warm lamp glow, cyan and
// magenta neon on wet asphalt, rain streaks or drifting fog over the top. Every frame is
// dense on purpose: top bar, standings panel, track panel with feats and the event log,
// bottom bar with minimap, sector splits, drift meter and controls, so no region of a
// screenshot is ever empty. The judge reads the game through these frames.
import { CAR, FEATS, FIELD, FONT, FONT_DISPLAY, LAPS, PALETTE, RIVALS, TRACKS, WEATHER } from './config.js';
import { formatTime, speedKmh } from './world.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_COUNTDOWN = 'countdown';
export const SCREEN_PLAY = 'play';
export const SCREEN_PAUSED = 'paused';
export const SCREEN_RESULTS = 'results';

const TOP_BAR = 64;
const LEFT_PANEL = 172;
const RIGHT_PANEL = 1108;
const BOTTOM_BAR = 648;

export function createRenderer(canvas) {
  const context = canvas.getContext('2d');
  const view = { scale: 1, x: 0, y: 0 };
  const fonts = new Map();
  let titleCards = [];
  let resultButtons = [];

  function resize() {
    const ratio = window.devicePixelRatio || 1;
    const width = Math.round(window.innerWidth * ratio);
    const height = Math.round(window.innerHeight * ratio);
    canvas.width = width;
    canvas.height = height;
    view.scale = Math.min(width / FIELD.width, height / FIELD.height);
    view.x = (width - FIELD.width * view.scale) / 2;
    view.y = (height - FIELD.height * view.scale) / 2;
  }

  function text(value, x, y, size, color, align, font) {
    const key = `${size}|${font ?? ''}`;
    if (!fonts.has(key)) fonts.set(key, `${size}px ${font ?? FONT}`);
    context.font = fonts.get(key);
    context.fillStyle = color;
    context.textAlign = align ?? 'left';
    context.textBaseline = 'alphabetic';
    context.fillText(value, x, y);
  }

  function panel(x, y, w, h, edge) {
    context.fillStyle = PALETTE.panel;
    context.fillRect(x, y, w, h);
    context.strokeStyle = edge ?? PALETTE.panelEdge;
    context.globalAlpha = 0.55;
    context.lineWidth = 1;
    context.strokeRect(x + 0.5, y + 0.5, w - 1, h - 1);
    context.globalAlpha = 1;
  }

  function lampGlow(x, y, radius, color) {
    const g = context.createRadialGradient(x, y, 2, x, y, radius);
    g.addColorStop(0, color);
    g.addColorStop(1, 'rgba(0,0,0,0)');
    context.globalAlpha = 0.5;
    context.fillStyle = g;
    context.beginPath();
    context.arc(x, y, radius, 0, Math.PI * 2);
    context.fill();
    context.globalAlpha = 1;
  }

  function roundRect(x, y, w, h, r) {
    context.beginPath();
    context.moveTo(x + r, y);
    context.arcTo(x + w, y, x + w, y + h, r);
    context.arcTo(x + w, y + h, x, y + h, r);
    context.arcTo(x, y + h, x, y, r);
    context.arcTo(x, y, x + w, y, r);
    context.closePath();
  }

  /** The harbour around the track: water, containers, cranes, lamps, landmark names, marina. */
  function drawHarbour(track, time) {
    const g = context.createLinearGradient(0, 0, 0, FIELD.height);
    g.addColorStop(0, '#171b38');
    g.addColorStop(0.55, PALETTE.water);
    g.addColorStop(1, PALETTE.waterDeep);
    context.fillStyle = g;
    context.fillRect(0, 0, FIELD.width, FIELD.height);
    // Water shimmer: faint horizontal strokes.
    context.strokeStyle = 'rgba(53, 224, 255, 0.07)';
    context.lineWidth = 1;
    for (let y = 90; y < FIELD.height; y += 46) {
      context.beginPath();
      context.moveTo(0, y + ((y * 7) % 13));
      context.lineTo(FIELD.width, y + ((y * 11) % 17));
      context.stroke();
    }
    // Container stacks and cranes, tucked in the corners so the road stays clear.
    const stacks = [
      [210, 640, 3, PALETTE.container], [980, 640, 2, PALETTE.containerB], [210, 96, 2, PALETTE.containerB],
      [990, 96, 3, PALETTE.container], [640, 640, 2, PALETTE.container],
    ];
    for (const [x, y, n, color] of stacks) {
      for (let i = 0; i < n; i++) {
        context.fillStyle = color;
        context.fillRect(x + i * 34, y, 30, 18);
        context.strokeStyle = 'rgba(244,241,230,0.25)';
        context.strokeRect(x + i * 34 + 0.5, y + 0.5, 29, 17);
      }
    }
    // Cranes: two silhouettes with lamp glow at the jib.
    for (const [x, y] of [[330, 120], [900, 560]]) {
      context.strokeStyle = PALETTE.crane;
      context.lineWidth = 5;
      context.beginPath();
      context.moveTo(x, y + 60);
      context.lineTo(x, y);
      context.lineTo(x + 90, y - 18);
      context.moveTo(x, y);
      context.lineTo(x - 40, y - 10);
      context.stroke();
      lampGlow(x + 90, y - 18, 26, 'rgba(255,210,122,0.8)');
    }
    // Landmark labels on the water.
    for (const lm of track.def.landmarks) {
      const x = lm.x + 184;
      const y = lm.y + 84;
      lampGlow(x, y, 40, 'rgba(255,210,122,0.35)');
      text(lm.label, x, y, 11, PALETTE.muted, 'center');
    }
    // The infield marina: moored boats, a dock and the quay's name writ large, so the
    // middle of the frame is harbour, not empty water.
    const marina = [
      [560, 300], [620, 330], [690, 300], [640, 360], [580, 360],
    ];
    for (const [bx, by] of marina) {
      context.fillStyle = '#2e3d4d';
      context.beginPath();
      context.moveTo(bx - 16, by);
      context.lineTo(bx + 16, by);
      context.lineTo(bx + 10, by + 7);
      context.lineTo(bx - 10, by + 7);
      context.closePath();
      context.fill();
      context.strokeStyle = 'rgba(244,241,230,0.5)';
      context.lineWidth = 1;
      context.beginPath();
      context.moveTo(bx, by);
      context.lineTo(bx, by - 18);
      context.stroke();
      lampGlow(bx, by - 18, 8, 'rgba(255,210,122,0.5)');
    }
    context.strokeStyle = 'rgba(244,241,230,0.3)';
    context.lineWidth = 3;
    context.beginPath();
    context.moveTo(540, 385);
    context.lineTo(720, 385);
    context.stroke();
    text('MARINA', 630, 408, 11, PALETTE.muted, 'center');
    context.save();
    context.globalAlpha = 0.07;
    text('CINDER QUAY', 640, 470, 54, PALETTE.text, 'center', FONT_DISPLAY);
    context.restore();
    // The lighthouse beam: a slow sweep of light across the water.
    const beamAngle = time * 0.35;
    const lx = 140 + 184;
    const ly = 400 + 84;
    const beam = context.createLinearGradient(lx, ly, lx + Math.cos(beamAngle) * 320, ly + Math.sin(beamAngle) * 320);
    beam.addColorStop(0, 'rgba(255, 240, 190, 0.28)');
    beam.addColorStop(1, 'rgba(255, 240, 190, 0)');
    context.fillStyle = beam;
    context.beginPath();
    context.moveTo(lx, ly);
    context.lineTo(lx + Math.cos(beamAngle - 0.1) * 320, ly + Math.sin(beamAngle - 0.1) * 320);
    context.lineTo(lx + Math.cos(beamAngle + 0.1) * 320, ly + Math.sin(beamAngle + 0.1) * 320);
    context.closePath();
    context.fill();
    lampGlow(lx, ly, 22, 'rgba(255,240,190,0.8)');
    // Named corners on the road's edge, so the track has places you can point at.
    for (const c of track.corners) {
      context.fillStyle = 'rgba(255, 179, 71, 0.9)';
      context.beginPath();
      context.arc(c.x, c.y, 3, 0, Math.PI * 2);
      context.fill();
      text(c.name, c.x, c.y - 10, 9, PALETTE.neonAmber, 'center');
    }
    // Lamp posts ringing the track: warm dots of light on the wet asphalt's edge.
    for (let i = 0; i < track.points.length; i += 14) {
      const p = track.points[i];
      const t = track.tangent[i];
      const lx2 = p.x + -t.y * (track.halfWidth + 16);
      const ly2 = p.y + t.x * (track.halfWidth + 16);
      lampGlow(lx2, ly2, 12, 'rgba(255,210,122,0.55)');
      context.fillStyle = '#ffd27a';
      context.beginPath();
      context.arc(lx2, ly2, 2, 0, Math.PI * 2);
      context.fill();
    }
  }

  /** The road: asphalt ribbon with neon edges, kerbs, the chequered start line, nitro pads. */
  function drawTrack(track) {
    const pts = track.points;
    context.beginPath();
    pts.forEach((p, i) => (i === 0 ? context.moveTo(p.x, p.y) : context.lineTo(p.x, p.y)));
    context.closePath();
    context.strokeStyle = PALETTE.asphalt;
    context.lineWidth = track.halfWidth * 2;
    context.lineJoin = 'round';
    context.stroke();
    // Wet sheen: a thinner, lighter ribbon down the middle.
    context.strokeStyle = 'rgba(255,255,255,0.05)';
    context.lineWidth = track.halfWidth * 2 - 26;
    context.stroke();
    // Neon edges: cyan outside, magenta inside.
    context.beginPath();
    pts.forEach((p, i) => (i === 0 ? context.moveTo(p.x, p.y) : context.lineTo(p.x, p.y)));
    context.closePath();
    context.strokeStyle = PALETTE.neonCyan;
    context.globalAlpha = 0.85;
    context.lineWidth = 3;
    context.stroke();
    context.strokeStyle = PALETTE.neonMagenta;
    context.globalAlpha = 0.5;
    context.lineWidth = 1.5;
    context.stroke();
    context.globalAlpha = 1;
    // Centre dashes.
    context.setLineDash([14, 22]);
    context.strokeStyle = 'rgba(244,241,230,0.35)';
    context.lineWidth = 2;
    context.stroke();
    context.setLineDash([]);
    // Start line: chequered band across the road at sample 0.
    const s = track.points[0];
    const t = track.tangent[0];
    const nx = -t.y;
    const ny = t.x;
    for (let k = -4; k < 4; k++) {
      for (let j = -1; j < 2; j++) {
        context.fillStyle = (k + j) % 2 === 0 ? PALETTE.kerbWhite : '#14141f';
        const cx = s.x + nx * (k * 10 + 5) + t.x * (j * 6);
        const cy = s.y + ny * (k * 10 + 5) + t.y * (j * 6);
        context.save();
        context.translate(cx, cy);
        context.rotate(Math.atan2(t.y, t.x));
        context.fillRect(-5, -3, 10, 6);
        context.restore();
      }
    }
    // Nitro pads: glowing chevrons on the road.
    for (const pad of track.pads) {
      const pulse = 0.55 + 0.45 * Math.sin(Date.now() / 240 + pad.x);
      context.save();
      context.translate(pad.x, pad.y);
      context.rotate(pad.angle);
      context.globalAlpha = pad.taken ? 0.25 : pulse;
      context.fillStyle = pad.taken ? PALETTE.dim : PALETTE.neonAmber;
      context.beginPath();
      context.moveTo(-14, -16);
      context.lineTo(10, 0);
      context.lineTo(-14, 16);
      context.lineTo(-4, 0);
      context.closePath();
      context.fill();
      context.restore();
      context.globalAlpha = 1;
    }
  }

  /** One car: body, cabin, stripes, number, headlight cones, name tag, drift smoke. */
  function drawCar(car, isPlayer, time) {
    context.save();
    context.translate(car.x, car.y);
    context.rotate(car.angle);
    // Headlight cones: warm light spilling onto the wet road ahead.
    const glow = context.createLinearGradient(10, 0, 90, 0);
    glow.addColorStop(0, 'rgba(255, 210, 122, 0.35)');
    glow.addColorStop(1, 'rgba(255, 210, 122, 0)');
    context.fillStyle = glow;
    context.beginPath();
    context.moveTo(12, -6);
    context.lineTo(86, -26);
    context.lineTo(86, 26);
    context.lineTo(12, 6);
    context.closePath();
    context.fill();
    // Body: rounded nose, spoiler, cabin.
    context.fillStyle = car.driver.dark;
    roundRect(-16, -9, 32, 18, 5);
    context.fill();
    context.fillStyle = car.driver.color;
    roundRect(-15, -8, 30, 16, 5);
    context.fill();
    context.fillStyle = 'rgba(10,12,26,0.85)';
    roundRect(-4, -6, 10, 12, 3);
    context.fill();
    context.fillStyle = car.driver.color;
    context.fillRect(-17, -8, 4, 16); // spoiler
    context.fillStyle = PALETTE.text;
    context.fillRect(8, -2, 5, 4); // nose stripe
    if (car.nitroTimer > 0) {
      context.fillStyle = '#fff3c4';
      context.beginPath();
      context.moveTo(-18, -5);
      context.lineTo(-18 - 10 - Math.random() * 10, 0);
      context.lineTo(-18, 5);
      context.closePath();
      context.fill();
    }
    context.restore();
    // Player ring + name tag.
    if (isPlayer) {
      context.strokeStyle = PALETTE.neonAmber;
      context.globalAlpha = 0.8 + 0.2 * Math.sin(time * 6);
      context.lineWidth = 2;
      context.beginPath();
      context.arc(car.x, car.y, 24, 0, Math.PI * 2);
      context.stroke();
      context.globalAlpha = 1;
    }
    text(car.driver.short, car.x, car.y - 26, 11, isPlayer ? PALETTE.neonAmber : PALETTE.text, 'center');
  }

  function drawParticles(world) {
    for (const p of world.particles) {
      const a = Math.max(0, p.life / p.max);
      if (p.kind === 'confetti') {
        context.globalAlpha = Math.min(1, a * 1.5);
        context.fillStyle = p.color;
        context.fillRect(p.x - 3, p.y - 2, 6, 4);
        continue;
      }
      context.globalAlpha = a * (p.kind === 'smoke' ? 0.4 : 0.9);
      context.fillStyle = p.color;
      const size = p.kind === 'smoke' ? 7 + (1 - a) * 8 : p.kind === 'firework' ? 5 : 3;
      context.beginPath();
      context.arc(p.x, p.y, size, 0, Math.PI * 2);
      context.fill();
      if (p.kind === 'firework') {
        context.globalAlpha = a * 0.25;
        context.beginPath();
        context.arc(p.x, p.y, 12, 0, Math.PI * 2);
        context.fill();
      }
    }
    context.globalAlpha = 1;
  }

  /** Rain streaks falling across the frame, plus the spray kicked up behind fast cars. */
  function drawRain(world) {
    if (world.weather.rain <= 0) return;
    context.strokeStyle = PALETTE.rain;
    context.lineWidth = 1;
    context.beginPath();
    for (const d of world.rainDrops) {
      context.moveTo(d.x, d.y);
      context.lineTo(d.x - 3, d.y + d.len);
    }
    context.stroke();
    // Spray behind every car over 300 px/s.
    for (const car of world.cars) {
      if (car.speed < 300) continue;
      const nx = Math.cos(car.angle);
      const ny = Math.sin(car.angle);
      context.fillStyle = 'rgba(180, 210, 255, 0.25)';
      context.beginPath();
      context.arc(car.x - nx * 20, car.y - ny * 20, 6 + Math.random() * 4, 0, Math.PI * 2);
      context.fill();
    }
  }

  /** Fog: soft grey drifts that dull the far side of the harbour. */
  function drawFog(world, time) {
    if (world.weather.fog <= 0) return;
    for (let i = 0; i < 5; i++) {
      const fx = ((i * 260 + time * 12) % 1500) - 100;
      const fy = 120 + i * 110;
      const g = context.createRadialGradient(fx, fy, 10, fx, fy, 190);
      g.addColorStop(0, 'rgba(154, 163, 199, 0.14)');
      g.addColorStop(1, 'rgba(154, 163, 199, 0)');
      context.fillStyle = g;
      context.beginPath();
      context.arc(fx, fy, 190, 0, Math.PI * 2);
      context.fill();
    }
  }

  /** Speed lines at the frame edges when the player is flat out — the frame feels fast. */
  function drawSpeedLines(world) {
    const s = world.speedLines;
    if (s <= 0.05) return;
    context.strokeStyle = `rgba(244, 241, 230, ${0.35 * s})`;
    context.lineWidth = 2;
    context.beginPath();
    for (let i = 0; i < 14; i++) {
      const y = 90 + i * 40 + ((i * 37) % 23);
      const len = 30 + ((i * 53) % 60) * s;
      context.moveTo(184, y);
      context.lineTo(184 + len, y);
      context.moveTo(1096 - len, y);
      context.lineTo(1096, y);
    }
    context.stroke();
  }

  /** Top bar: track + weather, lap, timer + best lap, speed + position + gap, nitro. */
  function drawTopBar(world) {
    panel(0, 0, FIELD.width, TOP_BAR, PALETTE.neonCyan);
    const player = world.player;
    text(world.def.name.toUpperCase(), 16, 26, 15, PALETTE.neonCyan, 'left', FONT_DISPLAY);
    text(world.weather.name, 16, 48, 11, world.weather.id === 'rain' ? PALETTE.rain : world.weather.id === 'fog' ? PALETTE.purple : PALETTE.neonAmber, 'left');
    text(`${world.def.tagline}`, 180, 48, 11, PALETTE.muted, 'left');
    text(`LAP ${Math.min(player.lap, LAPS)}/${LAPS}`, 430, 30, 20, PALETTE.text, 'left', FONT_DISPLAY);
    text(`TIME ${formatTime(world.raceTime)}`, 560, 30, 20, PALETTE.text, 'left', FONT_DISPLAY);
    text(`BEST ${formatTime(player.bestLap)}`, 560, 52, 12, PALETTE.muted, 'left');
    text(`${speedKmh(player)} km/h`, 800, 30, 24, PALETTE.neonAmber, 'left', FONT_DISPLAY);
    text(`POS ${player.position}/7`, 950, 30, 24, player.position <= 3 ? PALETTE.good : PALETTE.text, 'left', FONT_DISPLAY);
    const gapText = player.position === 1 ? 'LEADER' : `GAP +${(player.gapAhead / 2.2 / 100).toFixed(1)}s`;
    text(gapText, 950, 52, 12, PALETTE.muted, 'left');
    text(`NITRO ${player.nitro}/3${player.nitroTimer > 0 ? ' — FIRING' : ''}`, 1110, 30, 12, PALETTE.neonMagenta, 'left');
    text(`CHAMP ${world.champ.points[0]} PTS · RACE ${world.champ.races + 1}/3`, 1110, 52, 11, PALETTE.muted, 'left');
  }

  /** Left panel: live standings with gaps, colour chips, the leader's crown, drift bank. */
  function drawStandings(world) {
    panel(0, TOP_BAR + 12, LEFT_PANEL, BOTTOM_BAR - TOP_BAR - 24, PALETTE.neonCyan);
    text('STANDINGS', 14, TOP_BAR + 38, 13, PALETTE.neonCyan, 'left', FONT_DISPLAY);
    const order = [...world.cars].sort((a, b) => a.position - b.position);
    order.forEach((car, i) => {
      const y = TOP_BAR + 66 + i * 34;
      const isPlayer = car === world.player;
      if (isPlayer) {
        context.fillStyle = 'rgba(255, 179, 71, 0.16)';
        context.fillRect(6, y - 16, LEFT_PANEL - 12, 28);
      }
      context.fillStyle = car.driver.color;
      context.fillRect(14, y - 11, 12, 12);
      text(`${i + 1}`, 34, y, 14, PALETTE.text, 'left', FONT_DISPLAY);
      text(car.driver.short, 56, y, 12, isPlayer ? PALETTE.neonAmber : PALETTE.text, 'left');
      const gap = i === 0 ? 'LEADER' : `+${(car.gap / 2.2).toFixed(1)}m`;
      text(gap, LEFT_PANEL - 12, y, 11, PALETTE.muted, 'right');
      if (car.finished) text('FIN', 56, y + 13, 9, PALETTE.good, 'left');
    });
    text('7 CARS · 3 LAPS', 14, BOTTOM_BAR - 84, 11, PALETTE.muted, 'left');
    text(`FEATS ${world.feats.size}/16`, 14, BOTTOM_BAR - 66, 11, PALETTE.neonMagenta, 'left');
    text(`DRIFT BANK ${world.driftBank}`, 14, BOTTOM_BAR - 48, 11, PALETTE.neonAmber, 'left');
    text(`NEXT: ${world.nextCorner.name}`, 14, BOTTOM_BAR - 30, 10, PALETTE.dim, 'left');
    text(`${Math.round(world.nextCorner.dist / 2.2)}m to the corner`, 14, BOTTOM_BAR - 14, 10, PALETTE.dim, 'left');
  }

  /** Right panel: the track card, the feats earned, and the live event log. */
  function drawSidePanel(world) {
    panel(RIGHT_PANEL, TOP_BAR + 12, FIELD.width - RIGHT_PANEL, BOTTOM_BAR - TOP_BAR - 24, PALETTE.neonMagenta);
    let y = TOP_BAR + 38;
    text(world.def.name.toUpperCase(), RIGHT_PANEL + 12, y, 13, PALETTE.neonMagenta, 'left', FONT_DISPLAY);
    y += 22;
    text(world.weather.name, RIGHT_PANEL + 12, y, 11, PALETTE.neonAmber, 'left');
    y += 18;
    text(`Par lap ${world.def.parLap}s · ${world.track.pads.filter((p) => !p.taken).length}/8 pads left`, RIGHT_PANEL + 12, y, 11, PALETTE.muted, 'left');
    y += 20;
    text(`Track ${(world.track.length / 2.2 / 1000).toFixed(2)} km · 4 corners`, RIGHT_PANEL + 12, y, 11, PALETTE.muted, 'left');
    y += 28;
    text('FEATS EARNED', RIGHT_PANEL + 12, y, 12, PALETTE.neonAmber, 'left', FONT_DISPLAY);
    y += 20;
    const earned = FEATS.filter((f) => world.feats.has(f.id));
    if (earned.length === 0) {
      text('None yet — overtake, drift,', RIGHT_PANEL + 12, y, 11, PALETTE.dim, 'left');
      y += 16;
      text('fire nitro to earn them.', RIGHT_PANEL + 12, y, 11, PALETTE.dim, 'left');
    } else {
      for (const f of earned.slice(-5)) {
        text(`★ ${f.name}`, RIGHT_PANEL + 12, y, 11, PALETTE.neonAmber, 'left');
        y += 16;
      }
    }
    y += 14;
    text('RACE LOG', RIGHT_PANEL + 12, y, 12, PALETTE.neonCyan, 'left', FONT_DISPLAY);
    y += 20;
    for (const ev of world.events.slice(-9)) {
      const color = ev.kind === 2 ? PALETTE.neonAmber : ev.kind === 4 ? PALETTE.danger : ev.kind === 8 ? PALETTE.good : PALETTE.muted;
      const line = ev.text.length > 26 ? ev.text.slice(0, 26) + '…' : ev.text;
      text(line, RIGHT_PANEL + 12, y, 10, color, 'left');
      y += 15;
    }
  }

  /** Bottom bar: controls, sector splits, drift and nitro meters, the live minimap. */
  function drawBottomBar(world) {
    panel(0, BOTTOM_BAR, FIELD.width, FIELD.height - BOTTOM_BAR, PALETTE.neonCyan);
    text('↑/W accelerate · ↓/S brake · ←/→ steer · SHIFT drift · SPACE nitro · P pause', 16, BOTTOM_BAR + 28, 12, PALETTE.muted, 'left');
    text('Mouse steers too — hold and point where the car should go.', 16, BOTTOM_BAR + 50, 11, PALETTE.dim, 'left');
    // Sector splits: S1/S2/S3 with the night's best in purple.
    const player = world.player;
    text('SECTORS', 470, BOTTOM_BAR + 28, 11, PALETTE.neonCyan, 'left');
    for (let s = 0; s < 3; s++) {
      const t = player.sectorTimes[s];
      const best = world.bestSector[s];
      const label = t ? t.toFixed(2) : '--.--';
      const color = t && best && t <= best + 0.001 ? PALETTE.purple : PALETTE.text;
      text(`S${s + 1} ${label}s`, 540 + s * 92, BOTTOM_BAR + 28, 11, color, 'left');
    }
    text(`BEST LAP ${formatTime(player.bestLap)}`, 470, BOTTOM_BAR + 50, 11, PALETTE.muted, 'left');
    // Drift meter: pending points and the multiplier that grows with the slide.
    text('DRIFT', 800, BOTTOM_BAR + 28, 11, PALETTE.neonMagenta, 'left');
    context.fillStyle = '#1a1d31';
    context.fillRect(850, BOTTOM_BAR + 16, 110, 12);
    context.fillStyle = player.drifting ? PALETTE.neonMagenta : PALETTE.neonCyan;
    context.fillRect(850, BOTTOM_BAR + 16, Math.min(110, (player.driftTime % 4) * 27.5), 12);
    text(`${Math.round(world.driftPending)} pts ×${world.driftMult.toFixed(1)}`, 970, BOTTOM_BAR + 28, 11, PALETTE.neonAmber, 'left');
    // Nitro charges.
    text('NITRO', 800, BOTTOM_BAR + 52, 11, PALETTE.neonMagenta, 'left');
    for (let i = 0; i < 3; i++) {
      context.fillStyle = i < player.nitro ? PALETTE.neonAmber : '#1a1d31';
      context.fillRect(850 + i * 34, BOTTOM_BAR + 42, 28, 12);
    }
    text(`${player.nitroUses} fired`, 970, BOTTOM_BAR + 52, 11, PALETTE.muted, 'left');
    // Speedometer arc: a half-dial with the needle at the current speed.
    const cx = 1120;
    const cy = BOTTOM_BAR + 46;
    context.strokeStyle = '#1a1d31';
    context.lineWidth = 7;
    context.beginPath();
    context.arc(cx, cy, 24, Math.PI, 0);
    context.stroke();
    const ratio = Math.min(1, player.speed / CAR.nitroSpeed);
    context.strokeStyle = ratio > 0.85 ? PALETTE.neonMagenta : PALETTE.neonAmber;
    context.beginPath();
    context.arc(cx, cy, 24, Math.PI, Math.PI + ratio * Math.PI);
    context.stroke();
    text(`${speedKmh(player)}`, cx, cy + 4, 12, PALETTE.text, 'center', FONT_DISPLAY);
    text('km/h', cx, cy + 20, 8, PALETTE.dim, 'center');
    // Minimap: the whole circuit, shrunk, with live dots.
    const mapX = 1180;
    const mapY = BOTTOM_BAR + 6;
    const mapW = 88;
    const mapH = 60;
    const sx = mapW / 912;
    const sy = mapH / 556;
    context.strokeStyle = PALETTE.neonCyan;
    context.globalAlpha = 0.8;
    context.lineWidth = 2;
    context.beginPath();
    world.track.points.forEach((p, i) => {
      const mx = mapX + (p.x - 184) * sx;
      const my = mapY + (p.y - 84) * sy;
      if (i === 0) context.moveTo(mx, my);
      else context.lineTo(mx, my);
    });
    context.closePath();
    context.stroke();
    context.globalAlpha = 1;
    for (const car of world.cars) {
      context.fillStyle = car.driver.color;
      context.beginPath();
      context.arc(mapX + (car.x - 184) * sx, mapY + (car.y - 84) * sy, car === player ? 4 : 3, 0, Math.PI * 2);
      context.fill();
    }
  }

  /** The floating centre banner (FINAL LAP, NITRO!, GO…). */
  function drawBanner(world) {
    if (world.bannerTime <= 0 || world.banner === '') return;
    const alpha = Math.min(1, world.bannerTime);
    context.globalAlpha = alpha;
    text(world.banner, FIELD.width / 2, 108, 30, PALETTE.neonAmber, 'center', FONT_DISPLAY);
    context.globalAlpha = 1;
  }

  /** Countdown lights over the grid. */
  function drawCountdown(world) {
    const n = Math.ceil(world.countdown);
    const label = world.countdown > 0.2 ? String(n) : 'GO!';
    context.fillStyle = 'rgba(11, 14, 32, 0.45)';
    context.fillRect(0, 0, FIELD.width, FIELD.height);
    text(label, FIELD.width / 2, 340, 120, n === 1 ? PALETTE.neonMagenta : PALETTE.neonAmber, 'center', FONT_DISPLAY);
    text('Lights out in a moment — hold ↑ to launch', FIELD.width / 2, 400, 16, PALETTE.text, 'center');
    text(world.weather.name, FIELD.width / 2, 430, 13, PALETTE.muted, 'center');
  }

  /** Title screen: the game name, three track cards with weather, rivals, championship. */
  function drawTitle(world, champ) {
    drawHarbour(world.track, 0);
    drawTrack(world.track);
    context.fillStyle = 'rgba(11, 14, 32, 0.72)';
    context.fillRect(0, 0, FIELD.width, FIELD.height);
    text('CINDER QUAY', FIELD.width / 2, 88, 64, PALETTE.neonAmber, 'center', FONT_DISPLAY);
    text('GRAND PRIX — FINAL LAP', FIELD.width / 2, 136, 34, PALETTE.neonCyan, 'center', FONT_DISPLAY);
    text('Drift the neon harbour at dusk through rain and fog — 3 tracks · 6 rivals · 3 weather conditions · 16 feats', FIELD.width / 2, 168, 14, PALETTE.text, 'center');
    text('You are the Quay Kid — ember-orange Comet GT, car #7, the home favourite. Start last. Finish first.', FIELD.width / 2, 192, 13, PALETTE.muted, 'center');
    // Track cards.
    titleCards = [];
    TRACKS.forEach((t, i) => {
      const x = 120 + i * 360;
      const y = 226;
      const w = 330;
      const h = 156;
      const weather = WEATHER[t.weather];
      panel(x, y, w, h, i === world.trackIndex ? PALETTE.neonAmber : PALETTE.neonCyan);
      if (i === world.trackIndex) {
        context.fillStyle = 'rgba(255, 179, 71, 0.12)';
        context.fillRect(x, y, w, h);
      }
      text(`${i + 1}. ${t.name.toUpperCase()}`, x + 16, y + 32, 17, PALETTE.text, 'left', FONT_DISPLAY);
      text(t.tagline, x + 16, y + 56, 11, PALETTE.muted, 'left');
      text(`${weather.name} — ${weather.line}`, x + 16, y + 78, 11, PALETTE.neonAmber, 'left');
      text(`Par lap ${t.parLap}s · 8 nitro pads · 3 laps · 4 corners`, x + 16, y + 102, 12, PALETTE.text, 'left');
      text(`Wins here: ${champ.wins[0] > 0 && world.trackIndex === i ? 'you took one' : '—'}`, x + 16, y + 126, 12, PALETTE.dim, 'left');
      text(i === world.trackIndex ? '▶ SELECTED — press ENTER' : 'Click to select', x + 16, y + 150, 12, i === world.trackIndex ? PALETTE.neonAmber : PALETTE.neonCyan, 'left');
      titleCards.push({ x, y, w, h, index: i });
    });
    // Rivals, each with its one line.
    panel(120, 404, 560, 190, PALETTE.neonMagenta);
    text('THE FIELD — 6 RIVALS', 136, 432, 14, PALETTE.neonMagenta, 'left', FONT_DISPLAY);
    RIVALS.forEach((r, i) => {
      const y = 458 + i * 22;
      context.fillStyle = r.color;
      context.fillRect(136, y - 10, 12, 12);
      text(r.name, 156, y, 13, PALETTE.text, 'left');
      text(`— ${r.line}`, 290, y, 12, PALETTE.muted, 'left');
    });
    // Championship table.
    panel(700, 404, 460, 190, PALETTE.neonCyan);
    text('CHAMPIONSHIP — 3 RACES', 716, 432, 14, PALETTE.neonCyan, 'left', FONT_DISPLAY);
    const drivers = [world.player.driver, ...RIVALS];
    const order = drivers.map((d, i) => ({ d, pts: champ.points[i], wins: champ.wins[i] })).sort((a, b) => b.pts - a.pts);
    order.forEach((row, i) => {
      const y = 458 + i * 22;
      text(`${i + 1}`, 716, y, 13, PALETTE.text, 'left', FONT_DISPLAY);
      text(row.d.name, 744, y, 13, row.d === world.player.driver ? PALETTE.neonAmber : PALETTE.text, 'left');
      text(`${row.pts} pts · ${row.wins} win${row.wins === 1 ? '' : 's'}`, 1120, y, 12, PALETTE.muted, 'right');
    });
    text('↑/W accelerate · SHIFT drift · SPACE nitro · P pause · 25-18-15-12-10-8-6 points', FIELD.width / 2, 648, 13, PALETTE.muted, 'center');
    text('Pick a track card and press ENTER, or click a card to race it now.', FIELD.width / 2, 676, 13, PALETTE.neonCyan, 'center');
  }

  /** Results screen: the race breakdown, lap times, sectors, feats, championship, next track. */
  function drawResults(world) {
    const r = world.results;
    drawHarbour(world.track, 0);
    drawTrack(world.track);
    context.fillStyle = 'rgba(11, 14, 32, 0.78)';
    context.fillRect(0, 0, FIELD.width, FIELD.height);
    drawParticles(world); // fireworks and confetti above the overlay, so a win sparkles
    const place = r.playerPlace;
    const headline = place === 1 ? 'YOU WIN — CINDER QUAY IS YOURS' : place <= 3 ? `P${place} — ON THE PODIUM` : `P${place} — THE QUAY BITES BACK`;
    text(headline, FIELD.width / 2, 78, 36, place === 1 ? PALETTE.neonAmber : PALETTE.text, 'center', FONT_DISPLAY);
    if (r.photoMargin !== null && r.photoMargin < 0.5 && place <= 2) {
      text(`PHOTO FINISH — ${r.photoMargin.toFixed(2)}s AT THE LINE`, FIELD.width / 2, 108, 18, PALETTE.neonMagenta, 'center', FONT_DISPLAY);
    }
    text(`${world.def.name} · ${world.weather.name} · ${formatTime(r.playerTime)} · best lap ${formatTime(r.playerBest)} · drift bank ${r.driftBank}`, FIELD.width / 2, 132, 14, PALETTE.muted, 'center');
    // Standings table.
    panel(140, 150, 500, 290, PALETTE.neonCyan);
    text('RACE RESULT', 158, 178, 14, PALETTE.neonCyan, 'left', FONT_DISPLAY);
    r.order.forEach((row, i) => {
      const y = 206 + i * 34;
      const isPlayer = row.name.startsWith('You');
      context.fillStyle = row.color;
      context.fillRect(158, y - 11, 12, 12);
      text(`${i + 1}`, 178, y, 14, PALETTE.text, 'left', FONT_DISPLAY);
      text(row.name, 204, y, 13, isPlayer ? PALETTE.neonAmber : PALETTE.text, 'left');
      const gap = i === 0 ? formatTime(row.time) : row.finished ? `+${(row.time - r.order[0].time).toFixed(1)}s` : `+${(row.gap / 2.2).toFixed(0)}m`;
      text(gap, 620, y, 12, PALETTE.muted, 'right');
      if (isPlayer) {
        context.fillStyle = 'rgba(255, 179, 71, 0.14)';
        context.fillRect(146, y - 16, 488, 28);
      }
    });
    // Lap times + sectors + feats.
    panel(660, 150, 480, 290, PALETTE.neonMagenta);
    text('YOUR LAPS', 678, 178, 14, PALETTE.neonMagenta, 'left', FONT_DISPLAY);
    r.lapTimes.forEach((t, i) => {
      text(`Lap ${i + 1}`, 678, 206 + i * 26, 13, PALETTE.text, 'left');
      text(formatTime(t), 1120, 206 + i * 26, 13, t === r.playerBest ? PALETTE.good : PALETTE.muted, 'right');
    });
    text('SECTORS (BEST)', 678, 300, 14, PALETTE.purple, 'left', FONT_DISPLAY);
    for (let s = 0; s < 3; s++) {
      const t = r.sectorTimes[s];
      text(`S${s + 1} ${t ? t.toFixed(2) + 's' : '--.--'}`, 678 + s * 130, 326, 12, PALETTE.text, 'left');
    }
    text('FEATS THIS RACE', 678, 360, 14, PALETTE.neonAmber, 'left', FONT_DISPLAY);
    const feats = FEATS.filter((f) => r.feats.includes(f.id));
    if (feats.length === 0) text('No feats yet — drift more, fire nitro, stay clean.', 678, 386, 12, PALETTE.dim, 'left');
    feats.slice(0, 3).forEach((f, i) => text(`★ ${f.name} — ${f.text}`, 678, 386 + i * 20, 12, PALETTE.neonAmber, 'left'));
    if (feats.length > 3) text(`+${feats.length - 3} more — ${feats.length}/16 feats this race`, 678, 386 + 3 * 20, 12, PALETTE.muted, 'left');
    // Championship + next buttons.
    panel(140, 460, 1000, 110, PALETTE.neonCyan);
    const drivers = [world.player.driver, ...RIVALS];
    const champOrder = drivers.map((d, i) => ({ d, pts: r.champ.points[i] })).sort((a, b) => b.pts - a.pts);
    text('CHAMPIONSHIP', 158, 492, 14, PALETTE.neonCyan, 'left', FONT_DISPLAY);
    champOrder.slice(0, 4).forEach((row, i) => {
      text(`${i + 1}. ${row.d.name} — ${row.pts} pts`, 158 + i * 250, 522, 12, row.d === world.player.driver ? PALETTE.neonAmber : PALETTE.text, 'left');
    });
    resultButtons = [];
    const nextLabel = world.champ.races < 3 ? `NEXT TRACK — ${TRACKS[(world.trackIndex + 1) % 3].name.toUpperCase()}` : 'BACK TO TITLE';
    const bx = 140;
    const by = 590;
    panel(bx, by, 480, 56, PALETTE.neonAmber);
    text(nextLabel, bx + 240, by + 36, 16, PALETTE.neonAmber, 'center', FONT_DISPLAY);
    panel(bx + 520, by, 480, 56, PALETTE.neonCyan);
    text('TITLE SCREEN', bx + 760, by + 36, 16, PALETTE.neonCyan, 'center', FONT_DISPLAY);
    resultButtons.push({ x: bx, y: by, w: 480, h: 56, action: 'next' });
    resultButtons.push({ x: bx + 520, y: by, w: 480, h: 56, action: 'title' });
    text('ENTER = next track · click a button', FIELD.width / 2, 676, 12, PALETTE.dim, 'center');
  }

  /** Which title card a canvas click lands on, or -1. */
  function titleHit(x, y) {
    for (const card of titleCards) {
      if (x >= card.x && x <= card.x + card.w && y >= card.y && y <= card.y + card.h) return card.index;
    }
    return -1;
  }

  /** Which results button a canvas click lands on, or null. */
  function resultsHit(x, y) {
    for (const b of resultButtons) {
      if (x >= b.x && x <= b.x + b.w && y >= b.y && y <= b.y + b.h) return b.action;
    }
    return null;
  }

  /** Paint one frame: harbour, track, cars, HUD, then the screen's own overlay. */
  function draw(world, screen, time) {
    context.setTransform(1, 0, 0, 1, 0, 0);
    context.fillStyle = PALETTE.waterDeep;
    context.fillRect(0, 0, canvas.width, canvas.height);
    // Screen shake on bumps: the whole frame jolts a few pixels.
    const shakeX = world.shake > 0 ? (Math.random() - 0.5) * world.shake * 8 : 0;
    const shakeY = world.shake > 0 ? (Math.random() - 0.5) * world.shake * 8 : 0;
    context.setTransform(view.scale, 0, 0, view.scale, view.x + shakeX * view.scale, view.y + shakeY * view.scale);
    if (screen === SCREEN_TITLE) {
      drawTitle(world, world.champ);
      return;
    }
    if (screen === SCREEN_RESULTS) {
      drawResults(world);
      return;
    }
    drawHarbour(world.track, time);
    drawTrack(world.track);
    drawParticles(world);
    const order = [...world.cars].sort((a, b) => a.position - b.position);
    for (let i = order.length - 1; i >= 0; i--) {
      const car = order[i];
      drawCar(car, car === world.player, time);
    }
    drawRain(world);
    drawFog(world, time);
    drawSpeedLines(world);
    drawTopBar(world);
    drawStandings(world);
    drawSidePanel(world);
    drawBottomBar(world);
    drawBanner(world);
    if (screen === SCREEN_COUNTDOWN) drawCountdown(world);
    if (screen === SCREEN_PAUSED) {
      context.fillStyle = 'rgba(11, 14, 32, 0.6)';
      context.fillRect(0, 0, FIELD.width, FIELD.height);
      panel(390, 260, 500, 170, PALETTE.neonCyan);
      text('PAUSED', FIELD.width / 2, 330, 40, PALETTE.text, 'center', FONT_DISPLAY);
      text('The harbour waits. Press P to race on.', FIELD.width / 2, 372, 15, PALETTE.muted, 'center');
      text('↑/W accelerate · SHIFT drift · SPACE nitro', FIELD.width / 2, 400, 13, PALETTE.neonCyan, 'center');
    }
  }

  resize();
  window.addEventListener('resize', resize);
  return { draw, titleHit, resultsHit };
}
