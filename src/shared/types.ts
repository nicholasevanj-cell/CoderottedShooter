export type TreeBranch = 'starter' | 'surreal' | 'human';

export type CharacterId =
  | 'rookie'
  | 'skibidi'
  | 'ballerina'
  | 'john_pork'
  | 'freddy'
  | 'verity'
  | 'tralalelo'
  | 'tung_tung'
  | 'rizzler'
  | 'homer'
  | 'thatcher'
  | 'carti'
  | 'pattinson'
  | 'stooges'
  | 'flat_stanley'
  | 'dr_kanady'
  | 'dr_weinstein';

export type MapId =
  | 'classic'
  | 'freddy_pizzeria'
  | 'skibidi_sewers'
  | 'parliament_tea'
  | 'twilight_opium';

export type GameMode = 'multiplayer' | 'solo';

export type ShapeKind = 'square' | 'triangle' | 'pentagon' | 'alpha_pentagon';

export type ProjectileStyle =
  | 'standard'
  | 'plunger'
  | 'crema'
  | 'phone'
  | 'mic'
  | 'quill'
  | 'shark_bite'
  | 'drum_ring'
  | 'rizz_bolt'
  | 'donut'
  | 'teacup'
  | 'vamp_fang'
  | 'diamond_shard'
  | 'pie'
  | 'paper_plane';

export type HazardKind =
  | 'vortex'
  | 'foam'
  | 'call_ring'
  | 'jumpscare_ring'
  | 'ink_blot'
  | 'tidal_wave'
  | 'shockwave'
  | 'jawline'
  | 'burp'
  | 'tea_puddle'
  | 'blood_ring'
  | 'twilight_dazzle'
  | 'pie_splat'
  | 'outsource_ring';

export type MapZoneKind =
  | 'power_pad'
  | 'sewer_portal'
  | 'whirlpool'
  | 'tea_geyser'
  | 'nuclear_rift'
  | 'sunbeam'
  | 'blood_shrine'
  | 'tall_grass';

export interface MapObstacle {
  id: string;
  x: number;
  y: number;
  radius: number;
  halfW?: number;
  halfH?: number;
  rotation?: number;
  shape: 'circle' | 'box' | 'sprinkle';
  color: string;
  stroke: string;
  label?: string;
  isDoor?: boolean;
  doorClosed?: boolean;
}

export interface MapZone {
  id: string;
  kind: MapZoneKind;
  x: number;
  y: number;
  radius: number;
  angle?: number;
  pairX?: number;
  pairY?: number;
  label?: string;
}

export interface BarrelDef {
  offsetAngle: number;
  offsetSide: number;
  length: number;
  width: number;
  delayRatio: number;
  spread?: number;
  speedMult?: number;
  damageMult?: number;
  sizeMult?: number;
  style?: ProjectileStyle;
}

export interface CharacterDef {
  id: CharacterId;
  name: string;
  subtitle: string;
  tree: TreeBranch;
  tier: 0 | 1 | 2 | 3;
  unlockLevel: number;
  evolvesTo: CharacterId[];
  primaryColor: string;
  accentColor: string;
  radius: number;
  baseHp: number;
  baseSpeed: number;
  baseReloadMs: number;
  bulletDamage: number;
  bulletSpeed: number;
  bulletRadius: number;
  bulletPenetration: number;
  bulletLifeMs: number;
  projectileStyle: ProjectileStyle;
  barrels: BarrelDef[];
  abilityName: string;
  abilityDesc: string;
  abilityCooldownMs: number;
  deathSoundLabel: string;
  trioFormation?: boolean;
  secret?: boolean;
}

export interface RoomConfig {
  hpMult: number;
  moveSpeedMult: number;
  bulletSpeedMult: number;
  damageMult: number;
  xpMult: number;
  cooldownScale: number;
  botTarget: number;
  mapId: MapId;
}

export const DEFAULT_ROOM_CONFIG: RoomConfig = {
  hpMult: 1,
  moveSpeedMult: 1,
  bulletSpeedMult: 1,
  damageMult: 1,
  xpMult: 1,
  cooldownScale: 1,
  botTarget: 14,
  mapId: 'classic',
};

export interface PlayerSnapshot {
  id: string;
  name: string;
  isBot: boolean;
  characterId: CharacterId;
  x: number;
  y: number;
  vx: number;
  vy: number;
  aimAngle: number;
  radius: number;
  hp: number;
  maxHp: number;
  xp: number;
  xpNext: number;
  level: number;
  score: number;
  kills: number;
  statPoints: number;
  stats: number[];
  abilityCdMs: number;
  abilityMaxCdMs: number;
  shieldActive: boolean;
  frenzyActive: boolean;
  spinActive: boolean;
  paperThinActive: boolean;
  vampRageActive: boolean;
  silenced: boolean;
  dazzled: boolean;
  invisible?: boolean;
  botOwnerId?: string;
  ownedBotCount?: number;
  recoil: number;
  alive: boolean;
}

export interface GuardSnapshot {
  id: string;
  kind?: 'palace_guard' | 'skibidi_boss';
  name?: string;
  x: number;
  y: number;
  aimAngle: number;
  radius: number;
  hp: number;
  maxHp: number;
}

export interface ProjectileSnapshot {
  id: string;
  ownerId: string;
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  style: ProjectileStyle;
  color: string;
  angle: number;
  pierce: number;
}

export interface ShapeSnapshot {
  id: string;
  kind: ShapeKind;
  x: number;
  y: number;
  angle: number;
  radius: number;
  hp: number;
  maxHp: number;
}

export interface HazardSnapshot {
  id: string;
  kind: HazardKind;
  ownerId: string;
  x: number;
  y: number;
  radius: number;
  angle: number;
  ttlRatio: number;
  color: string;
}

export interface CombatEvent {
  type:
    | 'hit'
    | 'kill'
    | 'ability'
    | 'evolve'
    | 'jumpscare'
    | 'dazzle'
    | 'call_stun'
    | 'swap'
    | 'outsource';
  x: number;
  y: number;
  targetId?: string;
  attackerId?: string;
  damage?: number;
  crit?: boolean;
  characterId?: CharacterId;
  victimName?: string;
  killerName?: string;
  label?: string;
}

export interface LeaderboardEntry {
  id: string;
  name: string;
  characterId: CharacterId;
  score: number;
  level: number;
  kills: number;
  isBot: boolean;
}

export interface RoomSummary {
  roomId: string;
  mapId: MapId;
  humans: number;
  bots: number;
  topPlayer: string;
}

export interface WorldSnapshot {
  roomId: string;
  isSolo: boolean;
  mapId: MapId;
  arenaSize: number;
  serverTime: number;
  youId: string | null;
  config: RoomConfig;
  obstacles: MapObstacle[];
  zones: MapZone[];
  powerOutage: boolean;
  mapBanner: string | null;
  players: PlayerSnapshot[];
  guards: GuardSnapshot[];
  projectiles: ProjectileSnapshot[];
  shapes: ShapeSnapshot[];
  hazards: HazardSnapshot[];
  events: CombatEvent[];
  leaderboard: LeaderboardEntry[];
}

export type ClientMessage =
  | {
      type: 'join';
      roomId: string;
      name: string;
      spectate?: boolean;
      mapId?: MapId;
      mode?: GameMode;
    }
  | { type: 'respawn'; name?: string }
  | {
      type: 'input';
      up: boolean;
      down: boolean;
      left: boolean;
      right: boolean;
      aimAngle: number;
      firing: boolean;
      ability: boolean;
    }
  | { type: 'upgrade_stat'; statIndex: number }
  | { type: 'evolve'; characterId: CharacterId }
  | { type: 'dev_config'; patch: Partial<RoomConfig> }
  | {
      type: 'dev_action';
      action:
        | 'level_up'
        | 'level_plus_5'
        | 'reset_char'
        | 'heal_full'
        | 'spawn_shapes'
        | 'kill_player';
    };

export type ServerMessage =
  | {
      type: 'joined';
      playerId: string;
      roomId: string;
      arenaSize: number;
      mapId: MapId;
      isSolo: boolean;
    }
  | { type: 'snapshot'; data: WorldSnapshot }
  | {
      type: 'you_died';
      killerName: string;
      killerCharacter: CharacterId;
      victimCharacter: CharacterId;
      score: number;
      level: number;
      kills: number;
    }
  | { type: 'error'; message: string };
