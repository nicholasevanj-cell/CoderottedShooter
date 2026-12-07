import { CHARACTERS } from '../shared/characters';
import { MAPS } from '../shared/maps';
import {
  CharacterId,
  GuardSnapshot,
  HazardSnapshot,
  MapId,
  MapObstacle,
  MapZone,
  PlayerSnapshot,
  ProjectileSnapshot,
  ProjectileStyle,
  ShapeSnapshot,
} from '../shared/types';

export interface FloatingText {
  id: number;
  x: number;
  y: number;
  text: string;
  color: string;
  lifeMs: number;
  maxLifeMs: number;
  scale: number;
}

export interface HitMarkerFx {
  id: number;
  x: number;
  y: number;
  lifeMs: number;
  maxLifeMs: number;
  crit: boolean;
}

export interface BurstParticle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  color: string;
  lifeMs: number;
  maxLifeMs: number;
}

const OUTLINE = '#3E4248';

let pentagonImg: HTMLImageElement | null = null;
let pirateTokenImg: HTMLImageElement | null = null;
let marioCoinImg: HTMLImageElement | null = null;
let fogCanvas: HTMLCanvasElement | null = null;

if (typeof Image !== 'undefined') {
  const baseUrl = import.meta.env.BASE_URL || '/';
  pentagonImg = new Image();
  pentagonImg.src = `${baseUrl}assets/aistudio/image_d089dd64.png`;

  pirateTokenImg = new Image();
  pirateTokenImg.src = `${baseUrl}assets/aistudio/image_fae5e6b6.png`;

  marioCoinImg = new Image();
  marioCoinImg.src = `${baseUrl}assets/aistudio/image_4f625dc8.png`;
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
}

export function drawArenaGrid(
  ctx: CanvasRenderingContext2D,
  camX: number,
  camY: number,
  viewW: number,
  viewH: number,
  arenaSize: number,
  mapId: MapId = 'classic',
  timeMs = 0
) {
  const mapDef = MAPS[mapId] ?? MAPS.classic;
  ctx.fillStyle = mapDef.outerBg;
  ctx.fillRect(0, 0, viewW, viewH);

  const left = -camX + viewW / 2;
  const top = -camY + viewH / 2;
  const centerX = left + arenaSize / 2;
  const centerY = top + arenaSize / 2;

  const step = 48;
  const worldLeft = Math.max(0, Math.floor((camX - viewW / 2) / step) * step);
  const worldRight = Math.min(arenaSize, camX + viewW / 2 + step);
  const worldTop = Math.max(0, Math.floor((camY - viewH / 2) / step) * step);
  const worldBottom = Math.min(arenaSize, camY + viewH / 2 + step);

  if (mapDef.donutArena) {
    const { innerRadius, outerRadius, crustColor, holeBg } = mapDef.donutArena;
    ctx.save();

    // Outer baked golden donut crust
    ctx.beginPath();
    ctx.arc(centerX, centerY, outerRadius + 30, 0, Math.PI * 2);
    ctx.fillStyle = crustColor;
    ctx.fill();
    ctx.lineWidth = 7;
    ctx.strokeStyle = '#92400E';
    ctx.stroke();

    // Pink frosting donut ring clipped cleanly inside outerRadius
    ctx.save();
    ctx.beginPath();
    ctx.arc(centerX, centerY, outerRadius, 0, Math.PI * 2);
    ctx.clip();

    ctx.fillStyle = mapDef.floorBg;
    ctx.fillRect(centerX - outerRadius, centerY - outerRadius, outerRadius * 2, outerRadius * 2);

    ctx.strokeStyle = mapDef.gridColor;
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (let gx = worldLeft; gx <= worldRight; gx += step) {
      const sx = left + gx;
      ctx.moveTo(sx, top + worldTop);
      ctx.lineTo(sx, top + worldBottom);
    }
    for (let gy = worldTop; gy <= worldBottom; gy += step) {
      const sy = top + gy;
      ctx.moveTo(left + worldLeft, sy);
      ctx.lineTo(left + worldRight, sy);
    }
    ctx.stroke();
    ctx.restore();

    // Center donut hole void + golden inner crust rim
    ctx.beginPath();
    ctx.arc(centerX, centerY, innerRadius, 0, Math.PI * 2);
    ctx.fillStyle = holeBg;
    ctx.fill();
    ctx.lineWidth = 28;
    ctx.strokeStyle = crustColor;
    ctx.stroke();
    ctx.lineWidth = 5;
    ctx.strokeStyle = '#92400E';
    ctx.beginPath();
    ctx.arc(centerX, centerY, innerRadius + 14, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(centerX, centerY, innerRadius - 14, 0, Math.PI * 2);
    ctx.stroke();

    ctx.restore();
    return;
  }

  ctx.save();
  ctx.fillStyle = mapDef.floorBg;
  ctx.fillRect(left, top, arenaSize, arenaSize);

  ctx.beginPath();
  ctx.rect(left, top, arenaSize, arenaSize);
  ctx.clip();

  if (mapId === 'skibidi_sewers') {
    // Stylized Water & Static Wave Crests (no moving wave animation)
    const waveStep = 144;
    const wTop = Math.max(0, Math.floor((camY - viewH / 2 - 144) / waveStep) * waveStep);
    const wLeft = Math.max(0, Math.floor((camX - viewW / 2 - 180) / 180) * 180);
    const rLeft = Math.max(0, Math.floor((camX - viewW / 2 - 220) / 220) * 220);

    // Translucent water swell bands
    ctx.fillStyle = 'rgba(56, 189, 248, 0.14)';
    for (let gy = wTop; gy <= worldBottom + waveStep; gy += waveStep * 2) {
      ctx.fillRect(left + wLeft, top + gy, worldRight - wLeft + 180, waveStep * 0.72);
    }

    // Crisp cartoon ocean wave arcs
    ctx.strokeStyle = 'rgba(224, 242, 254, 0.36)';
    ctx.lineWidth = 3;
    ctx.lineCap = 'round';
    ctx.beginPath();
    for (let gy = wTop; gy <= worldBottom + waveStep; gy += waveStep) {
      const rowShift = (Math.round(gy / waveStep) & 1) * 90;
      const sy = top + gy;
      for (let gx = wLeft - 180; gx <= worldRight + 180; gx += 180) {
        const sx = left + gx + rowShift;
        ctx.moveTo(sx, sy);
        ctx.quadraticCurveTo(sx + 45, sy - 14, sx + 90, sy);
        ctx.quadraticCurveTo(sx + 135, sy + 11, sx + 172, sy - 2);
      }
    }
    ctx.stroke();

    // Secondary sparkling water ripples
    ctx.strokeStyle = 'rgba(125, 211, 252, 0.28)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    for (let gy = wTop + 72; gy <= worldBottom + waveStep; gy += waveStep) {
      const sy = top + gy;
      for (let gx = rLeft - 220; gx <= worldRight + 220; gx += 220) {
        const sx = left + gx + 90;
        ctx.moveTo(sx, sy);
        ctx.quadraticCurveTo(sx + 28, sy - 8, sx + 56, sy);
      }
    }
    ctx.stroke();
  }

  if (mapDef.checkerboard) {
    const tile = 96;
    const tx0 = Math.max(0, Math.floor((camX - viewW / 2) / tile) * tile);
    const ty0 = Math.max(0, Math.floor((camY - viewH / 2) / tile) * tile);
    ctx.fillStyle = 'rgba(30, 27, 75, 0.055)';
    for (let gx = tx0; gx <= worldRight; gx += tile) {
      for (let gy = ty0; gy <= worldBottom; gy += tile) {
        if (((Math.round(gx / tile) + Math.round(gy / tile)) & 1) === 0) {
          ctx.fillRect(left + gx, top + gy, tile, tile);
        }
      }
    }
  }

  ctx.beginPath();
  ctx.arc(centerX, centerY, 720, 0, Math.PI * 2);
  ctx.fillStyle = mapDef.nestColor;
  ctx.fill();
  ctx.lineWidth = 3;
  ctx.strokeStyle = mapId === 'skibidi_sewers' ? 'rgba(186, 230, 253, 0.35)' : 'rgba(100, 116, 139, 0.28)';
  ctx.stroke();

  ctx.strokeStyle = mapDef.gridColor;
  ctx.lineWidth = 1;
  ctx.beginPath();
  for (let gx = worldLeft; gx <= worldRight; gx += step) {
    const sx = left + gx;
    ctx.moveTo(sx, top + worldTop);
    ctx.lineTo(sx, top + worldBottom);
  }
  for (let gy = worldTop; gy <= worldBottom; gy += step) {
    const sy = top + gy;
    ctx.moveTo(left + worldLeft, sy);
    ctx.lineTo(left + worldRight, sy);
  }
  ctx.stroke();

  ctx.strokeStyle = mapId === 'skibidi_sewers' ? '#38BDF8' : '#7A8392';
  ctx.lineWidth = 6;
  ctx.strokeRect(left, top, arenaSize, arenaSize);
  ctx.restore();
}

export function drawMapZones(ctx: CanvasRenderingContext2D, zones: MapZone[], timeMs: number) {
  for (const z of zones) {
    ctx.save();
    ctx.translate(z.x, z.y);
    const pulse = 0.5 + 0.5 * Math.sin(timeMs * 0.004);

    switch (z.kind) {
      case 'power_pad': {
        ctx.beginPath();
        ctx.arc(0, 0, z.radius, 0, Math.PI * 2);
        ctx.fillStyle = 'rgba(250, 204, 21, 0.14)';
        ctx.fill();
        ctx.lineWidth = 4;
        ctx.setLineDash([14, 10]);
        ctx.strokeStyle = `rgba(234, 179, 8, ${0.55 + pulse * 0.35})`;
        ctx.stroke();
        ctx.setLineDash([]);
        // Lightning emblem
        ctx.fillStyle = 'rgba(234, 179, 8, 0.45)';
        ctx.beginPath();
        ctx.moveTo(8, -32);
        ctx.lineTo(-14, 4);
        ctx.lineTo(2, 4);
        ctx.lineTo(-8, 34);
        ctx.lineTo(16, -4);
        ctx.lineTo(0, -4);
        ctx.closePath();
        ctx.fill();
        break;
      }

      case 'sewer_portal': {
        ctx.beginPath();
        ctx.arc(0, 0, z.radius, 0, Math.PI * 2);
        ctx.fillStyle = 'rgba(22, 163, 74, 0.18)';
        ctx.fill();
        ctx.lineWidth = 8;
        ctx.strokeStyle = '#15803D';
        ctx.stroke();

        ctx.save();
        ctx.rotate(timeMs * 0.003);
        ctx.beginPath();
        ctx.arc(0, 0, z.radius * 0.65, 0, Math.PI * 1.45);
        ctx.lineWidth = 6;
        ctx.strokeStyle = '#38BDF8';
        ctx.stroke();
        ctx.restore();

        ctx.beginPath();
        ctx.arc(0, 0, z.radius * 0.35, 0, Math.PI * 2);
        ctx.fillStyle = '#0F172A';
        ctx.fill();
        break;
      }

      case 'whirlpool': {
        ctx.save();
        ctx.rotate(-timeMs * 0.0025);
        ctx.beginPath();
        ctx.arc(0, 0, z.radius, 0, Math.PI * 2);
        ctx.fillStyle = 'rgba(14, 165, 233, 0.11)';
        ctx.fill();
        for (let ring = 0.92; ring >= 0.3; ring -= 0.28) {
          ctx.beginPath();
          ctx.arc(0, 0, z.radius * ring, 0, Math.PI * 1.35);
          ctx.lineWidth = 4;
          ctx.strokeStyle = 'rgba(2, 132, 199, 0.45)';
          ctx.stroke();
          ctx.rotate(1.1);
        }
        ctx.restore();
        break;
      }

      case 'tea_geyser': {
        ctx.beginPath();
        ctx.arc(0, 0, z.radius, 0, Math.PI * 2);
        ctx.fillStyle = 'rgba(180, 83, 9, 0.13)';
        ctx.fill();
        ctx.lineWidth = 3.5;
        ctx.strokeStyle = 'rgba(16, 185, 129, 0.55)';
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(0, 0, z.radius * (0.45 + pulse * 0.22), 0, Math.PI * 2);
        ctx.lineWidth = 2.5;
        ctx.strokeStyle = 'rgba(254, 243, 199, 0.65)';
        ctx.stroke();
        break;
      }

      case 'nuclear_rift': {
        ctx.beginPath();
        ctx.arc(0, 0, z.radius, 0, Math.PI * 2);
        ctx.fillStyle = 'rgba(132, 204, 22, 0.15)';
        ctx.fill();
        ctx.lineWidth = 4;
        ctx.setLineDash([18, 10]);
        ctx.strokeStyle = `rgba(101, 163, 13, ${0.6 + pulse * 0.35})`;
        ctx.stroke();
        ctx.setLineDash([]);
        break;
      }

      case 'sunbeam': {
        ctx.beginPath();
        ctx.arc(0, 0, z.radius, 0, Math.PI * 2);
        ctx.fillStyle = 'rgba(224, 242, 254, 0.28)';
        ctx.fill();
        ctx.lineWidth = 3.5;
        ctx.strokeStyle = `rgba(56, 189, 248, ${0.5 + pulse * 0.4})`;
        ctx.stroke();
        ctx.save();
        ctx.rotate(timeMs * 0.0012);
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.55)';
        ctx.lineWidth = 2;
        for (let i = 0; i < 4; i++) {
          ctx.rotate(Math.PI / 4);
          ctx.beginPath();
          ctx.moveTo(-z.radius * 0.5, 0);
          ctx.lineTo(z.radius * 0.5, 0);
          ctx.stroke();
        }
        ctx.restore();
        break;
      }

      case 'blood_shrine': {
        ctx.beginPath();
        ctx.arc(0, 0, z.radius, 0, Math.PI * 2);
        ctx.fillStyle = 'rgba(220, 38, 38, 0.16)';
        ctx.fill();
        ctx.lineWidth = 4;
        ctx.strokeStyle = `rgba(185, 28, 28, ${0.55 + pulse * 0.35})`;
        ctx.stroke();
        break;
      }

      case 'tall_grass': {
        ctx.beginPath();
        ctx.arc(0, 0, z.radius, 0, Math.PI * 2);
        ctx.fillStyle = 'rgba(20, 83, 45, 0.44)';
        ctx.fill();
        ctx.lineWidth = 3;
        ctx.setLineDash([12, 10]);
        ctx.strokeStyle = 'rgba(74, 222, 128, 0.55)';
        ctx.stroke();
        ctx.setLineDash([]);

        // Procedural swaying forest tall-grass tufts
        const count = Math.min(36, Math.max(18, Math.round(z.radius / 12)));
        for (let i = 0; i < count; i++) {
          const ang = i * 2.39996;
          const dist = Math.sqrt((i + 0.5) / count) * (z.radius * 0.84);
          const gx = Math.cos(ang) * dist;
          const gy = Math.sin(ang) * dist;
          const sway = Math.sin(timeMs * 0.003 + i) * 4;
          ctx.strokeStyle = i % 3 === 0 ? '#4ADE80' : i % 2 === 0 ? '#22C55E' : '#16A34A';
          ctx.lineWidth = 3.2;
          ctx.lineCap = 'round';
          ctx.beginPath();
          ctx.moveTo(gx - 5, gy + 8);
          ctx.lineTo(gx - 7 + sway, gy - 12);
          ctx.moveTo(gx, gy + 10);
          ctx.lineTo(gx + sway, gy - 16);
          ctx.moveTo(gx + 5, gy + 8);
          ctx.lineTo(gx + 7 + sway, gy - 11);
          ctx.stroke();
        }
        break;
      }
    }

    if (z.label) {
      ctx.font = '700 13px "Plus Jakarta Sans", sans-serif';
      ctx.textAlign = 'center';
      ctx.lineWidth = 3;
      ctx.strokeStyle =
        z.kind === 'tall_grass' || z.kind === 'blood_shrine' || z.kind === 'sunbeam'
          ? 'rgba(15, 23, 42, 0.9)'
          : 'rgba(255,255,255,0.88)';
      ctx.strokeText(z.label.toUpperCase(), 0, z.radius + 16);
      ctx.fillStyle =
        z.kind === 'tall_grass'
          ? '#86EFAC'
          : z.kind === 'blood_shrine'
          ? '#FCA5A5'
          : z.kind === 'sunbeam'
          ? '#BAE6FD'
          : '#1E293B';
      ctx.fillText(z.label.toUpperCase(), 0, z.radius + 16);
    }

    ctx.restore();
  }
}

export function drawMapObstacles(
  ctx: CanvasRenderingContext2D,
  obstacles: MapObstacle[],
  timeMs: number
) {
  for (const obs of obstacles) {
    ctx.save();
    ctx.translate(obs.x, obs.y);

    if (obs.isDoor && !obs.doorClosed) {
      const hw = obs.halfW ?? obs.radius;
      const hh = obs.halfH ?? obs.radius;
      ctx.strokeStyle = 'rgba(100, 116, 139, 0.45)';
      ctx.lineWidth = 3;
      ctx.setLineDash([10, 8]);
      drawRoundedRect(ctx, -hw, -hh, hw * 2, hh * 2, 12);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.font = '700 12px "JetBrains Mono", monospace';
      ctx.textAlign = 'center';
      ctx.fillStyle = '#16A34A';
      ctx.fillText('DOOR OPEN', 0, 4);
      ctx.restore();
      continue;
    }

    if (obs.shape === 'sprinkle') {
      const hw = obs.halfW ?? obs.radius;
      const hh = obs.halfH ?? 13;
      ctx.rotate(obs.rotation ?? 0);
      drawRoundedRect(ctx, -hw, -hh + 4, hw * 2, hh * 2, hh);
      ctx.fillStyle = 'rgba(15, 23, 42, 0.22)';
      ctx.fill();
      drawRoundedRect(ctx, -hw, -hh, hw * 2, hh * 2, hh);
      ctx.fillStyle = obs.color;
      ctx.fill();
      ctx.lineWidth = 3;
      ctx.strokeStyle = obs.stroke;
      ctx.stroke();

      // Glossy sugar shine
      drawRoundedRect(ctx, -hw * 0.72, -hh * 0.56, hw * 1.44, hh * 0.38, hh * 0.2);
      ctx.fillStyle = 'rgba(255, 255, 255, 0.55)';
      ctx.fill();

      ctx.restore();
      continue;
    } else if (obs.shape === 'circle') {
      if (obs.label === 'Forks Pine') {
        // Layered dark evergreen pine boughs
        ctx.fillStyle = '#064E3B';
        ctx.beginPath();
        for (let i = 0; i < 16; i++) {
          const a = (i * Math.PI * 2) / 16;
          const r = i % 2 === 0 ? obs.radius * 1.06 : obs.radius * 0.82;
          if (i === 0) ctx.moveTo(Math.cos(a) * r, Math.sin(a) * r);
          else ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r);
        }
        ctx.closePath();
        ctx.fill();
        ctx.shadowColor = 'transparent';
        ctx.lineWidth = 3.5;
        ctx.strokeStyle = '#022C22';
        ctx.stroke();

        ctx.beginPath();
        ctx.arc(0, 0, obs.radius * 0.66, 0, Math.PI * 2);
        ctx.fillStyle = '#065F46';
        ctx.fill();
        ctx.beginPath();
        ctx.arc(0, 0, obs.radius * 0.34, 0, Math.PI * 2);
        ctx.fillStyle = '#047857';
        ctx.fill();
      } else {
        ctx.beginPath();
        ctx.arc(0, 0, obs.radius, 0, Math.PI * 2);
        ctx.fillStyle = obs.color;
        ctx.fill();
        ctx.shadowColor = 'transparent';
        ctx.lineWidth = 5;
        ctx.strokeStyle = obs.stroke;
        ctx.stroke();

        if (obs.label === 'Pizza Table') {
          ctx.beginPath();
          ctx.arc(0, 0, obs.radius * 0.72, 0, Math.PI * 2);
          ctx.fillStyle = '#DC2626';
          ctx.fill();
          ctx.beginPath();
          ctx.arc(0, 0, obs.radius * 0.48, 0, Math.PI * 2);
          ctx.fillStyle = '#FEF3C7';
          ctx.fill();
        } else if (obs.label === 'Cistern') {
          ctx.beginPath();
          ctx.arc(0, 0, obs.radius * 0.68, 0, Math.PI * 2);
          ctx.fillStyle = '#BAE6FD';
          ctx.fill();
          ctx.beginPath();
          ctx.arc(0, 0, obs.radius * 0.22, 0, Math.PI * 2);
          ctx.fillStyle = '#94A3B8';
          ctx.fill();
        } else if (obs.label === 'Teacup Pillar') {
          ctx.beginPath();
          ctx.arc(0, 0, obs.radius * 0.68, 0, Math.PI * 2);
          ctx.fillStyle = '#FFFFFF';
          ctx.fill();
          ctx.beginPath();
          ctx.arc(0, 0, obs.radius * 0.45, 0, Math.PI * 2);
          ctx.fillStyle = '#92400E';
          ctx.fill();
        }
      }
    } else {
      const hw = obs.halfW ?? obs.radius;
      const hh = obs.halfH ?? obs.radius;
      drawRoundedRect(ctx, -hw, -hh, hw * 2, hh * 2, 12);
      ctx.fillStyle = obs.color;
      ctx.fill();
      ctx.shadowColor = 'transparent';
      ctx.lineWidth = 4.5;
      ctx.strokeStyle = obs.stroke;
      ctx.stroke();

      if (obs.isDoor) {
        ctx.fillStyle = '#FACC15';
        for (let sx = -hw + 14; sx < hw - 10; sx += 30) {
          ctx.fillRect(sx, -hh + 10, 12, hh * 2 - 20);
        }
      } else {
        drawRoundedRect(ctx, -hw + 8, -hh + 8, Math.max(8, hw * 2 - 16), Math.max(8, hh * 2 - 16), 8);
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.16)';
        ctx.lineWidth = 2;
        ctx.stroke();
      }
    }

    if (obs.label && obs.label !== 'Forks Pine') {
      const text = obs.isDoor ? 'DOOR LOCKED' : obs.label;
      ctx.font = '700 12px "Plus Jakarta Sans", sans-serif';
      ctx.textAlign = 'center';
      ctx.lineWidth = 3.5;
      ctx.strokeStyle = 'rgba(15, 23, 42, 0.85)';
      ctx.strokeText(text, 0, 4 + Math.sin(timeMs * 0.002) * 0);
      ctx.fillStyle = obs.isDoor ? '#FDE047' : '#FFFFFF';
      ctx.fillText(text, 0, 4);
    }

    ctx.restore();
  }
}

export function drawShape(ctx: CanvasRenderingContext2D, shape: ShapeSnapshot) {
  const { x, y, radius, angle, kind, hp, maxHp } = shape;
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);

  if (kind === 'square') {
    // Fortnite Pirate Token (Gold Compass Emblem + F Medallion)
    ctx.beginPath();
    ctx.arc(0, 0, radius * 0.85, 0, Math.PI * 2);
    ctx.fillStyle = '#523A12';
    ctx.fill();

    // Broken outer golden compass ring
    ctx.strokeStyle = '#FACC15';
    ctx.lineWidth = Math.max(2.5, radius * 0.16);
    ctx.beginPath();
    ctx.arc(0, 0, radius * 0.96, -1.25, 1.85);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(0, 0, radius * 0.96, 2.35, 3.6);
    ctx.stroke();

    // 4 primary + 4 diagonal golden compass spikes
    for (let i = 0; i < 8; i++) {
      const a = (i * Math.PI) / 4;
      const tipR = i % 2 === 0 ? radius * 1.24 : radius * 0.96;
      const baseW = i % 2 === 0 ? radius * 0.2 : radius * 0.12;
      ctx.save();
      ctx.rotate(a);
      ctx.beginPath();
      ctx.moveTo(tipR, 0);
      ctx.lineTo(radius * 0.5, -baseW);
      ctx.lineTo(radius * 0.5, baseW);
      ctx.closePath();
      ctx.fillStyle = '#FDE047';
      ctx.fill();
      ctx.lineWidth = 1.4;
      ctx.strokeStyle = '#92400E';
      ctx.stroke();
      ctx.restore();
    }

    // Clip central orb to attached Fortnite Pirate F medallion PNG (no white corners!)
    ctx.save();
    ctx.beginPath();
    ctx.arc(0, 0, radius * 0.66, 0, Math.PI * 2);
    ctx.clip();
    if (pirateTokenImg && pirateTokenImg.complete && pirateTokenImg.naturalWidth > 0) {
      const iw = pirateTokenImg.naturalWidth;
      const ih = pirateTokenImg.naturalHeight;
      const crop = Math.min(iw, ih) * 0.54;
      ctx.drawImage(
        pirateTokenImg,
        (iw - crop) / 2,
        (ih - crop) / 2,
        crop,
        crop,
        -radius * 0.68,
        -radius * 0.68,
        radius * 1.36,
        radius * 1.36
      );
    } else {
      ctx.fillStyle = '#FACC15';
      ctx.fillRect(-radius, -radius, radius * 2, radius * 2);
      ctx.fillStyle = '#FFFFFF';
      ctx.font = `900 ${Math.round(radius * 0.9)}px "Fredoka", sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('F', 0, 1);
    }
    ctx.restore();

    ctx.beginPath();
    ctx.arc(0, 0, radius * 0.66, 0, Math.PI * 2);
    ctx.lineWidth = 2.4;
    ctx.strokeStyle = '#92400E';
    ctx.stroke();
  } else if (kind === 'triangle') {
    // Mario Golden Coin (Attached PNG clipped tightly to circular coin rim)
    ctx.save();
    ctx.beginPath();
    ctx.arc(0, 0, radius, 0, Math.PI * 2);
    ctx.clip();
    if (marioCoinImg && marioCoinImg.complete && marioCoinImg.naturalWidth > 0) {
      const iw = marioCoinImg.naturalWidth;
      const ih = marioCoinImg.naturalHeight;
      const padX = iw * 0.03;
      const padY = ih * 0.03;
      ctx.drawImage(
        marioCoinImg,
        padX,
        padY,
        iw - padX * 2,
        ih - padY * 2,
        -radius,
        -radius,
        radius * 2,
        radius * 2
      );
    } else {
      ctx.fillStyle = '#FACC15';
      ctx.fillRect(-radius, -radius, radius * 2, radius * 2);
      drawRoundedRect(ctx, -radius * 0.16, -radius * 0.45, radius * 0.32, radius * 0.9, 3);
      ctx.fillStyle = '#FEF08A';
      ctx.fill();
      ctx.lineWidth = 1.6;
      ctx.strokeStyle = '#A16207';
      ctx.stroke();
    }
    ctx.restore();

    ctx.beginPath();
    ctx.arc(0, 0, radius, 0, Math.PI * 2);
    ctx.lineWidth = 2.6;
    ctx.strokeStyle = '#92400E';
    ctx.stroke();
  } else {
    // The Pentagon in DC (Attached Aerial Photo Clipped to Pentagon Shape)
    const isAlpha = kind === 'alpha_pentagon';
    const tracePentagon = (r: number) => {
      ctx.beginPath();
      for (let i = 0; i < 5; i++) {
        const a = (i * Math.PI * 2) / 5 - Math.PI / 2;
        const px = Math.cos(a) * r;
        const py = Math.sin(a) * r;
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
    };

    if (isAlpha) {
      tracePentagon(radius + 6);
      ctx.strokeStyle = 'rgba(99, 102, 241, 0.45)';
      ctx.lineWidth = 8;
      ctx.stroke();
    }

    if (pentagonImg && pentagonImg.complete && pentagonImg.naturalWidth > 0) {
      ctx.save();
      tracePentagon(radius);
      ctx.clip();
      ctx.drawImage(pentagonImg, -radius * 1.05, -radius * 1.05, radius * 2.1, radius * 2.1);
      ctx.restore();
      tracePentagon(radius);
      ctx.lineWidth = isAlpha ? 4.5 : 3;
      ctx.strokeStyle = isAlpha ? '#312E81' : '#334155';
      ctx.stroke();
    } else {
      tracePentagon(radius);
      ctx.fillStyle = isAlpha ? '#CBD5E1' : '#E2E8F0';
      ctx.fill();
      ctx.lineWidth = isAlpha ? 4.5 : 3;
      ctx.strokeStyle = isAlpha ? '#312E81' : '#475569';
      ctx.stroke();

      tracePentagon(radius * 0.42);
      ctx.fillStyle = '#22C55E';
      ctx.fill();
    }
  }

  ctx.restore();

  if (hp < maxHp) {
    const bw = Math.max(30, radius * 1.5);
    const ratio = Math.max(0, hp / maxHp);
    ctx.fillStyle = '#4A4E54';
    drawRoundedRect(ctx, x - bw / 2 - 1, y + radius + 7, bw + 2, 6, 3);
    ctx.fill();
    ctx.fillStyle = '#85E37D';
    drawRoundedRect(ctx, x - bw / 2, y + radius + 8, bw * ratio, 4, 2);
    ctx.fill();
  }
}

export function drawHazard(ctx: CanvasRenderingContext2D, haz: HazardSnapshot) {
  ctx.save();
  ctx.translate(haz.x, haz.y);
  const alpha = Math.max(0.14, haz.ttlRatio);

  switch (haz.kind) {
    case 'vortex': {
      ctx.rotate(haz.angle);
      ctx.beginPath();
      ctx.arc(0, 0, haz.radius, 0, Math.PI * 2);
      ctx.fillStyle = `rgba(56, 189, 248, ${alpha * 0.24})`;
      ctx.fill();
      ctx.lineWidth = 4;
      ctx.strokeStyle = `rgba(14, 165, 233, ${alpha * 0.85})`;
      ctx.setLineDash([20, 12]);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.beginPath();
      ctx.arc(0, 0, haz.radius * 0.5, 0, Math.PI * 2);
      ctx.strokeStyle = `rgba(255, 255, 255, ${alpha * 0.75})`;
      ctx.lineWidth = 3;
      ctx.stroke();
      break;
    }

    case 'call_ring': {
      ctx.beginPath();
      ctx.arc(0, 0, haz.radius, 0, Math.PI * 2);
      ctx.fillStyle = `rgba(34, 197, 94, ${alpha * 0.18})`;
      ctx.fill();
      ctx.lineWidth = 5;
      ctx.strokeStyle = `rgba(34, 197, 94, ${alpha * 0.9})`;
      ctx.stroke();
      break;
    }

    case 'jumpscare_ring': {
      ctx.beginPath();
      ctx.arc(0, 0, haz.radius, 0, Math.PI * 2);
      ctx.fillStyle = `rgba(146, 64, 14, ${alpha * 0.28})`;
      ctx.fill();
      ctx.lineWidth = 7;
      ctx.strokeStyle = `rgba(239, 68, 68, ${alpha * 0.95})`;
      ctx.stroke();
      break;
    }

    case 'ink_blot': {
      ctx.rotate(haz.angle * 0.2);
      ctx.beginPath();
      for (let i = 0; i < 10; i++) {
        const a = (i * Math.PI * 2) / 10;
        const r = haz.radius * (i % 2 === 0 ? 1 : 0.78);
        if (i === 0) ctx.moveTo(Math.cos(a) * r, Math.sin(a) * r);
        else ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r);
      }
      ctx.closePath();
      ctx.fillStyle = `rgba(136, 19, 55, ${alpha * 0.34})`;
      ctx.fill();
      ctx.lineWidth = 3;
      ctx.strokeStyle = `rgba(253, 164, 175, ${alpha * 0.8})`;
      ctx.stroke();
      break;
    }

    case 'tidal_wave': {
      ctx.rotate(haz.angle);
      ctx.beginPath();
      ctx.arc(0, 0, haz.radius, -1.1, 1.1);
      ctx.lineWidth = 10;
      ctx.strokeStyle = `rgba(2, 132, 199, ${alpha * 0.75})`;
      ctx.stroke();
      ctx.lineWidth = 4;
      ctx.strokeStyle = `rgba(224, 242, 254, ${alpha * 0.9})`;
      ctx.stroke();
      break;
    }

    case 'tea_puddle': {
      ctx.beginPath();
      ctx.arc(0, 0, haz.radius, 0, Math.PI * 2);
      ctx.fillStyle = `rgba(146, 64, 14, ${alpha * 0.36})`;
      ctx.fill();
      ctx.lineWidth = 2.5;
      ctx.strokeStyle = `rgba(253, 230, 138, ${alpha * 0.85})`;
      ctx.stroke();
      break;
    }

    case 'twilight_dazzle': {
      ctx.beginPath();
      ctx.arc(0, 0, haz.radius, 0, Math.PI * 2);
      ctx.fillStyle = `rgba(226, 232, 240, ${alpha * 0.35})`;
      ctx.fill();
      ctx.lineWidth = 6;
      ctx.strokeStyle = `rgba(56, 189, 248, ${alpha * 0.95})`;
      ctx.stroke();
      break;
    }

    case 'blood_ring': {
      ctx.beginPath();
      ctx.arc(0, 0, haz.radius, 0, Math.PI * 2);
      ctx.fillStyle = `rgba(220, 38, 38, ${alpha * 0.24})`;
      ctx.fill();
      ctx.lineWidth = 6;
      ctx.strokeStyle = `rgba(239, 68, 68, ${alpha * 0.95})`;
      ctx.stroke();
      break;
    }

    case 'shockwave': {
      ctx.beginPath();
      ctx.arc(0, 0, haz.radius, 0, Math.PI * 2);
      ctx.fillStyle = `rgba(245, 158, 11, ${alpha * 0.2})`;
      ctx.fill();
      ctx.lineWidth = 6;
      ctx.strokeStyle = `rgba(217, 119, 6, ${alpha * 0.9})`;
      ctx.stroke();
      break;
    }

    case 'foam': {
      ctx.beginPath();
      ctx.arc(0, 0, haz.radius, 0, Math.PI * 2);
      ctx.fillStyle = `rgba(180, 115, 70, ${alpha * 0.34})`;
      ctx.fill();
      ctx.lineWidth = 2.5;
      ctx.strokeStyle = `rgba(253, 230, 200, ${alpha * 0.85})`;
      ctx.stroke();
      break;
    }

    case 'burp': {
      ctx.beginPath();
      ctx.arc(0, 0, haz.radius, 0, Math.PI * 2);
      ctx.fillStyle = `rgba(132, 204, 22, ${alpha * 0.3})`;
      ctx.fill();
      ctx.lineWidth = 3;
      ctx.strokeStyle = `rgba(101, 163, 13, ${alpha * 0.75})`;
      ctx.stroke();
      break;
    }

    case 'jawline': {
      ctx.rotate(haz.angle);
      ctx.beginPath();
      ctx.arc(0, 0, haz.radius, -0.75, 0.75);
      ctx.lineWidth = 10;
      ctx.strokeStyle = `rgba(251, 191, 36, ${alpha * 0.9})`;
      ctx.stroke();
      break;
    }

    case 'outsource_ring': {
      ctx.beginPath();
      ctx.arc(0, 0, haz.radius, 0, Math.PI * 2);
      ctx.fillStyle = `rgba(34, 211, 238, ${alpha * 0.2})`;
      ctx.fill();
      ctx.lineWidth = 5;
      ctx.setLineDash([14, 10]);
      ctx.strokeStyle = haz.color || `rgba(16, 185, 129, ${alpha * 0.95})`;
      ctx.stroke();
      ctx.setLineDash([]);
      break;
    }

    default: {
      ctx.beginPath();
      ctx.arc(0, 0, haz.radius, 0, Math.PI * 2);
      ctx.fillStyle = `rgba(249, 115, 22, ${alpha * 0.24})`;
      ctx.fill();
      ctx.lineWidth = 3;
      ctx.strokeStyle = `rgba(255, 255, 255, ${alpha * 0.8})`;
      ctx.stroke();
      break;
    }
  }

  ctx.restore();
}

export function drawProjectile(ctx: CanvasRenderingContext2D, b: ProjectileSnapshot) {
  ctx.save();
  ctx.translate(b.x, b.y);
  ctx.rotate(b.angle);

  const style: ProjectileStyle = b.style;
  const r = b.radius;

  switch (style) {
    case 'donut': {
      // Homer Pink-Frosted Sprinkle Donut
      ctx.beginPath();
      ctx.arc(0, 0, r, 0, Math.PI * 2);
      ctx.fillStyle = '#F59E0B';
      ctx.fill();
      ctx.lineWidth = 2.5;
      ctx.strokeStyle = OUTLINE;
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(0, 0, r * 0.84, 0, Math.PI * 2);
      ctx.fillStyle = '#F472B6';
      ctx.fill();
      // Rainbow sprinkles
      const spColors = ['#EF4444', '#38BDF8', '#FACC15', '#FFFFFF'];
      for (let i = 0; i < 6; i++) {
        const a = (i * Math.PI * 2) / 6;
        ctx.fillStyle = spColors[i % spColors.length];
        ctx.save();
        ctx.translate(Math.cos(a) * r * 0.56, Math.sin(a) * r * 0.56);
        ctx.rotate(a + 0.7);
        ctx.fillRect(-2.4, -1, 4.8, 2);
        ctx.restore();
      }
      ctx.beginPath();
      ctx.arc(0, 0, r * 0.34, 0, Math.PI * 2);
      ctx.fillStyle = '#EAECEF';
      ctx.fill();
      ctx.strokeStyle = OUTLINE;
      ctx.lineWidth = 1.8;
      ctx.stroke();
      break;
    }

    case 'teacup': {
      // Thatcher Porcelain Saucer + Steaming Earl Grey Teacup + Teabag Tag
      ctx.beginPath();
      ctx.arc(0, 0, r * 1.12, 0, Math.PI * 2);
      ctx.fillStyle = '#F8FAFC';
      ctx.fill();
      ctx.lineWidth = 2;
      ctx.strokeStyle = '#64748B';
      ctx.stroke();

      ctx.beginPath();
      ctx.arc(0, 0, r * 0.86, 0, Math.PI * 2);
      ctx.fillStyle = '#FFFFFF';
      ctx.fill();
      ctx.lineWidth = 2;
      ctx.strokeStyle = '#EAB308';
      ctx.stroke();

      ctx.beginPath();
      ctx.arc(0, 0, r * 0.62, 0, Math.PI * 2);
      ctx.fillStyle = '#92400E';
      ctx.fill();
      // Teabag string & yellow tag
      ctx.strokeStyle = '#E2E8F0';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(-r * 0.9, r * 0.55);
      ctx.stroke();
      ctx.fillStyle = '#FACC15';
      ctx.fillRect(-r * 1.15, r * 0.4, 5, 5);
      break;
    }

    case 'phone': {
      // John Pork Calling Smartphone with Signal Arcs
      drawRoundedRect(ctx, -r * 0.85, -r * 1.15, r * 1.7, r * 2.3, 4);
      ctx.fillStyle = '#0F172A';
      ctx.fill();
      ctx.lineWidth = 2;
      ctx.strokeStyle = '#FFFFFF';
      ctx.stroke();
      drawRoundedRect(ctx, -r * 0.62, -r * 0.84, r * 1.24, r * 1.68, 2);
      ctx.fillStyle = '#22C55E';
      ctx.fill();
      ctx.strokeStyle = '#86EFAC';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(r * 0.9, 0, r * 0.5, -0.7, 0.7);
      ctx.stroke();
      break;
    }

    case 'mic': {
      // Freddy Fazbear Vintage Stage Microphone
      ctx.fillStyle = '#1E293B';
      ctx.fillRect(-r * 1.25, -3.5, r * 1.4, 7);
      ctx.fillStyle = '#FACC15';
      ctx.fillRect(-r * 0.1, -4, 4, 8);
      ctx.beginPath();
      ctx.arc(r * 0.48, 0, r * 0.7, 0, Math.PI * 2);
      ctx.fillStyle = '#CBD5E1';
      ctx.fill();
      ctx.lineWidth = 2.2;
      ctx.strokeStyle = '#0F172A';
      ctx.stroke();
      ctx.strokeStyle = '#475569';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(r * 0.48, -r * 0.65);
      ctx.lineTo(r * 0.48, r * 0.65);
      ctx.stroke();
      break;
    }

    case 'quill': {
      // Verity Gothic Feather Quill + Crimson Ink Nib
      ctx.beginPath();
      ctx.moveTo(r * 1.45, 0);
      ctx.lineTo(-r * 0.95, -r * 0.65);
      ctx.lineTo(-r * 0.4, 0);
      ctx.lineTo(-r * 0.95, r * 0.65);
      ctx.closePath();
      ctx.fillStyle = '#BE123C';
      ctx.fill();
      ctx.lineWidth = 2;
      ctx.strokeStyle = '#FFF1F2';
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(r * 1.45, 0);
      ctx.lineTo(r * 0.75, -r * 0.24);
      ctx.lineTo(r * 0.75, r * 0.24);
      ctx.closePath();
      ctx.fillStyle = '#FACC15';
      ctx.fill();
      break;
    }

    case 'shark_bite': {
      // Tralalero Shark Jaw + Mini Nike Blue Sneaker Trail
      drawRoundedRect(ctx, -r * 1.25, -r * 0.36, r * 0.8, r * 0.72, 3);
      ctx.fillStyle = '#2563EB';
      ctx.fill();
      ctx.strokeStyle = '#FFFFFF';
      ctx.lineWidth = 1.5;
      ctx.stroke();

      ctx.beginPath();
      ctx.arc(r * 0.15, 0, r * 0.95, -0.95, 0.95);
      ctx.lineTo(-r * 0.2, 0);
      ctx.closePath();
      ctx.fillStyle = '#0284C7';
      ctx.fill();
      ctx.lineWidth = 2.4;
      ctx.strokeStyle = '#FFFFFF';
      ctx.stroke();
      break;
    }

    case 'vamp_fang': {
      // Playboi Carti Opium Crimson Bat Crescent + Twin Fangs
      ctx.beginPath();
      ctx.arc(0, 0, r * 1.05, -1.05, 1.05);
      ctx.lineWidth = 5.5;
      ctx.strokeStyle = '#DC2626';
      ctx.stroke();
      ctx.fillStyle = '#FFFFFF';
      ctx.beginPath();
      ctx.moveTo(r * 0.4, -r * 0.55);
      ctx.lineTo(r * 1.1, -r * 0.3);
      ctx.lineTo(r * 0.4, -r * 0.1);
      ctx.moveTo(r * 0.4, r * 0.1);
      ctx.lineTo(r * 1.1, r * 0.3);
      ctx.lineTo(r * 0.4, r * 0.55);
      ctx.fill();
      break;
    }

    case 'diamond_shard': {
      // Pattinson Sparkle Diamond Prism
      ctx.beginPath();
      ctx.moveTo(r * 1.4, 0);
      ctx.lineTo(0, -r * 0.8);
      ctx.lineTo(-r * 1.15, 0);
      ctx.lineTo(0, r * 0.8);
      ctx.closePath();
      ctx.fillStyle = '#E0F2FE';
      ctx.fill();
      ctx.lineWidth = 2.2;
      ctx.strokeStyle = '#38BDF8';
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(-r * 1.15, 0);
      ctx.lineTo(r * 1.4, 0);
      ctx.moveTo(0, -r * 0.8);
      ctx.lineTo(0, r * 0.8);
      ctx.strokeStyle = '#FFFFFF';
      ctx.lineWidth = 1.4;
      ctx.stroke();
      break;
    }

    case 'paper_plane': {
      // Flat Stanley Folded Airmail Paper Plane
      ctx.beginPath();
      ctx.moveTo(r * 1.5, 0);
      ctx.lineTo(-r * 1.05, -r * 0.9);
      ctx.lineTo(-r * 0.42, 0);
      ctx.lineTo(-r * 1.05, r * 0.9);
      ctx.closePath();
      ctx.fillStyle = '#FFFFFF';
      ctx.fill();
      ctx.lineWidth = 2.2;
      ctx.strokeStyle = '#2563EB';
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(r * 1.5, 0);
      ctx.lineTo(-r * 0.42, 0);
      ctx.strokeStyle = '#EF4444';
      ctx.lineWidth = 2;
      ctx.stroke();
      break;
    }

    case 'plunger': {
      // Skibidi Red Suction Plunger
      ctx.fillStyle = '#854D0E';
      ctx.fillRect(-r * 1.25, -2.5, r * 1.35, 5);
      ctx.fillStyle = '#CBD5E1';
      ctx.fillRect(-r * 0.1, -3.5, 4, 7);
      ctx.beginPath();
      ctx.arc(r * 0.35, 0, r * 0.78, -Math.PI / 2, Math.PI / 2, true);
      ctx.closePath();
      ctx.fillStyle = '#EF4444';
      ctx.fill();
      ctx.lineWidth = 2.2;
      ctx.strokeStyle = OUTLINE;
      ctx.stroke();
      break;
    }

    case 'drum_ring': {
      // Tung Tung 3AM Wooden Drum Bat
      ctx.beginPath();
      ctx.arc(0, 0, r, 0, Math.PI * 2);
      ctx.fillStyle = '#D97706';
      ctx.fill();
      ctx.lineWidth = 3;
      ctx.strokeStyle = '#451A03';
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(0, 0, r * 0.48, 0, Math.PI * 2);
      ctx.fillStyle = '#FEF3C7';
      ctx.fill();
      break;
    }

    case 'pie': {
      // Three Stooges Slapstick Whipped-Cream Pie + Cherry
      ctx.beginPath();
      ctx.arc(0, 0, r * 1.05, 0, Math.PI * 2);
      ctx.fillStyle = '#CBD5E1';
      ctx.fill();
      ctx.lineWidth = 2.2;
      ctx.strokeStyle = '#475569';
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(0, 0, r * 0.85, 0, Math.PI * 2);
      ctx.fillStyle = '#FFFBEB';
      ctx.fill();
      ctx.beginPath();
      ctx.arc(0, 0, r * 0.34, 0, Math.PI * 2);
      ctx.fillStyle = '#EF4444';
      ctx.fill();
      break;
    }

    case 'crema': {
      // Ballerina Frosted Espresso Swirl Shot
      ctx.beginPath();
      ctx.arc(0, 0, r, 0, Math.PI * 2);
      ctx.fillStyle = '#F472B6';
      ctx.fill();
      ctx.lineWidth = 2.4;
      ctx.strokeStyle = '#FFFFFF';
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(0, 0, r * 0.68, 0, Math.PI * 2);
      ctx.fillStyle = '#6F4E37';
      ctx.fill();
      ctx.beginPath();
      ctx.arc(0, 0, r * 0.34, 0, Math.PI * 2);
      ctx.fillStyle = '#FEF3C7';
      ctx.fill();
      break;
    }

    case 'rizz_bolt': {
      // Rizzler Golden 4-Point Sparkle Star
      ctx.beginPath();
      for (let i = 0; i < 8; i++) {
        const a = (i * Math.PI) / 4;
        const rad = i % 2 === 0 ? r * 1.25 : r * 0.48;
        if (i === 0) ctx.moveTo(Math.cos(a) * rad, Math.sin(a) * rad);
        else ctx.lineTo(Math.cos(a) * rad, Math.sin(a) * rad);
      }
      ctx.closePath();
      ctx.fillStyle = '#FACC15';
      ctx.fill();
      ctx.lineWidth = 2;
      ctx.strokeStyle = OUTLINE;
      ctx.stroke();
      break;
    }

    default: {
      ctx.beginPath();
      ctx.arc(0, 0, r, 0, Math.PI * 2);
      ctx.fillStyle = b.color || '#00B2E1';
      ctx.fill();
      ctx.lineWidth = 2.5;
      ctx.strokeStyle = OUTLINE;
      ctx.stroke();
      break;
    }
  }

  ctx.restore();
}

function drawStickerBase(
  ctx: CanvasRenderingContext2D,
  radius: number,
  fill: string | CanvasGradient,
  isYou?: boolean
) {
  ctx.save();

  // Fast solid offset shadow (avoids costly software Gaussian shadowBlur)
  ctx.beginPath();
  ctx.arc(0, 4, radius + 4, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(15, 23, 42, 0.2)';
  ctx.fill();

  // White die-cut PNG sticker halo
  ctx.beginPath();
  ctx.arc(0, 0, radius + 4, 0, Math.PI * 2);
  ctx.fillStyle = '#FFFFFF';
  ctx.fill();
  ctx.lineWidth = isYou ? 2.8 : 2;
  ctx.strokeStyle = isYou ? '#0284C7' : OUTLINE;
  ctx.stroke();

  ctx.beginPath();
  ctx.arc(0, 0, radius, 0, Math.PI * 2);
  ctx.fillStyle = fill;
  ctx.fill();
  ctx.restore();
}

export function drawCharacterToken(
  ctx: CanvasRenderingContext2D,
  charId: CharacterId,
  x: number,
  y: number,
  radius: number,
  aimAngle: number,
  recoil: number,
  timeMs: number,
  opts?: {
    shieldActive?: boolean;
    frenzyActive?: boolean;
    spinActive?: boolean;
    paperThinActive?: boolean;
    vampRageActive?: boolean;
    silenced?: boolean;
    dazzled?: boolean;
    invisible?: boolean;
    isYou?: boolean;
  }
) {
  const def = CHARACTERS[charId];
  ctx.save();
  ctx.translate(x, y);

  if (opts?.invisible) {
    ctx.globalAlpha = 0.34;
  }

  if (opts?.paperThinActive) {
    ctx.scale(0.38, 1.08);
  }

  // Status Auras
  if (opts?.shieldActive) {
    ctx.beginPath();
    ctx.arc(0, 0, radius + 12, 0, Math.PI * 2);
    ctx.strokeStyle = charId === 'pattinson' ? '#38BDF8' : '#2563EB';
    ctx.lineWidth = 5;
    ctx.stroke();
    ctx.fillStyle = 'rgba(56, 189, 248, 0.14)';
    ctx.fill();
  }
  if (opts?.vampRageActive) {
    ctx.beginPath();
    ctx.arc(0, 0, radius + 10 + Math.sin(timeMs * 0.03) * 4, 0, Math.PI * 2);
    ctx.strokeStyle = '#DC2626';
    ctx.lineWidth = 4;
    ctx.stroke();
  } else if (opts?.frenzyActive) {
    ctx.beginPath();
    ctx.arc(0, 0, radius + 9 + Math.sin(timeMs * 0.02) * 3, 0, Math.PI * 2);
    ctx.strokeStyle = '#84CC16';
    ctx.lineWidth = 3.5;
    ctx.stroke();
  }

  const bodySpin = opts?.spinActive ? timeMs * 0.018 : 0;

  // Tank Barrels behind the sticker portrait
  ctx.save();
  ctx.rotate(aimAngle + bodySpin);
  const kick = recoil * 4.5;
  for (const barrel of def.barrels) {
    ctx.save();
    ctx.rotate(barrel.offsetAngle);
    ctx.fillStyle = '#94A3B8';
    ctx.strokeStyle = OUTLINE;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.rect(-kick, barrel.offsetSide - barrel.width / 2, barrel.length, barrel.width);
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }
  ctx.restore();

  // Special 3-unit PNG-sticker formation for The Three Stooges
  if (def.trioFormation) {
    const orbitSpeed = opts?.spinActive ? 0.018 : 0.0028;
    const orbitR = opts?.spinActive ? radius * 0.96 : radius * 0.64;
    const sr = radius * 0.45;
    const hairColors = ['#111827', '#9A3412', '#FDE68A'];

    for (let i = 0; i < 3; i++) {
      const a = timeMs * orbitSpeed + (i * Math.PI * 2) / 3;
      ctx.save();
      ctx.translate(Math.cos(a) * orbitR, Math.sin(a) * orbitR);
      drawStickerBase(ctx, sr, '#FDBA74', opts?.isYou);

      if (i === 0) {
        // Moe bowl cut
        ctx.beginPath();
        ctx.arc(0, -3, sr * 0.98, Math.PI, 0);
        ctx.fillStyle = hairColors[0];
        ctx.fill();
      } else if (i === 1) {
        // Larry puffy side hair
        ctx.fillStyle = hairColors[1];
        ctx.beginPath();
        ctx.arc(-sr * 0.78, -2, 6, 0, Math.PI * 2);
        ctx.arc(sr * 0.78, -2, 6, 0, Math.PI * 2);
        ctx.fill();
      } else {
        // Curly shiny bald head
        ctx.fillStyle = '#FFF7ED';
        ctx.beginPath();
        ctx.arc(-4, -6, 4.5, 0, Math.PI * 2);
        ctx.fill();
      }

      ctx.fillStyle = '#111827';
      ctx.beginPath();
      ctx.arc(-4.5, -1, 2.2, 0, Math.PI * 2);
      ctx.arc(4.5, -1, 2.2, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = i === 2 ? '#EF4444' : '#EA580C';
      ctx.beginPath();
      ctx.arc(0, 5, 2.8, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
    ctx.restore();
    return;
  }

  // Ballerina tutu skirt behind cup
  if (charId === 'ballerina') {
    ctx.save();
    ctx.rotate(timeMs * (opts?.spinActive ? 0.024 : 0.005));
    ctx.fillStyle = '#F472B6';
    ctx.strokeStyle = '#FFFFFF';
    ctx.lineWidth = 2.5;
    for (let i = 0; i < 9; i++) {
      const a = (i * Math.PI * 2) / 9;
      ctx.beginPath();
      ctx.ellipse(
        Math.cos(a) * (radius * 0.78),
        Math.sin(a) * (radius * 0.78),
        radius * 0.44,
        radius * 0.24,
        a,
        0,
        Math.PI * 2
      );
      ctx.fill();
      ctx.stroke();
    }
    ctx.restore();
  }

  // Flat Stanley literal rectangular paper cutout!
  if (charId === 'flat_stanley') {
    ctx.save();
    drawRoundedRect(ctx, -radius * 0.9, -radius * 1.15 + 4, radius * 1.8, radius * 2.3, 6);
    ctx.fillStyle = 'rgba(15, 23, 42, 0.2)';
    ctx.fill();
    drawRoundedRect(ctx, -radius * 0.9, -radius * 1.15, radius * 1.8, radius * 2.3, 6);
    ctx.fillStyle = '#FFFFFF';
    ctx.fill();
    ctx.lineWidth = 2.5;
    ctx.strokeStyle = opts?.isYou ? '#0284C7' : OUTLINE;
    ctx.stroke();

    // Red/Blue striped shirt
    ctx.fillStyle = '#EF4444';
    ctx.fillRect(-radius * 0.76, 4, radius * 1.52, radius * 0.92);
    ctx.fillStyle = '#2563EB';
    ctx.fillRect(-radius * 0.76, 12, radius * 1.52, 6);

    // Paper face + hair
    ctx.fillStyle = '#FDE68A';
    ctx.fillRect(-radius * 0.62, -radius * 0.85, radius * 1.24, radius * 0.88);
    ctx.fillStyle = '#78350F';
    ctx.fillRect(-radius * 0.65, -radius * 0.96, radius * 1.3, 9);

    ctx.fillStyle = '#111827';
    ctx.beginPath();
    ctx.arc(-7, -11, 2.5, 0, Math.PI * 2);
    ctx.arc(7, -11, 2.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.arc(0, -6, 6, 0.1, Math.PI - 0.1);
    ctx.strokeStyle = '#111827';
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.restore();
    ctx.restore();
    return;
  }

  // Base PNG Sticker Medallion with rich shaded portrait
  const grad = ctx.createRadialGradient(-radius * 0.3, -radius * 0.3, radius * 0.1, 0, 0, radius);
  grad.addColorStop(0, '#FFFFFF');
  grad.addColorStop(0.25, def.primaryColor);
  grad.addColorStop(1, def.primaryColor);
  drawStickerBase(ctx, radius, grad, opts?.isYou);

  switch (charId) {
    case 'rookie': {
      ctx.fillStyle = '#EF4444';
      ctx.fillRect(-radius * 0.85, -radius * 0.42, radius * 1.7, 7);
      ctx.fillStyle = '#FFFFFF';
      ctx.beginPath();
      ctx.arc(-7, 3, 4, 0, Math.PI * 2);
      ctx.arc(7, 3, 4, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#0F172A';
      ctx.beginPath();
      ctx.arc(-7, 3, 2, 0, Math.PI * 2);
      ctx.arc(7, 3, 2, 0, Math.PI * 2);
      ctx.fill();
      break;
    }

    case 'skibidi': {
      // Porcelain toilet tank rectangle behind head
      drawRoundedRect(ctx, -radius * 0.72, -radius * 1.05, radius * 1.44, radius * 0.55, 5);
      ctx.fillStyle = '#E2E8F0';
      ctx.fill();
      ctx.lineWidth = 2;
      ctx.strokeStyle = OUTLINE;
      ctx.stroke();
      // Bowl water
      ctx.beginPath();
      ctx.arc(0, 2, radius * 0.78, 0, Math.PI * 2);
      ctx.fillStyle = '#BAE6FD';
      ctx.fill();
      // Shaded human head popping out
      ctx.beginPath();
      ctx.arc(0, 1, radius * 0.58, 0, Math.PI * 2);
      ctx.fillStyle = '#FDBA74';
      ctx.fill();
      ctx.lineWidth = 2;
      ctx.strokeStyle = OUTLINE;
      ctx.stroke();
      // Expressive wide eyes & toothy grin
      ctx.fillStyle = '#FFFFFF';
      ctx.beginPath();
      ctx.arc(-6, -3, 4, 0, Math.PI * 2);
      ctx.arc(6, -3, 4, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#111827';
      ctx.beginPath();
      ctx.arc(-6, -3, 2, 0, Math.PI * 2);
      ctx.arc(6, -3, 2, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.arc(0, 4, 8, 0.1, Math.PI - 0.1);
      ctx.fillStyle = '#FFFFFF';
      ctx.fill();
      ctx.strokeStyle = '#111827';
      ctx.lineWidth = 1.6;
      ctx.stroke();
      break;
    }

    case 'ballerina': {
      ctx.beginPath();
      ctx.arc(0, 0, radius * 0.78, 0, Math.PI * 2);
      ctx.fillStyle = '#6F4E37';
      ctx.fill();
      ctx.fillStyle = '#FFFBEB';
      ctx.beginPath();
      ctx.arc(-5, -3, 5.5, 0, Math.PI * 2);
      ctx.arc(5, -3, 5.5, 0, Math.PI * 2);
      ctx.lineTo(0, 8);
      ctx.closePath();
      ctx.fill();
      // Golden tiara
      ctx.fillStyle = '#FACC15';
      ctx.beginPath();
      ctx.moveTo(-10, -radius * 0.88);
      ctx.lineTo(0, -radius * 1.22);
      ctx.lineTo(10, -radius * 0.88);
      ctx.closePath();
      ctx.fill();
      break;
    }

    case 'john_pork': {
      // Floppy pig ears
      ctx.fillStyle = '#F472B6';
      ctx.strokeStyle = '#FFFFFF';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.ellipse(-radius * 0.72, -radius * 0.62, 9, 6, -0.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.beginPath();
      ctx.ellipse(radius * 0.72, -radius * 0.62, 9, 6, 0.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      // Blue shirt collar at bottom
      ctx.beginPath();
      ctx.arc(0, 0, radius * 0.96, 0.45, Math.PI - 0.45);
      ctx.fillStyle = '#2563EB';
      ctx.fill();

      // Big pink pig snout
      ctx.beginPath();
      ctx.ellipse(0, 4, 12, 8.5, 0, 0, Math.PI * 2);
      ctx.fillStyle = '#F472B6';
      ctx.fill();
      ctx.strokeStyle = '#9D174D';
      ctx.lineWidth = 1.8;
      ctx.stroke();
      ctx.fillStyle = '#831843';
      ctx.beginPath();
      ctx.arc(-4.5, 4, 2.3, 0, Math.PI * 2);
      ctx.arc(4.5, 4, 2.3, 0, Math.PI * 2);
      ctx.fill();

      // Shiny eyes
      ctx.fillStyle = '#111827';
      ctx.beginPath();
      ctx.arc(-9, -8, 3, 0, Math.PI * 2);
      ctx.arc(9, -8, 3, 0, Math.PI * 2);
      ctx.fill();
      break;
    }

    case 'freddy': {
      // Round bear ears
      ctx.fillStyle = '#78350F';
      ctx.strokeStyle = '#FFFFFF';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(-radius * 0.74, -radius * 0.74, 9, 0, Math.PI * 2);
      ctx.arc(radius * 0.74, -radius * 0.74, 9, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      // Top hat
      ctx.fillStyle = '#0F172A';
      ctx.fillRect(-13, -radius * 1.18, 26, 14);
      ctx.fillRect(-19, -radius * 0.82, 38, 5);

      // Tan muzzle + black nose
      ctx.beginPath();
      ctx.ellipse(0, 8, 15, 11, 0, 0, Math.PI * 2);
      ctx.fillStyle = '#D97706';
      ctx.fill();
      ctx.beginPath();
      ctx.ellipse(0, 3, 5.5, 3.5, 0, 0, Math.PI * 2);
      ctx.fillStyle = '#0F172A';
      ctx.fill();

      // Glowing animatronic eyes
      ctx.fillStyle = '#0F172A';
      ctx.beginPath();
      ctx.arc(-9, -6, 5.5, 0, Math.PI * 2);
      ctx.arc(9, -6, 5.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#38BDF8';
      ctx.beginPath();
      ctx.arc(-9, -6, 2.4, 0, Math.PI * 2);
      ctx.arc(9, -6, 2.4, 0, Math.PI * 2);
      ctx.fill();

      // Black bowtie
      ctx.fillStyle = '#0F172A';
      ctx.beginPath();
      ctx.moveTo(0, radius * 0.65);
      ctx.lineTo(-10, radius * 0.48);
      ctx.lineTo(-10, radius * 0.82);
      ctx.closePath();
      ctx.moveTo(0, radius * 0.65);
      ctx.lineTo(10, radius * 0.48);
      ctx.lineTo(10, radius * 0.82);
      ctx.closePath();
      ctx.fill();
      break;
    }

    case 'verity': {
      // Pale gothic thriller face + dark crimson hair + glowing eyes
      ctx.beginPath();
      ctx.arc(0, 2, radius * 0.72, 0, Math.PI * 2);
      ctx.fillStyle = '#FFE4E6';
      ctx.fill();

      // Swept dark bangs
      ctx.beginPath();
      ctx.arc(0, -6, radius * 0.82, Math.PI * 0.95, Math.PI * 0.05);
      ctx.fillStyle = '#4C0519';
      ctx.fill();

      // Rose-gold intense eyes
      ctx.fillStyle = '#BE123C';
      ctx.beginPath();
      ctx.arc(-8, -2, 3.2, 0, Math.PI * 2);
      ctx.arc(8, -2, 3.2, 0, Math.PI * 2);
      ctx.fill();

      // Subtle red ink smile
      ctx.strokeStyle = '#9F1239';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(0, 8, 6, 0.2, Math.PI - 0.2);
      ctx.stroke();
      break;
    }

    case 'tralalelo': {
      // Three-legged Nike Shark!
      // Dorsal fin on top
      ctx.fillStyle = '#0369A1';
      ctx.strokeStyle = '#FFFFFF';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(-6, -radius * 0.85);
      ctx.lineTo(2, -radius * 1.38);
      ctx.lineTo(10, -radius * 0.82);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // White shark belly
      ctx.beginPath();
      ctx.arc(0, 6, radius * 0.74, 0, Math.PI);
      ctx.fillStyle = '#F8FAFC';
      ctx.fill();

      // Toothy shark grin
      ctx.fillStyle = '#0F172A';
      ctx.beginPath();
      ctx.arc(0, 4, 13, 0.1, Math.PI - 0.1);
      ctx.fill();
      ctx.fillStyle = '#FFFFFF';
      for (let tx = -9; tx <= 9; tx += 6) {
        ctx.beginPath();
        ctx.moveTo(tx - 2.5, 4);
        ctx.lineTo(tx, 9);
        ctx.lineTo(tx + 2.5, 4);
        ctx.closePath();
        ctx.fill();
      }

      // 3 bright blue Nike sneakers peeking at bottom!
      for (const sx of [-14, 0, 14]) {
        drawRoundedRect(ctx, sx - 6, radius * 0.72, 12, 8, 3);
        ctx.fillStyle = '#2563EB';
        ctx.fill();
        ctx.strokeStyle = '#FFFFFF';
        ctx.lineWidth = 1.6;
        ctx.stroke();
      }

      // Fierce eyes
      ctx.fillStyle = '#0F172A';
      ctx.beginPath();
      ctx.arc(-9, -6, 3.2, 0, Math.PI * 2);
      ctx.arc(9, -6, 3.2, 0, Math.PI * 2);
      ctx.fill();
      break;
    }

    case 'tung_tung': {
      ctx.strokeStyle = '#7C2D12';
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.moveTo(-radius * 0.55, -radius * 0.7);
      ctx.lineTo(-radius * 0.55, radius * 0.7);
      ctx.moveTo(radius * 0.55, -radius * 0.7);
      ctx.lineTo(radius * 0.55, radius * 0.7);
      ctx.stroke();

      ctx.fillStyle = '#FFFFFF';
      ctx.beginPath();
      ctx.arc(-9, -6, 7.5, 0, Math.PI * 2);
      ctx.arc(9, -6, 7.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#111827';
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.fillStyle = '#111827';
      ctx.beginPath();
      ctx.arc(-9, -6, 3, 0, Math.PI * 2);
      ctx.arc(9, -6, 3, 0, Math.PI * 2);
      ctx.fill();

      ctx.beginPath();
      ctx.ellipse(0, 11, 9, 6, 0, 0, Math.PI * 2);
      ctx.fillStyle = '#451A03';
      ctx.fill();
      break;
    }

    case 'rizzler': {
      // Sculpted hair
      ctx.beginPath();
      ctx.arc(0, -8, radius * 0.85, Math.PI, 0);
      ctx.fillStyle = '#292524';
      ctx.fill();

      // Glossy shades
      ctx.fillStyle = '#0F172A';
      drawRoundedRect(ctx, -16, -9, 14, 8, 2);
      ctx.fill();
      drawRoundedRect(ctx, 2, -9, 14, 8, 2);
      ctx.fill();
      ctx.fillRect(-3, -7, 6, 2.5);
      ctx.strokeStyle = '#FFFFFF';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(-13, -7);
      ctx.lineTo(-9, -3);
      ctx.moveTo(5, -7);
      ctx.lineTo(9, -3);
      ctx.stroke();
      // Smirk
      ctx.strokeStyle = '#1E293B';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(2, 6, 8, 0.2, 1.3);
      ctx.stroke();
      break;
    }

    case 'homer': {
      ctx.strokeStyle = '#111827';
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.arc(-4, -radius + 2, 6, Math.PI, 0);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(4, -radius + 2, 6, Math.PI, 0);
      ctx.stroke();

      ctx.beginPath();
      ctx.ellipse(0, 9, 15, 11, 0, 0, Math.PI * 2);
      ctx.fillStyle = '#D6B88C';
      ctx.fill();
      ctx.strokeStyle = OUTLINE;
      ctx.lineWidth = 2;
      ctx.stroke();

      ctx.fillStyle = '#FFFFFF';
      ctx.beginPath();
      ctx.arc(-7.5, -5, 7, 0, Math.PI * 2);
      ctx.arc(7.5, -5, 7, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#111827';
      ctx.stroke();
      ctx.fillStyle = '#111827';
      ctx.beginPath();
      ctx.arc(-6, -5, 2.2, 0, Math.PI * 2);
      ctx.arc(8.5, -5, 2.2, 0, Math.PI * 2);
      ctx.fill();

      ctx.beginPath();
      ctx.arc(0, 10, 4.5, 0, Math.PI * 2);
      ctx.fillStyle = '#7F1D1D';
      ctx.fill();
      break;
    }

    case 'thatcher': {
      // Sculpted silver Iron Lady hair + blue blazer + pearls
      ctx.beginPath();
      ctx.arc(0, -6, radius * 0.88, Math.PI * 0.92, Math.PI * 0.08);
      ctx.fillStyle = '#E2E8F0';
      ctx.fill();
      ctx.strokeStyle = '#475569';
      ctx.lineWidth = 2;
      ctx.stroke();

      ctx.beginPath();
      ctx.arc(0, 0, radius * 0.94, 0.55, Math.PI - 0.55);
      ctx.fillStyle = '#1D4ED8';
      ctx.fill();

      ctx.fillStyle = '#FFFFFF';
      for (let px = -12; px <= 12; px += 6) {
        ctx.beginPath();
        ctx.arc(px, radius * 0.56, 2.6, 0, Math.PI * 2);
        ctx.fill();
      }

      ctx.fillStyle = '#0F172A';
      ctx.beginPath();
      ctx.arc(-7, -1, 2.5, 0, Math.PI * 2);
      ctx.arc(7, -1, 2.5, 0, Math.PI * 2);
      ctx.fill();
      break;
    }

    case 'carti': {
      // Crimson vampire dreads + opium sunglasses + fangs
      ctx.fillStyle = '#991B1B';
      for (let dx = -18; dx <= 18; dx += 9) {
        ctx.beginPath();
        ctx.roundRect(dx - 3, -radius * 0.95, 6, 18, 3);
        ctx.fill();
      }
      ctx.fillStyle = '#09090B';
      drawRoundedRect(ctx, -16, -8, 32, 9, 3);
      ctx.fill();
      // White vampire fangs
      ctx.fillStyle = '#FFFFFF';
      ctx.beginPath();
      ctx.moveTo(-7, 6);
      ctx.lineTo(-5, 13);
      ctx.lineTo(-3, 6);
      ctx.moveTo(3, 6);
      ctx.lineTo(5, 13);
      ctx.lineTo(7, 6);
      ctx.fill();
      break;
    }

    case 'pattinson': {
      // Windswept twilight hair + pale sparkling diamond skin + amber eyes
      ctx.beginPath();
      ctx.arc(0, -8, radius * 0.88, Math.PI * 0.9, Math.PI * 0.1);
      ctx.fillStyle = '#451A03';
      ctx.fill();

      // Golden-amber twilight eyes
      ctx.fillStyle = '#F59E0B';
      ctx.beginPath();
      ctx.arc(-8, -2, 3.2, 0, Math.PI * 2);
      ctx.arc(8, -2, 3.2, 0, Math.PI * 2);
      ctx.fill();

      // Twinkling diamond sparkles on skin!
      ctx.fillStyle = '#38BDF8';
      const tw = Math.sin(timeMs * 0.012);
      for (const [sx, sy] of [
        [-14, 8],
        [13, -10],
        [11, 10],
      ]) {
        ctx.beginPath();
        ctx.arc(sx, sy, 2 + Math.abs(tw) * 1.6, 0, Math.PI * 2);
        ctx.fill();
      }
      break;
    }

    case 'dr_kanady': {
      // Stylized character inspired by first portrait: warm skin, pulled-back dark hair, thin glasses, goatee, blazer over graphic tee
      ctx.beginPath();
      ctx.arc(0, 0, radius * 0.96, 0, Math.PI * 2);
      ctx.fillStyle = '#F3C6A5';
      ctx.fill();

      // Dark graphic tee & charcoal blazer shoulders at bottom
      ctx.save();
      ctx.beginPath();
      ctx.arc(0, 0, radius * 0.96, 0, Math.PI * 2);
      ctx.clip();

      ctx.fillStyle = '#4B5563';
      ctx.fillRect(-radius, radius * 0.4, radius * 2, radius * 0.7);
      // Tiny tee graphic accent
      ctx.fillStyle = '#F97316';
      ctx.beginPath();
      ctx.arc(0, radius * 0.78, 6, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#E5E7EB';
      ctx.beginPath();
      ctx.arc(-4, radius * 0.62, 3.5, 0, Math.PI * 2);
      ctx.fill();

      // Charcoal blazer lapels
      ctx.fillStyle = '#1F2937';
      ctx.beginPath();
      ctx.moveTo(-radius, radius * 0.34);
      ctx.lineTo(-radius * 0.3, radius * 0.45);
      ctx.lineTo(-radius * 0.42, radius);
      ctx.lineTo(-radius, radius);
      ctx.closePath();
      ctx.fill();
      ctx.beginPath();
      ctx.moveTo(radius, radius * 0.34);
      ctx.lineTo(radius * 0.3, radius * 0.45);
      ctx.lineTo(radius * 0.42, radius);
      ctx.lineTo(radius, radius);
      ctx.closePath();
      ctx.fill();

      // Chin-strap goatee
      ctx.strokeStyle = '#27272A';
      ctx.lineWidth = 4.2;
      ctx.beginPath();
      ctx.arc(0, 2, radius * 0.68, 0.38, Math.PI - 0.38);
      ctx.stroke();
      ctx.restore();

      // Pulled-back dark hair
      ctx.beginPath();
      ctx.arc(0, -8, radius * 0.88, Math.PI * 0.94, Math.PI * 0.06);
      ctx.fillStyle = '#1E293B';
      ctx.fill();

      // Thin dark rectangular glasses
      ctx.strokeStyle = '#111827';
      ctx.lineWidth = 1.9;
      drawRoundedRect(ctx, -15.5, -8, 12.5, 6.5, 1.5);
      ctx.stroke();
      drawRoundedRect(ctx, 3, -8, 12.5, 6.5, 1.5);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(-3, -5.5);
      ctx.lineTo(3, -5.5);
      ctx.stroke();

      // Warm eyes & brows
      ctx.fillStyle = '#111827';
      ctx.beginPath();
      ctx.arc(-9.2, -4.8, 2.1, 0, Math.PI * 2);
      ctx.arc(9.2, -4.8, 2.1, 0, Math.PI * 2);
      ctx.fill();

      // Mustache + friendly toothy smile
      ctx.strokeStyle = '#27272A';
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.arc(0, 4, 8, Math.PI + 0.5, -0.5);
      ctx.stroke();
      ctx.fillStyle = '#FFFFFF';
      ctx.beginPath();
      ctx.arc(0, 4.5, 7.5, 0.1, Math.PI - 0.1);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = '#78350F';
      ctx.lineWidth = 1.3;
      ctx.stroke();
      break;
    }

    case 'dr_weinstein': {
      // Stylized character inspired by second portrait: fair skin, straight brown shoulder-length hair, blue-amber glasses, royal blue polo
      ctx.beginPath();
      ctx.arc(0, 0, radius * 0.96, 0, Math.PI * 2);
      ctx.fillStyle = '#FDE2CC';
      ctx.fill();

      ctx.save();
      ctx.beginPath();
      ctx.arc(0, 0, radius * 0.96, 0, Math.PI * 2);
      ctx.clip();

      // Royal blue collared polo shirt at bottom
      ctx.fillStyle = '#1D4ED8';
      ctx.fillRect(-radius, radius * 0.42, radius * 2, radius * 0.7);
      ctx.fillStyle = '#2563EB';
      ctx.beginPath();
      ctx.moveTo(-12, radius * 0.4);
      ctx.lineTo(0, radius * 0.72);
      ctx.lineTo(12, radius * 0.4);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#FFFFFF';
      ctx.beginPath();
      ctx.arc(0, radius * 0.76, 2.2, 0, Math.PI * 2);
      ctx.fill();

      // Straight shoulder-length brown hair framing sides + top
      ctx.fillStyle = '#4A3525';
      ctx.fillRect(-radius, -radius * 0.4, radius * 0.36, radius * 1.45);
      ctx.fillRect(radius * 0.64, -radius * 0.4, radius * 0.36, radius * 1.45);
      ctx.beginPath();
      ctx.arc(0, -10, radius * 0.96, Math.PI * 0.92, Math.PI * 0.08);
      ctx.fill();
      ctx.restore();

      // Two-tone navy & amber cat-eye/rectangular glasses
      ctx.strokeStyle = '#1E40AF';
      ctx.lineWidth = 2.6;
      drawRoundedRect(ctx, -15, -8, 12, 7.5, 2.5);
      ctx.stroke();
      drawRoundedRect(ctx, 3, -8, 12, 7.5, 2.5);
      ctx.stroke();
      ctx.strokeStyle = '#B45309';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(-14, -0.5);
      ctx.lineTo(-4, -0.5);
      ctx.moveTo(4, -0.5);
      ctx.lineTo(14, -0.5);
      ctx.stroke();
      ctx.strokeStyle = '#1E40AF';
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.moveTo(-3, -5);
      ctx.lineTo(3, -5);
      ctx.stroke();

      // Warm hazel eyes
      ctx.fillStyle = '#365314';
      ctx.beginPath();
      ctx.arc(-9, -4.5, 2.1, 0, Math.PI * 2);
      ctx.arc(9, -4.5, 2.1, 0, Math.PI * 2);
      ctx.fill();

      // Friendly bright smile
      ctx.fillStyle = '#FFFFFF';
      ctx.beginPath();
      ctx.arc(0, 4.5, 7.5, 0.1, Math.PI - 0.1);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = '#9A3412';
      ctx.lineWidth = 1.4;
      ctx.stroke();
      break;
    }
  }

  ctx.restore();
}

export function drawPlayerEntity(
  ctx: CanvasRenderingContext2D,
  p: PlayerSnapshot,
  isYou: boolean,
  timeMs: number
) {
  drawCharacterToken(ctx, p.characterId, p.x, p.y, p.radius, p.aimAngle, p.recoil, timeMs, {
    shieldActive: p.shieldActive,
    frenzyActive: p.frenzyActive,
    spinActive: p.spinActive,
    paperThinActive: p.paperThinActive,
    vampRageActive: p.vampRageActive,
    silenced: p.silenced,
    dazzled: p.dazzled,
    invisible: p.invisible,
    isYou,
  });

  ctx.save();
  if (p.invisible) {
    ctx.globalAlpha = 0.55;
  }
  ctx.font = '700 13px "Plus Jakarta Sans", sans-serif';
  ctx.textAlign = 'center';
  ctx.lineWidth = 3.5;
  ctx.strokeStyle = 'rgba(255,255,255,0.92)';
  const label = p.invisible
    ? `${p.name} (STEALTH)`
    : p.silenced
    ? `${p.name} (CALL!)`
    : p.dazzled
    ? `${p.name} (BLIND!)`
    : p.botOwnerId
    ? `[AI] ${p.name}`
    : p.name;
  ctx.strokeText(label, p.x, p.y - p.radius - 16);
  ctx.fillStyle = p.invisible
    ? '#16A34A'
    : p.silenced
    ? '#16A34A'
    : p.botOwnerId
    ? '#0D9488'
    : isYou
    ? '#0369A1'
    : '#1E293B';
  ctx.fillText(label, p.x, p.y - p.radius - 16);

  if (p.hp < p.maxHp || isYou) {
    const bw = Math.max(44, p.radius * 1.8);
    const ratio = Math.max(0, Math.min(1, p.hp / Math.max(1, p.maxHp)));
    const by = p.y + p.radius + 12;
    ctx.fillStyle = '#4A4E54';
    drawRoundedRect(ctx, p.x - bw / 2 - 1.5, by - 1.5, bw + 3, 8, 4);
    ctx.fill();

    ctx.fillStyle = isYou ? '#22C55E' : ratio < 0.35 ? '#EF4444' : '#85E37D';
    drawRoundedRect(ctx, p.x - bw / 2, by, bw * ratio, 5, 2.5);
    ctx.fill();
  }
  ctx.restore();
}

export function drawGuardEntity(
  ctx: CanvasRenderingContext2D,
  g: GuardSnapshot,
  timeMs: number
) {
  const { x, y, radius, hp, maxHp } = g;

  if (g.kind === 'skibidi_boss') {
    ctx.save();
    ctx.translate(x, y);

    const pulse = 0.5 + 0.5 * Math.sin(timeMs * 0.006);
    // Menacing boss water ripple & red/cyan aura
    ctx.beginPath();
    ctx.arc(0, 0, radius + 16 + pulse * 8, 0, Math.PI * 2);
    ctx.strokeStyle = 'rgba(239, 68, 68, 0.45)';
    ctx.lineWidth = 5;
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(0, 0, radius + 7, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(14, 165, 233, 0.28)';
    ctx.fill();

    // Dual aiming plunger cannons
    ctx.save();
    ctx.rotate(g.aimAngle);
    for (const side of [-34, 34]) {
      drawRoundedRect(ctx, radius * 0.45, side - 9, 44, 18, 5);
      ctx.fillStyle = '#334155';
      ctx.fill();
      ctx.lineWidth = 2.5;
      ctx.strokeStyle = '#0F172A';
      ctx.stroke();
      // Red plunger cup tips
      ctx.beginPath();
      ctx.arc(radius * 0.45 + 44, side, 12, -Math.PI / 2, Math.PI / 2);
      ctx.fillStyle = '#EF4444';
      ctx.fill();
      ctx.stroke();
    }
    ctx.restore();

    // Giant Porcelain Toilet Tank (behind)
    drawRoundedRect(ctx, -radius * 0.72, -radius * 0.96, radius * 1.44, radius * 0.68, 14);
    ctx.fillStyle = '#F8FAFC';
    ctx.fill();
    ctx.lineWidth = 4;
    ctx.strokeStyle = '#334155';
    ctx.stroke();
    // Flush lever
    ctx.fillStyle = '#CBD5E1';
    ctx.fillRect(radius * 0.52, -radius * 0.82, 18, 8);

    // Giant Porcelain Toilet Bowl & Swirling Water
    ctx.beginPath();
    ctx.ellipse(0, radius * 0.16, radius * 0.92, radius * 0.78, 0, 0, Math.PI * 2);
    ctx.fillStyle = '#FFFFFF';
    ctx.fill();
    ctx.lineWidth = 4.5;
    ctx.strokeStyle = '#334155';
    ctx.stroke();

    ctx.beginPath();
    ctx.ellipse(0, radius * 0.14, radius * 0.68, radius * 0.55, 0, 0, Math.PI * 2);
    ctx.fillStyle = '#38BDF8';
    ctx.fill();

    // Giant Singing Skibidi Head rising from the bowl
    const bob = Math.sin(timeMs * 0.01) * 4;
    ctx.save();
    ctx.translate(0, -10 + bob);
    // Neck
    ctx.fillStyle = '#FDBA74';
    ctx.fillRect(-18, 8, 36, 28);
    // Head
    ctx.beginPath();
    ctx.ellipse(0, -6, 34, 38, 0, 0, Math.PI * 2);
    ctx.fillStyle = '#FED7AA';
    ctx.fill();
    ctx.lineWidth = 3.5;
    ctx.strokeStyle = '#7C2D12';
    ctx.stroke();

    // Hair & Boss Spikes
    ctx.beginPath();
    ctx.arc(0, -18, 34, Math.PI * 1.05, Math.PI * 1.95);
    ctx.fillStyle = '#1E293B';
    ctx.fill();

    // Glowing Red Laser Eyes + Angry Brows
    ctx.fillStyle = '#EF4444';
    ctx.beginPath();
    ctx.arc(-12, -12, 6, 0, Math.PI * 2);
    ctx.arc(12, -12, 6, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#FEF08A';
    ctx.beginPath();
    ctx.arc(-12, -12, 2.5, 0, Math.PI * 2);
    ctx.arc(12, -12, 2.5, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = '#0F172A';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(-22, -22);
    ctx.lineTo(-5, -16);
    ctx.moveTo(22, -22);
    ctx.lineTo(5, -16);
    ctx.stroke();

    // Wide Singing Toothy Grin
    ctx.beginPath();
    ctx.ellipse(0, 12, 18, 11 + pulse * 2.5, 0, 0, Math.PI * 2);
    ctx.fillStyle = '#7F1D1D';
    ctx.fill();
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(-13, 4, 26, 6);
    ctx.fillRect(-11, 14, 22, 5);

    // Golden Boss Crown
    ctx.beginPath();
    ctx.moveTo(-20, -42);
    ctx.lineTo(-22, -62);
    ctx.lineTo(-9, -50);
    ctx.lineTo(0, -68);
    ctx.lineTo(9, -50);
    ctx.lineTo(22, -62);
    ctx.lineTo(20, -42);
    ctx.closePath();
    ctx.fillStyle = '#FACC15';
    ctx.fill();
    ctx.lineWidth = 2.5;
    ctx.strokeStyle = '#92400E';
    ctx.stroke();

    ctx.restore();
    ctx.restore();

    // Boss Name Tag & Health Bar
    ctx.save();
    ctx.font = '800 13px "Fredoka", sans-serif';
    ctx.textAlign = 'center';
    ctx.lineWidth = 4;
    ctx.strokeStyle = 'rgba(15, 23, 42, 0.92)';
    ctx.strokeText('SKIBIDI HEAD BOSS', x, y - radius - 22);
    ctx.fillStyle = '#FDE047';
    ctx.fillText('SKIBIDI HEAD BOSS', x, y - radius - 22);

    const bw = 116;
    const ratio = Math.max(0, Math.min(1, hp / Math.max(1, maxHp)));
    const by = y + radius + 16;
    ctx.fillStyle = '#0F172A';
    drawRoundedRect(ctx, x - bw / 2 - 2, by - 2, bw + 4, 12, 5);
    ctx.fill();
    ctx.fillStyle = '#EF4444';
    drawRoundedRect(ctx, x - bw / 2, by, bw * ratio, 8, 4);
    ctx.fill();
    ctx.restore();
    return;
  }

  ctx.save();
  ctx.translate(x, y);

  // Guard red tunic base
  drawStickerBase(ctx, radius, '#DC2626', false);

  // Diagonal white ceremonial strap & gold buttons
  ctx.strokeStyle = '#FFFFFF';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(-radius * 0.65, -radius * 0.25);
  ctx.lineTo(radius * 0.65, radius * 0.65);
  ctx.stroke();

  ctx.fillStyle = '#FACC15';
  for (const by of [2, 10]) {
    ctx.beginPath();
    ctx.arc(0, by, 2.3, 0, Math.PI * 2);
    ctx.fill();
  }

  // Stern face
  ctx.beginPath();
  ctx.arc(0, -4, radius * 0.56, 0, Math.PI * 2);
  ctx.fillStyle = '#FDE68A';
  ctx.fill();
  ctx.fillStyle = '#0F172A';
  ctx.beginPath();
  ctx.arc(-4.5, -3, 2.2, 0, Math.PI * 2);
  ctx.arc(4.5, -3, 2.2, 0, Math.PI * 2);
  ctx.fill();

  // Iconic tall black fuzzy bearskin hat
  const bob = Math.sin(timeMs * 0.008) * 1.2;
  drawRoundedRect(ctx, -radius * 0.72, -radius * 1.48 + bob, radius * 1.44, radius * 1.02, 11);
  ctx.fillStyle = '#0F172A';
  ctx.fill();
  ctx.lineWidth = 2.5;
  ctx.strokeStyle = '#FFFFFF';
  ctx.stroke();

  // Chin strap
  ctx.strokeStyle = '#FACC15';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(0, -1, radius * 0.54, 0.25, Math.PI - 0.25);
  ctx.stroke();

  ctx.restore();

  // Label & HP bar
  ctx.save();
  ctx.font = '700 11px "Plus Jakarta Sans", sans-serif';
  ctx.textAlign = 'center';
  ctx.lineWidth = 3;
  ctx.strokeStyle = 'rgba(255,255,255,0.92)';
  ctx.strokeText('PALACE GUARD', x, y - radius * 1.62);
  ctx.fillStyle = '#991B1B';
  ctx.fillText('PALACE GUARD', x, y - radius * 1.62);

  if (hp < maxHp) {
    const bw = 42;
    const ratio = Math.max(0, Math.min(1, hp / Math.max(1, maxHp)));
    const by = y + radius + 10;
    ctx.fillStyle = '#4A4E54';
    drawRoundedRect(ctx, x - bw / 2 - 1, by - 1, bw + 2, 7, 3);
    ctx.fill();
    ctx.fillStyle = '#EF4444';
    drawRoundedRect(ctx, x - bw / 2, by, bw * ratio, 5, 2);
    ctx.fill();
  }
  ctx.restore();
}

export function drawPowerOutageFogOfWar(
  ctx: CanvasRenderingContext2D,
  screenX: number,
  screenY: number,
  aimAngle: number,
  viewW: number,
  viewH: number
) {
  if (typeof document === 'undefined') return;
  if (!fogCanvas) {
    fogCanvas = document.createElement('canvas');
  }
  if (fogCanvas.width !== viewW || fogCanvas.height !== viewH) {
    fogCanvas.width = viewW;
    fogCanvas.height = viewH;
  }
  const fctx = fogCanvas.getContext('2d');
  if (!fctx) return;

  fctx.globalCompositeOperation = 'source-over';
  fctx.clearRect(0, 0, viewW, viewH);
  fctx.fillStyle = 'rgba(2, 6, 23, 0.96)';
  fctx.fillRect(0, 0, viewW, viewH);

  fctx.globalCompositeOperation = 'destination-out';

  // Close personal glow around player
  const aura = fctx.createRadialGradient(screenX, screenY, 85, screenX, screenY, 215);
  aura.addColorStop(0, 'rgba(0, 0, 0, 1)');
  aura.addColorStop(0.6, 'rgba(0, 0, 0, 0.72)');
  aura.addColorStop(1, 'rgba(0, 0, 0, 0)');
  fctx.fillStyle = aura;
  fctx.beginPath();
  fctx.arc(screenX, screenY, 215, 0, Math.PI * 2);
  fctx.fill();

  // Aimed flashlight cone
  const beamLen = 620;
  const beamGrad = fctx.createRadialGradient(screenX, screenY, 40, screenX, screenY, beamLen);
  beamGrad.addColorStop(0, 'rgba(0, 0, 0, 1)');
  beamGrad.addColorStop(0.7, 'rgba(0, 0, 0, 0.85)');
  beamGrad.addColorStop(1, 'rgba(0, 0, 0, 0)');
  fctx.fillStyle = beamGrad;
  fctx.beginPath();
  fctx.moveTo(screenX, screenY);
  fctx.arc(screenX, screenY, beamLen, aimAngle - 0.42, aimAngle + 0.42);
  fctx.closePath();
  fctx.fill();

  fctx.globalCompositeOperation = 'source-over';
  ctx.drawImage(fogCanvas, 0, 0, viewW, viewH);
}

export function drawHitMarker(ctx: CanvasRenderingContext2D, hm: HitMarkerFx) {
  const alpha = hm.lifeMs / hm.maxLifeMs;
  const spread = 6 + (1 - alpha) * 8;
  const len = hm.crit ? 8 : 5;
  ctx.save();
  ctx.translate(hm.x, hm.y);
  ctx.strokeStyle = hm.crit ? `rgba(239, 68, 68, ${alpha})` : `rgba(30, 41, 59, ${alpha})`;
  ctx.lineWidth = hm.crit ? 3 : 2.2;
  ctx.beginPath();
  for (const [dx, dy] of [
    [-1, -1],
    [1, -1],
    [-1, 1],
    [1, 1],
  ]) {
    ctx.moveTo(dx * spread, dy * spread);
    ctx.lineTo(dx * (spread + len), dy * (spread + len));
  }
  ctx.stroke();
  ctx.restore();
}

export function drawFloatingText(ctx: CanvasRenderingContext2D, ft: FloatingText) {
  const alpha = Math.min(1, (ft.lifeMs / ft.maxLifeMs) * 1.4);
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.font = `700 ${Math.round(14 * ft.scale)}px "JetBrains Mono", monospace`;
  ctx.textAlign = 'center';
  ctx.lineWidth = 3.5;
  ctx.strokeStyle = 'rgba(15, 23, 42, 0.85)';
  ctx.strokeText(ft.text, ft.x, ft.y);
  ctx.fillStyle = ft.color;
  ctx.fillText(ft.text, ft.x, ft.y);
  ctx.restore();
}

export function drawCharacterPreview(
  canvas: HTMLCanvasElement,
  charId: CharacterId,
  timeMs = 0
) {
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  const w = canvas.width;
  const h = canvas.height;
  ctx.clearRect(0, 0, w, h);
  const scale = Math.min(w, h) / 96;
  ctx.save();
  ctx.translate(w / 2, h / 2);
  ctx.scale(scale, scale);
  const def = CHARACTERS[charId];
  const r = Math.min(26, def.radius * 0.8);
  drawCharacterToken(ctx, charId, 0, 0, r, -0.35, 0, timeMs);
  ctx.restore();
}
