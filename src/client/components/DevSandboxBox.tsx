import { Heart, Plus, RotateCcw, Skull, Sliders, Sparkles, X } from 'lucide-react';
import { LanguageCode, t } from '../../shared/i18n';
import { MAPS, MAP_LIST } from '../../shared/maps';
import { MapId, RoomConfig } from '../../shared/types';

interface Props {
  open: boolean;
  onToggle: () => void;
  config: RoomConfig;
  mapId: MapId;
  lang: LanguageCode;
  onUpdateConfig: (patch: Partial<RoomConfig>) => void;
  onAction: (
    action:
      | 'level_up'
      | 'level_plus_5'
      | 'reset_char'
      | 'heal_full'
      | 'spawn_shapes'
      | 'kill_player'
  ) => void;
}

interface SliderDef {
  key: keyof Omit<RoomConfig, 'mapId'>;
  labelKey: string;
  min: number;
  max: number;
  step: number;
  suffix: string;
}

const SLIDERS: SliderDef[] = [
  { key: 'hpMult', labelKey: 'hpMult', min: 0.25, max: 4, step: 0.25, suffix: 'x' },
  { key: 'moveSpeedMult', labelKey: 'moveSpeedMult', min: 0.5, max: 2.5, step: 0.1, suffix: 'x' },
  { key: 'bulletSpeedMult', labelKey: 'bulletSpeedMult', min: 0.5, max: 2.5, step: 0.1, suffix: 'x' },
  { key: 'damageMult', labelKey: 'damageMult', min: 0.25, max: 4, step: 0.25, suffix: 'x' },
  { key: 'xpMult', labelKey: 'xpMult', min: 0.5, max: 15, step: 0.5, suffix: 'x' },
  { key: 'cooldownScale', labelKey: 'cooldownScale', min: 0.1, max: 2, step: 0.1, suffix: 'x' },
  { key: 'botTarget', labelKey: 'botTarget', min: 0, max: 24, step: 1, suffix: '' },
];

export function DevSandboxBox({
  open,
  onToggle,
  config,
  mapId,
  lang,
  onUpdateConfig,
  onAction,
}: Props) {
  const theme = (MAPS[mapId] ?? MAPS.classic).uiTheme;

  if (!open) {
    return (
      <button
        type="button"
        onClick={onToggle}
        className={`pointer-events-auto fixed bottom-[180px] right-4 z-30 flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-semibold text-white shadow-xl backdrop-blur-md transition-all hover:brightness-125 cursor-pointer ${theme.panelClass}`}
      >
        <Sliders className={`h-3.5 w-3.5 ${theme.accentTextClass}`} />
        <span>{t(lang, 'devkitOpen')} [~]</span>
      </button>
    );
  }

  return (
    <div
      className={`pointer-events-auto fixed bottom-[180px] right-4 z-30 max-h-[50vh] w-[268px] overflow-y-auto rounded-2xl border p-3 text-white shadow-2xl backdrop-blur-md ${theme.panelClass}`}
    >
      <div className="mb-2.5 flex items-center justify-between border-b border-white/10 pb-2">
        <span className={`flex items-center gap-1.5 font-display text-xs font-bold ${theme.accentTextClass}`}>
          <Sliders className="h-3.5 w-3.5" />
          <span>{t(lang, 'devkitTitle')}</span>
        </span>
        <button
          type="button"
          onClick={onToggle}
          className="rounded-md p-1 text-slate-400 hover:bg-white/10 hover:text-white cursor-pointer"
          aria-label="Close Devkit"
        >
          <X className="h-3.5 w-3.5" />
        </button>
      </div>

      <div className="mb-2.5">
        <label className="mb-1 block text-[11px] font-medium text-slate-300">
          {t(lang, 'selectArenaMap')}
        </label>
        <select
          value={config.mapId}
          onChange={(e) => onUpdateConfig({ mapId: e.target.value as MapId })}
          className={`w-full rounded-lg border px-2 py-1.5 text-xs text-white focus:outline-none cursor-pointer ${theme.subPanelClass}`}
        >
          {MAP_LIST.map((m) => (
            <option key={m.id} value={m.id} className="bg-slate-900 text-white">
              {m.name}
            </option>
          ))}
        </select>
      </div>

      <div className="space-y-2">
        {SLIDERS.map((s) => {
          const val = config[s.key] as number;
          return (
            <div key={s.key} className="space-y-0.5">
              <div className="flex items-center justify-between text-[11px]">
                <span className="text-slate-300">{t(lang, s.labelKey)}</span>
                <span className={`font-mono-num font-bold ${theme.accentTextClass}`}>
                  {s.key === 'botTarget' ? val : val.toFixed(2).replace(/\.00$/, '')}
                  {s.suffix}
                </span>
              </div>
              <input
                type="range"
                min={s.min}
                max={s.max}
                step={s.step}
                value={val}
                onChange={(e) => onUpdateConfig({ [s.key]: Number(e.target.value) })}
                className="h-1.5 w-full accent-amber-400 cursor-pointer"
              />
            </div>
          );
        })}
      </div>

      <div className="mt-3 grid grid-cols-2 gap-1.5 border-t border-white/10 pt-2.5">
        <button
          type="button"
          onClick={() => onAction('level_up')}
          className={`flex items-center justify-center gap-1 rounded-lg border px-2 py-1.5 text-[11px] font-semibold hover:brightness-125 cursor-pointer ${theme.subPanelClass}`}
        >
          <Plus className="h-3 w-3" />
          <span>+1 Lv</span>
        </button>
        <button
          type="button"
          onClick={() => onAction('level_plus_5')}
          className={`flex items-center justify-center gap-1 rounded-lg border px-2 py-1.5 text-[11px] font-semibold hover:brightness-125 cursor-pointer ${theme.subPanelClass}`}
        >
          <Plus className="h-3 w-3" />
          <span>+5 Lv</span>
        </button>
        <button
          type="button"
          onClick={() => onAction('heal_full')}
          className={`flex items-center justify-center gap-1 rounded-lg border px-2 py-1.5 text-[11px] font-semibold text-emerald-300 hover:brightness-125 cursor-pointer ${theme.subPanelClass}`}
        >
          <Heart className="h-3 w-3" />
          <span>{t(lang, 'fullHeal')}</span>
        </button>
        <button
          type="button"
          onClick={() => onAction('spawn_shapes')}
          className={`flex items-center justify-center gap-1 rounded-lg border px-2 py-1.5 text-[11px] font-semibold text-amber-300 hover:brightness-125 cursor-pointer ${theme.subPanelClass}`}
        >
          <Sparkles className="h-3 w-3" />
          <span>{t(lang, 'spawnShapes')}</span>
        </button>
        <button
          type="button"
          onClick={() => onAction('reset_char')}
          className={`flex items-center justify-center gap-1 rounded-lg border px-2 py-1.5 text-[11px] font-semibold text-slate-200 hover:brightness-125 cursor-pointer ${theme.subPanelClass}`}
        >
          <RotateCcw className="h-3 w-3" />
          <span>{t(lang, 'resetChar')}</span>
        </button>
        <button
          type="button"
          onClick={() => onAction('kill_player')}
          className="flex items-center justify-center gap-1 rounded-lg border border-rose-500/40 bg-rose-950/60 px-2 py-1.5 text-[11px] font-semibold text-rose-300 hover:bg-rose-900/70 cursor-pointer"
        >
          <Skull className="h-3 w-3" />
          <span>{t(lang, 'killPlayer')}</span>
        </button>
      </div>
    </div>
  );
}
