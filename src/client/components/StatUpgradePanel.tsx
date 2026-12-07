import { useState } from 'react';
import { Eye, EyeOff } from 'lucide-react';
import { CONSISTENT_STAT_LABELS, STAT_COLORS } from '../../shared/characters';
import { LanguageCode, getStatLabel, t } from '../../shared/i18n';
import { MAPS } from '../../shared/maps';
import { MapId } from '../../shared/types';

interface Props {
  mapId: MapId;
  lang: LanguageCode;
  stats: number[];
  statPoints: number;
  onUpgradeStat: (index: number) => void;
}

export function StatUpgradePanel({ mapId, lang, stats, statPoints, onUpgradeStat }: Props) {
  const [hidden, setHidden] = useState(false);
  const theme = (MAPS[mapId] ?? MAPS.classic).uiTheme;

  if (hidden) {
    return (
      <button
        type="button"
        onClick={() => setHidden(false)}
        className={`pointer-events-auto fixed bottom-4 left-4 z-30 flex items-center gap-2 rounded-xl border px-3 py-2 text-xs font-bold text-white shadow-xl backdrop-blur-md transition-all hover:brightness-125 cursor-pointer ${theme.panelClass}`}
      >
        <Eye className={`h-3.5 w-3.5 ${theme.accentTextClass}`} />
        <span>{t(lang, 'statUpgrades')}</span>
        {statPoints > 0 && (
          <span className={`font-mono-num rounded-md px-1.5 py-0.5 text-[10px] font-bold ${theme.ctaClass}`}>
            +{statPoints}
          </span>
        )}
      </button>
    );
  }

  return (
    <div
      className={`pointer-events-auto fixed bottom-4 left-4 z-30 w-[262px] rounded-2xl border p-3 text-white shadow-xl backdrop-blur-md ${theme.panelClass}`}
    >
      <div className="mb-2 flex items-center justify-between gap-2 px-1">
        <span className="font-display text-xs font-bold text-slate-100">
          {t(lang, 'statUpgrades')}
        </span>
        <div className="flex items-center gap-1.5">
          <span
            className={`font-mono-num text-[11px] font-bold ${
              statPoints > 0 ? theme.accentTextClass : 'text-slate-400'
            }`}
          >
            {statPoints > 0 ? `×${statPoints} ${t(lang, 'available')}` : t(lang, 'lvUpForPoints')}
          </span>
          <button
            type="button"
            onClick={() => setHidden(true)}
            className="rounded-md p-1 text-slate-400 transition-colors hover:bg-white/10 hover:text-white cursor-pointer"
            title={t(lang, 'hide')}
            aria-label={t(lang, 'hide')}
          >
            <EyeOff className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      <div className="space-y-1.5">
        {CONSISTENT_STAT_LABELS.map((baseLabel, idx) => {
          const val = stats[idx] ?? 0;
          const canUpgrade = statPoints > 0 && val < 7;
          const color = STAT_COLORS[idx];
          const label = getStatLabel(lang, idx);

          return (
            <button
              key={baseLabel}
              type="button"
              disabled={!canUpgrade}
              onClick={() => onUpgradeStat(idx)}
              className={`flex w-full items-center justify-between gap-2 rounded-lg border px-2 py-1 text-left transition-all ${
                canUpgrade
                  ? `${theme.subPanelClass} hover:brightness-125 cursor-pointer`
                  : 'border-transparent bg-black/25 opacity-75 cursor-default'
              }`}
            >
              <div className="min-w-0 flex-1">
                <div className="flex items-center justify-between gap-1 text-[11px] leading-tight">
                  <span className="truncate font-medium text-slate-100">
                    <span className="font-mono-num mr-1.5 text-slate-400">[{idx + 1}]</span>
                    {label}
                  </span>
                </div>
                <div className="mt-1 grid grid-cols-7 gap-0.5">
                  {Array.from({ length: 7 }).map((_, pip) => (
                    <div
                      key={pip}
                      className="h-1.5 rounded-xs transition-colors"
                      style={{
                        backgroundColor: pip < val ? color : 'rgba(255,255,255,0.14)',
                      }}
                    />
                  ))}
                </div>
              </div>
              <span
                className="flex h-5 w-5 shrink-0 items-center justify-center rounded-md text-xs font-bold"
                style={{
                  backgroundColor: canUpgrade ? color : '#334155',
                  color: canUpgrade ? '#0f172a' : '#94a3b8',
                }}
              >
                +
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
}
