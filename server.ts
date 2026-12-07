import 'dotenv/config';
import express from 'express';
import http from 'http';
import path from 'path';
import { fileURLToPath } from 'url';
import { WebSocketServer, WebSocket } from 'ws';
import {
  ARENA_SIZE,
  CHARACTERS,
  getAvailableEvolutions,
  xpNeededForLevel,
} from './src/shared/characters';
import { MAPS } from './src/shared/maps';
import {
  CharacterId,
  ClientMessage,
  CombatEvent,
  DEFAULT_ROOM_CONFIG,
  GuardSnapshot,
  HazardKind,
  LeaderboardEntry,
  MapId,
  MapObstacle,
  ProjectileStyle,
  RoomConfig,
  RoomSummary,
  ServerMessage,
  ShapeKind,
  WorldSnapshot,
} from './src/shared/types';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const TICK_RATE = 30;
const TICK_MS = 1000 / TICK_RATE;

const BOT_NAMES = [
  'JohnPork_Calling',
  'Freddy_1987',
  'Tralalero_Nike',
  'Carti_Opium',
  'Sparkle_Cullen',
  'Flat_Airmail',
  'EarlGrey_IronLady',
  'TungTung_3AM',
  'Espresso_Prima',
  'Curly_NyukNyuk',
  'Duff_Meltdown',
  'Skibidi_Vortex',
  'Verity_Manuscript',
  'Mewing_Rizzler',
  'Ohio_Sigma',
  'Moe_Slapstick',
];

interface ServerPlayer {
  id: string;
  name: string;
  isBot: boolean;
  botOwnerId?: string;
  spectating: boolean;
  ws: WebSocket | null;
  characterId: CharacterId;
  x: number;
  y: number;
  vx: number;
  vy: number;
  aimAngle: number;
  hp: number;
  maxHp: number;
  xp: number;
  level: number;
  score: number;
  kills: number;
  statPoints: number;
  stats: number[];
  abilityCdMs: number;
  abilityMaxCdMs: number;
  shieldUntil: number;
  reflectUntil: number;
  frenzyUntil: number;
  spinUntil: number;
  surfUntil: number;
  paperThinUntil: number;
  vampRageUntil: number;
  silencedUntil: number;
  slowedUntil: number;
  dazzledUntil: number;
  portalCdUntil: number;
  lastShotAt: number;
  inSunbeam: boolean;
  inBloodShrine: boolean;
  inGrass: boolean;
  invisible: boolean;
  trailTickAt: number;
  lastDamageAt: number;
  recoil: number;
  alive: boolean;
  respawnAt: number;
  reloadTimerMs: number;
  input: {
    up: boolean;
    down: boolean;
    left: boolean;
    right: boolean;
    aimAngle: number;
    firing: boolean;
    ability: boolean;
  };
  botState: {
    wanderAngle: number;
    nextDecisionAt: number;
    strafeDir: number;
    preferredTree: 'surreal' | 'human';
  };
}

interface ServerGuard {
  id: string;
  kind: 'palace_guard' | 'skibidi_boss';
  name: string;
  x: number;
  y: number;
  vx: number;
  vy: number;
  aimAngle: number;
  radius: number;
  hp: number;
  maxHp: number;
  alive: boolean;
  respawnAt: number;
  patrolAngle: number;
  attackAt: number;
  vortexAt: number;
}

interface ServerProjectile {
  id: string;
  ownerId: string;
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  damage: number;
  clashDamage: number;
  hp: number;
  maxHp: number;
  pierce: number;
  lifeMs: number;
  style: ProjectileStyle;
  color: string;
  angle: number;
  isSplitShard?: boolean;
  hitCooldowns: Map<string, number>;
}

interface ServerShape {
  id: string;
  kind: ShapeKind;
  x: number;
  y: number;
  vx: number;
  vy: number;
  angle: number;
  spin: number;
  radius: number;
  hp: number;
  maxHp: number;
  xpValue: number;
  bodyDamage: number;
}

interface ServerHazard {
  id: string;
  kind: HazardKind;
  ownerId: string;
  x: number;
  y: number;
  radius: number;
  maxRadius: number;
  angle: number;
  lifeMs: number;
  maxLifeMs: number;
  damagePerSec: number;
  knockback: number;
  pull: number;
  slowMs: number;
  shatterBullets?: boolean;
  pullBullets?: boolean;
  color: string;
  tickAt: number;
}

interface GameRoom {
  id: string;
  isSolo: boolean;
  config: RoomConfig;
  players: Map<string, ServerPlayer>;
  guards: ServerGuard[];
  projectiles: ServerProjectile[];
  shapes: ServerShape[];
  hazards: ServerHazard[];
  events: CombatEvent[];
  lastActivity: number;
  nextEntitySeq: number;
  bossBannerUntil: number;
  shapeGrid: Map<number, ServerShape[]>;
}

const CELL_SIZE = 240;

function cellKey(cx: number, cy: number): number {
  return ((cx & 0xfff) << 12) | (cy & 0xfff);
}

const rooms = new Map<string, GameRoom>();
let soloRoomSeq = 1;

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

function randRange(min: number, max: number): number {
  return min + Math.random() * (max - min);
}

function distSq(ax: number, ay: number, bx: number, by: number): number {
  const dx = ax - bx;
  const dy = ay - by;
  return dx * dx + dy * dy;
}

function getActiveObstacles(mapId: MapId, now: number): MapObstacle[] {
  const mapDef = MAPS[mapId] ?? MAPS.classic;
  const doorClosed = Math.floor(now / 11000) % 2 === 1;
  return mapDef.obstacles.map((obs) =>
    obs.isDoor ? { ...obs, doorClosed } : obs
  );
}

function clampToArenaBounds(
  x: number,
  y: number,
  radius: number,
  mapId: MapId
): { x: number; y: number; hit: boolean; nx: number; ny: number } {
  const mapDef = MAPS[mapId] ?? MAPS.classic;
  if (mapDef.donutArena) {
    const cx = ARENA_SIZE / 2;
    const cy = ARENA_SIZE / 2;
    const dx = x - cx;
    const dy = y - cy;
    const d = Math.hypot(dx, dy);
    const minR = mapDef.donutArena.innerRadius + radius;
    const maxR = mapDef.donutArena.outerRadius - radius;
    if (d < 0.001) {
      return { x: cx + minR, y: cy, hit: true, nx: 1, ny: 0 };
    }
    const nx = dx / d;
    const ny = dy / d;
    if (d < minR) {
      return { x: cx + nx * minR, y: cy + ny * minR, hit: true, nx, ny };
    }
    if (d > maxR) {
      return { x: cx + nx * maxR, y: cy + ny * maxR, hit: true, nx: -nx, ny: -ny };
    }
    return { x, y, hit: false, nx: 0, ny: 0 };
  }

  let outX = x;
  let outY = y;
  let hit = false;
  let nx = 0;
  let ny = 0;
  if (outX < radius) {
    outX = radius;
    hit = true;
    nx = 1;
  } else if (outX > ARENA_SIZE - radius) {
    outX = ARENA_SIZE - radius;
    hit = true;
    nx = -1;
  }
  if (outY < radius) {
    outY = radius;
    hit = true;
    ny = 1;
  } else if (outY > ARENA_SIZE - radius) {
    outY = ARENA_SIZE - radius;
    hit = true;
    ny = -1;
  }
  return { x: outX, y: outY, hit, nx, ny };
}

function resolveObstaclePush(
  x: number,
  y: number,
  radius: number,
  obstacles: MapObstacle[]
): { x: number; y: number; hit: boolean; nx: number; ny: number } {
  let outX = x;
  let outY = y;
  let hit = false;
  let hitNx = 0;
  let hitNy = 0;

  for (const obs of obstacles) {
    if (obs.isDoor && !obs.doorClosed) continue;
    if (obs.shape === 'circle') {
      const minD = radius + obs.radius;
      const dx = outX - obs.x;
      const dy = outY - obs.y;
      const d2 = dx * dx + dy * dy;
      if (d2 < minD * minD && d2 > 0.001) {
        const d = Math.sqrt(d2);
        const nx = dx / d;
        const ny = dy / d;
        outX = obs.x + nx * minD;
        outY = obs.y + ny * minD;
        hit = true;
        hitNx = nx;
        hitNy = ny;
      }
    } else if (obs.shape === 'sprinkle') {
      const rot = obs.rotation ?? 0;
      const cos = Math.cos(-rot);
      const sin = Math.sin(-rot);
      const relX = outX - obs.x;
      const relY = outY - obs.y;
      const lx = relX * cos - relY * sin;
      const ly = relX * sin + relY * cos;
      const hw = obs.halfW ?? 52;
      const hh = obs.halfH ?? 18;
      const cx = clamp(lx, -hw, hw);
      const cy = clamp(ly, -hh, hh);
      const dx = lx - cx;
      const dy = ly - cy;
      const d2 = dx * dx + dy * dy;
      if (d2 < radius * radius) {
        let lnx = 0;
        let lny = 1;
        let pushLx = lx;
        let pushLy = ly;
        if (d2 > 0.001) {
          const d = Math.sqrt(d2);
          lnx = dx / d;
          lny = dy / d;
          pushLx = cx + lnx * radius;
          pushLy = cy + lny * radius;
        } else {
          pushLy = hh + radius;
        }
        const cosW = Math.cos(rot);
        const sinW = Math.sin(rot);
        outX = obs.x + pushLx * cosW - pushLy * sinW;
        outY = obs.y + pushLx * sinW + pushLy * cosW;
        hit = true;
        hitNx = lnx * cosW - lny * sinW;
        hitNy = lnx * sinW + lny * cosW;
      }
    } else {
      const hw = obs.halfW ?? obs.radius;
      const hh = obs.halfH ?? obs.radius;
      const closestX = clamp(outX, obs.x - hw, obs.x + hw);
      const closestY = clamp(outY, obs.y - hh, obs.y + hh);
      const dx = outX - closestX;
      const dy = outY - closestY;
      const d2 = dx * dx + dy * dy;
      if (d2 < radius * radius) {
        if (d2 > 0.001) {
          const d = Math.sqrt(d2);
          const nx = dx / d;
          const ny = dy / d;
          outX = closestX + nx * radius;
          outY = closestY + ny * radius;
          hit = true;
          hitNx = nx;
          hitNy = ny;
        } else {
          outX = obs.x + hw + radius;
          hit = true;
          hitNx = 1;
          hitNy = 0;
        }
      }
    }
  }
  return { x: outX, y: outY, hit, nx: hitNx, ny: hitNy };
}

function createRoom(roomId: string, initialMapId?: MapId, isSolo = false): GameRoom {
  const cleanId = roomId.trim().toLowerCase().replace(/[^a-z0-9_-]/g, '').slice(0, 24) || 'global';
  const existing = rooms.get(cleanId);
  if (existing) return existing;

  const validMap: MapId = initialMapId && MAPS[initialMapId] ? initialMapId : 'classic';
  const room: GameRoom = {
    id: cleanId,
    isSolo,
    config: { ...DEFAULT_ROOM_CONFIG, mapId: validMap },
    players: new Map(),
    guards: [],
    projectiles: [],
    shapes: [],
    hazards: [],
    events: [],
    lastActivity: Date.now(),
    nextEntitySeq: 1,
    bossBannerUntil: 0,
    shapeGrid: new Map(),
  };
  rooms.set(cleanId, room);
  seedShapes(room);
  reconcileBots(room);
  reconcileGuards(room, Date.now());
  return room;
}

function nextId(room: GameRoom, prefix: string): string {
  room.nextEntitySeq += 1;
  return `${prefix}_${room.nextEntitySeq}`;
}

function getAverageHumanLevel(room: GameRoom): number {
  const activeHumans = Array.from(room.players.values()).filter(
    (p) => !p.isBot && !p.spectating && p.alive
  );
  if (activeHumans.length === 0) return 3;
  const sum = activeHumans.reduce((acc, p) => acc + p.level, 0);
  return sum / activeHumans.length;
}

function makeShape(room: GameRoom, kind: ShapeKind, inNest = false): ServerShape {
  const center = ARENA_SIZE / 2;
  const mapDef = MAPS[room.config.mapId] ?? MAPS.classic;
  const obstacles = getActiveObstacles(room.config.mapId, Date.now());
  let x = randRange(160, ARENA_SIZE - 160);
  let y = randRange(160, ARENA_SIZE - 160);

  if (mapDef.donutArena) {
    const a = Math.random() * Math.PI * 2;
    const minR = mapDef.donutArena.innerRadius + 90;
    const maxR = inNest ? mapDef.donutArena.innerRadius + 550 : mapDef.donutArena.outerRadius - 120;
    const r = randRange(minR, maxR);
    x = center + Math.cos(a) * r;
    y = center + Math.sin(a) * r;
  } else if (inNest) {
    const a = Math.random() * Math.PI * 2;
    const r = randRange(60, 860);
    x = center + Math.cos(a) * r;
    y = center + Math.sin(a) * r;
  }

  const specs: Record<ShapeKind, { radius: number; hp: number; xp: number; dmg: number }> = {
    square: { radius: 18, hp: 22, xp: 15, dmg: 6 },
    triangle: { radius: 22, hp: 52, xp: 36, dmg: 10 },
    pentagon: { radius: 32, hp: 145, xp: 130, dmg: 16 },
    alpha_pentagon: { radius: 64, hp: 960, xp: 1150, dmg: 28 },
  };
  const s = specs[kind];
  const pushed = resolveObstaclePush(x, y, s.radius + 10, obstacles);
  const clamped = clampToArenaBounds(pushed.x, pushed.y, s.radius + 12, room.config.mapId);

  return {
    id: nextId(room, 'shp'),
    kind,
    x: clamped.x,
    y: clamped.y,
    vx: 0,
    vy: 0,
    angle: Math.random() * Math.PI * 2,
    spin: randRange(-0.45, 0.45),
    radius: s.radius,
    hp: s.hp,
    maxHp: s.hp,
    xpValue: s.xp,
    bodyDamage: s.dmg,
  };
}

function seedShapes(room: GameRoom) {
  while (room.shapes.length < 560) {
    const roll = Math.random();
    if (roll < 0.56) room.shapes.push(makeShape(room, 'square'));
    else if (roll < 0.86) room.shapes.push(makeShape(room, 'triangle'));
    else room.shapes.push(makeShape(room, 'pentagon'));
  }
  const nestCount = room.shapes.filter(
    (s) => s.kind === 'pentagon' || s.kind === 'alpha_pentagon'
  ).length;
  if (nestCount < 55) {
    for (let i = 0; i < 16; i++) {
      room.shapes.push(makeShape(room, 'pentagon', true));
    }
  }
  const alphas = room.shapes.filter((s) => s.kind === 'alpha_pentagon').length;
  for (let i = alphas; i < 9; i++) {
    room.shapes.push(makeShape(room, 'alpha_pentagon', true));
  }
}

function applyRoomMapSwitch(room: GameRoom, mapId: MapId, now: number) {
  room.config.mapId = mapId;
  const obsList = getActiveObstacles(mapId, now);
  reconcileGuards(room, now);
  for (const ent of room.players.values()) {
    if (!ent.alive || ent.spectating) continue;
    const r = CHARACTERS[ent.characterId].radius;
    const pushed = resolveObstaclePush(ent.x, ent.y, r, obsList);
    const bounded = clampToArenaBounds(pushed.x, pushed.y, r, mapId);
    ent.x = bounded.x;
    ent.y = bounded.y;
  }
  for (const shp of room.shapes) {
    const pushed = resolveObstaclePush(shp.x, shp.y, shp.radius + 8, obsList);
    const bounded = clampToArenaBounds(pushed.x, pushed.y, shp.radius + 14, mapId);
    shp.x = bounded.x;
    shp.y = bounded.y;
  }
}

function makeGuard(room: GameRoom, kind: 'palace_guard' | 'skibidi_boss' = 'palace_guard'): ServerGuard {
  const c = ARENA_SIZE / 2;
  if (kind === 'skibidi_boss') {
    const a = Math.random() * Math.PI * 2;
    const r = randRange(120, 420);
    return {
      id: nextId(room, 'boss'),
      kind: 'skibidi_boss',
      name: 'SKIBIDI HEAD BOSS',
      x: c + Math.cos(a) * r,
      y: c + Math.sin(a) * r,
      vx: 0,
      vy: 0,
      aimAngle: a,
      radius: 76,
      hp: 2600,
      maxHp: 2600,
      alive: true,
      respawnAt: 0,
      patrolAngle: a,
      attackAt: Date.now() + 1400,
      vortexAt: Date.now() + 4500,
    };
  }
  const a = Math.random() * Math.PI * 2;
  const r = randRange(1450, 3150);
  return {
    id: nextId(room, 'grd'),
    kind: 'palace_guard',
    name: 'PALACE GUARD',
    x: c + Math.cos(a) * r,
    y: c + Math.sin(a) * r,
    vx: 0,
    vy: 0,
    aimAngle: a + Math.PI / 2,
    radius: 26,
    hp: 130,
    maxHp: 130,
    alive: true,
    respawnAt: 0,
    patrolAngle: a + Math.PI / 2,
    attackAt: 0,
    vortexAt: 0,
  };
}

function reconcileGuards(room: GameRoom, now: number) {
  if (room.config.mapId === 'parliament_tea') {
    if (room.guards.some((g) => g.kind !== 'palace_guard')) {
      room.guards = [];
    }
    while (room.guards.length < 6) {
      room.guards.push(makeGuard(room, 'palace_guard'));
    }
    for (let i = 0; i < room.guards.length; i++) {
      const g = room.guards[i];
      if (!g.alive && now >= g.respawnAt) {
        room.guards[i] = makeGuard(room, 'palace_guard');
      }
    }
    return;
  }

  if (room.config.mapId === 'skibidi_sewers') {
    if (room.guards.some((g) => g.kind !== 'skibidi_boss')) {
      room.guards = [];
    }
    while (room.guards.length < 1) {
      room.guards.push(makeGuard(room, 'skibidi_boss'));
    }
    for (let i = 0; i < room.guards.length; i++) {
      const g = room.guards[i];
      if (!g.alive && now >= g.respawnAt) {
        room.guards[i] = makeGuard(room, 'skibidi_boss');
      }
    }
    return;
  }

  room.guards = [];
}

function computeMaxHp(player: ServerPlayer, config: RoomConfig): number {
  const def = CHARACTERS[player.characterId];
  const hpBonus = player.stats[1] * 28 + (player.level - 1) * 6;
  const scale = player.botOwnerId ? 0.75 : 1;
  return Math.max(20, Math.round((def.baseHp + hpBonus) * config.hpMult * scale));
}

function spawnPosition(room: GameRoom): { x: number; y: number } {
  const margin = 320;
  const mapDef = MAPS[room.config.mapId] ?? MAPS.classic;
  const obstacles = getActiveObstacles(room.config.mapId, Date.now());
  const c = ARENA_SIZE / 2;
  for (let attempt = 0; attempt < 12; attempt++) {
    let x = randRange(margin, ARENA_SIZE - margin);
    let y = randRange(margin, ARENA_SIZE - margin);
    if (mapDef.donutArena) {
      const a = Math.random() * Math.PI * 2;
      const r = randRange(mapDef.donutArena.innerRadius + 150, mapDef.donutArena.outerRadius - 180);
      x = c + Math.cos(a) * r;
      y = c + Math.sin(a) * r;
    }
    const pushed = resolveObstaclePush(x, y, 50, obstacles);
    const bounded = clampToArenaBounds(pushed.x, pushed.y, 50, room.config.mapId);
    let safe = true;
    for (const p of room.players.values()) {
      if (p.alive && !p.spectating && distSq(bounded.x, bounded.y, p.x, p.y) < 380 * 380) {
        safe = false;
        break;
      }
    }
    if (safe) return { x: bounded.x, y: bounded.y };
  }
  const fallback = clampToArenaBounds(c + 1800, c, 50, room.config.mapId);
  return { x: fallback.x, y: fallback.y };
}

function createPlayer(
  room: GameRoom,
  id: string,
  name: string,
  isBot: boolean,
  ws: WebSocket | null,
  spectating = false,
  botOwnerId?: string
): ServerPlayer {
  const pos = spawnPosition(room);
  const def = CHARACTERS.rookie;
  const maxHp = Math.round(def.baseHp * room.config.hpMult * (botOwnerId ? 0.75 : 1));

  const player: ServerPlayer = {
    id,
    name: name.slice(0, 18) || 'Anon',
    isBot,
    botOwnerId,
    spectating,
    ws,
    characterId: 'rookie',
    x: pos.x,
    y: pos.y,
    vx: 0,
    vy: 0,
    aimAngle: Math.random() * Math.PI * 2,
    hp: maxHp,
    maxHp,
    xp: 0,
    level: 1,
    score: 0,
    kills: 0,
    statPoints: 0,
    stats: [0, 0, 0, 0, 0, 0, 0, 0],
    abilityCdMs: 0,
    abilityMaxCdMs: def.abilityCooldownMs,
    shieldUntil: 0,
    reflectUntil: 0,
    frenzyUntil: 0,
    spinUntil: 0,
    surfUntil: 0,
    paperThinUntil: 0,
    vampRageUntil: 0,
    silencedUntil: 0,
    slowedUntil: 0,
    dazzledUntil: 0,
    portalCdUntil: 0,
    lastShotAt: 0,
    inSunbeam: false,
    inBloodShrine: false,
    inGrass: false,
    invisible: false,
    trailTickAt: 0,
    lastDamageAt: 0,
    recoil: 0,
    alive: !spectating,
    respawnAt: 0,
    reloadTimerMs: 0,
    input: {
      up: false,
      down: false,
      left: false,
      right: false,
      aimAngle: 0,
      firing: false,
      ability: false,
    },
    botState: {
      wanderAngle: Math.random() * Math.PI * 2,
      nextDecisionAt: 0,
      strafeDir: Math.random() < 0.5 ? 1 : -1,
      preferredTree: Math.random() < 0.5 ? 'surreal' : 'human',
    },
  };

  if (isBot && !botOwnerId) {
    const avgLvl = getAverageHumanLevel(room);
    const seedLevel = clamp(Math.round(avgLvl + randRange(-1.5, 2)), 1, 22);
    for (let l = 1; l < seedLevel; l++) {
      grantXp(room, player, xpNeededForLevel(player.level), true);
    }
    autoEvolveBot(room, player);
    autoSpendBotStats(player);
  }

  return player;
}

function autoSpendBotStats(bot: ServerPlayer) {
  const allowedIndices = bot.botOwnerId
    ? [1, 2, 3, 4, 5, 6, 7]
    : [0, 1, 2, 3, 4, 5, 6, 7];
  const preferredOrder = bot.botOwnerId
    ? [5, 6, 3, 4, 1, 7, 2]
    : [5, 6, 3, 4, 1, 7, 0, 2];
  while (bot.statPoints > 0) {
    const available = allowedIndices.filter((idx) => bot.stats[idx] < 7);
    if (available.length === 0) break;
    const preferred = preferredOrder.filter((idx) => bot.stats[idx] < 7);
    const pick =
      Math.random() < 0.7 && preferred.length > 0
        ? preferred[Math.floor(Math.random() * Math.min(4, preferred.length))]
        : available[Math.floor(Math.random() * available.length)];
    bot.stats[pick] += 1;
    bot.statPoints -= 1;
  }
}

function autoEvolveBot(room: GameRoom, bot: ServerPlayer) {
  let guard = 0;
  while (guard < 4) {
    guard += 1;
    const options = getAvailableEvolutions(bot.characterId, bot.level).filter((c) => !c.secret);
    if (options.length === 0) break;
    let choice = options[Math.floor(Math.random() * options.length)];
    if (bot.characterId === 'rookie') {
      const match = options.find((c) => c.tree === bot.botState.preferredTree);
      if (match) choice = match;
    }
    applyEvolution(room, bot, choice.id);
  }
}

function applyEvolution(room: GameRoom, player: ServerPlayer, targetId: CharacterId): boolean {
  if (player.isBot && CHARACTERS[targetId]?.secret) return false;
  const valid = getAvailableEvolutions(player.characterId, player.level);
  if (!valid.some((c) => c.id === targetId)) return false;

  const prevRatio = player.maxHp > 0 ? player.hp / player.maxHp : 1;
  player.characterId = targetId;
  player.maxHp = computeMaxHp(player, room.config);
  player.hp = Math.min(
    player.maxHp,
    Math.max(player.hp, Math.round(player.maxHp * Math.max(0.75, prevRatio)))
  );
  player.abilityMaxCdMs = Math.round(
    CHARACTERS[targetId].abilityCooldownMs * room.config.cooldownScale
  );
  player.abilityCdMs = Math.min(player.abilityCdMs, player.abilityMaxCdMs);

  room.events.push({
    type: 'evolve',
    x: player.x,
    y: player.y,
    targetId: player.id,
    characterId: targetId,
  });
  return true;
}

function grantXp(room: GameRoom, player: ServerPlayer, rawAmount: number, ignoreMult = false) {
  let amount = ignoreMult ? rawAmount : Math.round(rawAmount * room.config.xpMult);

  if (player.isBot && !ignoreMult) {
    const avgLvl = getAverageHumanLevel(room);
    if (player.level >= avgLvl + 2) {
      amount = Math.max(1, Math.round(amount * 0.18));
    } else if (player.level < avgLvl - 2) {
      amount = Math.round(amount * 1.45);
    }
  }

  player.score += amount;
  player.xp += amount;

  while (player.level < 45) {
    const needed = xpNeededForLevel(player.level);
    if (player.xp >= needed) {
      player.xp -= needed;
      player.level += 1;
      player.statPoints += 1;
      const oldMax = player.maxHp;
      player.maxHp = computeMaxHp(player, room.config);
      if (player.botOwnerId && !ignoreMult) {
        player.hp = Math.min(player.maxHp, player.hp);
      } else {
        player.hp = Math.min(player.maxHp, player.hp + Math.max(4, player.maxHp - oldMax) + 8);
      }
    } else {
      break;
    }
  }

  if (player.isBot) {
    autoEvolveBot(room, player);
    autoSpendBotStats(player);
  }
}

function reconcileBots(room: GameRoom) {
  const humans = Array.from(room.players.values()).filter((p) => !p.isBot && !p.spectating).length;
  // Outsourced bots spawned by Dr. Kanady / Dr. Weinstein are excluded from botTarget
  const bots = Array.from(room.players.values()).filter((p) => p.isBot && !p.botOwnerId);
  const desiredBots = Math.max(0, room.config.botTarget - humans);

  if (bots.length < desiredBots) {
    const usedNames = new Set(Array.from(room.players.values()).map((p) => p.name));
    for (let i = bots.length; i < desiredBots; i++) {
      const available = BOT_NAMES.filter((n) => !usedNames.has(n));
      const name =
        available.length > 0
          ? available[Math.floor(Math.random() * available.length)]
          : `Bot_${Math.floor(100 + Math.random() * 899)}`;
      usedNames.add(name);
      const id = nextId(room, 'bot');
      room.players.set(id, createPlayer(room, id, name, true, null));
    }
  } else if (bots.length > desiredBots) {
    const excess = bots.slice(0, bots.length - desiredBots);
    for (const b of excess) {
      room.players.delete(b.id);
    }
  }
}

function updateBotAI(room: GameRoom, bot: ServerPlayer, now: number, obstacles: MapObstacle[]) {
  if (!bot.alive) return;

  if (now >= bot.botState.nextDecisionAt) {
    bot.botState.nextDecisionAt = now + randRange(500, 1300);
    if (Math.random() < 0.35) {
      bot.botState.strafeDir *= -1;
    }
    bot.botState.wanderAngle += randRange(-1.0, 1.0);
  }

  const master = bot.botOwnerId ? room.players.get(bot.botOwnerId) : undefined;
  if (bot.botOwnerId && (!master || !master.alive || master.spectating)) {
    room.players.delete(bot.id);
    return;
  }

  const aggroRadius = bot.botOwnerId ? 680 : now - bot.lastDamageAt < 4000 ? 480 : 380;
  let nearestEnemy: ServerPlayer | null = null;
  let nearestEnemyDist = aggroRadius * aggroRadius;
  for (const other of room.players.values()) {
    if (other.id === bot.id || !other.alive || other.spectating) continue;
    if (other.invisible) continue;
    if (bot.botOwnerId && (other.id === bot.botOwnerId || other.botOwnerId === bot.botOwnerId)) {
      continue;
    }
    const d = distSq(bot.x, bot.y, other.x, other.y);
    if (d < nearestEnemyDist) {
      nearestEnemyDist = d;
      nearestEnemy = other;
    }
  }

  let nearestShape: ServerShape | null = null;
  let nearestShapeDist = 560 * 560;
  const botCx = Math.floor(bot.x / CELL_SIZE);
  const botCy = Math.floor(bot.y / CELL_SIZE);
  for (let dx = -2; dx <= 2; dx++) {
    for (let dy = -2; dy <= 2; dy++) {
      const bucket = room.shapeGrid.get(cellKey(botCx + dx, botCy + dy));
      if (!bucket) continue;
      for (const shp of bucket) {
        const d = distSq(bot.x, bot.y, shp.x, shp.y);
        if (d < nearestShapeDist) {
          nearestShapeDist = d;
          nearestShape = shp;
        }
      }
    }
  }

  let moveAngle = bot.botState.wanderAngle;
  let wantFire = false;
  let wantAbility = false;

  if (
    nearestEnemy &&
    (bot.botOwnerId || nearestEnemyDist < 290 * 290 || now - bot.lastDamageAt < 3500 || Math.random() < 0.45)
  ) {
    const angleToEnemy = Math.atan2(nearestEnemy.y - bot.y, nearestEnemy.x - bot.x);
    bot.input.aimAngle = angleToEnemy + randRange(-0.14, 0.14);
    wantFire = bot.botOwnerId ? true : Math.random() < 0.72;
    const dist = Math.sqrt(nearestEnemyDist);
    if (bot.hp < bot.maxHp * 0.42 || dist < 190) {
      moveAngle = angleToEnemy + Math.PI + bot.botState.strafeDir * 0.4;
    } else if (bot.botOwnerId && dist > 300) {
      moveAngle = angleToEnemy;
    } else {
      moveAngle = angleToEnemy + (Math.PI / 2) * bot.botState.strafeDir;
    }
    if (dist < 280 && bot.abilityCdMs <= 0 && Math.random() < (bot.botOwnerId ? 0.08 : 0.03)) {
      wantAbility = true;
    }
  } else if (master && distSq(bot.x, bot.y, master.x, master.y) > 360 * 360) {
    const angleToMaster = Math.atan2(master.y - bot.y, master.x - bot.x);
    moveAngle = angleToMaster;
    bot.input.aimAngle = angleToMaster;
    wantFire = false;
  } else if (nearestShape) {
    const angleToShape = Math.atan2(nearestShape.y - bot.y, nearestShape.x - bot.x);
    bot.input.aimAngle = angleToShape;
    wantFire = true;
    if (nearestShapeDist > 180 * 180) {
      moveAngle = angleToShape;
    }
  } else {
    bot.input.aimAngle = moveAngle;
    wantFire = Math.random() < 0.15;
  }

  for (const obs of obstacles) {
    if (obs.isDoor && !obs.doorClosed) continue;
    const safeR = Math.max(obs.halfW ?? obs.radius, obs.halfH ?? obs.radius) + 95;
    const d2 = distSq(bot.x, bot.y, obs.x, obs.y);
    if (d2 < safeR * safeR) {
      moveAngle = Math.atan2(bot.y - obs.y, bot.x - obs.x) + bot.botState.strafeDir * 0.4;
      break;
    }
  }

  const mapDef = MAPS[room.config.mapId] ?? MAPS.classic;
  if (mapDef.donutArena) {
    const c = ARENA_SIZE / 2;
    const dx = bot.x - c;
    const dy = bot.y - c;
    const distC = Math.hypot(dx, dy);
    if (distC < mapDef.donutArena.innerRadius + 240) {
      moveAngle = Math.atan2(dy, dx);
    } else if (distC > mapDef.donutArena.outerRadius - 260) {
      moveAngle = Math.atan2(-dy, -dx);
    }
  } else {
    const margin = 340;
    if (bot.x < margin) moveAngle = 0;
    else if (bot.x > ARENA_SIZE - margin) moveAngle = Math.PI;
    if (bot.y < margin) moveAngle = Math.PI / 2;
    else if (bot.y > ARENA_SIZE - margin) moveAngle = -Math.PI / 2;
  }

  const mx = Math.cos(moveAngle);
  const my = Math.sin(moveAngle);
  bot.input.right = mx > 0.25;
  bot.input.left = mx < -0.25;
  bot.input.down = my > 0.25;
  bot.input.up = my < -0.25;
  bot.input.firing = wantFire;
  bot.input.ability = wantAbility;
}

function spawnProjectile(
  room: GameRoom,
  owner: ServerPlayer,
  angle: number,
  sideOffset: number,
  barrelLen: number,
  style: ProjectileStyle,
  speedMult = 1,
  damageMult = 1,
  sizeMult = 1,
  originX?: number,
  originY?: number,
  isSplitShard = false
) {
  const def = CHARACTERS[owner.characterId];
  const cfg = room.config;

  const perpAngle = angle + Math.PI / 2;
  const startX = (originX ?? owner.x) + Math.cos(angle) * barrelLen + Math.cos(perpAngle) * sideOffset;
  const startY = (originY ?? owner.y) + Math.sin(angle) * barrelLen + Math.sin(perpAngle) * sideOffset;

  const sunbeamBoost = owner.inSunbeam ? 1.28 : 1;
  const speed = (def.bulletSpeed + owner.stats[3] * 48) * speedMult * cfg.bulletSpeedMult * sunbeamBoost;
  const damage = (def.bulletDamage + owner.stats[5] * 4.5) * damageMult * cfg.damageMult;
  const pierce = Math.max(1, def.bulletPenetration + owner.stats[4] * 0.95);
  const hp = pierce * (14 + owner.stats[5] * 4);
  const clashDamage = (9 + def.bulletDamage * 0.45 + owner.stats[5] * 3.2) * damageMult * cfg.damageMult;
  const radius = def.bulletRadius * sizeMult;

  room.projectiles.push({
    id: nextId(room, 'prj'),
    ownerId: owner.id,
    x: startX,
    y: startY,
    vx: Math.cos(angle) * speed + owner.vx * 0.16,
    vy: Math.sin(angle) * speed + owner.vy * 0.16,
    radius,
    damage,
    clashDamage,
    hp,
    maxHp: hp,
    pierce,
    lifeMs: isSplitShard ? 520 : def.bulletLifeMs,
    style,
    color: def.primaryColor === '#F8FAFC' ? def.accentColor : def.primaryColor,
    angle,
    isSplitShard,
    hitCooldowns: new Map(),
  });
}

function spawnBossProjectile(
  room: GameRoom,
  boss: ServerGuard,
  angle: number,
  speed: number,
  damage: number,
  radius: number
) {
  const startX = boss.x + Math.cos(angle) * (boss.radius + 14);
  const startY = boss.y + Math.sin(angle) * (boss.radius + 14);
  room.projectiles.push({
    id: nextId(room, 'prj'),
    ownerId: boss.id,
    x: startX,
    y: startY,
    vx: Math.cos(angle) * speed * room.config.bulletSpeedMult,
    vy: Math.sin(angle) * speed * room.config.bulletSpeedMult,
    radius,
    damage: damage * room.config.damageMult,
    clashDamage: 16 * room.config.damageMult,
    hp: 45,
    maxHp: 45,
    pierce: 2.5,
    lifeMs: 2100,
    style: 'plunger',
    color: '#0EA5E9',
    angle,
    hitCooldowns: new Map(),
  });
}

function triggerAbility(room: GameRoom, player: ServerPlayer, now: number) {
  const def = CHARACTERS[player.characterId];
  player.lastShotAt = now;

  if (player.characterId === 'dr_kanady' || player.characterId === 'dr_weinstein') {
    const ownedAlive = Array.from(room.players.values()).filter(
      (p) => p.botOwnerId === player.id && p.alive
    );
    const toSpawn = Math.min(3, 3 - ownedAlive.length);
    if (toSpawn <= 0) {
      player.abilityCdMs = 750;
      room.events.push({
        type: 'outsource',
        x: player.x,
        y: player.y - 30,
        targetId: player.id,
        label: 'MAX 3 BOTS ACTIVE',
      });
      return;
    }
    const cd = Math.round(def.abilityCooldownMs * room.config.cooldownScale);
    player.abilityMaxCdMs = cd;
    player.abilityCdMs = cd;
    room.events.push({
      type: 'ability',
      x: player.x,
      y: player.y,
      targetId: player.id,
      characterId: player.characterId,
    });
    room.events.push({
      type: 'outsource',
      x: player.x,
      y: player.y - 35,
      targetId: player.id,
      label: `AI OUTSOURCING (+${toSpawn})!`,
    });
    room.hazards.push({
      id: nextId(room, 'haz'),
      kind: 'outsource_ring',
      ownerId: player.id,
      x: player.x,
      y: player.y,
      radius: 45,
      maxRadius: 210,
      angle: 0,
      lifeMs: 750,
      maxLifeMs: 750,
      damagePerSec: 0,
      knockback: 240,
      pull: 0,
      slowMs: 0,
      color: def.accentColor,
      tickAt: 0,
    });

    const prefix = player.characterId === 'dr_kanady' ? 'Kanady' : 'Weinstein';
    const spawnLvl = clamp(Math.max(5, player.level - 5), 5, 20);
    for (let i = 0; i < toSpawn; i++) {
      const id = nextId(room, 'ob');
      const ang = player.aimAngle + (i - 1) * 1.1;
      const minion = createPlayer(
        room,
        id,
        `${prefix}_AI_${ownedAlive.length + i + 1}`,
        true,
        null,
        false,
        player.id
      );
      minion.x = player.x + Math.cos(ang) * 75;
      minion.y = player.y + Math.sin(ang) * 75;
      const bounded = clampToArenaBounds(minion.x, minion.y, 35, room.config.mapId);
      minion.x = bounded.x;
      minion.y = bounded.y;
      for (let l = 1; l < spawnLvl; l++) {
        grantXp(room, minion, xpNeededForLevel(minion.level), true);
      }
      autoEvolveBot(room, minion);
      autoSpendBotStats(minion);
      minion.maxHp = computeMaxHp(minion, room.config);
      minion.hp = minion.maxHp;
      room.players.set(id, minion);
    }
    return;
  }

  const cd = Math.round(def.abilityCooldownMs * room.config.cooldownScale);
  player.abilityMaxCdMs = cd;
  player.abilityCdMs = cd;

  room.events.push({
    type: 'ability',
    x: player.x,
    y: player.y,
    targetId: player.id,
    characterId: player.characterId,
  });

  const dmgScale = room.config.damageMult * (1 + player.stats[5] * 0.12);

  switch (player.characterId) {
    case 'rookie': {
      player.vx += Math.cos(player.aimAngle) * 480;
      player.vy += Math.sin(player.aimAngle) * 480;
      for (const delta of [-0.18, 0, 0.18]) {
        spawnProjectile(room, player, player.aimAngle + delta, 0, 30, 'standard', 1.15, 0.85, 1);
      }
      break;
    }

    case 'skibidi': {
      room.hazards.push({
        id: nextId(room, 'haz'),
        kind: 'vortex',
        ownerId: player.id,
        x: player.x,
        y: player.y,
        radius: 65,
        maxRadius: 260,
        angle: 0,
        lifeMs: 1800,
        maxLifeMs: 1800,
        damagePerSec: 40 * dmgScale,
        knockback: 0,
        pull: 360,
        slowMs: 400,
        pullBullets: true,
        color: '#38BDF8',
        tickAt: 0,
      });
      for (let i = 0; i < 8; i++) {
        spawnProjectile(room, player, (Math.PI * 2 * i) / 8, 0, 28, 'plunger', 0.95, 0.85, 1.05);
      }
      break;
    }

    case 'ballerina': {
      player.spinUntil = now + 2000;
      player.vx += Math.cos(player.aimAngle) * 560;
      player.vy += Math.sin(player.aimAngle) * 560;
      room.hazards.push({
        id: nextId(room, 'haz'),
        kind: 'foam',
        ownerId: player.id,
        x: player.x,
        y: player.y,
        radius: 68,
        maxRadius: 85,
        angle: 0,
        lifeMs: 2400,
        maxLifeMs: 2400,
        damagePerSec: 44 * dmgScale,
        knockback: 0,
        pull: 0,
        slowMs: 700,
        color: '#F472B6',
        tickAt: 0,
      });
      break;
    }

    case 'john_pork': {
      player.hp = Math.min(player.maxHp, player.hp + player.maxHp * 0.22);
      room.hazards.push({
        id: nextId(room, 'haz'),
        kind: 'call_ring',
        ownerId: player.id,
        x: player.x,
        y: player.y,
        radius: 60,
        maxRadius: 310,
        angle: 0,
        lifeMs: 850,
        maxLifeMs: 850,
        damagePerSec: 52 * dmgScale,
        knockback: 180,
        pull: 0,
        slowMs: 1600,
        color: '#22C55E',
        tickAt: 0,
      });
      for (const other of room.players.values()) {
        if (other.id === player.id || !other.alive || other.spectating) continue;
        if (distSq(player.x, player.y, other.x, other.y) <= 320 * 320) {
          other.silencedUntil = now + 1800;
          other.slowedUntil = now + 1600;
          room.events.push({
            type: 'call_stun',
            x: other.x,
            y: other.y - 34,
            targetId: other.id,
            attackerId: player.id,
            label: 'INCOMING CALL!',
          });
        }
      }
      break;
    }

    case 'freddy': {
      const blinkDist = 340;
      const blinkPos = clampToArenaBounds(
        player.x + Math.cos(player.aimAngle) * blinkDist,
        player.y + Math.sin(player.aimAngle) * blinkDist,
        CHARACTERS.freddy.radius,
        room.config.mapId
      );
      player.x = blinkPos.x;
      player.y = blinkPos.y;

      room.hazards.push({
        id: nextId(room, 'haz'),
        kind: 'jumpscare_ring',
        ownerId: player.id,
        x: player.x,
        y: player.y,
        radius: 70,
        maxRadius: 270,
        angle: 0,
        lifeMs: 650,
        maxLifeMs: 650,
        damagePerSec: 120 * dmgScale,
        knockback: 620,
        pull: 0,
        slowMs: 1200,
        color: '#92400E',
        tickAt: 0,
      });

      for (const other of room.players.values()) {
        if (other.id === player.id || !other.alive || other.spectating) continue;
        if (distSq(player.x, player.y, other.x, other.y) <= 280 * 280) {
          other.slowedUntil = now + 1300;
          other.silencedUntil = now + 900;
          damagePlayer(room, other, 52 * dmgScale, player.id, now, true);
          room.events.push({
            type: 'jumpscare',
            x: other.x,
            y: other.y,
            targetId: other.id,
            attackerId: player.id,
            characterId: 'freddy',
          });
        }
      }
      break;
    }

    case 'verity': {
      const oldX = player.x;
      const oldY = player.y;
      let nearest: ServerPlayer | null = null;
      let bestD2 = 540 * 540;
      for (const other of room.players.values()) {
        if (other.id === player.id || !other.alive || other.spectating) continue;
        const d2 = distSq(player.x, player.y, other.x, other.y);
        if (d2 < bestD2) {
          bestD2 = d2;
          nearest = other;
        }
      }

      room.hazards.push({
        id: nextId(room, 'haz'),
        kind: 'ink_blot',
        ownerId: player.id,
        x: oldX,
        y: oldY,
        radius: 65,
        maxRadius: 210,
        angle: 0,
        lifeMs: 1900,
        maxLifeMs: 1900,
        damagePerSec: 65 * dmgScale,
        knockback: 260,
        pull: 0,
        slowMs: 1100,
        color: '#881337',
        tickAt: 0,
      });

      if (nearest) {
        const tx = nearest.x;
        const ty = nearest.y;
        nearest.x = oldX;
        nearest.y = oldY;
        nearest.slowedUntil = now + 1100;
        player.x = tx;
        player.y = ty;
        damagePlayer(room, nearest, 38 * dmgScale, player.id, now, true);
        room.events.push({
          type: 'swap',
          x: tx,
          y: ty,
          targetId: nearest.id,
          attackerId: player.id,
          label: 'PLOT TWIST!',
        });
      } else {
        const blinkPos = clampToArenaBounds(
          player.x + Math.cos(player.aimAngle) * 320,
          player.y + Math.sin(player.aimAngle) * 320,
          CHARACTERS.verity.radius,
          room.config.mapId
        );
        player.x = blinkPos.x;
        player.y = blinkPos.y;
      }
      break;
    }

    case 'tralalelo': {
      player.surfUntil = now + 2200;
      player.vx += Math.cos(player.aimAngle) * 520;
      player.vy += Math.sin(player.aimAngle) * 520;
      for (const delta of [-0.25, 0, 0.25]) {
        spawnProjectile(room, player, player.aimAngle + delta, 0, 36, 'shark_bite', 1.25, 1.05, 1.25);
      }
      break;
    }

    case 'tung_tung': {
      player.frenzyUntil = now + 2800;
      for (let i = 0; i < 3; i++) {
        room.hazards.push({
          id: nextId(room, 'haz'),
          kind: 'shockwave',
          ownerId: player.id,
          x: player.x,
          y: player.y,
          radius: 45 + i * 35,
          maxRadius: 290,
          angle: 0,
          lifeMs: 560 + i * 160,
          maxLifeMs: 560 + i * 160,
          damagePerSec: 94 * dmgScale,
          knockback: 580,
          pull: 0,
          slowMs: 300,
          shatterBullets: true,
          color: '#F59E0B',
          tickAt: 0,
        });
      }
      break;
    }

    case 'rizzler': {
      const dist = 120;
      room.hazards.push({
        id: nextId(room, 'haz'),
        kind: 'jawline',
        ownerId: player.id,
        x: player.x + Math.cos(player.aimAngle) * dist,
        y: player.y + Math.sin(player.aimAngle) * dist,
        radius: 80,
        maxRadius: 230,
        angle: player.aimAngle,
        lifeMs: 800,
        maxLifeMs: 800,
        damagePerSec: 65 * dmgScale,
        knockback: 220,
        pull: -220,
        slowMs: 700,
        color: '#FBBF24',
        tickAt: 0,
      });
      for (const d of [-0.24, -0.09, 0.09, 0.24]) {
        spawnProjectile(room, player, player.aimAngle + d, 0, 32, 'rizz_bolt', 1.2, 0.9, 1.1);
      }
      break;
    }

    case 'homer': {
      player.frenzyUntil = now + 3500;
      room.hazards.push({
        id: nextId(room, 'haz'),
        kind: 'burp',
        ownerId: player.id,
        x: player.x,
        y: player.y,
        radius: 90,
        maxRadius: 195,
        angle: 0,
        lifeMs: 2800,
        maxLifeMs: 2800,
        damagePerSec: 48 * dmgScale,
        knockback: 180,
        pull: 0,
        slowMs: 500,
        color: '#84CC16',
        tickAt: 0,
      });
      break;
    }

    case 'thatcher': {
      player.shieldUntil = now + 3500;
      for (let i = 0; i < 8; i++) {
        spawnProjectile(room, player, (Math.PI * 2 * i) / 8, 0, 36, 'teacup', 0.95, 0.95, 1.2);
      }
      break;
    }

    case 'carti': {
      player.vampRageUntil = now + 3200;
      player.frenzyUntil = now + 3200;
      room.hazards.push({
        id: nextId(room, 'haz'),
        kind: 'blood_ring',
        ownerId: player.id,
        x: player.x,
        y: player.y,
        radius: 55,
        maxRadius: 245,
        angle: 0,
        lifeMs: 850,
        maxLifeMs: 850,
        damagePerSec: 86 * dmgScale,
        knockback: 380,
        pull: 0,
        slowMs: 500,
        color: '#DC2626',
        tickAt: 0,
      });
      break;
    }

    case 'pattinson': {
      player.reflectUntil = now + 3400;
      room.hazards.push({
        id: nextId(room, 'haz'),
        kind: 'twilight_dazzle',
        ownerId: player.id,
        x: player.x,
        y: player.y,
        radius: 70,
        maxRadius: 310,
        angle: 0,
        lifeMs: 900,
        maxLifeMs: 900,
        damagePerSec: 70 * dmgScale,
        knockback: 280,
        pull: 0,
        slowMs: 1700,
        color: '#E2E8F0',
        tickAt: 0,
      });
      for (const other of room.players.values()) {
        if (other.id === player.id || !other.alive || other.spectating) continue;
        if (distSq(player.x, player.y, other.x, other.y) <= 320 * 320) {
          other.dazzledUntil = now + 1800;
          other.slowedUntil = now + 1600;
          room.events.push({
            type: 'dazzle',
            x: other.x,
            y: other.y,
            targetId: other.id,
            attackerId: player.id,
          });
        }
      }
      break;
    }

    case 'stooges': {
      player.spinUntil = now + 2800;
      for (let i = 0; i < 16; i++) {
        spawnProjectile(room, player, (Math.PI * 2 * i) / 16, 0, 32, 'pie', 1.05, 0.9, 1.1);
      }
      room.hazards.push({
        id: nextId(room, 'haz'),
        kind: 'pie_splat',
        ownerId: player.id,
        x: player.x,
        y: player.y,
        radius: 90,
        maxRadius: 165,
        angle: 0,
        lifeMs: 1400,
        maxLifeMs: 1400,
        damagePerSec: 46 * dmgScale,
        knockback: 340,
        pull: 0,
        slowMs: 600,
        color: '#F97316',
        tickAt: 0,
      });
      break;
    }

    case 'flat_stanley': {
      player.paperThinUntil = now + 2500;
      player.vx = Math.cos(player.aimAngle) * 860;
      player.vy = Math.sin(player.aimAngle) * 860;
      for (const delta of [-0.15, 0, 0.15]) {
        spawnProjectile(room, player, player.aimAngle + delta, 0, 34, 'paper_plane', 1.25, 1.05, 1.15);
      }
      break;
    }
  }
}

function damagePlayer(
  room: GameRoom,
  victim: ServerPlayer,
  rawDamage: number,
  attackerId: string | null,
  now: number,
  crit = false
) {
  if (!victim.alive || victim.spectating) return;

  const shielded = now < victim.shieldUntil;
  const paperThin = now < victim.paperThinUntil;
  const reflecting = now < victim.reflectUntil;

  let dmgMult = 1;
  if (shielded) dmgMult *= 0.3;
  if (paperThin) dmgMult *= 0.15;
  if (reflecting) dmgMult *= 0.65;

  const dmg = Math.max(1, Math.round(rawDamage * dmgMult));
  victim.hp -= dmg;
  victim.lastDamageAt = now;

  if (reflecting && attackerId) {
    const attacker = room.players.get(attackerId);
    if (attacker && attacker.alive && attacker.id !== victim.id) {
      const refAngle = Math.atan2(attacker.y - victim.y, attacker.x - victim.x);
      spawnProjectile(room, victim, refAngle, 0, 26, 'diamond_shard', 1.15, 0.65, 0.85, victim.x, victim.y, true);
    }
  }

  if (attackerId) {
    const attacker = room.players.get(attackerId);
    if (attacker && attacker.alive) {
      let leachRatio = attacker.inBloodShrine ? 0.15 : 0;
      if (attacker.characterId === 'carti') {
        leachRatio += now < attacker.vampRageUntil ? 0.42 : 0.22;
      }
      if (leachRatio > 0) {
        attacker.hp = Math.min(
          attacker.maxHp,
          attacker.hp + Math.max(1, Math.round(dmg * leachRatio))
        );
      }
    }
  }

  room.events.push({
    type: 'hit',
    x: victim.x,
    y: victim.y - CHARACTERS[victim.characterId].radius - 6,
    targetId: victim.id,
    attackerId: attackerId ?? undefined,
    damage: dmg,
    crit: crit || (!shielded && !paperThin && dmg >= 28),
  });

  if (victim.hp <= 0) {
    victim.hp = 0;
    victim.alive = false;
    victim.respawnAt = now + (victim.isBot ? 2600 : 99999999);

    const attacker = attackerId ? room.players.get(attackerId) : undefined;
    if (attacker && attacker.id !== victim.id) {
      attacker.kills += 1;
      const bounty = Math.max(85, Math.round(victim.score * 0.45) + victim.level * 30);
      grantXp(room, attacker, bounty);
    }

    room.events.push({
      type: 'kill',
      x: victim.x,
      y: victim.y,
      targetId: victim.id,
      attackerId: attackerId ?? undefined,
      characterId: victim.characterId,
      victimName: victim.name,
      killerName: attacker?.name ?? 'Self-Destruct',
    });

    if (!victim.isBot && victim.ws && victim.ws.readyState === WebSocket.OPEN) {
      const msg: ServerMessage = {
        type: 'you_died',
        killerName:
          attacker?.name ??
          (attackerId?.startsWith('boss_') ? 'Skibidi Head Boss' : 'Arena Hazard'),
        killerCharacter: attacker?.characterId ?? (attackerId?.startsWith('boss_') ? 'skibidi' : victim.characterId),
        victimCharacter: victim.characterId,
        score: victim.score,
        level: victim.level,
        kills: victim.kills,
      };
      victim.ws.send(JSON.stringify(msg));
    }

    // Remove outsourced AI bots owned by the eliminated player
    for (const [eid, ent] of room.players.entries()) {
      if (ent.botOwnerId === victim.id) {
        room.players.delete(eid);
      }
    }
  }
}

function stepRoom(room: GameRoom, dtSec: number, now: number) {
  const dtMs = dtSec * 1000;

  seedShapes(room);
  reconcileBots(room);
  reconcileGuards(room, now);

  // Build spatial grid of shapes for fast Bot AI & bullet-vs-shape collisions
  room.shapeGrid.clear();
  for (let i = 0; i < room.shapes.length; i++) {
    const s = room.shapes[i];
    const k = cellKey(Math.floor(s.x / CELL_SIZE), Math.floor(s.y / CELL_SIZE));
    let bucket = room.shapeGrid.get(k);
    if (!bucket) {
      bucket = [];
      room.shapeGrid.set(k, bucket);
    }
    bucket.push(s);
  }

  const mapDef = MAPS[room.config.mapId] ?? MAPS.classic;
  const obstacles = getActiveObstacles(room.config.mapId, now);
  const powerOutage = mapDef.id === 'freddy_pizzeria' && now % 44000 < 14000;
  const doorsLocked = mapDef.id === 'freddy_pizzeria' && Math.floor(now / 11000) % 2 === 1;
  const bossAlive = mapDef.id === 'skibidi_sewers' && room.guards.some((g) => g.kind === 'skibidi_boss' && g.alive);
  const mapBanner = powerOutage
    ? 'POWER OUTAGE — Fog of War Active! Sweep Flashlight & Use Power Pads!'
    : doorsLocked
      ? 'SECURITY DOORS LOCKED'
      : now < room.bossBannerUntil
        ? 'SKIBIDI HEAD BOSS DEFEATED! (+1,800 XP)'
        : bossAlive
          ? 'SKIBIDI HEAD BOSS ACTIVE NEAR CENTER DRAIN'
          : null;

  for (const p of room.players.values()) {
    if (p.spectating) continue;

    if (!p.alive) {
      if (p.isBot && !p.botOwnerId && now >= p.respawnAt) {
        const fresh = createPlayer(room, p.id, p.name, true, null);
        room.players.set(p.id, fresh);
      } else if (p.botOwnerId) {
        room.players.delete(p.id);
      }
      continue;
    }

    if (p.isBot) {
      updateBotAI(room, p, now, obstacles);
    }

    const def = CHARACTERS[p.characterId];
    p.abilityCdMs = Math.max(0, p.abilityCdMs - dtMs);
    p.recoil = Math.max(0, p.recoil - dtSec * 4);

    // Apply Map Zone Mechanics
    p.inSunbeam = false;
    p.inBloodShrine = false;
    p.inGrass = false;
    let zoneSpeedBoost = 1;

    for (const z of mapDef.zones) {
      const d2 = distSq(p.x, p.y, z.x, z.y);
      if (d2 <= z.radius * z.radius) {
        if (z.kind === 'power_pad') {
          p.frenzyUntil = Math.max(p.frenzyUntil, now + 350);
          zoneSpeedBoost = 1.25;
        } else if (z.kind === 'sewer_portal' && z.pairX !== undefined && z.pairY !== undefined) {
          if (now >= p.portalCdUntil) {
            p.x = z.pairX;
            p.y = z.pairY;
            p.portalCdUntil = now + 3500;
            room.events.push({
              type: 'swap',
              x: p.x,
              y: p.y,
              targetId: p.id,
              label: 'PIPE WARP!',
            });
          }
        } else if (z.kind === 'whirlpool') {
          const d = Math.max(1, Math.sqrt(d2));
          const nx = (z.x - p.x) / d;
          const ny = (z.y - p.y) / d;
          p.vx += (nx * 460 - ny * 410) * dtSec;
          p.vy += (ny * 460 + nx * 410) * dtSec;
        } else if (z.kind === 'tea_geyser') {
          if (!p.botOwnerId) {
            p.hp = Math.min(p.maxHp, p.hp + 22 * dtSec * room.config.hpMult);
          }
        } else if (z.kind === 'nuclear_rift') {
          zoneSpeedBoost = 1.28;
          p.frenzyUntil = Math.max(p.frenzyUntil, now + 250);
        } else if (z.kind === 'sunbeam') {
          p.inSunbeam = true;
        } else if (z.kind === 'blood_shrine') {
          p.inBloodShrine = true;
        } else if (z.kind === 'tall_grass') {
          p.inGrass = true;
        }
      }
    }

    p.invisible =
      p.inGrass &&
      now - p.lastShotAt > 700 &&
      now >= p.spinUntil &&
      now >= p.surfUntil;

    const outOfCombat = now - p.lastDamageAt > 3500;
    const regenRate = (2.2 + p.stats[0] * 3.8) * (outOfCombat ? 2.4 : 0.45) * room.config.hpMult;
    if (!p.botOwnerId && p.hp < p.maxHp) {
      p.hp = Math.min(p.maxHp, p.hp + regenRate * dtSec);
    }

    let ix = (p.input.right ? 1 : 0) - (p.input.left ? 1 : 0);
    let iy = (p.input.down ? 1 : 0) - (p.input.up ? 1 : 0);
    const len = Math.hypot(ix, iy);
    if (len > 0) {
      ix /= len;
      iy /= len;
    }

    const frenzyBoost = now < p.frenzyUntil ? 1.28 : 1;
    const spinBoost = now < p.spinUntil ? 1.38 : 1;
    const surfBoost = now < p.surfUntil ? 1.65 : 1;
    const paperBoost = now < p.paperThinUntil ? 1.45 : 1;
    const vampBoost = now < p.vampRageUntil ? 1.2 : 1;
    const slowMult = now < p.slowedUntil && now >= p.surfUntil ? 0.55 : 1;

    const speed =
      (def.baseSpeed + p.stats[7] * 24) *
      room.config.moveSpeedMult *
      zoneSpeedBoost *
      frenzyBoost *
      spinBoost *
      surfBoost *
      paperBoost *
      vampBoost *
      slowMult;

    const accel = 9.5;
    p.vx += (ix * speed - p.vx) * Math.min(1, accel * dtSec);
    p.vy += (iy * speed - p.vy) * Math.min(1, accel * dtSec);

    const pushed = resolveObstaclePush(p.x + p.vx * dtSec, p.y + p.vy * dtSec, def.radius, obstacles);
    const bounded = clampToArenaBounds(pushed.x, pushed.y, def.radius, room.config.mapId);
    p.x = bounded.x;
    p.y = bounded.y;
    p.aimAngle = p.input.aimAngle;

    if (now < p.spinUntil && p.characterId === 'ballerina' && now >= p.trailTickAt) {
      p.trailTickAt = now + 180;
      room.hazards.push({
        id: nextId(room, 'haz'),
        kind: 'foam',
        ownerId: p.id,
        x: p.x,
        y: p.y,
        radius: 48,
        maxRadius: 60,
        angle: 0,
        lifeMs: 1700,
        maxLifeMs: 1700,
        damagePerSec: 38 * room.config.damageMult,
        knockback: 0,
        pull: 0,
        slowMs: 650,
        color: '#F472B6',
        tickAt: 0,
      });
    }

    if (now < p.surfUntil && p.characterId === 'tralalelo' && now >= p.trailTickAt) {
      p.trailTickAt = now + 165;
      room.hazards.push({
        id: nextId(room, 'haz'),
        kind: 'tidal_wave',
        ownerId: p.id,
        x: p.x,
        y: p.y,
        radius: 62,
        maxRadius: 115,
        angle: p.aimAngle,
        lifeMs: 950,
        maxLifeMs: 950,
        damagePerSec: 64 * room.config.damageMult,
        knockback: 360,
        pull: 0,
        slowMs: 450,
        color: '#38BDF8',
        tickAt: 0,
      });
    }

    if (p.input.ability && p.abilityCdMs <= 0) {
      p.input.ability = false;
      triggerAbility(room, p, now);
    } else {
      p.input.ability = false;
    }

    const reloadMult =
      Math.max(0.3, 1 - p.stats[6] * 0.085) *
      (now < p.frenzyUntil ? 0.65 : 1) *
      (now < p.vampRageUntil ? 0.62 : 1);
    const effectiveReload = def.baseReloadMs * reloadMult;
    p.reloadTimerMs = Math.max(0, p.reloadTimerMs - dtMs);

    if (
      def.barrels.length > 0 &&
      p.input.firing &&
      now >= p.silencedUntil &&
      p.reloadTimerMs <= 0
    ) {
      p.lastShotAt = now;
      p.invisible = false;
      p.reloadTimerMs = effectiveReload;
      p.recoil = 1;
      for (const barrel of def.barrels) {
        const spread = barrel.spread ? randRange(-barrel.spread, barrel.spread) : 0;
        const shotAngle = p.aimAngle + barrel.offsetAngle + spread;
        spawnProjectile(
          room,
          p,
          shotAngle,
          barrel.offsetSide,
          barrel.length,
          barrel.style ?? def.projectileStyle,
          barrel.speedMult ?? 1,
          barrel.damageMult ?? 1,
          barrel.sizeMult ?? 1
        );
        p.vx -= Math.cos(shotAngle) * 12;
        p.vy -= Math.sin(shotAngle) * 12;
      }
    }
  }

  const alivePlayers = Array.from(room.players.values()).filter((p) => p.alive && !p.spectating);

  for (let i = 0; i < alivePlayers.length; i++) {
    for (let j = i + 1; j < alivePlayers.length; j++) {
      const a = alivePlayers[i];
      const b = alivePlayers[j];
      // Prevent friendly body damage between summoner and outsourced bots
      const isAllied =
        (a.botOwnerId && (a.botOwnerId === b.id || a.botOwnerId === b.botOwnerId)) ||
        (b.botOwnerId && b.botOwnerId === a.id);

      const ra = CHARACTERS[a.characterId].radius * (now < a.paperThinUntil ? 0.5 : 1);
      const rb = CHARACTERS[b.characterId].radius * (now < b.paperThinUntil ? 0.5 : 1);
      const minD = ra + rb;
      const d2 = distSq(a.x, a.y, b.x, b.y);
      if (d2 < minD * minD && d2 > 0.01) {
        const d = Math.sqrt(d2);
        const nx = (b.x - a.x) / d;
        const ny = (b.y - a.y) / d;
        const overlap = (minD - d) * 0.5;
        a.x -= nx * overlap;
        a.y -= ny * overlap;
        b.x += nx * overlap;
        b.y += ny * overlap;
        a.vx -= nx * 140;
        a.vy -= ny * 140;
        b.vx += nx * 140;
        b.vy += ny * 140;

        if (!isAllied) {
          const bodyDmgA =
            (12 + a.stats[2] * 5) *
            room.config.damageMult *
            (now < a.paperThinUntil || now < a.surfUntil ? 2.4 : 1);
          const bodyDmgB =
            (12 + b.stats[2] * 5) *
            room.config.damageMult *
            (now < b.paperThinUntil || now < b.surfUntil ? 2.4 : 1);
          damagePlayer(room, b, bodyDmgA, a.id, now);
          damagePlayer(room, a, bodyDmgB, b.id, now);
        }
      }
    }
  }

  // Buckingham Palace Guards (parliament_tea) & Skibidi Head Boss (skibidi_sewers) AI
  for (let gi = 0; gi < room.guards.length; gi++) {
    const g = room.guards[gi];
    if (!g.alive) continue;

    const isBoss = g.kind === 'skibidi_boss';
    let target: ServerPlayer | null = null;
    let bestD2 = isBoss ? 1400 * 1400 : 750 * 750;
    for (const p of alivePlayers) {
      if (p.invisible) continue;
      const d2 = distSq(g.x, g.y, p.x, p.y);
      if (d2 < bestD2) {
        bestD2 = d2;
        target = p;
      }
    }

    if (target) {
      g.aimAngle = Math.atan2(target.y - g.y, target.x - g.x);
      const spd = isBoss ? 115 : 105;
      g.vx += (Math.cos(g.aimAngle) * spd - g.vx) * Math.min(1, dtSec * 5);
      g.vy += (Math.sin(g.aimAngle) * spd - g.vy) * Math.min(1, dtSec * 5);

      if (isBoss) {
        if (now >= g.attackAt) {
          g.attackAt = now + 950;
          for (const d of [-0.22, 0, 0.22]) {
            spawnBossProjectile(room, g, g.aimAngle + d, 370, 20, 15);
          }
        }
        if (now >= g.vortexAt && bestD2 < 460 * 460) {
          g.vortexAt = now + 5500;
          room.hazards.push({
            id: nextId(room, 'haz'),
            kind: 'vortex',
            ownerId: g.id,
            x: g.x,
            y: g.y,
            radius: 90,
            maxRadius: 340,
            angle: 0,
            lifeMs: 1800,
            maxLifeMs: 1800,
            damagePerSec: 48 * room.config.damageMult,
            knockback: 0,
            pull: 390,
            slowMs: 500,
            pullBullets: true,
            color: '#0EA5E9',
            tickAt: 0,
          });
        }
      }
    } else {
      g.patrolAngle += dtSec * (isBoss ? 0.36 : 0.28);
      g.aimAngle = g.patrolAngle;
      const spd = isBoss ? 80 : 60;
      g.vx += (Math.cos(g.patrolAngle) * spd - g.vx) * Math.min(1, dtSec * 4);
      g.vy += (Math.sin(g.patrolAngle) * spd - g.vy) * Math.min(1, dtSec * 4);
    }

    const gPush = resolveObstaclePush(g.x + g.vx * dtSec, g.y + g.vy * dtSec, g.radius, obstacles);
    const gBound = clampToArenaBounds(gPush.x, gPush.y, g.radius, room.config.mapId);
    g.x = gBound.x;
    g.y = gBound.y;

    for (const p of alivePlayers) {
      const pr = CHARACTERS[p.characterId].radius;
      const minD = pr + g.radius;
      const d2 = distSq(p.x, p.y, g.x, g.y);
      if (d2 < minD * minD && d2 > 0.01) {
        const d = Math.sqrt(d2);
        const nx = (p.x - g.x) / d;
        const ny = (p.y - g.y) / d;
        p.x += nx * (minD - d) * 0.7;
        p.y += ny * (minD - d) * 0.7;
        p.vx += nx * (isBoss ? 290 : 190);
        p.vy += ny * (isBoss ? 290 : 190);
        g.vx -= nx * (isBoss ? 40 : 120);
        g.vy -= ny * (isBoss ? 40 : 120);
        damagePlayer(room, p, (isBoss ? 22 : 12) * room.config.damageMult, isBoss ? g.id : null, now);
        g.hp -= (14 + p.stats[2] * 5) * room.config.damageMult;
        if (g.hp <= 0) {
          g.alive = false;
          g.respawnAt = now + (isBoss ? 40000 : 14000);
          grantXp(room, p, isBoss ? 1800 : 95);
          if (isBoss) {
            room.bossBannerUntil = now + 4500;
            room.events.push({
              type: 'outsource',
              x: g.x,
              y: g.y,
              attackerId: p.id,
              label: 'BOSS DEFEATED! +1800 XP',
            });
          }
          break;
        }
      }
    }
  }

  for (let i = room.shapes.length - 1; i >= 0; i--) {
    const s = room.shapes[i];
    // Shapes lose momentum over time so they come to rest after being bumped
    const damp = Math.exp(-3.4 * dtSec);
    s.vx *= damp;
    s.vy *= damp;
    if (Math.hypot(s.vx, s.vy) < 1.5) {
      s.vx = 0;
      s.vy = 0;
    }

    s.x += s.vx * dtSec;
    s.y += s.vy * dtSec;
    s.angle += s.spin * dtSec;

    const sPush = resolveObstaclePush(s.x, s.y, s.radius, obstacles);
    if (sPush.hit) {
      s.x = sPush.x;
      s.y = sPush.y;
      s.vx = sPush.nx * 10;
      s.vy = sPush.ny * 10;
    }
    const sBound = clampToArenaBounds(s.x, s.y, s.radius + 10, room.config.mapId);
    s.x = sBound.x;
    s.y = sBound.y;
    if (sBound.hit) {
      s.vx *= -0.35;
      s.vy *= -0.35;
    }

    for (const p of alivePlayers) {
      const pr = CHARACTERS[p.characterId].radius;
      const minD = pr + s.radius;
      const d2 = distSq(p.x, p.y, s.x, s.y);
      if (d2 < minD * minD && d2 > 0.01) {
        const d = Math.sqrt(d2);
        const nx = (s.x - p.x) / d;
        const ny = (s.y - p.y) / d;
        s.x += nx * (minD - d) * 0.6;
        s.y += ny * (minD - d) * 0.6;
        s.vx += nx * 52;
        s.vy += ny * 52;
        p.vx -= nx * 45;
        p.vy -= ny * 45;

        const bodyDmg = (15 + p.stats[2] * 6) * room.config.damageMult;
        s.hp -= bodyDmg;
        damagePlayer(room, p, s.bodyDamage * room.config.damageMult * 0.6, null, now);
        if (s.hp <= 0) {
          grantXp(room, p, s.xpValue);
          room.shapes.splice(i, 1);
          break;
        }
      }
    }
  }

  for (let i = room.hazards.length - 1; i >= 0; i--) {
    const h = room.hazards[i];
    h.lifeMs -= dtMs;
    if (h.lifeMs <= 0) {
      room.hazards.splice(i, 1);
      continue;
    }
    const progress = 1 - h.lifeMs / h.maxLifeMs;
    if (
      h.kind === 'shockwave' ||
      h.kind === 'vortex' ||
      h.kind === 'jawline' ||
      h.kind === 'call_ring' ||
      h.kind === 'jumpscare_ring' ||
      h.kind === 'ink_blot' ||
      h.kind === 'blood_ring' ||
      h.kind === 'twilight_dazzle'
    ) {
      h.radius = h.radius + (h.maxRadius - h.radius) * Math.min(1, dtSec * 7);
    }
    h.angle += dtSec * 3.5;

    if (h.shatterBullets || h.pullBullets) {
      for (let bIdx = room.projectiles.length - 1; bIdx >= 0; bIdx--) {
        const b = room.projectiles[bIdx];
        if (b.ownerId === h.ownerId) continue;
        const d2 = distSq(h.x, h.y, b.x, b.y);
        if (d2 <= h.radius * h.radius) {
          if (h.shatterBullets) {
            room.projectiles.splice(bIdx, 1);
          } else if (h.pullBullets) {
            const d = Math.max(1, Math.sqrt(d2));
            b.vx += ((h.x - b.x) / d) * 850 * dtSec;
            b.vy += ((h.y - b.y) / d) * 850 * dtSec;
          }
        }
      }
    }

    if (now >= h.tickAt) {
      h.tickAt = now + 220;
      const tickDmg = h.damagePerSec * 0.22;
      const ownerPlayer = room.players.get(h.ownerId);
      for (const p of alivePlayers) {
        if (p.id === h.ownerId) continue;
        if (
          ownerPlayer &&
          ((p.botOwnerId && (p.botOwnerId === ownerPlayer.id || p.botOwnerId === ownerPlayer.botOwnerId)) ||
            (ownerPlayer.botOwnerId && ownerPlayer.botOwnerId === p.id))
        ) {
          continue;
        }
        const pr = CHARACTERS[p.characterId].radius;
        const d2 = distSq(h.x, h.y, p.x, p.y);
        const hitR = h.radius + pr;
        if (d2 <= hitR * hitR) {
          damagePlayer(room, p, tickDmg, h.ownerId, now, progress < 0.35);
          if (h.slowMs > 0) {
            p.slowedUntil = Math.max(p.slowedUntil, now + h.slowMs);
          }
          const d = Math.max(1, Math.sqrt(d2));
          const nx = (p.x - h.x) / d;
          const ny = (p.y - h.y) / d;
          if (h.knockback > 0) {
            p.vx += nx * h.knockback * 0.45;
            p.vy += ny * h.knockback * 0.45;
          }
          if (h.pull > 0) {
            p.vx -= nx * h.pull * 0.45;
            p.vy -= ny * h.pull * 0.45;
          }
        }
      }

      for (let sIdx = room.shapes.length - 1; sIdx >= 0; sIdx--) {
        const s = room.shapes[sIdx];
        const d2 = distSq(h.x, h.y, s.x, s.y);
        const hitR = h.radius + s.radius;
        if (d2 <= hitR * hitR) {
          s.hp -= tickDmg;
          const owner = room.players.get(h.ownerId);
          if (h.pull !== 0 && owner) {
            const d = Math.max(1, Math.sqrt(d2));
            s.vx += ((owner.x - s.x) / d) * 90;
            s.vy += ((owner.y - s.y) / d) * 90;
          }
          if (s.hp <= 0) {
            if (owner && owner.alive) grantXp(room, owner, s.xpValue);
            room.shapes.splice(sIdx, 1);
          }
        }
      }
    }
  }

  // Rebuild spatial shape grid after shape movement/destruction for bullet collision
  room.shapeGrid.clear();
  for (let i = 0; i < room.shapes.length; i++) {
    const s = room.shapes[i];
    const k = cellKey(Math.floor(s.x / CELL_SIZE), Math.floor(s.y / CELL_SIZE));
    let bucket = room.shapeGrid.get(k);
    if (!bucket) {
      bucket = [];
      room.shapeGrid.set(k, bucket);
    }
    bucket.push(s);
  }

  // Advance projectiles & build spatial grid for bullet-vs-bullet penetration clashes
  const projGrid = new Map<number, number[]>();
  for (let i = room.projectiles.length - 1; i >= 0; i--) {
    const b = room.projectiles[i];
    b.lifeMs -= dtMs;

    if (b.style === 'phone' && !b.ownerId.startsWith('boss_')) {
      let target: ServerPlayer | null = null;
      let bestD2 = 340 * 340;
      const bOwner = room.players.get(b.ownerId);
      for (const p of alivePlayers) {
        if (p.id === b.ownerId || p.invisible) continue;
        if (
          bOwner &&
          ((p.botOwnerId && (p.botOwnerId === bOwner.id || p.botOwnerId === bOwner.botOwnerId)) ||
            (bOwner.botOwnerId && bOwner.botOwnerId === p.id))
        ) {
          continue;
        }
        const d2 = distSq(b.x, b.y, p.x, p.y);
        if (d2 < bestD2) {
          bestD2 = d2;
          target = p;
        }
      }
      if (target) {
        const spd = Math.hypot(b.vx, b.vy);
        const desired = Math.atan2(target.y - b.y, target.x - b.x);
        const cur = Math.atan2(b.vy, b.vx);
        let diff = desired - cur;
        while (diff > Math.PI) diff -= Math.PI * 2;
        while (diff < -Math.PI) diff += Math.PI * 2;
        const newAngle = cur + clamp(diff, -dtSec * 2.8, dtSec * 2.8);
        b.vx = Math.cos(newAngle) * spd;
        b.vy = Math.sin(newAngle) * spd;
        b.angle = newAngle;
      }
    }

    b.x += b.vx * dtSec;
    b.y += b.vy * dtSec;

    const obsCheck = resolveObstaclePush(b.x, b.y, b.radius, obstacles);
    if (obsCheck.hit) {
      if (b.style === 'donut') {
        const dot = b.vx * obsCheck.nx + b.vy * obsCheck.ny;
        b.vx -= 2 * dot * obsCheck.nx;
        b.vy -= 2 * dot * obsCheck.ny;
        b.x = obsCheck.x;
        b.y = obsCheck.y;
      } else {
        room.projectiles.splice(i, 1);
        continue;
      }
    }

    const arenaCheck = clampToArenaBounds(b.x, b.y, b.radius, room.config.mapId);
    if (arenaCheck.hit) {
      if (b.style === 'donut') {
        const dot = b.vx * arenaCheck.nx + b.vy * arenaCheck.ny;
        b.vx -= 2 * dot * arenaCheck.nx;
        b.vy -= 2 * dot * arenaCheck.ny;
        b.x = arenaCheck.x;
        b.y = arenaCheck.y;
      } else {
        room.projectiles.splice(i, 1);
        continue;
      }
    }

    if (b.lifeMs <= 0) {
      room.projectiles.splice(i, 1);
      continue;
    }
  }

  // Build spatial grid of surviving projectiles
  for (let i = 0; i < room.projectiles.length; i++) {
    const b = room.projectiles[i];
    const k = cellKey(Math.floor(b.x / CELL_SIZE), Math.floor(b.y / CELL_SIZE));
    let bucket = projGrid.get(k);
    if (!bucket) {
      bucket = [];
      projGrid.set(k, bucket);
    }
    bucket.push(i);
  }

  // Diep.io Bullet-vs-Bullet Penetration Clashes
  for (let i = 0; i < room.projectiles.length; i++) {
    const a = room.projectiles[i];
    if (a.pierce <= 0.05 || a.hp <= 0) continue;
    const aOwner = room.players.get(a.ownerId);
    const acx = Math.floor(a.x / CELL_SIZE);
    const acy = Math.floor(a.y / CELL_SIZE);

    for (let dx = -1; dx <= 1; dx++) {
      for (let dy = -1; dy <= 1; dy++) {
        const bucket = projGrid.get(cellKey(acx + dx, acy + dy));
        if (!bucket) continue;
        for (const j of bucket) {
          if (j <= i) continue;
          const b = room.projectiles[j];
          if (b.pierce <= 0.05 || b.hp <= 0) continue;
          if (a.ownerId === b.ownerId) continue;

          if (aOwner) {
            const bOwner = room.players.get(b.ownerId);
            if (
              bOwner &&
              ((aOwner.botOwnerId && (aOwner.botOwnerId === bOwner.id || aOwner.botOwnerId === bOwner.botOwnerId)) ||
                (bOwner.botOwnerId && bOwner.botOwnerId === aOwner.id))
            ) {
              continue;
            }
          }

          if (now < (a.hitCooldowns.get(b.id) ?? 0)) continue;

          const hitR = a.radius + b.radius;
          if (distSq(a.x, a.y, b.x, b.y) <= hitR * hitR) {
            a.hitCooldowns.set(b.id, now + 95);
            b.hitCooldowns.set(a.id, now + 95);

            a.hp -= b.clashDamage;
            b.hp -= a.clashDamage;
            a.pierce -= Math.max(0.42, b.clashDamage / 24);
            b.pierce -= Math.max(0.42, a.clashDamage / 24);

            if (a.hp <= 0 || a.pierce <= 0.05) break;
          }
        }
        if (a.hp <= 0 || a.pierce <= 0.05) break;
      }
      if (a.hp <= 0 || a.pierce <= 0.05) break;
    }
  }

  const deadShapeIds = new Set<string>();

  for (let i = room.projectiles.length - 1; i >= 0; i--) {
    const b = room.projectiles[i];
    if (b.hp <= 0 || b.pierce <= 0.05) {
      room.projectiles.splice(i, 1);
      continue;
    }

    let destroyed = false;
    const bOwner = room.players.get(b.ownerId);

    // 1. Bullet vs Players (Multi-hit after 110ms i-frames while overlapping!)
    for (const p of alivePlayers) {
      if (p.id === b.ownerId) continue;
      if (now < (b.hitCooldowns.get(p.id) ?? 0)) continue;
      if (
        bOwner &&
        ((p.botOwnerId && (p.botOwnerId === bOwner.id || p.botOwnerId === bOwner.botOwnerId)) ||
          (bOwner.botOwnerId && bOwner.botOwnerId === p.id))
      ) {
        continue;
      }
      const pr = CHARACTERS[p.characterId].radius * (now < p.paperThinUntil ? 0.55 : 1);
      const hitR = pr + b.radius;
      if (distSq(b.x, b.y, p.x, p.y) <= hitR * hitR) {
        if (p.characterId === 'stooges' && now < p.spinUntil) {
          b.ownerId = p.id;
          b.vx *= -1.1;
          b.vy *= -1.1;
          b.angle += Math.PI;
          b.hitCooldowns.clear();
          b.hitCooldowns.set(p.id, now + 300);
          continue;
        }

        const dmgRatio = Math.min(1, b.pierce);
        b.hitCooldowns.set(p.id, now + 110);
        damagePlayer(room, p, b.damage * dmgRatio, b.ownerId, now);
        p.vx += b.vx * 0.08;
        p.vy += b.vy * 0.08;

        if (b.style === 'teacup') {
          room.hazards.push({
            id: nextId(room, 'haz'),
            kind: 'tea_puddle',
            ownerId: b.ownerId,
            x: b.x,
            y: b.y,
            radius: 42,
            maxRadius: 52,
            angle: 0,
            lifeMs: 1600,
            maxLifeMs: 1600,
            damagePerSec: 26 * room.config.damageMult,
            knockback: 0,
            pull: 0,
            slowMs: 750,
            color: '#92400E',
            tickAt: 0,
          });
        }

        if (b.style === 'diamond_shard' && !b.isSplitShard) {
          if (bOwner) {
            spawnProjectile(room, bOwner, b.angle + 0.55, 0, 12, 'diamond_shard', 0.95, 0.45, 0.72, b.x, b.y, true);
            spawnProjectile(room, bOwner, b.angle - 0.55, 0, 12, 'diamond_shard', 0.95, 0.45, 0.72, b.x, b.y, true);
          }
        }

        b.pierce -= 1;
        b.hp -= Math.min(b.hp, 14);
        if (b.pierce <= 0.05 || b.hp <= 0) {
          destroyed = true;
          break;
        }
      }
    }

    if (destroyed) {
      room.projectiles.splice(i, 1);
      continue;
    }

    // 2. Bullet vs Guards & Skibidi Head Boss (Multi-hit with 110ms i-frames!)
    for (const g of room.guards) {
      if (!g.alive || g.id === b.ownerId) continue;
      if (now < (b.hitCooldowns.get(g.id) ?? 0)) continue;
      const hitR = g.radius + b.radius;
      if (distSq(b.x, b.y, g.x, g.y) <= hitR * hitR) {
        const dmgRatio = Math.min(1, b.pierce);
        const dealt = b.damage * dmgRatio;
        b.hitCooldowns.set(g.id, now + 110);
        g.hp -= dealt;
        g.vx += b.vx * (g.kind === 'skibidi_boss' ? 0.012 : 0.04);
        g.vy += b.vy * (g.kind === 'skibidi_boss' ? 0.012 : 0.04);
        room.events.push({
          type: 'hit',
          x: g.x,
          y: g.y - g.radius - 4,
          targetId: g.id,
          attackerId: b.ownerId,
          damage: Math.round(dealt),
          crit: false,
        });
        if (g.hp <= 0) {
          g.alive = false;
          const isBoss = g.kind === 'skibidi_boss';
          g.respawnAt = now + (isBoss ? 40000 : 14000);
          if (bOwner && bOwner.alive) {
            grantXp(room, bOwner, isBoss ? 1800 : 95);
            if (bOwner.botOwnerId) {
              const master = room.players.get(bOwner.botOwnerId);
              if (master && master.alive) grantXp(room, master, isBoss ? 1200 : 60);
            }
          }
          if (isBoss) {
            room.bossBannerUntil = now + 4500;
            room.events.push({
              type: 'outsource',
              x: g.x,
              y: g.y,
              attackerId: b.ownerId,
              label: 'BOSS DEFEATED! +1800 XP',
            });
          }
        }
        b.pierce -= 1;
        b.hp -= Math.min(b.hp, 14);
        if (b.pierce <= 0.05 || b.hp <= 0) {
          destroyed = true;
          break;
        }
      }
    }

    if (destroyed) {
      room.projectiles.splice(i, 1);
      continue;
    }

    // 3. Bullet vs Shapes via Spatial Hash Grid (Multi-hit with 110ms i-frames!)
    const bcx = Math.floor(b.x / CELL_SIZE);
    const bcy = Math.floor(b.y / CELL_SIZE);
    for (let dx = -1; dx <= 1; dx++) {
      for (let dy = -1; dy <= 1; dy++) {
        const bucket = room.shapeGrid.get(cellKey(bcx + dx, bcy + dy));
        if (!bucket) continue;
        for (const s of bucket) {
          if (deadShapeIds.has(s.id) || now < (b.hitCooldowns.get(s.id) ?? 0)) continue;
          const hitR = s.radius + b.radius;
          if (distSq(b.x, b.y, s.x, s.y) <= hitR * hitR) {
            const dmgRatio = Math.min(1, b.pierce);
            const dealt = b.damage * dmgRatio;
            b.hitCooldowns.set(s.id, now + 110);
            s.hp -= dealt;
            s.vx += b.vx * 0.035;
            s.vy += b.vy * 0.035;

            room.events.push({
              type: 'hit',
              x: s.x,
              y: s.y - s.radius - 4,
              targetId: s.id,
              attackerId: b.ownerId,
              damage: Math.round(dealt),
              crit: false,
            });

            if (s.hp <= 0) {
              deadShapeIds.add(s.id);
              if (bOwner && bOwner.alive) {
                grantXp(room, bOwner, s.xpValue);
                if (bOwner.botOwnerId) {
                  const master = room.players.get(bOwner.botOwnerId);
                  if (master && master.alive) grantXp(room, master, Math.round(s.xpValue * 0.65));
                }
              }
            }

            b.pierce -= 1;
            b.hp -= Math.min(b.hp, 14);
            if (b.pierce <= 0.05 || b.hp <= 0) {
              destroyed = true;
              break;
            }
          }
        }
        if (destroyed) break;
      }
      if (destroyed) break;
    }

    if (destroyed) {
      room.projectiles.splice(i, 1);
    }
  }

  if (deadShapeIds.size > 0) {
    room.shapes = room.shapes.filter((s) => !deadShapeIds.has(s.id));
  }

  const leaderboard: LeaderboardEntry[] = alivePlayers
    .filter((p) => !p.botOwnerId)
    .slice()
    .sort((a, b) => b.score - a.score)
    .slice(0, 8)
    .map((p) => ({
      id: p.id,
      name: p.name,
      characterId: p.characterId,
      score: p.score,
      level: p.level,
      kills: p.kills,
      isBot: p.isBot,
    }));

  const ownedCounts = new Map<string, number>();
  for (const p of alivePlayers) {
    if (p.botOwnerId) {
      ownedCounts.set(p.botOwnerId, (ownedCounts.get(p.botOwnerId) ?? 0) + 1);
    }
  }

  const playerSnapshots = alivePlayers.map((p) => ({
    id: p.id,
    name: p.name,
    isBot: p.isBot,
    botOwnerId: p.botOwnerId,
    ownedBotCount: ownedCounts.get(p.id) ?? 0,
    characterId: p.characterId,
    x: Math.round(p.x * 10) / 10,
    y: Math.round(p.y * 10) / 10,
    vx: Math.round(p.vx),
    vy: Math.round(p.vy),
    aimAngle: Number(p.aimAngle.toFixed(3)),
    radius: CHARACTERS[p.characterId].radius,
    hp: Math.round(p.hp),
    maxHp: p.maxHp,
    xp: p.xp,
    xpNext: xpNeededForLevel(p.level),
    level: p.level,
    score: p.score,
    kills: p.kills,
    statPoints: p.statPoints,
    stats: p.stats,
    abilityCdMs: Math.round(p.abilityCdMs),
    abilityMaxCdMs: p.abilityMaxCdMs,
    shieldActive: now < p.shieldUntil || now < p.reflectUntil,
    frenzyActive: now < p.frenzyUntil || now < p.surfUntil,
    spinActive: now < p.spinUntil,
    paperThinActive: now < p.paperThinUntil,
    vampRageActive: now < p.vampRageUntil,
    silenced: now < p.silencedUntil,
    dazzled: now < p.dazzledUntil,
    invisible: p.invisible,
    recoil: Number(p.recoil.toFixed(2)),
    alive: p.alive,
  }));

  const guardSnapshots: GuardSnapshot[] = room.guards
    .filter((g) => g.alive)
    .map((g) => ({
      id: g.id,
      kind: g.kind,
      name: g.name,
      x: Math.round(g.x),
      y: Math.round(g.y),
      aimAngle: Number(g.aimAngle.toFixed(2)),
      radius: g.radius,
      hp: Math.round(g.hp),
      maxHp: g.maxHp,
    }));

  const projSnapshots = room.projectiles.map((b) => ({
    id: b.id,
    ownerId: b.ownerId,
    x: Math.round(b.x * 10) / 10,
    y: Math.round(b.y * 10) / 10,
    vx: Math.round(b.vx),
    vy: Math.round(b.vy),
    radius: b.radius,
    style: b.style,
    color: b.color,
    angle: Number(b.angle.toFixed(2)),
    pierce: Number(b.pierce.toFixed(2)),
  }));

  const shapeSnapshots = room.shapes.map((s) => ({
    id: s.id,
    kind: s.kind,
    x: Math.round(s.x),
    y: Math.round(s.y),
    angle: Number(s.angle.toFixed(2)),
    radius: s.radius,
    hp: Math.round(s.hp),
    maxHp: s.maxHp,
  }));

  const hazardSnapshots = room.hazards.map((h) => ({
    id: h.id,
    kind: h.kind,
    ownerId: h.ownerId,
    x: Math.round(h.x),
    y: Math.round(h.y),
    radius: Math.round(h.radius),
    angle: Number(h.angle.toFixed(2)),
    ttlRatio: Number((h.lifeMs / h.maxLifeMs).toFixed(2)),
    color: h.color,
  }));

  const VIEW_RANGE_SQ = 2100 * 2100;

  for (const clientPlayer of room.players.values()) {
    if (clientPlayer.isBot || !clientPlayer.ws || clientPlayer.ws.readyState !== WebSocket.OPEN) continue;

    // Filter out stealth-invisible enemies in Twilight Tall Grass
    const visiblePlayers = playerSnapshots.filter(
      (ps) =>
        !ps.invisible ||
        ps.id === clientPlayer.id ||
        ps.botOwnerId === clientPlayer.id
    );

    const cx = clientPlayer.spectating ? ARENA_SIZE / 2 : clientPlayer.x;
    const cy = clientPlayer.spectating ? ARENA_SIZE / 2 : clientPlayer.y;

    const nearShapes = shapeSnapshots.filter((s) => distSq(cx, cy, s.x, s.y) <= VIEW_RANGE_SQ);
    const nearProjectiles = projSnapshots.filter((b) => distSq(cx, cy, b.x, b.y) <= VIEW_RANGE_SQ);
    const nearHazards = hazardSnapshots.filter((h) => distSq(cx, cy, h.x, h.y) <= VIEW_RANGE_SQ);

    const snapshot: WorldSnapshot = {
      roomId: room.id,
      isSolo: room.isSolo,
      mapId: room.config.mapId,
      arenaSize: ARENA_SIZE,
      serverTime: now,
      youId: clientPlayer.spectating ? null : clientPlayer.id,
      config: room.config,
      obstacles,
      zones: mapDef.zones,
      powerOutage,
      mapBanner,
      players: visiblePlayers,
      guards: guardSnapshots,
      projectiles: nearProjectiles,
      shapes: nearShapes,
      hazards: nearHazards,
      events: room.events,
      leaderboard,
    };

    const payload: ServerMessage = { type: 'snapshot', data: snapshot };
    clientPlayer.ws.send(JSON.stringify(payload));
  }
  room.events = [];
}

async function startServer() {
  const app = express();
  app.use(express.json());

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true });
  });

  app.get('/api/rooms', (_req, res) => {
    const list: RoomSummary[] = [];
    for (const room of rooms.values()) {
      if (room.isSolo) continue;
      const players = Array.from(room.players.values());
      const humans = players.filter((p) => !p.isBot && !p.spectating).length;
      const bots = players.filter((p) => p.isBot && !p.botOwnerId).length;
      const top = players
        .filter((p) => p.alive && !p.spectating && !p.botOwnerId)
        .sort((a, b) => b.score - a.score)[0];
      list.push({
        roomId: room.id,
        mapId: room.config.mapId,
        humans,
        bots,
        topPlayer: top ? `${top.name} (${top.score})` : 'None',
      });
    }
    list.sort((a, b) => b.humans - a.humans || (a.roomId === 'global' ? -1 : b.roomId === 'global' ? 1 : 0));
    res.json({ rooms: list });
  });

  const httpServer = http.createServer(app);
  const wss = new WebSocketServer({ noServer: true });

  httpServer.on('upgrade', (req, socket, head) => {
    const pathname = new URL(req.url || '/', 'http://localhost').pathname;
    if (pathname === '/ws') {
      wss.handleUpgrade(req, socket, head, (ws) => {
        wss.emit('connection', ws, req);
      });
    }
  });

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        allowedHosts: true,
        ws: { server: httpServer },
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  createRoom('global', 'classic', false);

  wss.on('connection', (ws) => {
    let currentRoom: GameRoom | null = null;
    let currentPlayerId: string | null = null;

    ws.on('message', (raw) => {
      let msg: ClientMessage;
      try {
        msg = JSON.parse(raw.toString()) as ClientMessage;
      } catch {
        return;
      }

      if (msg.type === 'join') {
        if (currentRoom && currentPlayerId) {
          for (const [eid, ent] of currentRoom.players.entries()) {
            if (ent.botOwnerId === currentPlayerId) currentRoom.players.delete(eid);
          }
          currentRoom.players.delete(currentPlayerId);
          reconcileBots(currentRoom);
        }

        const wantSolo = msg.mode === 'solo' && !msg.spectate;
        let room: GameRoom;
        if (wantSolo) {
          soloRoomSeq += 1;
          const soloId = `solo-${soloRoomSeq}`;
          room = createRoom(soloId, msg.mapId, true);
        } else {
          const targetId = msg.roomId?.startsWith('solo-') ? 'global' : msg.roomId || 'global';
          room = createRoom(targetId, msg.mapId, false);
          if (msg.mapId && MAPS[msg.mapId] && !msg.spectate) {
            const activeHumans = Array.from(room.players.values()).filter(
              (p) => !p.isBot && !p.spectating
            ).length;
            if (activeHumans === 0 && room.config.mapId !== msg.mapId) {
              applyRoomMapSwitch(room, msg.mapId, Date.now());
            }
          }
        }

        currentRoom = room;
        room.lastActivity = Date.now();
        const playerId = nextId(room, 'usr');
        currentPlayerId = playerId;

        const player = createPlayer(
          room,
          playerId,
          (msg.name || 'Player').trim().slice(0, 18),
          false,
          ws,
          Boolean(msg.spectate)
        );
        room.players.set(playerId, player);
        reconcileBots(room);

        const joinedMsg: ServerMessage = {
          type: 'joined',
          playerId,
          roomId: room.id,
          arenaSize: ARENA_SIZE,
          mapId: room.config.mapId,
          isSolo: room.isSolo,
        };
        ws.send(JSON.stringify(joinedMsg));
        return;
      }

      if (!currentRoom || !currentPlayerId) return;
      const player = currentRoom.players.get(currentPlayerId);
      if (!player) return;

      currentRoom.lastActivity = Date.now();

      switch (msg.type) {
        case 'respawn': {
          for (const [eid, ent] of currentRoom.players.entries()) {
            if (ent.botOwnerId === player.id) currentRoom.players.delete(eid);
          }
          const prevLevel = player.level;
          const keepLevel = Math.max(1, Math.floor(prevLevel * 0.5));
          const fresh = createPlayer(
            currentRoom,
            player.id,
            (msg.name || player.name).trim().slice(0, 18),
            false,
            ws,
            false
          );
          for (let l = 1; l < keepLevel; l++) {
            grantXp(currentRoom, fresh, xpNeededForLevel(fresh.level), true);
          }
          currentRoom.players.set(player.id, fresh);
          break;
        }

        case 'input': {
          player.input.up = Boolean(msg.up);
          player.input.down = Boolean(msg.down);
          player.input.left = Boolean(msg.left);
          player.input.right = Boolean(msg.right);
          player.input.aimAngle = Number.isFinite(msg.aimAngle) ? msg.aimAngle : player.input.aimAngle;
          player.input.firing = Boolean(msg.firing);
          if (msg.ability) {
            player.input.ability = true;
          }
          break;
        }

        case 'upgrade_stat': {
          const idx = msg.statIndex;
          if (
            Number.isInteger(idx) &&
            idx >= 0 &&
            idx < 8 &&
            player.statPoints > 0 &&
            player.stats[idx] < 7
          ) {
            player.stats[idx] += 1;
            player.statPoints -= 1;
            if (idx === 1) {
              const oldMax = player.maxHp;
              player.maxHp = computeMaxHp(player, currentRoom.config);
              player.hp = Math.min(player.maxHp, player.hp + Math.max(0, player.maxHp - oldMax));
            }
          }
          break;
        }

        case 'evolve': {
          applyEvolution(currentRoom, player, msg.characterId);
          break;
        }

        case 'dev_config': {
          if (!currentRoom.isSolo) break;
          const p = msg.patch;
          const cfg = currentRoom.config;
          if (typeof p.hpMult === 'number') cfg.hpMult = clamp(p.hpMult, 0.25, 5);
          if (typeof p.moveSpeedMult === 'number') cfg.moveSpeedMult = clamp(p.moveSpeedMult, 0.4, 3);
          if (typeof p.bulletSpeedMult === 'number') cfg.bulletSpeedMult = clamp(p.bulletSpeedMult, 0.4, 3);
          if (typeof p.damageMult === 'number') cfg.damageMult = clamp(p.damageMult, 0.25, 5);
          if (typeof p.xpMult === 'number') cfg.xpMult = clamp(p.xpMult, 0.25, 20);
          if (typeof p.cooldownScale === 'number') cfg.cooldownScale = clamp(p.cooldownScale, 0.1, 3);
          if (typeof p.botTarget === 'number') {
            cfg.botTarget = Math.round(clamp(p.botTarget, 0, 24));
            reconcileBots(currentRoom);
          }
          if (p.mapId && MAPS[p.mapId] && p.mapId !== cfg.mapId) {
            applyRoomMapSwitch(currentRoom, p.mapId, Date.now());
          }
          player.maxHp = computeMaxHp(player, cfg);
          player.hp = Math.min(player.maxHp, player.hp);
          player.abilityMaxCdMs = Math.round(CHARACTERS[player.characterId].abilityCooldownMs * cfg.cooldownScale);
          break;
        }

        case 'dev_action': {
          if (!currentRoom.isSolo) break;
          const now = Date.now();
          if (msg.action === 'level_up') {
            grantXp(currentRoom, player, xpNeededForLevel(player.level), true);
          } else if (msg.action === 'level_plus_5') {
            for (let k = 0; k < 5; k++) {
              grantXp(currentRoom, player, xpNeededForLevel(player.level), true);
            }
          } else if (msg.action === 'heal_full') {
            player.hp = player.maxHp;
            player.abilityCdMs = 0;
          } else if (msg.action === 'spawn_shapes') {
            for (let k = 0; k < 25; k++) {
              const kind: ShapeKind = k % 5 === 0 ? 'pentagon' : k % 2 === 0 ? 'triangle' : 'square';
              currentRoom.shapes.push(makeShape(currentRoom, kind));
            }
          } else if (msg.action === 'reset_char') {
            player.characterId = 'rookie';
            player.maxHp = computeMaxHp(player, currentRoom.config);
            player.hp = player.maxHp;
            player.abilityMaxCdMs = Math.round(CHARACTERS.rookie.abilityCooldownMs * currentRoom.config.cooldownScale);
            player.abilityCdMs = 0;
          } else if (msg.action === 'kill_player') {
            damagePlayer(currentRoom, player, player.maxHp + 9999, null, now, true);
          }
          break;
        }
      }
    });

    ws.on('close', () => {
      if (currentRoom && currentPlayerId) {
        for (const [eid, ent] of currentRoom.players.entries()) {
          if (ent.botOwnerId === currentPlayerId) currentRoom.players.delete(eid);
        }
        currentRoom.players.delete(currentPlayerId);
        reconcileBots(currentRoom);
      }
    });
  });

  setInterval(() => {
    const now = Date.now();
    for (const [roomId, room] of rooms.entries()) {
      const humans = Array.from(room.players.values()).filter((p) => !p.isBot);
      if (roomId !== 'global' && humans.length === 0 && now - room.lastActivity > 60_000) {
        rooms.delete(roomId);
        continue;
      }
      stepRoom(room, 1 / TICK_RATE, now);
    }
  }, TICK_MS);

  httpServer.listen(PORT, '0.0.0.0', () => {
    console.log(`Brainrot.io multiplayer server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
