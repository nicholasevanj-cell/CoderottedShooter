import { useEffect, useState } from 'react';
import { Check, Copy, Globe, MapPin, Play, Shuffle, Sliders, Users } from 'lucide-react';
import { LANGUAGE_OPTIONS, LanguageCode, t } from '../../shared/i18n';
import { MAPS, MAP_LIST } from '../../shared/maps';
import { CharacterId, GameMode, MapId, RoomSummary } from '../../shared/types';
import { CharacterCanvasIcon } from './CharacterCanvasIcon';

interface Props {
  initialName: string;
  initialRoom: string;
  initialMap: MapId;
  initialMode: GameMode;
  lang: LanguageCode;
  onChangeLang: (lang: LanguageCode) => void;
  onJoin: (name: string, roomId: string, mapId: MapId, mode: GameMode) => void;
}

const SPOTLIGHT_STICKERS: CharacterId[] = [
  'skibidi',
  'john_pork',
  'freddy',
  'tralalelo',
  'thatcher',
  'carti',
  'pattinson',
  'flat_stanley',
];

export function LobbyOverlay({
  initialName,
  initialRoom,
  initialMap,
  initialMode,
  lang,
  onChangeLang,
  onJoin,
}: Props) {
  const [name, setName] = useState(initialName);
  const [roomId, setRoomId] = useState(initialRoom);
  const [mapId, setMapId] = useState<MapId>(initialMap);
  const [mode, setMode] = useState<GameMode>(initialMode);
  const [rooms, setRooms] = useState<RoomSummary[]>([]);
  const [spotlightIdx, setSpotlightIdx] = useState(0);
  const [copied, setCopied] = useState(false);

  const activeMap = MAPS[mapId] ?? MAPS.classic;
  const theme = activeMap.uiTheme;

  useEffect(() => {
    setRoomId(initialRoom);
  }, [initialRoom]);

  useEffect(() => {
    setMapId(initialMap);
  }, [initialMap]);

  useEffect(() => {
    setMode(initialMode);
  }, [initialMode]);

  useEffect(() => {
    const rot = setInterval(() => {
      setSpotlightIdx((i) => (i + 1) % SPOTLIGHT_STICKERS.length);
    }, 2400);
    return () => clearInterval(rot);
  }, []);

  useEffect(() => {
    if (mode !== 'multiplayer') return;
    let active = true;
    const apiBase = (import.meta.env.VITE_API_URL as string | undefined)?.replace(/\/$/, '') || '';
    const loadRooms = () => {
      fetch(`${apiBase}/api/rooms`)
        .then((r) => {
          const ct = r.headers.get('content-type') || '';
          if (!r.ok || !ct.includes('application/json')) return null;
          return r.json();
        })
        .then((data: { rooms?: RoomSummary[] } | null) => {
          if (active && data && Array.isArray(data.rooms)) {
            setRooms(data.rooms);
          }
        })
        .catch(() => {});
    };
    loadRooms();
    const timer = setInterval(loadRooms, 3000);
    return () => {
      active = false;
      clearInterval(timer);
    };
  }, [mode]);

  const handleCopyInvite = () => {
    const cleanRoom = roomId.trim() || 'global';
    const inviteUrl = `${window.location.origin}${window.location.pathname}?room=${encodeURIComponent(cleanRoom)}`;
    if (navigator.clipboard?.writeText) {
      navigator.clipboard.writeText(inviteUrl).catch(() => {});
    }
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1800);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onJoin(name.trim() || 'Player', roomId.trim() || 'global', mapId, mode);
  };

  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-slate-950/50 p-4 backdrop-blur-[4px]">
      <div
        className={`max-h-[92vh] w-full max-w-2xl overflow-y-auto rounded-3xl border p-6 text-white shadow-2xl backdrop-blur-md transition-colors duration-200 ${theme.panelClass}`}
      >
        <div className="flex items-start justify-between gap-4">
          <div className="flex items-center gap-4">
            <div className={`flex h-20 w-20 shrink-0 items-center justify-center rounded-2xl border ${theme.subPanelClass}`}>
              <CharacterCanvasIcon
                characterId={SPOTLIGHT_STICKERS[spotlightIdx]}
                size={68}
                animate
              />
            </div>
            <div>
              <h1 className="font-display text-4xl font-bold tracking-tight text-white">
                Brainrot.io
              </h1>
              <p className="mt-1 text-sm text-slate-300">
                {t(lang, 'tagline')}
              </p>
            </div>
          </div>

          <label className={`flex shrink-0 items-center gap-1.5 rounded-xl border px-2.5 py-1.5 text-xs ${theme.subPanelClass}`}>
            <Globe className={`h-3.5 w-3.5 ${theme.accentTextClass}`} />
            <select
              value={lang}
              onChange={(e) => onChangeLang(e.target.value as LanguageCode)}
              className="bg-transparent text-xs font-medium text-white focus:outline-none cursor-pointer"
              aria-label="Language"
            >
              {LANGUAGE_OPTIONS.map((opt) => (
                <option key={opt.code} value={opt.code} className="bg-slate-900 text-white">
                  {opt.label}
                </option>
              ))}
            </select>
          </label>
        </div>

        <form onSubmit={handleSubmit} className="mt-5 space-y-4">
          {/* Game Mode Switcher: Multiplayer (no devkit) vs Solo Freeroam (with devkit) */}
          <div className="grid grid-cols-2 gap-2.5">
            <button
              type="button"
              onClick={() => setMode('multiplayer')}
              className={`flex items-center justify-center gap-2 rounded-xl border px-4 py-2.5 text-sm font-bold transition-all cursor-pointer ${
                mode === 'multiplayer'
                  ? `${theme.ctaClass} border-transparent shadow-md`
                  : `${theme.subPanelClass} text-slate-300 opacity-80 hover:opacity-100`
              }`}
            >
              <Users className="h-4 w-4" />
              <span>{t(lang, 'modeMultiplayer')}</span>
            </button>
            <button
              type="button"
              onClick={() => setMode('solo')}
              className={`flex items-center justify-center gap-2 rounded-xl border px-4 py-2.5 text-sm font-bold transition-all cursor-pointer ${
                mode === 'solo'
                  ? `${theme.ctaClass} border-transparent shadow-md`
                  : `${theme.subPanelClass} text-slate-300 opacity-80 hover:opacity-100`
              }`}
            >
              <Sliders className="h-4 w-4" />
              <span>{t(lang, 'modeSolo')}</span>
            </button>
          </div>

          <div className={`grid gap-3 ${mode === 'multiplayer' ? 'sm:grid-cols-2' : 'grid-cols-1'}`}>
            <div>
              <label className="mb-1.5 block text-xs font-semibold text-slate-300">
                {t(lang, 'fighterName')}
              </label>
              <input
                type="text"
                maxLength={18}
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder={t(lang, 'enterNickname')}
                className={`w-full rounded-xl border px-4 py-2.5 text-sm text-white placeholder-slate-400 focus:border-white/50 focus:outline-none ${theme.subPanelClass}`}
              />
            </div>

            {mode === 'multiplayer' && (
              <div>
                <div className="mb-1.5 flex items-center justify-between gap-2">
                  <label className="text-xs font-semibold text-slate-300">
                    {t(lang, 'multiplayerRoom')}
                  </label>
                  <div className="flex items-center gap-3">
                    <button
                      type="button"
                      onClick={handleCopyInvite}
                      className={`flex items-center gap-1 text-xs font-medium hover:brightness-125 cursor-pointer ${theme.accentTextClass}`}
                    >
                      {copied ? <Check className="h-3 w-3" /> : <Copy className="h-3 w-3" />}
                      <span>{copied ? t(lang, 'linkCopied') : t(lang, 'invite')}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setRoomId(`room-${Math.floor(100 + Math.random() * 899)}`)}
                      className={`flex items-center gap-1 text-xs font-medium hover:brightness-125 cursor-pointer ${theme.accentTextClass}`}
                    >
                      <Shuffle className="h-3 w-3" />
                      <span>{t(lang, 'privateBtn')}</span>
                    </button>
                  </div>
                </div>
                <input
                  type="text"
                  maxLength={24}
                  value={roomId}
                  onChange={(e) => setRoomId(e.target.value)}
                  placeholder="global"
                  className={`font-mono-num w-full rounded-xl border px-4 py-2.5 text-sm text-white placeholder-slate-400 focus:border-white/50 focus:outline-none ${theme.subPanelClass}`}
                />
              </div>
            )}
          </div>

          {mode === 'solo' && (
            <div className={`flex items-center gap-2 rounded-xl border px-3.5 py-2 text-xs text-slate-200 ${theme.subPanelClass}`}>
              <Sliders className={`h-4 w-4 shrink-0 ${theme.accentTextClass}`} />
              <span>{t(lang, 'soloHint')}</span>
            </div>
          )}

          <div>
            <div className="mb-1.5 flex items-center gap-1.5 text-xs font-semibold text-slate-300">
              <MapPin className={`h-3.5 w-3.5 ${theme.accentTextClass}`} />
              <span>{t(lang, 'selectArenaMap')}</span>
            </div>
            <div className="grid gap-2 sm:grid-cols-2">
              {MAP_LIST.map((m) => {
                const selected = mapId === m.id;
                return (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => setMapId(m.id)}
                    className={`rounded-xl border p-2.5 text-left transition-all cursor-pointer ${
                      selected
                        ? 'border-white/60 bg-white/12 shadow-md'
                        : `${theme.subPanelClass} opacity-85 hover:opacity-100 hover:border-white/30`
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-display text-sm font-bold text-white">
                        {m.name}
                      </span>
                      <span
                        className="h-3.5 w-3.5 shrink-0 rounded-full border border-white/40"
                        style={{ backgroundColor: m.floorBg }}
                      />
                    </div>
                    <div className={`mt-0.5 text-[11px] font-semibold ${m.uiTheme.accentTextClass}`}>
                      {m.inspiredBy}
                    </div>
                    <div className="mt-0.5 text-[11px] leading-snug text-slate-300">
                      {m.mechanicSummary}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {mode === 'multiplayer' && rooms.length > 0 && (
            <div>
              <div className="mb-1.5 flex items-center gap-1.5 text-xs font-medium text-slate-300">
                <Users className={`h-3.5 w-3.5 ${theme.accentTextClass}`} />
                <span>{t(lang, 'liveRooms')}</span>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {rooms.slice(0, 8).map((r) => {
                  const roomMap = MAPS[r.mapId] ?? MAPS.classic;
                  const active = roomId === r.roomId;
                  return (
                    <button
                      key={r.roomId}
                      type="button"
                      onClick={() => {
                        setRoomId(r.roomId);
                        setMapId(r.mapId);
                      }}
                      className={`rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
                        active
                          ? `${theme.ctaClass} border-transparent font-semibold`
                          : `${theme.subPanelClass} text-slate-200 hover:border-white/35`
                      }`}
                    >
                      {r.roomId} · {roomMap.name.split(' ')[0]} · {r.humans}P / {r.bots}B
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          <button
            type="submit"
            className={`flex w-full items-center justify-center gap-2 rounded-xl px-6 py-3.5 font-display text-base font-bold shadow-lg transition-colors cursor-pointer ${theme.ctaClass}`}
          >
            <Play className="h-4 w-4 fill-current" />
            <span>
              {mode === 'solo'
                ? `${t(lang, 'enterSoloArena')} · ${activeMap.name}`
                : `${t(lang, 'enterArena')} ${activeMap.name}`}
            </span>
          </button>

          <div className="flex flex-wrap items-center justify-center gap-x-3 gap-y-1 pt-1 text-xs text-slate-300/80">
            <span>{t(lang, 'controlsMove')}</span>
            <span aria-hidden="true">·</span>
            <span>{t(lang, 'controlsShoot')}</span>
            <span aria-hidden="true">·</span>
            <span>{t(lang, 'controlsAbility')}</span>
            {mode === 'solo' && (
              <>
                <span aria-hidden="true">·</span>
                <span>{t(lang, 'controlsDevkit')}</span>
              </>
            )}
          </div>
        </form>
      </div>
    </div>
  );
}
