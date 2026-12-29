import { useEffect, useRef, useState } from 'react';
import { Calendar as CalendarIcon } from 'lucide-react';
import { formatDDMMYYYY } from '../utils/dates';

interface DateInputProps {
  value: string; // ISO YYYY-MM-DD or ""
  onChange: (iso: string) => void;
  max?: string;
  required?: boolean;
  placeholder?: string;
  className?: string;
  ariaLabel?: string;
}

/**
 * Displays and accepts dates strictly in dd/mm/yyyy format while keeping
 * ISO YYYY-MM-DD internally and providing a native calendar picker button.
 */
export function DateInput({
  value,
  onChange,
  max,
  required,
  placeholder = 'dd/mm/yyyy',
  className = '',
  ariaLabel,
}: DateInputProps) {
  const [text, setText] = useState(() => (value ? formatDDMMYYYY(value) : ''));
  const hiddenPickerRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    setText(value ? formatDDMMYYYY(value) : '');
  }, [value]);

  const tryCommitText = (raw: string) => {
    const trimmed = raw.trim();
    if (!trimmed) {
      if (!required) onChange('');
      else setText(value ? formatDDMMYYYY(value) : '');
      return;
    }
    const match = trimmed.match(/^(\d{1,2})[\/\-](\d{1,2})[\/\-](\d{4})$/);
    if (!match) {
      // Revert to last valid value
      setText(value ? formatDDMMYYYY(value) : '');
      return;
    }
    const d = Number(match[1]);
    const m = Number(match[2]);
    const y = Number(match[3]);
    const dt = new Date(y, m - 1, d);
    if (
      dt.getFullYear() !== y ||
      dt.getMonth() !== m - 1 ||
      dt.getDate() !== d
    ) {
      setText(value ? formatDDMMYYYY(value) : '');
      return;
    }
    const iso = `${String(y).padStart(4, '0')}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
    if (max && iso > max) {
      setText(value ? formatDDMMYYYY(value) : '');
      return;
    }
    onChange(iso);
    setText(formatDDMMYYYY(iso));
  };

  return (
    <div
      className={`relative inline-flex items-center border border-[var(--border)] bg-[var(--surface)] focus-within:border-[var(--border-strong)] ${className}`}
    >
      <input
        type="text"
        inputMode="numeric"
        aria-label={ariaLabel}
        required={required}
        value={text}
        placeholder={placeholder}
        onChange={(e) => setText(e.target.value)}
        onBlur={() => tryCommitText(text)}
        onKeyDown={(e) => {
          if (e.key === 'Enter') {
            tryCommitText(text);
          }
        }}
        className="w-full bg-transparent px-2.5 py-1.5 text-xs font-mono-num outline-none placeholder:text-[var(--fg-muted)]"
      />
      <button
        type="button"
        tabIndex={-1}
        aria-label="Open calendar picker"
        onClick={() => {
          const el = hiddenPickerRef.current;
          if (!el) return;
          if (typeof el.showPicker === 'function') {
            el.showPicker();
          } else {
            el.focus();
            el.click();
          }
        }}
        className="px-2 py-1.5 text-[var(--fg-muted)] hover:text-[var(--fg)] cursor-pointer shrink-0"
      >
        <CalendarIcon className="w-3.5 h-3.5" />
      </button>
      <input
        ref={hiddenPickerRef}
        type="date"
        tabIndex={-1}
        aria-hidden="true"
        value={value}
        max={max}
        onChange={(e) => {
          onChange(e.target.value);
        }}
        className="sr-only"
      />
    </div>
  );
}
