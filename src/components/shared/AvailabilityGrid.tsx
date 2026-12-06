import React from 'react';
import { biText } from '../../i18n';
import type { LangCode } from '../../types';

export const AVAILABILITY_DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'] as const;
export const AVAILABILITY_PARTS = ['AM', 'PM', 'EVE'] as const;

const DAY_VI: Record<string, string> = { Mon: 'T2', Tue: 'T3', Wed: 'T4', Thu: 'T5', Fri: 'T6', Sat: 'T7', Sun: 'CN' };
const PART_LABEL: Record<string, [string, string]> = {
  AM: ['Morning', 'Sáng'],
  PM: ['Afternoon', 'Chiều'],
  EVE: ['Evening', 'Tối'],
};

/** Short text such as "T2 Sáng, T7 Chiều" for lists. */
export function describeAvailability(slots: string[] | undefined, lang: LangCode): string {
  if (!slots || slots.length === 0) return biText(lang, 'Not set', 'Chưa cập nhật');
  return AVAILABILITY_DAYS.flatMap((d) =>
    AVAILABILITY_PARTS.filter((p) => slots.includes(`${d}-${p}`)).map((p) => {
      const [en, vi] = PART_LABEL[p];
      return lang === 'en' ? `${d} ${en}` : `${DAY_VI[d]} ${vi}`;
    })
  ).join(', ');
}

/** True when the teacher marked the slot that a class time falls in. Unknown availability counts as free. */
export function isAvailableAt(slots: string[] | undefined, dayOfWeek: string, startTime: string): boolean {
  if (!slots || slots.length === 0) return true;
  const hour = Number((startTime || '').split(':')[0]);
  const part = Number.isFinite(hour) ? (hour < 12 ? 'AM' : hour < 17 ? 'PM' : 'EVE') : 'AM';
  const day = (dayOfWeek || '').slice(0, 3);
  return slots.includes(`${day}-${part}`);
}

interface AvailabilityGridProps {
  lang: LangCode;
  value: string[];
  onChange?: (next: string[]) => void;
  readOnly?: boolean;
}

/** A week grid of morning / afternoon / evening slots a teacher can tick. */
export const AvailabilityGrid: React.FC<AvailabilityGridProps> = ({ lang, value, onChange, readOnly }) => {
  const toggle = (slot: string) => {
    if (readOnly || !onChange) return;
    onChange(value.includes(slot) ? value.filter((s) => s !== slot) : [...value, slot]);
  };
  return (
    <div className="overflow-x-auto">
      <table className="text-xs border-separate border-spacing-1" role="grid" aria-label={biText(lang, 'Weekly availability', 'Lịch rảnh trong tuần')}>
        <thead>
          <tr>
            <th />
            {AVAILABILITY_DAYS.map((d) => (
              <th key={d} className="font-semibold text-ink/70 px-1">
                {lang === 'en' ? d : DAY_VI[d]}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {AVAILABILITY_PARTS.map((p) => (
            <tr key={p}>
              <th className="text-left font-semibold text-ink/70 pr-2 whitespace-nowrap">{biText(lang, PART_LABEL[p][0], PART_LABEL[p][1])}</th>
              {AVAILABILITY_DAYS.map((d) => {
                const slot = `${d}-${p}`;
                const on = value.includes(slot);
                return (
                  <td key={slot}>
                    <button
                      type="button"
                      aria-pressed={on}
                      aria-label={`${lang === 'en' ? d : DAY_VI[d]} ${biText(lang, PART_LABEL[p][0], PART_LABEL[p][1])}`}
                      disabled={readOnly}
                      onClick={() => toggle(slot)}
                      className={`w-9 h-8 rounded-md border text-[11px] font-bold transition-colors ${
                        on ? 'bg-lagoon text-white border-lagoon' : 'bg-white text-ink/30 border-ink/12 hover:border-lagoon/50'
                      } ${readOnly ? 'cursor-default' : 'cursor-pointer'}`}
                    >
                      {on ? '✓' : ''}
                    </button>
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
};
