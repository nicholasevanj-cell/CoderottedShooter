import { useState } from 'react';
import { Eye, EyeOff, Sparkles } from 'lucide-react';
import { CHARACTERS } from '../../shared/characters';
import { LanguageCode, t } from '../../shared/i18n';
import { MAPS } from '../../shared/maps';
import { CharacterDef, CharacterId, MapId } from '../../shared/types';
import { CharacterCanvasIcon } from './CharacterCanvasIcon';

interface Props {
  mapId: MapId;
  lang: LanguageCode;
  currentCharacter: CharacterId;
  level: number;
  options: CharacterDef[];
  onEvolve: (id: CharacterId) => void;
}

export function EvolutionDrawer({
  mapId,
  lang,
  currentCharacter,
  level,
  options,
  onEvolve,
}: Props) {
  const [hidden, setHidden] = useState(false);

  const currentDef = CHARACTERS[currentCharacter];
  const theme = (MAPS[mapId] ?? MAPS.classic).uiTheme;
  const nonSecretNext = currentDef.evolvesTo.filter((id) => !CHARACTERS[id].secret);
  const nextUnlock =
    nonSecretNext.length > 0 && options.length === 0
      ? `${t(lang, 'nextEvoAt')} ${CHARACTERS[nonSecretNext[0]].unlockLevel}`
      : null;

  return (
    <div className="pointer-events-none fixed left-4 top-4 z-30 flex max-w-[540px] flex-col gap-2.5">
      <div className="flex flex-wrap items-center gap-2">
        <div
          className={`pointer-events-auto flex items-center gap-3 self-start rounded-xl border px-3.5 py-2 text-white shadow-xl backdrop-blur-md ${theme.panelClass}`}
        >
          <CharacterCanvasIcon characterId={currentCharacter} size={32} />
          <div className="flex items-center gap-2.5">
            <span className={`font-display text-sm font-bold tracking-wide whitespace-nowrap ${theme.accentTextClass}`}>
              {currentDef.name}
            </span>
            <span className="text-slate-500" aria-hidden="true">·</span>
            <span className="font-mono-num text-xs font-semibold text-slate-200 whitespace-nowrap">
              Lv. {level}
            </span>
            {nextUnlock && (
              <>
                <span className="text-slate-500" aria-hidden="true">·</span>
                <span className="text-xs font-medium text-amber-300 whitespace-nowrap">
                  {nextUnlock}
                </span>
              </>
            )}
          </div>
        </div>

        {options.length > 0 && hidden && (
          <button
            type="button"
            onClick={() => setHidden(false)}
            className={`pointer-events-auto flex items-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-bold shadow-xl backdrop-blur-md transition-all hover:brightness-125 cursor-pointer ${theme.ctaClass}`}
          >
            <Eye className="h-3.5 w-3.5" />
            <span>
              {t(lang, 'showEvolutions')} ({options.length})
            </span>
          </button>
        )}
      </div>

      {options.length > 0 && !hidden && (
        <div
          className={`pointer-events-auto max-h-[68vh] overflow-y-auto rounded-2xl border p-3.5 text-white shadow-2xl backdrop-blur-md ${theme.panelClass}`}
        >
          <div className="mb-2.5 flex items-center justify-between gap-4">
            <span className={`flex items-center gap-1.5 font-display text-sm font-bold ${theme.accentTextClass}`}>
              <Sparkles className="h-4 w-4" />
              <span>{t(lang, 'upgradeAvailable')}</span>
            </span>
            <div className="flex items-center gap-2">
              <span className="text-xs text-slate-400 whitespace-nowrap">
                {t(lang, 'clickToMorph')}
              </span>
              <button
                type="button"
                onClick={() => setHidden(true)}
                className={`flex items-center gap-1 rounded-lg border px-2 py-1 text-[11px] font-semibold text-slate-200 transition-colors hover:brightness-125 cursor-pointer ${theme.subPanelClass}`}
              >
                <EyeOff className="h-3 w-3" />
                <span>{t(lang, 'hide')}</span>
              </button>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            {options.map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => onEvolve(opt.id)}
                className={`group relative flex flex-col items-center rounded-xl border p-3 text-center shadow-md transition-all duration-150 hover:-translate-y-0.5 cursor-pointer ${
                  opt.secret
                    ? 'border-teal-400/55 bg-teal-950/55 hover:border-teal-300 hover:bg-teal-900/60'
                    : `${theme.subPanelClass} hover:border-white/40`
                }`}
              >
                {opt.secret && (
                  <span className="mb-1 rounded-md border border-teal-400/45 bg-teal-500/20 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-teal-200">
                    {t(lang, 'secretEvo')}
                  </span>
                )}
                <CharacterCanvasIcon characterId={opt.id} size={74} animate />
                <span className="mt-1.5 font-display text-sm font-bold text-white">
                  {opt.name}
                </span>
                <span className={`mt-0.5 text-[11px] font-medium ${theme.accentTextClass}`}>
                  {opt.abilityName}
                </span>
                <span className="mt-1 text-[11px] leading-snug text-slate-300">
                  {opt.abilityDesc}
                </span>
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
