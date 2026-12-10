export interface ExecutionRecord {
  rowHash: string;
  rowIndex: number;
  proyecto: string;
  nombreProyecto: string;
  valorOrden: number;
  saldoActual: number;
  devoluciones: number;
  fecha: string; // Normalized ISO YYYY-MM-DD when parseable, else raw string
  fechaDisplay: string; // DD/MM/YYYY or original string
  unidadEjecutora: string;
  sector: string;
  nombreSector: string;
  programa: string;
  nombrePrograma: string;
  subprograma: string;
  producto: string;
  nombreProducto: string;
  articulo: string;
  codigo: string;
  fuenteRecurso: string;
  identificacion: string;
  tercero: string;
  objeto: string;
  isExcludedProject: boolean;
  rawExtra?: Record<string, string | number | null>;
}

export interface AggregatedProjectSummary {
  proyecto: string;
  nombreProyecto: string;
  totalExecuted: number;
  recordCount: number;
  totalSaldoActual: number;
  totalDevoluciones: number;
  unidadEjecutora: string;
  sector: string;
  nombreSector: string;
  programa: string;
  nombrePrograma: string;
  subprograma: string;
  producto: string;
  nombreProducto: string;
  searchCodeNorm: string;
  searchNameNorm: string;
}

export interface BudgetDatasetMeta {
  id: string;
  ownerId: string;
  year: number;
  name: string;
  fileName: string;
  sheetName: string;
  totalRecords: number;
  validProjectCount: number;
  excludedRecordsCount: number;
  totalExecuted: number;
  rawChunkCount: number;
  summaryChunkCount: number;
  status: 'importing' | 'ready' | 'archived';
  createdAt?: unknown;
  updatedAt?: unknown;
}

export type SortOption =
  | 'valor_desc'
  | 'valor_asc'
  | 'proyecto_asc'
  | 'proyecto_desc'
  | 'nombre_asc';

export interface FilterState {
  searchQuery: string;
  numeroProyecto: string;
  unidadEjecutora: string;
  sector: string;
  programa: string;
  fuenteRecurso: string;
  tercero: string;
  fechaDesde: string;
  fechaHasta: string;
  sortBy: SortOption;
}

export interface ImportParseResult {
  fileName: string;
  sheetName: string;
  ignoredSheets: string[];
  detectedColumnsCount: number;
  detectedHeaders: string[];
  records: ExecutionRecord[];
  projects: AggregatedProjectSummary[];
  totalRecords: number;
  validProjectCount: number;
  excludedRecordsCount: number;
  totalExecuted: number;
  duplicateRowsSkipped?: number;
  newRowsAdded?: number;
}
