/**
 * One colour per class so classes stand apart on every calendar. A class may pick its own colour
 * (AcademyClass.color, one of the palette ids or a #hex); otherwise the class id picks one so the
 * same class always gets the same colour.
 */
export interface ClassColor {
  id: string;
  /** Strong colour for the left bar, dots and legend. */
  base: string;
  /** Light background for event blocks. */
  soft: string;
  /** Readable text on the soft background. */
  text: string;
  labelEn: string;
  labelVi: string;
}

export const CLASS_PALETTE: ClassColor[] = [
  { id: 'indigo', base: '#4F46E5', soft: '#EEF2FF', text: '#1E1B4B', labelEn: 'Indigo', labelVi: 'Chàm' },
  { id: 'teal', base: '#0F9488', soft: '#E6F7F5', text: '#063F3A', labelEn: 'Teal', labelVi: 'Xanh ngọc' },
  { id: 'orange', base: '#EA580C', soft: '#FFF1E8', text: '#5A2306', labelEn: 'Orange', labelVi: 'Cam' },
  { id: 'pink', base: '#DB2777', soft: '#FDECF4', text: '#5B0F33', labelEn: 'Pink', labelVi: 'Hồng' },
  { id: 'green', base: '#16A34A', soft: '#E9F8EE', text: '#0B3D1D', labelEn: 'Green', labelVi: 'Xanh lá' },
  { id: 'purple', base: '#9333EA', soft: '#F4EAFD', text: '#3B0A63', labelEn: 'Purple', labelVi: 'Tím' },
  { id: 'sky', base: '#0284C7', soft: '#E6F4FB', text: '#06324A', labelEn: 'Sky', labelVi: 'Xanh trời' },
  { id: 'amber', base: '#B45309', soft: '#FEF5E3', text: '#4A2405', labelEn: 'Amber', labelVi: 'Hổ phách' },
  { id: 'red', base: '#DC2626', soft: '#FDECEC', text: '#5C0D0D', labelEn: 'Red', labelVi: 'Đỏ' },
  { id: 'olive', base: '#65A30D', soft: '#F1F8E6', text: '#263F06', labelEn: 'Lime', labelVi: 'Xanh chanh' },
  { id: 'slate', base: '#475569', soft: '#EEF1F5', text: '#1A2230', labelEn: 'Slate', labelVi: 'Xám xanh' },
  { id: 'brown', base: '#92400E', soft: '#F8EEE6', text: '#3D1A05', labelEn: 'Brown', labelVi: 'Nâu' },
];

function hash(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function fromHex(hex: string): ClassColor {
  return { id: hex, base: hex, soft: `${hex}1A`, text: '#111827', labelEn: hex, labelVi: hex };
}

/** The colour for one class. `chosen` is the class's saved colour, if any. */
export function classColorFor(key: string, chosen?: string | null): ClassColor {
  if (chosen) {
    const named = CLASS_PALETTE.find((c) => c.id === chosen);
    if (named) return named;
    if (/^#[0-9a-fA-F]{6}$/.test(chosen)) return fromHex(chosen);
  }
  return CLASS_PALETTE[hash(key || 'class') % CLASS_PALETTE.length];
}

/**
 * Colours for a whole list of classes. Classes without a saved colour are spread over the palette
 * in order so that, up to 12 classes, no two share a colour.
 */
export function buildClassColorMap(classes: Array<{ id: string; name?: string; color?: string }>): Map<string, ClassColor> {
  const map = new Map<string, ClassColor>();
  const taken = new Set<string>();
  classes.forEach((c) => {
    if (c.color) {
      const col = classColorFor(c.id, c.color);
      map.set(c.id, col);
      taken.add(col.id);
    }
  });
  const rest = classes.filter((c) => !c.color).sort((a, b) => hash(a.id) - hash(b.id));
  rest.forEach((c) => {
    const preferred = classColorFor(c.id);
    const free = taken.has(preferred.id) ? CLASS_PALETTE.find((p) => !taken.has(p.id)) : preferred;
    const col = free || preferred;
    map.set(c.id, col);
    taken.add(col.id);
  });
  return map;
}
