import React from 'react';
import { CLASS_PALETTE } from '../../services/classColors';
import { biText } from '../../i18n';
import type { LangCode } from '../../types';

interface ClassColorPickerProps {
  lang: LangCode;
  /** The colour shown now (saved or automatic). */
  currentId: string;
  /** True when the class has a saved colour, false when it is automatic. */
  isChosen: boolean;
  onPick: (id: string | null) => void;
  disabled?: boolean;
}

/** Row of swatches for a class's calendar colour. */
export const ClassColorPicker: React.FC<ClassColorPickerProps> = ({ lang, currentId, isChosen, onPick, disabled }) => (
  <div className="flex flex-wrap items-center gap-1" role="radiogroup" aria-label={biText(lang, 'Calendar colour', 'Màu trên lịch')}>
    {CLASS_PALETTE.map((c) => {
      const on = c.id === currentId;
      return (
        <button
          key={c.id}
          type="button"
          role="radio"
          aria-checked={on}
          aria-label={biText(lang, c.labelEn, c.labelVi)}
          title={biText(lang, c.labelEn, c.labelVi)}
          disabled={disabled}
          onClick={() => onPick(c.id)}
          className={`w-5 h-5 rounded-full cursor-pointer transition-transform ${on ? 'ring-2 ring-offset-1 ring-ink scale-110' : 'hover:scale-110'}`}
          style={{ backgroundColor: c.base }}
        />
      );
    })}
    {isChosen && (
      <button type="button" disabled={disabled} onClick={() => onPick(null)} className="ml-1 text-[10px] font-semibold text-ink/60 underline cursor-pointer">
        {biText(lang, 'Automatic', 'Tự động')}
      </button>
    )}
  </div>
);
