import { useState } from 'react';
import { Eye, EyeOff } from 'lucide-react';
import { LanguageCode, t } from '../../shared/i18n';
import { MAPS } from '../../shared/maps';
import { GuardSnapshot, MapId, MapObstacle, MapZone, PlayerSnapshot } from '../../shared/types';

interface Props {
  arenaSize: number;
  mapId?: MapId;
  lang?: LanguageCode;
  players: PlayerSnapshot[];
  guards?: GuardSnapshot[];
  youId: string | null;
  obstacles?: MapObstacle[];
  zones?: MapZone[];
}

export function Minimap({
  arenaSize,
  mapId = 'classic',
  lang = 'en',
  players,
  guards = [],
  youId,
  obstacles = [],
  zones = [],
}: Props) {
  const [hidden, setHidden] = useState(false);
  const size = 148;
  const mapDef = MAPS[mapId] ?? MAPS.classic;
  const theme = mapDef.uiTheme;
  const donut = mapDef.donutArena;

  if (hidden) {
    return (
      <button
        type="button"
        onClick={() => setHidden(false)}
        className={`pointer-events-auto fixed bottom-4 right-4 z-20 flex items-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-bold text-white shadow-xl backdrop-blur-md transition-all hover:brightness-125 cursor-pointer ${theme.panelClass}`}
      >
        <Eye className={`h-3.5 w-3.5 ${theme.accentTextClass}`} />
        <span>{t(lang, 'minimap')}</span>
      </button>
    );
  }

  return (
    <div
      className={`pointer-events-none fixed bottom-4 right-4 z-10 rounded-xl border p-2 shadow-xl backdrop-blur-md ${theme.panelClass}`}
    >
      <div
        className={`relative overflow-hidden rounded-lg border ${theme.subPanelClass}`}
        style={{ width: size, height: size }}
      >
        <button
          type="button"
          onClick={() => setHidden(true)}
          className="pointer-events-auto absolute right-1 top-1 z-20 rounded-md bg-slate-950/75 p-1 text-slate-300 transition-colors hover:bg-slate-900 hover:text-white cursor-pointer"
          title={t(lang, 'hide')}
          aria-label={t(lang, 'hide')}
        >
          <EyeOff className="h-3 w-3" />
        </button>

        {donut ? (
          <>
            <div
              className="absolute rounded-full border-2 border-amber-400/50 bg-pink-500/20"
              style={{
                width: (donut.outerRadius * 2 * size) / arenaSize,
                height: (donut.outerRadius * 2 * size) / arenaSize,
                left: '50%',
                top: '50%',
                transform: 'translate(-50%, -50%)',
              }}
            />
            <div
              className="absolute rounded-full border border-amber-500/60 bg-slate-950/95"
              style={{
                width: (donut.innerRadius * 2 * size) / arenaSize,
                height: (donut.innerRadius * 2 * size) / arenaSize,
                left: '50%',
                top: '50%',
                transform: 'translate(-50%, -50%)',
              }}
            />
          </>
        ) : (
          <div
            className="absolute rounded-full border border-indigo-400/35 bg-indigo-500/12"
            style={{
              width: (1440 / arenaSize) * size,
              height: (1440 / arenaSize) * size,
              left: '50%',
              top: '50%',
              transform: 'translate(-50%, -50%)',
            }}
          />
        )}

        <div className="absolute inset-x-0 top-1/2 h-px bg-white/10" />
        <div className="absolute inset-y-0 left-1/2 w-px bg-white/10" />

        {zones.map((z) => {
          const left = (z.x / arenaSize) * size;
          const top = (z.y / arenaSize) * size;
          const d = Math.max(4, (z.radius * 2 * size) / arenaSize);
          const color =
            z.kind === 'tall_grass'
              ? 'rgba(34, 197, 94, 0.5)'
              : z.kind === 'sewer_portal'
              ? 'rgba(34, 197, 94, 0.55)'
              : z.kind === 'blood_shrine'
              ? 'rgba(220, 38, 38, 0.45)'
              : z.kind === 'sunbeam' || z.kind === 'power_pad'
              ? 'rgba(250, 204, 21, 0.45)'
              : 'rgba(56, 189, 248, 0.4)';
          return (
            <div
              key={z.id}
              className="absolute -translate-x-1/2 -translate-y-1/2 rounded-full"
              style={{
                left,
                top,
                width: d,
                height: d,
                backgroundColor: color,
              }}
            />
          );
        })}

        {obstacles.map((obs) => {
          if (obs.isDoor && !obs.doorClosed) return null;
          const left = (obs.x / arenaSize) * size;
          const top = (obs.y / arenaSize) * size;
          const w = Math.max(3, (((obs.halfW ?? obs.radius) * 2) * size) / arenaSize);
          const h = Math.max(3, (((obs.halfH ?? obs.radius) * 2) * size) / arenaSize);
          return (
            <div
              key={obs.id}
              className={`absolute -translate-x-1/2 -translate-y-1/2 ${
                obs.shape === 'circle' ? 'rounded-full' : obs.shape === 'sprinkle' ? 'rounded-full' : 'rounded-xs'
              }`}
              style={{
                left,
                top,
                width: w,
                height: h,
                transform: obs.rotation ? `translate(-50%, -50%) rotate(${obs.rotation}rad)` : undefined,
                backgroundColor: obs.isDoor ? '#FACC15' : obs.shape === 'sprinkle' ? obs.color : '#64748B',
              }}
            />
          );
        })}

        {guards.map((g) => {
          const left = (g.x / arenaSize) * size;
          const top = (g.y / arenaSize) * size;
          const isBoss = g.kind === 'skibidi_boss';
          return (
            <div
              key={g.id}
              className={
                isBoss
                  ? 'absolute -translate-x-1/2 -translate-y-1/2 rounded-full bg-red-500 ring-2 ring-amber-300 animate-pulse'
                  : 'absolute -translate-x-1/2 -translate-y-1/2 rounded-xs bg-red-600 ring-1 ring-white/70'
              }
              style={{
                left,
                top,
                width: isBoss ? 9 : 4,
                height: isBoss ? 9 : 4,
                zIndex: isBoss ? 6 : 3,
              }}
            />
          );
        })}

        {players.map((p) => {
          const isYou = p.id === youId;
          const left = (p.x / arenaSize) * size;
          const top = (p.y / arenaSize) * size;
          return (
            <div
              key={p.id}
              className="absolute -translate-x-1/2 -translate-y-1/2 rounded-full"
              style={{
                left,
                top,
                width: isYou ? 8 : 4.5,
                height: isYou ? 8 : 4.5,
                backgroundColor: isYou
                  ? '#38BDF8'
                  : p.botOwnerId
                  ? '#14B8A6'
                  : p.isBot
                  ? '#94A3B8'
                  : '#F43F5E',
                boxShadow: isYou ? '0 0 0 2px #FFFFFF' : undefined,
                zIndex: isYou ? 10 : 2,
              }}
            />
          );
        })}
      </div>
    </div>
  );
}
