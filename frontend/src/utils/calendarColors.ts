import type { CSSProperties } from 'react';
import type { CalendarStyle } from '../types';

export type CalendarColorId =
  | 'mono'
  | 'crimson'
  | 'amber'
  | 'emerald'
  | 'cobalt'
  | 'violet'
  | 'rose';

export interface CalendarColorOption {
  id: CalendarColorId;
  label: string;
  hex: string; // accent color (null/var for mono)
}

export const CALENDAR_COLORS: CalendarColorOption[] = [
  { id: 'mono', label: 'Mono', hex: 'var(--accent)' },
  { id: 'crimson', label: 'Red', hex: '#dc2626' },
  { id: 'amber', label: 'Amber', hex: '#d97706' },
  { id: 'emerald', label: 'Green', hex: '#059669' },
  { id: 'cobalt', label: 'Blue', hex: '#2563eb' },
  { id: 'violet', label: 'Violet', hex: '#7c3aed' },
  { id: 'rose', label: 'Rose', hex: '#db2777' },
];

export function parseCalendarStyle(raw?: string): {
  pattern: CalendarStyle;
  color: CalendarColorId;
} {
  if (!raw) return { pattern: 'solid', color: 'mono' };
  const [patPart, colPart] = raw.split(':');
  const pattern: CalendarStyle =
    patPart === 'outline' || patPart === 'striped' || patPart === 'muted'
      ? patPart
      : 'solid';
  const validColor = CALENDAR_COLORS.some((c) => c.id === colPart)
    ? (colPart as CalendarColorId)
    : 'mono';
  return { pattern, color: validColor };
}

export function encodeCalendarStyle(
  pattern: CalendarStyle,
  color: CalendarColorId
): string {
  return color === 'mono' ? pattern : `${pattern}:${color}`;
}

export function getCalendarPillProps(rawStyle?: string): {
  className: string;
  style?: CSSProperties;
} {
  const { pattern, color } = parseCalendarStyle(rawStyle);
  const opt = CALENDAR_COLORS.find((c) => c.id === color);
  if (!opt || color === 'mono') {
    return { className: `cal-pill-${pattern}` };
  }

  const hex = opt.hex;
  if (pattern === 'solid') {
    return {
      className: 'border',
      style: {
        backgroundColor: hex,
        borderColor: hex,
        color: '#ffffff',
      },
    };
  }
  if (pattern === 'outline') {
    return {
      className: 'border',
      style: {
        backgroundColor: 'var(--bg)',
        borderColor: hex,
        color: hex,
      },
    };
  }
  if (pattern === 'striped') {
    return {
      className: 'border',
      style: {
        background: `repeating-linear-gradient(-45deg, var(--bg), var(--bg) 4px, color-mix(in srgb, ${hex} 18%, transparent) 4px, color-mix(in srgb, ${hex} 18%, transparent) 8px)`,
        borderColor: hex,
        color: 'var(--fg)',
      },
    };
  }
  // muted
  return {
    className: 'border',
    style: {
      backgroundColor: `color-mix(in srgb, ${hex} 12%, var(--bg))`,
      borderColor: `color-mix(in srgb, ${hex} 35%, var(--border))`,
      borderLeft: `3px solid ${hex}`,
      color: 'var(--fg)',
    },
  };
}
