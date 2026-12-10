import * as XLSX from 'xlsx';
import { AggregatedProjectSummary, ExecutionRecord, ImportParseResult } from '../types/budget';
import { formatDateCO, normalizeSearchText } from './formatters';

function normalizeHeaderKey(header: string): string {
  return header
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]/g, '');
}

/**
 * Parses monetary and numeric cells from Colombian / US Excel formats accurately.
 * Handles JS numbers, parenthesized negatives, COP symbols, and dot/comma separators.
 */
export function parseNumericValue(raw: unknown): number {
  if (typeof raw === 'number') {
    return Number.isFinite(raw) ? raw : 0;
  }
  if (raw === null || raw === undefined) return 0;

  let text = String(raw).trim();
  if (!text || text === '-' || text === '—') return 0;

  let isNegative = false;
  if (text.startsWith('(') && text.endsWith(')')) {
    isNegative = true;
    text = text.slice(1, -1).trim();
  }
  if (text.startsWith('-')) {
    isNegative = true;
    text = text.slice(1).trim();
  } else if (text.startsWith('+')) {
    text = text.slice(1).trim();
  }

  // Strip currency signs and spaces
  text = text.replace(/[$COPcop\s]/g, '');
  if (!text) return 0;

  const hasComma = text.includes(',');
  const hasDot = text.includes('.');

  let normalized = text;
  if (hasComma && hasDot) {
    const lastComma = text.lastIndexOf(',');
    const lastDot = text.lastIndexOf('.');
    if (lastComma > lastDot) {
      // European/Colombian style: 1.234.567,89
      normalized = text.replace(/\./g, '').replace(',', '.');
    } else {
      // US style: 1,234,567.89
      normalized = text.replace(/,/g, '');
    }
  } else if (hasComma) {
    const parts = text.split(',');
    if (parts.length > 2 || (parts.length === 2 && parts[1].length === 3 && parts[0].length <= 3)) {
      // Thousands commas: 1,234,567 or 250,000
      normalized = text.replace(/,/g, '');
    } else {
      // Decimal comma: 1234,50
      normalized = text.replace(',', '.');
    }
  } else if (hasDot) {
    const parts = text.split('.');
    if (parts.length > 2) {
      // Multiple dots => thousands separators: 1.234.567
      normalized = text.replace(/\./g, '');
    } else if (parts.length === 2 && parts[1].length === 3) {
      // Single dot with 3 trailing digits in Colombian COP (e.g. 150.000) => thousands separator
      normalized = text.replace(/\./g, '');
    }
  }

  const parsed = Number(normalized);
  if (!Number.isFinite(parsed)) return 0;
  return isNegative ? -parsed : parsed;
}

/**
 * Parses Excel date values (Date, Excel serial number, DD/MM/YYYY, YYYY-MM-DD).
 */
export function parseExcelDate(raw: unknown): { iso: string; display: string } {
  if (raw === null || raw === undefined || raw === '') {
    return { iso: '', display: '—' };
  }

  if (raw instanceof Date && !Number.isNaN(raw.getTime())) {
    const year = raw.getFullYear();
    const month = String(raw.getMonth() + 1).padStart(2, '0');
    const day = String(raw.getDate()).padStart(2, '0');
    const iso = `${year}-${month}-${day}`;
    return { iso, display: `${day}/${month}/${year}` };
  }

  if (typeof raw === 'number' && Number.isFinite(raw) && raw > 20000 && raw < 80000) {
    const parsed = XLSX.SSF.parse_date_code(raw);
    if (parsed && parsed.y && parsed.m && parsed.d) {
      const year = String(parsed.y).padStart(4, '0');
      const month = String(parsed.m).padStart(2, '0');
      const day = String(parsed.d).padStart(2, '0');
      const iso = `${year}-${month}-${day}`;
      return { iso, display: `${day}/${month}/${year}` };
    }
  }

  const text = String(raw).trim();
  if (!text) return { iso: '', display: '—' };

  // ISO YYYY-MM-DD or YYYY/MM/DD
  const isoMatch = /^(\d{4})[-/](\d{1,2})[-/](\d{1,2})/.exec(text);
  if (isoMatch) {
    const y = isoMatch[1];
    const m = isoMatch[2].padStart(2, '0');
    const d = isoMatch[3].padStart(2, '0');
    const iso = `${y}-${m}-${d}`;
    return { iso, display: formatDateCO(iso) };
  }

  // DD/MM/YYYY or DD-MM-YYYY
  const dmyMatch = /^(\d{1,2})[-/](\d{1,2})[-/](\d{2,4})/.exec(text);
  if (dmyMatch) {
    const d = dmyMatch[1].padStart(2, '0');
    const m = dmyMatch[2].padStart(2, '0');
    const y = dmyMatch[3].length === 2 ? `20${dmyMatch[3]}` : dmyMatch[3];
    const iso = `${y}-${m}-${d}`;
    return { iso, display: `${d}/${m}/${y}` };
  }

  return { iso: text, display: text };
}

export function cleanText(raw: unknown): string {
  if (raw === null || raw === undefined) return '';
  return String(raw).replace(/\s+/g, ' ').trim();
}

export function isValidProjectCode(code: string): boolean {
  const trimmed = code.trim();
  if (!trimmed) return false;
  if (/^0+(\.0+)?$/.test(trimmed)) return false;
  const lower = trimmed.toLowerCase();
  if (lower === 'null' || lower === 'undefined' || lower === 'n/a' || lower === 'na' || lower === '-') {
    return false;
  }
  return true;
}

/**
 * Deterministic 64-bit FNV-1a hex hash for duplicate detection across imports.
 */
function fnv1aHex(input: string): string {
  let h1 = 0x811c9dc5;
  let h2 = 0x811c9dc5;
  for (let i = 0; i < input.length; i++) {
    const ch = input.charCodeAt(i);
    h1 ^= ch;
    h1 = Math.imul(h1, 0x01000193);
    h2 ^= ch ^ (i & 0xff);
    h2 = Math.imul(h2, 0x01000193);
  }
  return (h1 >>> 0).toString(16).padStart(8, '0') + (h2 >>> 0).toString(16).padStart(8, '0');
}

type CanonicalField =
  | 'proyecto'
  | 'nombreProyecto'
  | 'valorOrden'
  | 'saldoActual'
  | 'devoluciones'
  | 'fecha'
  | 'unidadEjecutora'
  | 'sector'
  | 'nombreSector'
  | 'programa'
  | 'nombrePrograma'
  | 'subprograma'
  | 'producto'
  | 'nombreProducto'
  | 'articulo'
  | 'codigo'
  | 'fuenteRecurso'
  | 'identificacion'
  | 'tercero'
  | 'objeto';

const HEADER_ALIASES: Record<string, CanonicalField> = {
  proyecto: 'proyecto',
  codigoproyecto: 'proyecto',
  numeroproyecto: 'proyecto',
  noproyecto: 'proyecto',
  nroproyecto: 'proyecto',
  idproyecto: 'proyecto',

  nombreproyecto: 'nombreProyecto',
  nombredelproyecto: 'nombreProyecto',
  descripcionproyecto: 'nombreProyecto',

  valororden: 'valorOrden',
  vrorden: 'valorOrden',
  valordelaorden: 'valorOrden',
  valorejecutado: 'valorOrden',

  saldoactual: 'saldoActual',
  saldo: 'saldoActual',

  devoluciones: 'devoluciones',
  devolucion: 'devoluciones',

  fecha: 'fecha',
  fechaorden: 'fecha',
  fechamovimiento: 'fecha',

  unidadejecutora: 'unidadEjecutora',
  nombreunidadejecutora: 'unidadEjecutora',
  dependencia: 'unidadEjecutora',

  sector: 'sector',
  codigosector: 'sector',

  nombresector: 'nombreSector',
  nombredelsector: 'nombreSector',

  programa: 'programa',
  codigoprograma: 'programa',

  nombreprograma: 'nombrePrograma',
  nombredelprograma: 'nombrePrograma',

  subprograma: 'subprograma',
  nombresubprograma: 'subprograma',

  producto: 'producto',
  codigoproducto: 'producto',

  nombreproducto: 'nombreProducto',
  nombredelproducto: 'nombreProducto',

  articulo: 'articulo',
  articulopresupuestal: 'articulo',

  codigo: 'codigo',
  codigomovimiento: 'codigo',
  rubro: 'codigo',

  fuentedelrecurso: 'fuenteRecurso',
  fuenterecurso: 'fuenteRecurso',
  fuentederecursos: 'fuenteRecurso',
  fuentederecurso: 'fuenteRecurso',
  fuente: 'fuenteRecurso',

  identificacion: 'identificacion',
  nit: 'identificacion',
  cedula: 'identificacion',
  documento: 'identificacion',

  tercero: 'tercero',
  nombretercero: 'tercero',
  beneficiario: 'tercero',

  objeto: 'objeto',
  concepto: 'objeto',
  detalle: 'objeto',
};

export function aggregateProjectsFromRecords(records: ExecutionRecord[]): {
  projects: AggregatedProjectSummary[];
  validProjectCount: number;
  excludedRecordsCount: number;
  totalExecuted: number;
} {
  const projectMap = new Map<string, AggregatedProjectSummary>();
  let excludedRecordsCount = 0;
  let totalExecuted = 0;

  for (const rec of records) {
    if (rec.isExcludedProject || !isValidProjectCode(rec.proyecto)) {
      excludedRecordsCount += 1;
      continue;
    }

    totalExecuted += rec.valorOrden;
    const key = rec.proyecto.trim();
    const existing = projectMap.get(key);

    if (!existing) {
      projectMap.set(key, {
        proyecto: key,
        nombreProyecto: rec.nombreProyecto,
        totalExecuted: rec.valorOrden,
        recordCount: 1,
        totalSaldoActual: rec.saldoActual,
        totalDevoluciones: rec.devoluciones,
        unidadEjecutora: rec.unidadEjecutora,
        sector: rec.sector,
        nombreSector: rec.nombreSector,
        programa: rec.programa,
        nombrePrograma: rec.nombrePrograma,
        subprograma: rec.subprograma,
        producto: rec.producto,
        nombreProducto: rec.nombreProducto,
        searchCodeNorm: normalizeSearchText(key),
        searchNameNorm: normalizeSearchText(rec.nombreProyecto),
      });
    } else {
      existing.totalExecuted += rec.valorOrden;
      existing.recordCount += 1;
      existing.totalSaldoActual += rec.saldoActual;
      existing.totalDevoluciones += rec.devoluciones;
      if (!existing.nombreProyecto && rec.nombreProyecto) {
        existing.nombreProyecto = rec.nombreProyecto;
        existing.searchNameNorm = normalizeSearchText(rec.nombreProyecto);
      }
      if (!existing.unidadEjecutora && rec.unidadEjecutora) existing.unidadEjecutora = rec.unidadEjecutora;
      if (!existing.sector && rec.sector) existing.sector = rec.sector;
      if (!existing.nombreSector && rec.nombreSector) existing.nombreSector = rec.nombreSector;
      if (!existing.programa && rec.programa) existing.programa = rec.programa;
      if (!existing.nombrePrograma && rec.nombrePrograma) existing.nombrePrograma = rec.nombrePrograma;
      if (!existing.subprograma && rec.subprograma) existing.subprograma = rec.subprograma;
      if (!existing.producto && rec.producto) existing.producto = rec.producto;
      if (!existing.nombreProducto && rec.nombreProducto) existing.nombreProducto = rec.nombreProducto;
    }
  }

  const projects = Array.from(projectMap.values());
  return {
    projects,
    validProjectCount: projects.length,
    excludedRecordsCount,
    totalExecuted,
  };
}

export function parseExecutionExcelBuffer(buffer: ArrayBuffer, fileName: string): ImportParseResult {
  const workbook = XLSX.read(buffer, { type: 'array', cellDates: true });
  const sheetNames = workbook.SheetNames;

  // Strictly ignore RESUMEN; locate "EJECUCIÓN TODOS" (or accent-stripped fallback)
  const targetSheetName = sheetNames.find((name) => {
    const norm = name
      .trim()
      .toUpperCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '');
    return norm === 'EJECUCION TODOS';
  });

  if (!targetSheetName) {
    throw new Error(
      `No se encontró la hoja "EJECUCIÓN TODOS" en el archivo "${fileName}". Hojas detectadas: ${sheetNames.join(', ')}. (La hoja "RESUMEN" se omite por diseño).`
    );
  }

  const ignoredSheets = sheetNames.filter((s) => s !== targetSheetName);
  const worksheet = workbook.Sheets[targetSheetName];

  // Read as 2D array first to preserve exact header order and handle every column cleanly
  const rows = XLSX.utils.sheet_to_json<unknown[]>(worksheet, {
    header: 1,
    defval: '',
    raw: true,
    blankrows: false,
  });

  if (rows.length < 2) {
    throw new Error(`La hoja "${targetSheetName}" no contiene registros de ejecución.`);
  }

  const rawHeaders = (rows[0] || []).map((cell, idx) => {
    const h = cleanText(cell);
    return h || `Columna_${idx + 1}`;
  });

  const columnMap = new Map<number, CanonicalField>();
  const usedFields = new Set<CanonicalField>();

  rawHeaders.forEach((header, idx) => {
    const norm = normalizeHeaderKey(header);
    const mapped = HEADER_ALIASES[norm];
    if (mapped && !usedFields.has(mapped)) {
      columnMap.set(idx, mapped);
      usedFields.add(mapped);
    }
  });

  if (!usedFields.has('proyecto') || !usedFields.has('valorOrden')) {
    throw new Error(
      `La hoja "${targetSheetName}" debe incluir las columnas "Proyecto" y "Valor Orden". Columnas encontradas: ${rawHeaders.join(', ')}`
    );
  }

  const occurrenceCounter = new Map<string, number>();
  const records: ExecutionRecord[] = [];

  for (let r = 1; r < rows.length; r++) {
    const row = rows[r];
    if (!Array.isArray(row)) continue;

    // Skip completely blank trailing rows
    const hasAnyContent = row.some((cell) => cell !== '' && cell !== null && cell !== undefined);
    if (!hasAnyContent) continue;

    const record: ExecutionRecord = {
      rowHash: '',
      rowIndex: r,
      proyecto: '',
      nombreProyecto: '',
      valorOrden: 0,
      saldoActual: 0,
      devoluciones: 0,
      fecha: '',
      fechaDisplay: '—',
      unidadEjecutora: '',
      sector: '',
      nombreSector: '',
      programa: '',
      nombrePrograma: '',
      subprograma: '',
      producto: '',
      nombreProducto: '',
      articulo: '',
      codigo: '',
      fuenteRecurso: '',
      identificacion: '',
      tercero: '',
      objeto: '',
      isExcludedProject: false,
    };

    const rawExtra: Record<string, string | number | null> = {};
    const hashParts: string[] = [];

    for (let c = 0; c < rawHeaders.length; c++) {
      const cellValue = c < row.length ? row[c] : '';
      const mappedField = columnMap.get(c);

      if (cellValue instanceof Date) {
        hashParts.push(cellValue.toISOString().slice(0, 10));
      } else {
        hashParts.push(String(cellValue ?? '').trim());
      }

      if (mappedField) {
        switch (mappedField) {
          case 'valorOrden':
            record.valorOrden = parseNumericValue(cellValue);
            break;
          case 'saldoActual':
            record.saldoActual = parseNumericValue(cellValue);
            break;
          case 'devoluciones':
            record.devoluciones = parseNumericValue(cellValue);
            break;
          case 'fecha': {
            const parsedDate = parseExcelDate(cellValue);
            record.fecha = parsedDate.iso;
            record.fechaDisplay = parsedDate.display;
            break;
          }
          case 'proyecto':
            record.proyecto = cleanText(cellValue);
            break;
          case 'nombreProyecto':
            record.nombreProyecto = cleanText(cellValue);
            break;
          case 'unidadEjecutora':
            record.unidadEjecutora = cleanText(cellValue);
            break;
          case 'sector':
            record.sector = cleanText(cellValue);
            break;
          case 'nombreSector':
            record.nombreSector = cleanText(cellValue);
            break;
          case 'programa':
            record.programa = cleanText(cellValue);
            break;
          case 'nombrePrograma':
            record.nombrePrograma = cleanText(cellValue);
            break;
          case 'subprograma':
            record.subprograma = cleanText(cellValue);
            break;
          case 'producto':
            record.producto = cleanText(cellValue);
            break;
          case 'nombreProducto':
            record.nombreProducto = cleanText(cellValue);
            break;
          case 'articulo':
            record.articulo = cleanText(cellValue);
            break;
          case 'codigo':
            record.codigo = cleanText(cellValue);
            break;
          case 'fuenteRecurso':
            record.fuenteRecurso = cleanText(cellValue);
            break;
          case 'identificacion':
            record.identificacion = cleanText(cellValue);
            break;
          case 'tercero':
            record.tercero = cleanText(cellValue);
            break;
          case 'objeto':
            record.objeto = cleanText(cellValue);
            break;
        }
      } else {
        const headerName = rawHeaders[c];
        if (cellValue !== '' && cellValue !== null && cellValue !== undefined) {
          if (cellValue instanceof Date) {
            rawExtra[headerName] = parseExcelDate(cellValue).display;
          } else if (typeof cellValue === 'number') {
            rawExtra[headerName] = Number.isFinite(cellValue) ? cellValue : null;
          } else {
            rawExtra[headerName] = cleanText(cellValue);
          }
        }
      }
    }

    if (Object.keys(rawExtra).length > 0) {
      record.rawExtra = rawExtra;
    }

    record.isExcludedProject = !isValidProjectCode(record.proyecto);

    // Occurrence-indexed deterministic hash: preserves genuine duplicate rows in the same Excel
    // while preventing duplicate imports when the same Excel or overlapping records are re-imported.
    const baseHash = fnv1aHex(hashParts.join('|'));
    const occ = (occurrenceCounter.get(baseHash) || 0) + 1;
    occurrenceCounter.set(baseHash, occ);
    record.rowHash = `${baseHash}_${occ}`;

    records.push(record);
  }

  const aggregated = aggregateProjectsFromRecords(records);

  return {
    fileName,
    sheetName: targetSheetName,
    ignoredSheets,
    detectedColumnsCount: rawHeaders.length,
    detectedHeaders: rawHeaders,
    records,
    projects: aggregated.projects,
    totalRecords: records.length,
    validProjectCount: aggregated.validProjectCount,
    excludedRecordsCount: aggregated.excludedRecordsCount,
    totalExecuted: aggregated.totalExecuted,
  };
}
