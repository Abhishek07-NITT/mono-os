export function toISODate(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function todayISO(): string {
  return toISODate(new Date());
}

export function parseISODate(iso: string): Date {
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(y, m - 1, d);
}

export function addDays(iso: string, delta: number): string {
  const d = parseISODate(iso);
  d.setDate(d.getDate() + delta);
  return toISODate(d);
}

export function getLastNDays(n: number, endISO: string = todayISO()): string[] {
  const out: string[] = [];
  for (let i = n - 1; i >= 0; i--) {
    out.push(addDays(endISO, -i));
  }
  return out;
}

/** Returns the 7 ISO dates (Monday -> Sunday) for the week containing anchorISO */
export function getWeekMonToSun(anchorISO: string = todayISO()): string[] {
  const d = parseISODate(anchorISO);
  const jsDay = d.getDay(); // 0=Sun, 1=Mon..6=Sat
  const offsetToMonday = jsDay === 0 ? -6 : 1 - jsDay;
  const monday = addDays(anchorISO, offsetToMonday);
  return Array.from({ length: 7 }, (_, i) => addDays(monday, i));
}

/** Formats YYYY-MM-DD (or ISO timestamp) strictly as dd/mm/yyyy */
export function formatDDMMYYYY(iso: string): string {
  if (!iso) return '';
  const datePart = iso.slice(0, 10);
  const parts = datePart.split('-');
  if (parts.length !== 3) return iso;
  const [y, m, d] = parts;
  return `${d}/${m}/${y}`;
}

/** Formats YYYY-MM-DD as dd/mm */
export function formatDDMM(iso: string): string {
  if (!iso) return '';
  const datePart = iso.slice(0, 10);
  const parts = datePart.split('-');
  if (parts.length !== 3) return iso;
  const [, m, d] = parts;
  return `${d}/${m}`;
}

/** Formats YYYY-MM-DD with weekday + dd/mm/yyyy, e.g. Tue, 30/12/2026 */
export function formatReadableDate(iso: string): string {
  const d = parseISODate(iso);
  const weekday = d.toLocaleDateString('en-GB', { weekday: 'short' });
  return `${weekday}, ${formatDDMMYYYY(iso)}`;
}

export function formatMonthYear(year: number, monthIndex: number): string {
  return new Date(year, monthIndex, 1).toLocaleDateString('en-GB', {
    month: 'long',
    year: 'numeric',
  });
}

export function buildMonthGrid(year: number, monthIndex: number): string[] {
  const first = new Date(year, monthIndex, 1);
  const startDayOfWeek = first.getDay(); // 0 = Sun
  const daysInMonth = new Date(year, monthIndex + 1, 0).getDate();
  const totalRows = Math.ceil((startDayOfWeek + daysInMonth) / 7); // 4, 5, or 6 rows
  const totalCells = totalRows * 7;

  const start = new Date(year, monthIndex, 1 - startDayOfWeek);
  const cells: string[] = [];
  for (let i = 0; i < totalCells; i++) {
    const d = new Date(start.getFullYear(), start.getMonth(), start.getDate() + i);
    cells.push(toISODate(d));
  }
  return cells;
}
