const copFormatter = new Intl.NumberFormat('es-CO', {
  style: 'currency',
  currency: 'COP',
  minimumFractionDigits: 0,
  maximumFractionDigits: 0,
});

const intFormatter = new Intl.NumberFormat('es-CO', {
  minimumFractionDigits: 0,
  maximumFractionDigits: 0,
});

export function formatCOP(value: number): string {
  const safeValue = Number.isFinite(value) ? Math.round(value) : 0;
  return copFormatter.format(safeValue);
}

export function formatIntegerCO(value: number): string {
  const safeValue = Number.isFinite(value) ? Math.round(value) : 0;
  return intFormatter.format(safeValue);
}

export function formatDateCO(isoOrRaw: string): string {
  if (!isoOrRaw) return '—';
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(isoOrRaw.trim());
  if (match) {
    return `${match[3]}/${match[2]}/${match[1]}`;
  }
  return isoOrRaw;
}

export function normalizeSearchText(input: string): string {
  return input
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}
