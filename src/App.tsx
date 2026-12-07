import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Check,
  DoorOpen,
  Eye,
  EyeOff,
  Globe,
  PhoneIncoming,
  Share2,
  Volume2,
  VolumeX,
  Zap,
} from 'lucide-react';
import { ARENA_SIZE, CHARACTERS, getAvailableEvolutions } from './shared/characters';
import { LANGUAGE_OPTIONS, LanguageCode, t } from './shared/i18n';
import { MAPS } from './shared/maps';
import {
  CharacterId,
  ClientMessage,
  GameMode,
  MapId,
  PlayerSnapshot,
  RoomConfig,
  ServerMessage,
  WorldSnapshot,
} from './shared/types';
import { audioEngine } from './client/audio';
import {
  BurstParticle,
  FloatingText,
  HitMarkerFx,
  drawArenaGrid,
  drawFloatingText,
  drawGuardEntity,
  drawHazard,
  drawHitMarker,
  drawMapObstacles,
  drawMapZones,
  drawPlayerEntity,
  drawPowerOutageFogOfWar,
  drawProjectile,
  drawShape,
} from './client/renderer';
import { EvolutionDrawer } from './client/components/EvolutionDrawer';
import { StatUpgradePanel } from './client/components/StatUpgradePanel';
import { Minimap } from './client/components/Minimap';
import { LobbyOverlay } from './client/components/LobbyOverlay';
import { CharacterCanvasIcon } from './client/components/CharacterCanvasIcon';
import { DevSandboxBox } from './client/components/DevSandboxBox';

type GameState = 'TITLE_MENU' | 'PLAYING' | 'GAME_OVER';

interface KillFeedItem {
  id: number;
  killerName: string;
  victimName: string;
  characterId: CharacterId;
  createdAt: number;
}

interface DeathRecap {
  killerName: string;
  killerCharacter: CharacterId;
  victimCharacter: CharacterId;
  score: number;
  level: number;
  kills: number;
}

function getInitialRoomFromUrl(): string {
  try {
    const param = new URLSearchParams(window.location.search).get('room');
    const trimmed = param?.trim().slice(0, 24);
    return trimmed || 'global';
  } catch {
    return 'global';
  }
}

function getInitialLang(): LanguageCode {
  try {
    const saved = window.localStorage.getItem('brainrot_lang') as LanguageCode | null;
    if (saved && LANGUAGE_OPTIONS.some((o) => o.code === saved)) {
      return saved;
    }
  } catch {
    // ignore storage access issues
  }
  return 'en';
}

export default function App() {
  const [gameState, setGameState] = useState<GameState>('TITLE_MENU');
  const [nickname, setNickname] = useState('Player');
  const [roomId, setRoomId] = useState<string>(getInitialRoomFromUrl);
  const [selectedMapId, setSelectedMapId] = useState<MapId>('classic');
  const [gameMode, setGameMode] = useState<GameMode>('multiplayer');
  const [lang, setLang] = useState<LanguageCode>(getInitialLang);
  const [devOpen, setDevOpen] = useState(false);
  const [leaderboardHidden, setLeaderboardHidden] = useState(false);
  const [muted, setMuted] = useState(false);
  const [autoFire, setAutoFire] = useState(false);
  const [roomCopied, setRoomCopied] = useState(false);
  const [jumpscareActive, setJumpscareActive] = useState(false);
  const [dazzleActive, setDazzleActive] = useState(false);
  const [deathRecap, setDeathRecap] = useState<DeathRecap | null>(null);
  const [killFeed, setKillFeed] = useState<KillFeedItem[]>([]);
  const [hudSnapshot, setHudSnapshot] = useState<WorldSnapshot | null>(null);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const wsRef = useRef<WebSocket | null>(null);
  const latestSnapRef = useRef<WorldSnapshot | null>(null);
  const interpPlayersRef = useRef<Map<string, { x: number; y: number; aimAngle: number }>>(new Map());
  const cameraRef = useRef({ x: ARENA_SIZE / 2, y: ARENA_SIZE / 2, shake: 0 });
  const floatingTextsRef = useRef<FloatingText[]>([]);
  const hitMarkersRef = useRef<HitMarkerFx[]>([]);
  const particlesRef = useRef<BurstParticle[]>([]);
  const fxSeqRef = useRef(1);
  const prevLevelRef = useRef(1);
  const prevRecoilRef = useRef(0);
  const gameStateRef = useRef<GameState>('TITLE_MENU');
  const autoFireRef = useRef(false);
  const nicknameRef = useRef(nickname);
  const roomIdRef = useRef(roomId);
  const selectedMapIdRef = useRef<MapId>(selectedMapId);
  const gameModeRef = useRef<GameMode>(gameMode);
  const pendingJoinRef = useRef<Extract<ClientMessage, { type: 'join' }> | null>(null);
  const jumpscareTimerRef = useRef<number | undefined>(undefined);
  const dazzleTimerRef = useRef<number | undefined>(undefined);
  const lastHudSyncRef = useRef<{
    at: number;
    level: number;
    charId: string;
    statPoints: number;
    mapId: string;
    isSolo: boolean;
    banner: string | null;
    alive: boolean;
  }>({
    at: 0,
    level: 1,
    charId: 'rookie',
    statPoints: 0,
    mapId: 'classic',
    isSolo: false,
    banner: null,
    alive: true,
  });

  const inputRef = useRef({
    up: false,
    down: false,
    left: false,
    right: false,
    firing: false,
    aimAngle: 0,
    abilityQueued: false,
  });

  const handleLanguageChange = useCallback((nextLang: LanguageCode) => {
    setLang(nextLang);
    try {
      window.localStorage.setItem('brainrot_lang', nextLang);
    } catch {
      // ignore storage access issues
    }
  }, []);

  useEffect(() => {
    gameStateRef.current = gameState;
  }, [gameState]);

  useEffect(() => {
    autoFireRef.current = autoFire;
  }, [autoFire]);

  useEffect(() => {
    nicknameRef.current = nickname;
  }, [nickname]);

  useEffect(() => {
    roomIdRef.current = roomId;
  }, [roomId]);

  useEffect(() => {
    selectedMapIdRef.current = selectedMapId;
  }, [selectedMapId]);

  useEffect(() => {
    gameModeRef.current = gameMode;
  }, [gameMode]);

  const sendMsg = useCallback((msg: ClientMessage) => {
    const ws = wsRef.current;
    if (ws && ws.readyState === WebSocket.OPEN) {
      ws.send(JSON.stringify(msg));
      return true;
    }
    return false;
  }, []);

  useEffect(() => {
    let closedByUser = false;
    let reconnectTimer: number | undefined;
    let reconnectAttempt = 0;

    const connect = () => {
      const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      const customWsUrl = (import.meta.env.VITE_WS_URL as string | undefined)?.trim();
      const wsUrl = customWsUrl || `${protocol}//${window.location.host}/ws`;
      const ws = new WebSocket(wsUrl);
      wsRef.current = ws;

      ws.onopen = () => {
        reconnectAttempt = 0;
        const queued = pendingJoinRef.current;
        if (queued) {
          pendingJoinRef.current = null;
          ws.send(JSON.stringify(queued));
          return;
        }
        const spectate = gameStateRef.current === 'TITLE_MENU';
        ws.send(
          JSON.stringify({
            type: 'join',
            roomId: roomIdRef.current || 'global',
            name: nicknameRef.current || 'Player',
            spectate,
            mapId: spectate ? undefined : selectedMapIdRef.current,
            mode: spectate ? 'multiplayer' : gameModeRef.current,
          } satisfies ClientMessage)
        );
      };

      ws.onmessage = (event) => {
        let msg: ServerMessage;
        try {
          msg = JSON.parse(event.data as string) as ServerMessage;
        } catch {
          return;
        }

        if (msg.type === 'joined') {
          setRoomId(msg.roomId);
          roomIdRef.current = msg.roomId;
          setSelectedMapId(msg.mapId);
          selectedMapIdRef.current = msg.mapId;
          if (!msg.isSolo) {
            setDevOpen(false);
          }
          return;
        }

        if (msg.type === 'snapshot') {
          const snap = msg.data;
          latestSnapRef.current = snap;

          const you = snap.youId ? snap.players.find((p) => p.id === snap.youId) : undefined;
          const nowMs = performance.now();
          const prevHud = lastHudSyncRef.current;
          const importantChange =
            nowMs - prevHud.at >= 100 ||
            prevHud.mapId !== snap.mapId ||
            prevHud.isSolo !== snap.isSolo ||
            prevHud.banner !== snap.mapBanner ||
            (you &&
              (prevHud.level !== you.level ||
                prevHud.charId !== you.characterId ||
                prevHud.statPoints !== you.statPoints ||
                prevHud.alive !== you.alive));

          if (importantChange) {
            lastHudSyncRef.current = {
              at: nowMs,
              level: you?.level ?? prevHud.level,
              charId: you?.characterId ?? prevHud.charId,
              statPoints: you?.statPoints ?? prevHud.statPoints,
              mapId: snap.mapId,
              isSolo: snap.isSolo,
              banner: snap.mapBanner,
              alive: you?.alive ?? prevHud.alive,
            };
            setHudSnapshot(snap);
          }

          if (gameStateRef.current === 'PLAYING' && snap.mapId !== selectedMapIdRef.current) {
            setSelectedMapId(snap.mapId);
            selectedMapIdRef.current = snap.mapId;
          }

          if (you) {
            if (you.level > prevLevelRef.current) {
              audioEngine.playLevelUp();
            }
            prevLevelRef.current = you.level;

            if (you.recoil > prevRecoilRef.current + 0.35) {
              audioEngine.playShoot(you.characterId);
            }
            prevRecoilRef.current = you.recoil;
          }

          for (const ev of snap.events) {
            const cam = cameraRef.current;
            const distToCam = Math.hypot(ev.x - cam.x, ev.y - cam.y);
            const isNear = distToCam < 1300;

            if (ev.type === 'hit') {
              const involvesYou =
                snap.youId && (ev.attackerId === snap.youId || ev.targetId === snap.youId);
              if (involvesYou || isNear) {
                fxSeqRef.current += 1;
                if (ev.damage && ev.damage > 0) {
                  floatingTextsRef.current.push({
                    id: fxSeqRef.current,
                    x: ev.x + (Math.random() - 0.5) * 16,
                    y: ev.y,
                    text: `${ev.crit ? '!' : ''}${ev.damage}`,
                    color: ev.crit ? '#EF4444' : '#FACC15',
                    lifeMs: 650,
                    maxLifeMs: 650,
                    scale: ev.crit ? 1.25 : 1,
                  });
                }
                if (ev.attackerId === snap.youId) {
                  hitMarkersRef.current.push({
                    id: fxSeqRef.current,
                    x: ev.x,
                    y: ev.y,
                    lifeMs: 180,
                    maxLifeMs: 180,
                    crit: Boolean(ev.crit),
                  });
                  audioEngine.playHit(Boolean(ev.crit));
                }
              }
            } else if (ev.type === 'jumpscare') {
              if (ev.targetId === snap.youId) {
                audioEngine.playJumpscare();
                cameraRef.current.shake = 18;
                setJumpscareActive(true);
                if (jumpscareTimerRef.current) clearTimeout(jumpscareTimerRef.current);
                jumpscareTimerRef.current = window.setTimeout(() => setJumpscareActive(false), 720);
              }
            } else if (ev.type === 'dazzle') {
              if (ev.targetId === snap.youId) {
                audioEngine.playDazzle();
                setDazzleActive(true);
                if (dazzleTimerRef.current) clearTimeout(dazzleTimerRef.current);
                dazzleTimerRef.current = window.setTimeout(() => setDazzleActive(false), 1500);
              }
            } else if (ev.type === 'call_stun' || ev.type === 'swap' || ev.type === 'outsource') {
              if (isNear || ev.targetId === snap.youId) {
                fxSeqRef.current += 1;
                floatingTextsRef.current.push({
                  id: fxSeqRef.current,
                  x: ev.x,
                  y: ev.y - 20,
                  text:
                    ev.label ??
                    (ev.type === 'outsource'
                      ? 'AI OUTSOURCING!'
                      : ev.type === 'swap'
                      ? 'PLOT TWIST!'
                      : 'INCOMING CALL!'),
                  color:
                    ev.type === 'outsource'
                      ? '#2DD4BF'
                      : ev.label === 'PIPE WARP!'
                      ? '#38BDF8'
                      : ev.type === 'swap'
                      ? '#FDA4AF'
                      : '#22C55E',
                  lifeMs: 1050,
                  maxLifeMs: 1050,
                  scale: ev.type === 'outsource' ? 1.35 : 1.25,
                });
              }
            } else if (ev.type === 'kill' && ev.characterId) {
              if (isNear || ev.attackerId === snap.youId || ev.targetId === snap.youId) {
                audioEngine.playSignatureDeath(ev.characterId);
                if (ev.attackerId === snap.youId) {
                  cameraRef.current.shake = Math.max(cameraRef.current.shake, 10);
                }
                const def = CHARACTERS[ev.characterId];
                for (let k = 0; k < 20; k++) {
                  const a = Math.random() * Math.PI * 2;
                  const spd = 90 + Math.random() * 250;
                  particlesRef.current.push({
                    x: ev.x,
                    y: ev.y,
                    vx: Math.cos(a) * spd,
                    vy: Math.sin(a) * spd,
                    radius: 4 + Math.random() * 5,
                    color: k % 2 === 0 ? def.primaryColor : def.accentColor,
                    lifeMs: 550,
                    maxLifeMs: 550,
                  });
                }
              }
              fxSeqRef.current += 1;
              const killer = ev.killerName ?? 'Arena';
              const victim = ev.victimName ?? 'Fighter';
              const charId = ev.characterId;
              setKillFeed((prev) => [
                {
                  id: fxSeqRef.current,
                  killerName: killer,
                  victimName: victim,
                  characterId: charId,
                  createdAt: Date.now(),
                },
                ...prev.slice(0, 3),
              ]);
            } else if (ev.type === 'ability' && ev.characterId) {
              if (isNear) {
                audioEngine.playAbility(ev.characterId);
                if (ev.targetId === snap.youId) {
                  cameraRef.current.shake = Math.max(cameraRef.current.shake, 7);
                }
              }
            } else if (ev.type === 'evolve') {
              if (ev.targetId === snap.youId) {
                audioEngine.playEvolve();
                cameraRef.current.shake = Math.max(cameraRef.current.shake, 6);
              }
            }
          }
        } else if (msg.type === 'you_died') {
          audioEngine.playSignatureDeath(msg.victimCharacter);
          setJumpscareActive(false);
          setDazzleActive(false);
          setDeathRecap({
            killerName: msg.killerName,
            killerCharacter: msg.killerCharacter,
            victimCharacter: msg.victimCharacter,
            score: msg.score,
            level: msg.level,
            kills: msg.kills,
          });
          setGameState('GAME_OVER');
        }
      };

      ws.onclose = () => {
        if (!closedByUser) {
          const delayMs = Math.min(30000, 1000 * 2 ** reconnectAttempt);
          reconnectAttempt = Math.min(reconnectAttempt + 1, 5);
          reconnectTimer = window.setTimeout(connect, delayMs);
        }
      };
    };

    connect();
    return () => {
      closedByUser = true;
      if (reconnectTimer) clearTimeout(reconnectTimer);
      if (jumpscareTimerRef.current) clearTimeout(jumpscareTimerRef.current);
      if (dazzleTimerRef.current) clearTimeout(dazzleTimerRef.current);
      wsRef.current?.close();
    };
  }, []);

  useEffect(() => {
    const timer = setInterval(() => {
      const now = Date.now();
      setKillFeed((prev) => prev.filter((item) => now - item.createdAt < 4500));
    }, 800);
    return () => clearInterval(timer);
  }, []);

  const handleJoinArena = (
    chosenName: string,
    chosenRoom: string,
    chosenMap: MapId,
    chosenMode: GameMode
  ) => {
    audioEngine.unlock();
    setNickname(chosenName);
    nicknameRef.current = chosenName;
    setRoomId(chosenRoom);
    roomIdRef.current = chosenRoom;
    setSelectedMapId(chosenMap);
    selectedMapIdRef.current = chosenMap;
    setGameMode(chosenMode);
    gameModeRef.current = chosenMode;
    setDevOpen(false);
    setDeathRecap(null);
    prevLevelRef.current = 1;
    setGameState('PLAYING');
    gameStateRef.current = 'PLAYING';

    if (chosenMode === 'multiplayer') {
      try {
        const url = new URL(window.location.href);
        if (chosenRoom && chosenRoom !== 'global') {
          url.searchParams.set('room', chosenRoom);
        } else {
          url.searchParams.delete('room');
        }
        window.history.replaceState(null, '', url.toString());
      } catch {
        // ignore URL history error inside sandboxed frames
      }
    }

    const joinPayload: Extract<ClientMessage, { type: 'join' }> = {
      type: 'join',
      roomId: chosenRoom,
      name: chosenName,
      spectate: false,
      mapId: chosenMap,
      mode: chosenMode,
    };
    if (!sendMsg(joinPayload)) {
      pendingJoinRef.current = joinPayload;
    } else {
      pendingJoinRef.current = null;
    }
  };

  const handleRespawn = () => {
    audioEngine.unlock();
    setDeathRecap(null);
    setGameState('PLAYING');
    gameStateRef.current = 'PLAYING';
    if (!sendMsg({ type: 'respawn', name: nicknameRef.current })) {
      pendingJoinRef.current = {
        type: 'join',
        roomId: roomIdRef.current,
        name: nicknameRef.current,
        spectate: false,
        mapId: selectedMapIdRef.current,
        mode: gameModeRef.current,
      };
    }
  };

  const handleChangeRoom = () => {
    setDeathRecap(null);
    setDevOpen(false);
    setGameState('TITLE_MENU');
    gameStateRef.current = 'TITLE_MENU';
    sendMsg({
      type: 'join',
      roomId: roomIdRef.current,
      name: nicknameRef.current,
      spectate: true,
      mode: 'multiplayer',
    });
  };

  const handleCopyRoomLink = () => {
    const activeRoom = hudSnapshot?.roomId ?? roomId;
    const shareUrl = `${window.location.origin}${window.location.pathname}?room=${encodeURIComponent(activeRoom)}`;
    if (navigator.clipboard?.writeText) {
      navigator.clipboard.writeText(shareUrl).catch(() => {});
    }
    setRoomCopied(true);
    window.setTimeout(() => setRoomCopied(false), 1800);
  };

  const toggleMute = () => {
    const next = !muted;
    setMuted(next);
    audioEngine.setMuted(next);
  };

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;

      audioEngine.unlock();
      const key = e.key.toLowerCase();

      if ((key === '`' || key === '~' || e.key === 'F9') && gameStateRef.current === 'PLAYING') {
        if (latestSnapRef.current?.isSolo) {
          e.preventDefault();
          setDevOpen((v) => !v);
        }
        return;
      }

      if (key === 'c' && gameStateRef.current === 'PLAYING') {
        setAutoFire((v) => !v);
        return;
      }

      if (key === 'w' || e.key === 'ArrowUp') inputRef.current.up = true;
      if (key === 's' || e.key === 'ArrowDown') inputRef.current.down = true;
      if (key === 'a' || e.key === 'ArrowLeft') inputRef.current.left = true;
      if (key === 'd' || e.key === 'ArrowRight') inputRef.current.right = true;

      if ((key === ' ' || key === 'e') && gameStateRef.current === 'PLAYING') {
        e.preventDefault();
        inputRef.current.abilityQueued = true;
      }

      if (e.key >= '1' && e.key <= '8' && gameStateRef.current === 'PLAYING') {
        sendMsg({ type: 'upgrade_stat', statIndex: Number(e.key) - 1 });
      }
    };

    const onKeyUp = (e: KeyboardEvent) => {
      const key = e.key.toLowerCase();
      if (key === 'w' || e.key === 'ArrowUp') inputRef.current.up = false;
      if (key === 's' || e.key === 'ArrowDown') inputRef.current.down = false;
      if (key === 'a' || e.key === 'ArrowLeft') inputRef.current.left = false;
      if (key === 'd' || e.key === 'ArrowRight') inputRef.current.right = false;
    };

    const onMouseMove = (e: MouseEvent) => {
      const cx = window.innerWidth / 2;
      const cy = window.innerHeight / 2;
      inputRef.current.aimAngle = Math.atan2(e.clientY - cy, e.clientX - cx);
    };

    const onMouseDown = (e: MouseEvent) => {
      if ((e.target as HTMLElement)?.closest('button, input, label, select')) return;
      audioEngine.unlock();
      if (e.button === 0) {
        inputRef.current.firing = true;
      } else if (e.button === 2 && gameStateRef.current === 'PLAYING') {
        inputRef.current.abilityQueued = true;
      }
    };

    const onMouseUp = (e: MouseEvent) => {
      if (e.button === 0) inputRef.current.firing = false;
    };

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('mousemove', onMouseMove);
    window.addEventListener('mousedown', onMouseDown);
    window.addEventListener('mouseup', onMouseUp);

    const inputTicker = setInterval(() => {
      if (gameStateRef.current !== 'PLAYING') return;
      const inp = inputRef.current;
      sendMsg({
        type: 'input',
        up: inp.up,
        down: inp.down,
        left: inp.left,
        right: inp.right,
        aimAngle: inp.aimAngle,
        firing: inp.firing || autoFireRef.current,
        ability: inp.abilityQueued,
      });
      inp.abilityQueued = false;
    }, 35);

    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('mousemove', onMouseMove);
      window.removeEventListener('mousedown', onMouseDown);
      window.removeEventListener('mouseup', onMouseUp);
      clearInterval(inputTicker);
    };
  }, [sendMsg]);

  useEffect(() => {
    let raf = 0;
    let lastTime = performance.now();

    const renderFrame = (now: number) => {
      const dtMs = Math.min(50, now - lastTime);
      const dtSec = dtMs / 1000;
      lastTime = now;

      const canvas = canvasRef.current;
      if (canvas) {
        const dpr = Math.min(2, window.devicePixelRatio || 1);
        const viewW = window.innerWidth;
        const viewH = window.innerHeight;
        if (canvas.width !== Math.floor(viewW * dpr) || canvas.height !== Math.floor(viewH * dpr)) {
          canvas.width = Math.floor(viewW * dpr);
          canvas.height = Math.floor(viewH * dpr);
        }

        const ctx = canvas.getContext('2d');
        if (ctx) {
          ctx.save();
          ctx.scale(dpr, dpr);

          const snap = latestSnapRef.current;
          const arenaSize = snap?.arenaSize ?? ARENA_SIZE;

          const interpMap = interpPlayersRef.current;
          const activeIds = new Set<string>();
          const smoothedPlayers: PlayerSnapshot[] = [];

          if (snap) {
            for (const p of snap.players) {
              activeIds.add(p.id);
              let entry = interpMap.get(p.id);
              if (!entry) {
                entry = { x: p.x, y: p.y, aimAngle: p.aimAngle };
                interpMap.set(p.id, entry);
              } else {
                const factor = Math.min(1, dtSec * 15);
                entry.x += (p.x - entry.x) * factor;
                entry.y += (p.y - entry.y) * factor;
                entry.aimAngle = p.id === snap.youId ? inputRef.current.aimAngle : p.aimAngle;
              }
              smoothedPlayers.push({
                ...p,
                x: entry.x,
                y: entry.y,
                aimAngle: entry.aimAngle,
              });
            }
          }

          for (const key of interpMap.keys()) {
            if (!activeIds.has(key)) interpMap.delete(key);
          }

          const you = snap?.youId ? smoothedPlayers.find((p) => p.id === snap.youId) : undefined;
          const targetCamX = you ? you.x : smoothedPlayers[0]?.x ?? arenaSize / 2;
          const targetCamY = you ? you.y : smoothedPlayers[0]?.y ?? arenaSize / 2;

          const cam = cameraRef.current;
          cam.x += (targetCamX - cam.x) * Math.min(1, dtSec * 12);
          cam.y += (targetCamY - cam.y) * Math.min(1, dtSec * 12);
          cam.shake = Math.max(0, cam.shake - dtSec * 28);

          const shakeX = cam.shake > 0 ? (Math.random() - 0.5) * cam.shake : 0;
          const shakeY = cam.shake > 0 ? (Math.random() - 0.5) * cam.shake : 0;
          const camX = cam.x + shakeX;
          const camY = cam.y + shakeY;

          drawArenaGrid(
            ctx,
            camX,
            camY,
            viewW,
            viewH,
            arenaSize,
            snap?.mapId ?? selectedMapIdRef.current,
            now
          );

          ctx.save();
          ctx.translate(viewW / 2 - camX, viewH / 2 - camY);

          const halfW = viewW * 0.55 + 240;
          const halfH = viewH * 0.55 + 240;
          const inView = (x: number, y: number, pad = 0) =>
            Math.abs(x - camX) <= halfW + pad && Math.abs(y - camY) <= halfH + pad;

          if (snap) {
            const visibleZones = (snap.zones ?? []).filter((z) => inView(z.x, z.y, z.radius));
            drawMapZones(ctx, visibleZones, now);

            for (const h of snap.hazards) {
              if (inView(h.x, h.y, h.radius)) {
                drawHazard(ctx, h);
              }
            }
            for (const s of snap.shapes) {
              if (inView(s.x, s.y, s.radius)) {
                drawShape(ctx, s);
              }
            }

            const visibleObstacles = (snap.obstacles ?? []).filter((o) =>
              inView(o.x, o.y, Math.max(o.radius, o.halfW ?? 0, o.halfH ?? 0))
            );
            drawMapObstacles(ctx, visibleObstacles, now);

            for (const g of snap.guards ?? []) {
              if (inView(g.x, g.y, g.radius + 40)) {
                drawGuardEntity(ctx, g, now);
              }
            }
            for (const b of snap.projectiles) {
              if (inView(b.x, b.y, b.radius + 20)) {
                drawProjectile(ctx, b);
              }
            }
            for (const p of smoothedPlayers) {
              if (inView(p.x, p.y, p.radius + 80)) {
                drawPlayerEntity(ctx, p, p.id === snap.youId, now);
              }
            }
          }

          const parts = particlesRef.current;
          for (let i = parts.length - 1; i >= 0; i--) {
            const pt = parts[i];
            pt.lifeMs -= dtMs;
            if (pt.lifeMs <= 0) {
              parts.splice(i, 1);
              continue;
            }
            pt.x += pt.vx * dtSec;
            pt.y += pt.vy * dtSec;
            pt.vx *= 0.94;
            pt.vy *= 0.94;
            if (inView(pt.x, pt.y, pt.radius)) {
              ctx.globalAlpha = pt.lifeMs / pt.maxLifeMs;
              ctx.beginPath();
              ctx.arc(pt.x, pt.y, pt.radius, 0, Math.PI * 2);
              ctx.fillStyle = pt.color;
              ctx.fill();
              ctx.globalAlpha = 1;
            }
          }

          const hms = hitMarkersRef.current;
          for (let i = hms.length - 1; i >= 0; i--) {
            const hm = hms[i];
            hm.lifeMs -= dtMs;
            if (hm.lifeMs <= 0) {
              hms.splice(i, 1);
              continue;
            }
            if (inView(hm.x, hm.y, 40)) {
              drawHitMarker(ctx, hm);
            }
          }

          const fts = floatingTextsRef.current;
          for (let i = fts.length - 1; i >= 0; i--) {
            const ft = fts[i];
            ft.lifeMs -= dtMs;
            if (ft.lifeMs <= 0) {
              fts.splice(i, 1);
              continue;
            }
            ft.y -= dtSec * 36;
            if (inView(ft.x, ft.y, 60)) {
              drawFloatingText(ctx, ft);
            }
          }

          ctx.restore();

          // Twilight Vampire Woods dark-green foggy atmosphere
          const activeMapDef = MAPS[snap?.mapId ?? selectedMapIdRef.current];
          if (activeMapDef?.ambientFogColor) {
            const fogGrad = ctx.createRadialGradient(
              viewW / 2,
              viewH / 2,
              Math.min(viewW, viewH) * 0.18,
              viewW / 2,
              viewH / 2,
              Math.max(viewW, viewH) * 0.72
            );
            fogGrad.addColorStop(0, 'rgba(13, 46, 28, 0.14)');
            fogGrad.addColorStop(0.65, activeMapDef.ambientFogColor);
            fogGrad.addColorStop(1, 'rgba(4, 24, 14, 0.62)');
            ctx.fillStyle = fogGrad;
            ctx.fillRect(0, 0, viewW, viewH);
          }

          // Freddy Fazbear's Pizza genuine Fog of War during Power Outage
          if (snap?.powerOutage) {
            const screenX = you ? you.x - camX + viewW / 2 : viewW / 2;
            const screenY = you ? you.y - camY + viewH / 2 : viewH / 2;
            const aim = you ? you.aimAngle : inputRef.current.aimAngle;
            drawPowerOutageFogOfWar(ctx, screenX, screenY, aim, viewW, viewH);
          }

          ctx.restore();
        }
      }

      raf = requestAnimationFrame(renderFrame);
    };

    raf = requestAnimationFrame(renderFrame);
    return () => cancelAnimationFrame(raf);
  }, []);

  const you = useMemo(() => {
    if (!hudSnapshot?.youId) return null;
    return hudSnapshot.players.find((p) => p.id === hudSnapshot.youId) ?? null;
  }, [hudSnapshot]);

  const availableEvolutions = useMemo(() => {
    if (!you) return [];
    return getAvailableEvolutions(you.characterId, you.level);
  }, [you]);

  const activeMapId: MapId = hudSnapshot?.mapId ?? selectedMapId;
  const activeMapDef = MAPS[activeMapId] ?? MAPS.classic;
  const theme = activeMapDef.uiTheme;
  const activeDef = you ? CHARACTERS[you.characterId] : CHARACTERS.rookie;
  const xpPct = you ? Math.min(100, Math.round((you.xp / Math.max(1, you.xpNext)) * 100)) : 0;
  const cdPct = you
    ? Math.max(0, Math.min(100, (1 - you.abilityCdMs / Math.max(1, you.abilityMaxCdMs)) * 100))
    : 100;

  const isSoloRoom = hudSnapshot?.isSolo === true;

  const handleUpdateConfig = useCallback(
    (patch: Partial<RoomConfig>) => {
      sendMsg({ type: 'dev_config', patch });
    },
    [sendMsg]
  );

  const handleDevAction = useCallback(
    (
      action:
        | 'level_up'
        | 'level_plus_5'
        | 'reset_char'
        | 'heal_full'
        | 'spawn_shapes'
        | 'kill_player'
    ) => {
      sendMsg({ type: 'dev_action', action });
    },
    [sendMsg]
  );

  return (
    <div
      className="relative h-screen w-screen overflow-hidden"
      style={{ backgroundColor: activeMapDef.floorBg }}
    >
      <canvas
        ref={canvasRef}
        onContextMenu={(e) => e.preventDefault()}
        className="block h-full w-full cursor-crosshair"
      />

      {/* Robert Pattinson Twilight Solar Dazzle Screen Overlay */}
      {dazzleActive && (
        <div className="pointer-events-none fixed inset-0 z-40 bg-gradient-to-br from-white/75 via-sky-100/65 to-white/75 backdrop-blur-[2px] transition-opacity" />
      )}

      {/* Freddy Fazbear 1987 Jumpscare Overlay */}
      {jumpscareActive && (
        <div className="pointer-events-none fixed inset-0 z-50 flex items-center justify-center bg-red-950/55 animate-pulse">
          <div className="flex flex-col items-center">
            <CharacterCanvasIcon characterId="freddy" size={260} animate />
            <div className="mt-2 font-display text-4xl font-bold tracking-wider text-red-400 drop-shadow-lg">
              1987 JUMPSCARE!
            </div>
          </div>
        </div>
      )}

      {/* Map Event Banner */}
      {gameState === 'PLAYING' && hudSnapshot?.mapBanner && (
        <div
          className={`pointer-events-none fixed left-1/2 top-4 z-30 -translate-x-1/2 rounded-xl border px-4 py-1.5 text-xs font-bold tracking-wide shadow-xl backdrop-blur-md ${theme.panelClass} ${theme.accentTextClass}`}
        >
          {hudSnapshot.mapBanner}
        </div>
      )}

      {/* Tall Grass Stealth Status */}
      {gameState === 'PLAYING' && you?.invisible && (
        <div
          className={`pointer-events-none fixed left-1/2 top-14 z-30 -translate-x-1/2 rounded-xl border px-4 py-1.5 text-xs font-bold tracking-wide shadow-xl backdrop-blur-md ${theme.panelClass} text-emerald-300`}
        >
          {t(lang, 'stealthMsg')}
        </div>
      )}

      {/* John Pork Incoming Call Silence Alert */}
      {gameState === 'PLAYING' && you?.silenced && (
        <div
          className={`pointer-events-none fixed left-1/2 top-24 z-40 flex -translate-x-1/2 items-center gap-2 rounded-xl border px-4 py-2 text-sm font-bold text-emerald-400 shadow-xl backdrop-blur-md ${theme.panelClass}`}
        >
          <PhoneIncoming className="h-4 w-4 animate-bounce" />
          <span>{t(lang, 'callMsg')}</span>
        </div>
      )}

      {/* Top-Right Room Controls, Leaderboard & Kill Feed */}
      <div className="pointer-events-none fixed right-4 top-4 z-20 flex flex-col items-end gap-2.5">
        <div className="pointer-events-auto flex items-center gap-2">
          {gameState === 'PLAYING' && (
            <>
              <button
                type="button"
                onClick={() => setAutoFire((v) => !v)}
                className={`rounded-xl border px-3 py-1.5 text-xs font-semibold shadow-lg backdrop-blur-md transition-colors whitespace-nowrap cursor-pointer ${
                  autoFire
                    ? `${theme.ctaClass} border-transparent`
                    : `${theme.panelClass} text-slate-200 hover:brightness-125`
                }`}
              >
                {t(lang, 'autoFire')}: {autoFire ? t(lang, 'on') : t(lang, 'off')}
              </button>
              {!isSoloRoom && (
                <button
                  type="button"
                  onClick={handleCopyRoomLink}
                  className={`flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-medium text-slate-200 shadow-lg backdrop-blur-md transition-colors hover:brightness-125 whitespace-nowrap cursor-pointer ${theme.panelClass}`}
                >
                  {roomCopied ? (
                    <Check className={`h-3.5 w-3.5 ${theme.accentTextClass}`} />
                  ) : (
                    <Share2 className={`h-3.5 w-3.5 ${theme.accentTextClass}`} />
                  )}
                  <span>{roomCopied ? t(lang, 'copied') : t(lang, 'invite')}</span>
                </button>
              )}
              <button
                type="button"
                onClick={handleChangeRoom}
                className={`flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-medium text-slate-200 shadow-lg backdrop-blur-md transition-colors hover:brightness-125 whitespace-nowrap cursor-pointer ${theme.panelClass}`}
              >
                <DoorOpen className="h-3.5 w-3.5" />
                <span>
                  {isSoloRoom ? t(lang, 'modeSolo') : hudSnapshot?.roomId ?? roomId} · {activeMapDef.name}
                </span>
              </button>
            </>
          )}

          <label
            className={`flex items-center gap-1 rounded-xl border px-2 py-1.5 text-xs text-slate-200 shadow-lg backdrop-blur-md ${theme.panelClass}`}
          >
            <Globe className={`h-3.5 w-3.5 ${theme.accentTextClass}`} />
            <select
              value={lang}
              onChange={(e) => handleLanguageChange(e.target.value as LanguageCode)}
              className="bg-transparent text-xs font-medium text-slate-100 focus:outline-none cursor-pointer"
              aria-label="Language"
            >
              {LANGUAGE_OPTIONS.map((opt) => (
                <option key={opt.code} value={opt.code} className="bg-slate-900 text-white">
                  {opt.label}
                </option>
              ))}
            </select>
          </label>

          <button
            type="button"
            onClick={toggleMute}
            className={`rounded-xl border p-2 text-slate-200 shadow-lg backdrop-blur-md transition-colors hover:brightness-125 cursor-pointer ${theme.panelClass}`}
            aria-label={muted ? 'Unmute Sound' : 'Mute Sound'}
          >
            {muted ? <VolumeX className="h-4 w-4 text-rose-400" /> : <Volume2 className="h-4 w-4" />}
          </button>
        </div>

        {/* Live Leaderboard */}
        {hudSnapshot && hudSnapshot.leaderboard.length > 0 && (
          leaderboardHidden ? (
            <button
              type="button"
              onClick={() => setLeaderboardHidden(false)}
              className={`pointer-events-auto flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-bold text-white shadow-xl backdrop-blur-md transition-all hover:brightness-125 cursor-pointer ${theme.panelClass}`}
            >
              <Eye className={`h-3.5 w-3.5 ${theme.accentTextClass}`} />
              <span>
                {t(lang, 'leaderboard')} ({hudSnapshot.players.length})
              </span>
            </button>
          ) : (
            <div
              className={`pointer-events-none w-[238px] rounded-2xl border p-3 text-white shadow-xl backdrop-blur-md ${theme.panelClass}`}
            >
              <div className="pointer-events-auto mb-2 flex items-center justify-between text-xs font-semibold text-slate-300">
                <span className="font-display text-sm text-white">{t(lang, 'leaderboard')}</span>
                <div className="flex items-center gap-1.5">
                  <span className="font-mono-num text-[11px] text-slate-400">
                    {hudSnapshot.players.length} {t(lang, 'alive')}
                  </span>
                  <button
                    type="button"
                    onClick={() => setLeaderboardHidden(true)}
                    className="rounded-md p-1 text-slate-400 transition-colors hover:bg-white/10 hover:text-white cursor-pointer"
                    title={t(lang, 'hide')}
                    aria-label={t(lang, 'hide')}
                  >
                    <EyeOff className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
              <div className="space-y-1">
                {hudSnapshot.leaderboard.map((entry, idx) => {
                  const isMe = entry.id === hudSnapshot.youId;
                  return (
                    <div
                      key={entry.id}
                      className={`flex items-center justify-between gap-2 rounded-lg px-2 py-0.5 text-xs ${
                        isMe ? `${theme.subPanelClass} ${theme.accentTextClass} font-semibold` : 'text-slate-200'
                      }`}
                    >
                      <span className="truncate">
                        <span className="font-mono-num mr-1.5 text-slate-400">{idx + 1}.</span>
                        {entry.name}
                      </span>
                      <span className={`font-mono-num shrink-0 text-[11px] ${theme.accentTextClass}`}>
                        {entry.score.toLocaleString()}
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>
          )
        )}

        {/* Kill Feed */}
        {killFeed.length > 0 && (
          <div className="pointer-events-none flex flex-col items-end gap-1">
            {killFeed.map((item) => (
              <div
                key={item.id}
                className={`rounded-xl border px-3 py-1 text-[11px] text-slate-200 shadow-md backdrop-blur-md ${theme.panelClass}`}
              >
                <span className="font-semibold text-white">{item.killerName}</span>
                <span className="mx-1.5 text-rose-400">{t(lang, 'kod')}</span>
                <span className={`font-semibold ${theme.accentTextClass}`}>{item.victimName}</span>
                <span className="ml-1.5 text-slate-400">({CHARACTERS[item.characterId].name})</span>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Active Player HUD */}
      {gameState === 'PLAYING' && you && (
        <>
          <EvolutionDrawer
            mapId={activeMapId}
            lang={lang}
            currentCharacter={you.characterId}
            level={you.level}
            options={availableEvolutions}
            onEvolve={(characterId) => sendMsg({ type: 'evolve', characterId })}
          />

          <StatUpgradePanel
            mapId={activeMapId}
            lang={lang}
            stats={you.stats}
            statPoints={you.statPoints}
            onUpgradeStat={(statIndex) => sendMsg({ type: 'upgrade_stat', statIndex })}
          />

          {/* Bottom-Center XP & Ability Bar */}
          <div className="pointer-events-none fixed bottom-4 left-1/2 z-30 flex w-[380px] max-w-[92vw] -translate-x-1/2 flex-col items-center gap-2">
            {(you.characterId === 'dr_kanady' || you.characterId === 'dr_weinstein') && (
              <div
                className={`rounded-lg border px-3 py-1 text-[11px] font-bold tracking-wide text-teal-300 shadow-lg backdrop-blur-md ${theme.panelClass}`}
              >
                {t(lang, 'outsourceMsg')}: {you.ownedBotCount ?? 0} / 3 ({t(lang, 'noPrimaryBullets')})
              </div>
            )}

            <button
              type="button"
              onClick={() => {
                inputRef.current.abilityQueued = true;
              }}
              className={`pointer-events-auto relative flex w-full items-center justify-between overflow-hidden rounded-xl border px-4 py-2 text-xs text-white shadow-xl backdrop-blur-md cursor-pointer ${theme.panelClass}`}
            >
              <div
                className={`absolute inset-y-0 left-0 transition-all duration-100 ${theme.abilityBarClass}`}
                style={{ width: `${cdPct}%` }}
              />
              <span className="relative z-10 flex items-center gap-1.5 font-semibold">
                <Zap className={`h-3.5 w-3.5 ${you.abilityCdMs <= 0 ? theme.accentTextClass : 'text-slate-400'}`} />
                <span>[Space / E] {activeDef.abilityName}</span>
              </span>
              <span
                className={`font-mono-num relative z-10 font-bold ${
                  you.abilityCdMs <= 0 ? theme.accentTextClass : 'text-slate-300'
                }`}
              >
                {you.abilityCdMs <= 0 ? t(lang, 'ready') : `${(you.abilityCdMs / 1000).toFixed(1)}s`}
              </span>
            </button>

            <div
              className={`w-full rounded-2xl border px-4 py-2.5 text-white shadow-xl backdrop-blur-md ${theme.panelClass}`}
            >
              <div className="mb-1.5 flex items-center justify-between text-xs">
                <span className="font-display font-bold text-white">
                  {activeDef.name} · Lv. {you.level}
                </span>
                <span className="font-mono-num text-slate-300">
                  {t(lang, 'score')} {you.score.toLocaleString()} · {t(lang, 'kos')} {you.kills}
                </span>
              </div>
              <div className="h-2.5 w-full overflow-hidden rounded-full bg-black/40">
                <div
                  className="h-full rounded-full transition-all duration-150"
                  style={{ width: `${xpPct}%`, backgroundColor: theme.xpBarColor }}
                />
              </div>
            </div>
          </div>

          {isSoloRoom && hudSnapshot && (
            <DevSandboxBox
              open={devOpen}
              onToggle={() => setDevOpen((v) => !v)}
              config={hudSnapshot.config}
              mapId={activeMapId}
              lang={lang}
              onUpdateConfig={handleUpdateConfig}
              onAction={handleDevAction}
            />
          )}

          <Minimap
            arenaSize={hudSnapshot?.arenaSize ?? ARENA_SIZE}
            mapId={activeMapId}
            lang={lang}
            players={hudSnapshot?.players ?? []}
            guards={hudSnapshot?.guards ?? []}
            youId={hudSnapshot?.youId ?? null}
            obstacles={hudSnapshot?.obstacles ?? []}
            zones={hudSnapshot?.zones ?? []}
          />
        </>
      )}

      {gameState === 'TITLE_MENU' && (
        <LobbyOverlay
          initialName={nickname}
          initialRoom={roomId}
          initialMap={selectedMapId}
          initialMode={gameMode}
          lang={lang}
          onChangeLang={handleLanguageChange}
          onJoin={handleJoinArena}
        />
      )}

      {gameState === 'GAME_OVER' && deathRecap && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-[4px]">
          <div
            className={`w-full max-w-md rounded-3xl border p-6 text-center text-white shadow-2xl backdrop-blur-md ${theme.panelClass}`}
          >
            <div
              className={`mx-auto mb-3 flex w-fit items-center justify-center rounded-2xl border p-3 ${theme.subPanelClass}`}
            >
              <CharacterCanvasIcon characterId={deathRecap.victimCharacter} size={82} />
            </div>
            <h2 className="font-display text-2xl font-bold text-rose-400">
              {t(lang, 'eliminatedBy')} {deathRecap.killerName}
            </h2>
            <p className="mt-1 text-xs text-slate-400">
              {t(lang, 'signatureDeath')}: {CHARACTERS[deathRecap.victimCharacter].deathSoundLabel}
            </p>

            <div className={`mt-5 grid grid-cols-3 gap-2 rounded-2xl border p-3.5 ${theme.subPanelClass}`}>
              <div>
                <div className="text-[11px] text-slate-400">{t(lang, 'finalScore')}</div>
                <div className={`font-mono-num text-lg font-bold ${theme.accentTextClass}`}>
                  {deathRecap.score.toLocaleString()}
                </div>
              </div>
              <div>
                <div className="text-[11px] text-slate-400">{t(lang, 'level')}</div>
                <div className="font-mono-num text-lg font-bold text-white">{deathRecap.level}</div>
              </div>
              <div>
                <div className="text-[11px] text-slate-400">{t(lang, 'kos')}</div>
                <div className="font-mono-num text-lg font-bold text-emerald-400">
                  {deathRecap.kills}
                </div>
              </div>
            </div>

            <div className="mt-5 flex gap-2.5">
              <button
                type="button"
                onClick={handleRespawn}
                className={`flex-1 rounded-xl px-4 py-3 font-display text-sm font-bold transition-colors cursor-pointer ${theme.ctaClass}`}
              >
                {t(lang, 'playAgain')}
              </button>
              <button
                type="button"
                onClick={handleChangeRoom}
                className={`rounded-xl border px-4 py-3 text-sm font-medium text-slate-200 transition-colors hover:brightness-125 cursor-pointer ${theme.subPanelClass}`}
              >
                {t(lang, 'lobby')}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
