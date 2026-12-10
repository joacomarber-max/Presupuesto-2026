import { useDeferredValue, useEffect, useMemo, useState } from 'react';
import {
  onAuthStateChanged,
  signInWithPopup,
  signOut,
  User,
} from 'firebase/auth';
import {
  CheckCircle2,
  Database,
  FileSpreadsheet,
  FolderOpen,
  LogIn,
  LogOut,
  Trash2,
  Upload,
} from 'lucide-react';
import { ErrorBoundary } from './components/ErrorBoundary';
import { ExcelImportModal } from './components/ExcelImportModal';
import { KpiHeaderStrip } from './components/KpiHeaderStrip';
import { ProjectDetailModal } from './components/ProjectDetailModal';
import { ProjectsTable } from './components/ProjectsTable';
import { SearchAndFilterBar } from './components/SearchAndFilterBar';
import { aggregateProjectsFromRecords } from './lib/excelParser';
import { exportProjectsToExcel } from './lib/exporters';
import { auth, googleProvider } from './lib/firebase';
import {
  createDatasetInFirestore,
  deleteDatasetFromFirestore,
  ensureUserProfile,
  listUserDatasets,
  loadDatasetData,
  mergeIntoExistingDataset,
  SaveDatasetProgress,
} from './lib/firestoreService';
import { formatCOP, formatIntegerCO, normalizeSearchText } from './lib/formatters';
import {
  AggregatedProjectSummary,
  BudgetDatasetMeta,
  ExecutionRecord,
  FilterState,
  ImportParseResult,
} from './types/budget';

const INITIAL_FILTERS: FilterState = {
  searchQuery: '',
  numeroProyecto: '',
  unidadEjecutora: '',
  sector: '',
  programa: '',
  fuenteRecurso: '',
  tercero: '',
  fechaDesde: '',
  fechaHasta: '',
  sortBy: 'valor_desc',
};

function DashboardApp() {
  const [authReady, setAuthReady] = useState(false);
  const [user, setUser] = useState<User | null>(null);
  const [authLoading, setAuthLoading] = useState(false);

  const [datasets, setDatasets] = useState<BudgetDatasetMeta[]>([]);
  const [activeDataset, setActiveDataset] = useState<BudgetDatasetMeta | null>(null);
  const [records, setRecords] = useState<ExecutionRecord[]>([]);
  const [preAggregatedProjects, setPreAggregatedProjects] = useState<AggregatedProjectSummary[]>([]);

  const [loadingData, setLoadingData] = useState(false);
  const [statusNotice, setStatusNotice] = useState<{
    type: 'success' | 'error' | 'info';
    text: string;
  } | null>(null);

  const [filters, setFilters] = useState<FilterState>(INITIAL_FILTERS);
  const [showSecondaryFilters, setShowSecondaryFilters] = useState(false);
  const [selectedProject, setSelectedProject] = useState<AggregatedProjectSummary | null>(null);
  const [isImportOpen, setIsImportOpen] = useState(false);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const deferredSearch = useDeferredValue(filters.searchQuery);

  // Auth Readiness Gate
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (currentUser) => {
      setUser(currentUser);
      setAuthReady(true);
    });
    return unsub;
  }, []);

  // Load user's Firestore datasets only after authReady & user authenticated
  useEffect(() => {
    if (!authReady) return;
    if (!user) {
      setDatasets([]);
      return;
    }

    let cancelled = false;
    const bootstrapUser = async () => {
      setLoadingData(true);
      try {
        await ensureUserProfile(user);
        const list = await listUserDatasets(user.uid);
        if (cancelled) return;
        setDatasets(list);

        if (list.length > 0) {
          const target = list.find((d) => d.status === 'ready') || list[0];
          setActiveDataset(target);
          const loaded = await loadDatasetData(target.id, user.uid);
          if (cancelled) return;
          setRecords(loaded.records);
          setPreAggregatedProjects(
            loaded.projects.length > 0
              ? loaded.projects
              : aggregateProjectsFromRecords(loaded.records).projects
          );
        }
      } catch (err) {
        if (!cancelled) {
          setStatusNotice({
            type: 'error',
            text:
              err instanceof Error
                ? 'Error al consultar la base de datos Firestore. Verifica tus permisos o conexión.'
                : 'Error inesperado al cargar datos.',
          });
        }
      } finally {
        if (!cancelled) setLoadingData(false);
      }
    };

    void bootstrapUser();
    return () => {
      cancelled = true;
    };
  }, [authReady, user]);

  const handleGoogleSignIn = async () => {
    setAuthLoading(true);
    setStatusNotice(null);
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (err) {
      setStatusNotice({
        type: 'error',
        text:
          err instanceof Error
            ? `No se pudo iniciar sesión: ${err.message}`
            : 'No se pudo iniciar sesión con Google.',
      });
    } finally {
      setAuthLoading(false);
    }
  };

  const handleSignOut = async () => {
    await signOut(auth);
    setActiveDataset(null);
    setRecords([]);
    setPreAggregatedProjects([]);
    setFilters(INITIAL_FILTERS);
    setSelectedProject(null);
  };

  const handleSwitchDataset = async (ds: BudgetDatasetMeta) => {
    if (!user) return;
    setLoadingData(true);
    setSelectedProject(null);
    setFilters(INITIAL_FILTERS);
    try {
      setActiveDataset(ds);
      const loaded = await loadDatasetData(ds.id, user.uid);
      setRecords(loaded.records);
      setPreAggregatedProjects(
        loaded.projects.length > 0
          ? loaded.projects
          : aggregateProjectsFromRecords(loaded.records).projects
      );
    } finally {
      setLoadingData(false);
    }
  };

  const handleDeleteDataset = async (datasetId: string) => {
    if (!user) return;
    setLoadingData(true);
    try {
      await deleteDatasetFromFirestore(datasetId, user.uid);
      const remaining = datasets.filter((d) => d.id !== datasetId);
      setDatasets(remaining);
      setConfirmDeleteId(null);

      if (activeDataset?.id === datasetId) {
        if (remaining.length > 0) {
          await handleSwitchDataset(remaining[0]);
        } else {
          setActiveDataset(null);
          setRecords([]);
          setPreAggregatedProjects([]);
        }
      }
      setStatusNotice({
        type: 'info',
        text: 'Conjunto de datos eliminado correctamente de Firestore.',
      });
    } finally {
      setLoadingData(false);
    }
  };

  const handleConfirmImport = async (params: {
    parsed: ImportParseResult;
    year: number;
    datasetName: string;
    mode: 'new' | 'merge';
    targetDatasetId?: string;
    onProgress: (p: SaveDatasetProgress) => void;
  }) => {
    const { parsed, year, datasetName, mode, targetDatasetId, onProgress } = params;

    // Local session mode if user has not signed in yet
    if (!user) {
      const localMeta: BudgetDatasetMeta = {
        id: `local_${year}`,
        ownerId: 'local',
        year,
        name: datasetName,
        fileName: parsed.fileName,
        sheetName: parsed.sheetName,
        totalRecords: parsed.totalRecords,
        validProjectCount: parsed.validProjectCount,
        excludedRecordsCount: parsed.excludedRecordsCount,
        totalExecuted: parsed.totalExecuted,
        rawChunkCount: 1,
        summaryChunkCount: 1,
        status: 'ready',
      };
      setActiveDataset(localMeta);
      setRecords(parsed.records);
      setPreAggregatedProjects(parsed.projects);
      setFilters(INITIAL_FILTERS);
      setStatusNotice({
        type: 'success',
        text: `Archivo "${parsed.fileName}" cargado en memoria (${formatIntegerCO(parsed.totalRecords)} registros y ${formatIntegerCO(parsed.validProjectCount)} proyectos válidos). Inicia sesión con Google para guardarlo permanentemente en Firestore.`,
      });
      return {};
    }

    if (mode === 'merge' && targetDatasetId) {
      const targetMeta = datasets.find((d) => d.id === targetDatasetId) || activeDataset;
      if (targetMeta) {
        let baseRecords = records;
        if (activeDataset?.id !== targetMeta.id) {
          const loaded = await loadDatasetData(targetMeta.id, user.uid);
          baseRecords = loaded.records;
        }
        const mergeResult = await mergeIntoExistingDataset({
          uid: user.uid,
          existingMeta: targetMeta,
          existingRecords: baseRecords,
          incomingRecords: parsed.records,
          newFileName: parsed.fileName,
          sheetName: parsed.sheetName,
          onProgress,
        });
        setActiveDataset(mergeResult.updatedMeta);
        setRecords(mergeResult.combinedRecords);
        setPreAggregatedProjects(mergeResult.combinedProjects);
        setDatasets((prev) =>
          prev.map((d) => (d.id === mergeResult.updatedMeta.id ? mergeResult.updatedMeta : d))
        );
        setStatusNotice({
          type: 'success',
          text: `Actualización sin duplicados completada: ${formatIntegerCO(mergeResult.newRowsAdded)} registros nuevos agregados, ${formatIntegerCO(mergeResult.duplicateRowsSkipped)} registros duplicados omitidos.`,
        });
        return {
          newRowsAdded: mergeResult.newRowsAdded,
          duplicateRowsSkipped: mergeResult.duplicateRowsSkipped,
        };
      }
    }

    const createdMeta = await createDatasetInFirestore({
      uid: user.uid,
      year,
      name: datasetName,
      fileName: parsed.fileName,
      sheetName: parsed.sheetName,
      records: parsed.records,
      projects: parsed.projects,
      totalExecuted: parsed.totalExecuted,
      validProjectCount: parsed.validProjectCount,
      excludedRecordsCount: parsed.excludedRecordsCount,
      onProgress,
    });

    setDatasets((prev) => [createdMeta, ...prev]);
    setActiveDataset(createdMeta);
    setRecords(parsed.records);
    setPreAggregatedProjects(parsed.projects);
    setFilters(INITIAL_FILTERS);
    setStatusNotice({
      type: 'success',
      text: `Importación guardada en Firestore: ${formatIntegerCO(parsed.totalRecords)} registros conservados y ${formatIntegerCO(parsed.validProjectCount)} proyectos identificados.`,
    });
    return { newRowsAdded: parsed.totalRecords, duplicateRowsSkipped: 0 };
  };

  // Extract unique secondary filter dropdown options from dataset
  const filterOptions = useMemo(() => {
    const proyectosMap = new Map<string, string>();
    const unidades = new Set<string>();
    const sectores = new Set<string>();
    const programas = new Set<string>();
    const fuentes = new Set<string>();

    for (const r of records) {
      if (r.isExcludedProject) continue;
      const code = r.proyecto.trim();
      if (code && !proyectosMap.has(code)) {
        proyectosMap.set(code, r.nombreProyecto || '');
      } else if (code && !proyectosMap.get(code) && r.nombreProyecto) {
        proyectosMap.set(code, r.nombreProyecto);
      }
      if (r.unidadEjecutora) unidades.add(r.unidadEjecutora);
      const sectorLabel = [r.sector, r.nombreSector].filter(Boolean).join(' - ');
      if (sectorLabel) sectores.add(sectorLabel);
      const progLabel = [r.programa, r.nombrePrograma].filter(Boolean).join(' - ');
      if (progLabel) programas.add(progLabel);
      if (r.fuenteRecurso) fuentes.add(r.fuenteRecurso);
    }

    const collator = new Intl.Collator('es-CO');
    const numericCollator = new Intl.Collator('es-CO', { numeric: true, sensitivity: 'base' });
    return {
      proyectos: Array.from(proyectosMap.entries())
        .map(([code, name]) => ({ code, name }))
        .sort((a, b) => numericCollator.compare(a.code, b.code)),
      unidades: Array.from(unidades).sort(collator.compare),
      sectores: Array.from(sectores).sort(collator.compare),
      programas: Array.from(programas).sort(collator.compare),
      fuentes: Array.from(fuentes).sort(collator.compare),
    };
  }, [records]);

  const activeSecondaryCount = useMemo(() => {
    let count = 0;
    if (filters.numeroProyecto) count++;
    if (filters.unidadEjecutora) count++;
    if (filters.sector) count++;
    if (filters.programa) count++;
    if (filters.fuenteRecurso) count++;
    if (filters.tercero.trim()) count++;
    if (filters.fechaDesde) count++;
    if (filters.fechaHasta) count++;
    return count;
  }, [filters]);

  const hasAnyFilter = activeSecondaryCount > 0 || filters.searchQuery.trim().length > 0;

  // Apply secondary filters on original execution records first so totals update accurately
  const secondaryFilteredRecords = useMemo(() => {
    if (activeSecondaryCount === 0) {
      return records.filter((r) => !r.isExcludedProject);
    }

    const terceroNorm = normalizeSearchText(filters.tercero);
    return records.filter((r) => {
      if (r.isExcludedProject) return false;
      if (filters.numeroProyecto && r.proyecto.trim() !== filters.numeroProyecto) {
        return false;
      }
      if (filters.unidadEjecutora && r.unidadEjecutora !== filters.unidadEjecutora) {
        return false;
      }
      if (filters.sector) {
        const label = [r.sector, r.nombreSector].filter(Boolean).join(' - ');
        if (label !== filters.sector) return false;
      }
      if (filters.programa) {
        const label = [r.programa, r.nombrePrograma].filter(Boolean).join(' - ');
        if (label !== filters.programa) return false;
      }
      if (filters.fuenteRecurso && r.fuenteRecurso !== filters.fuenteRecurso) {
        return false;
      }
      if (terceroNorm) {
        const hay = normalizeSearchText(`${r.tercero} ${r.identificacion}`);
        if (!hay.includes(terceroNorm)) return false;
      }
      if (filters.fechaDesde && (!r.fecha || r.fecha < filters.fechaDesde)) {
        return false;
      }
      if (filters.fechaHasta && (!r.fecha || r.fecha > filters.fechaHasta)) {
        return false;
      }
      return true;
    });
  }, [records, activeSecondaryCount, filters]);

  // Aggregate projects from filtered records (or use pre-aggregated when no secondary filters active)
  const aggregatedBase = useMemo(() => {
    if (activeSecondaryCount === 0 && preAggregatedProjects.length > 0) {
      return preAggregatedProjects;
    }
    return aggregateProjectsFromRecords(secondaryFilteredRecords).projects;
  }, [activeSecondaryCount, preAggregatedProjects, secondaryFilteredRecords]);

  // Apply real-time search query & sorting
  const filteredAndSortedProjects = useMemo(() => {
    const normQuery = normalizeSearchText(deferredSearch);
    const tokens = normQuery ? normQuery.split(' ').filter(Boolean) : [];

    let matched: Array<{ project: AggregatedProjectSummary; rank: number }>;

    if (tokens.length === 0) {
      matched = aggregatedBase.map((project) => ({ project, rank: 0 }));
    } else {
      matched = [];
      for (const project of aggregatedBase) {
        if (project.searchCodeNorm === normQuery) {
          matched.push({ project, rank: 0 });
        } else if (project.searchCodeNorm.startsWith(normQuery)) {
          matched.push({ project, rank: 1 });
        } else if (project.searchCodeNorm.includes(normQuery)) {
          matched.push({ project, rank: 2 });
        } else if (tokens.every((t) => project.searchNameNorm.includes(t))) {
          matched.push({ project, rank: 3 });
        }
      }
    }

    const collator = new Intl.Collator('es-CO', { numeric: true, sensitivity: 'base' });
    matched.sort((a, b) => {
      if (tokens.length > 0 && a.rank !== b.rank) {
        return a.rank - b.rank;
      }
      switch (filters.sortBy) {
        case 'valor_desc':
          return b.project.totalExecuted - a.project.totalExecuted;
        case 'valor_asc':
          return a.project.totalExecuted - b.project.totalExecuted;
        case 'proyecto_asc':
          return collator.compare(a.project.proyecto, b.project.proyecto);
        case 'proyecto_desc':
          return collator.compare(b.project.proyecto, a.project.proyecto);
        case 'nombre_asc':
          return collator.compare(a.project.nombreProyecto, b.project.nombreProyecto);
        default:
          return 0;
      }
    });

    return matched.map((m) => m.project);
  }, [aggregatedBase, deferredSearch, filters.sortBy]);

  // Totals for displayed/filtered projects
  const filteredTotals = useMemo(() => {
    let executed = 0;
    let count = 0;
    for (const p of filteredAndSortedProjects) {
      executed += p.totalExecuted;
      count += p.recordCount;
    }
    return { executed, count };
  }, [filteredAndSortedProjects]);

  // Global dataset KPIs
  const datasetTotals = useMemo(() => {
    if (activeDataset && records.length === 0) {
      return {
        year: activeDataset.year,
        validProjects: activeDataset.validProjectCount,
        totalExecuted: activeDataset.totalExecuted,
        totalRecords: activeDataset.totalRecords,
        excludedRecords: activeDataset.excludedRecordsCount,
      };
    }
    const agg = aggregateProjectsFromRecords(records);
    return {
      year: activeDataset?.year || 2026,
      validProjects: agg.validProjectCount,
      totalExecuted: agg.totalExecuted,
      totalRecords: records.length,
      excludedRecords: agg.excludedRecordsCount,
    };
  }, [activeDataset, records]);

  // Movements for the currently open project dossier
  const selectedProjectMovements = useMemo(() => {
    if (!selectedProject) return { all: [] as ExecutionRecord[], filtered: [] as ExecutionRecord[] };
    const code = selectedProject.proyecto;
    const all = records.filter((r) => !r.isExcludedProject && r.proyecto.trim() === code);
    const filtered =
      activeSecondaryCount > 0
        ? secondaryFilteredRecords.filter((r) => r.proyecto.trim() === code)
        : all;
    return { all, filtered };
  }, [selectedProject, records, secondaryFilteredRecords, activeSecondaryCount]);

  const updateFilter = <K extends keyof FilterState>(key: K, value: FilterState[K]) => {
    setFilters((prev) => ({ ...prev, [key]: value }));
  };

  const clearFilters = () => {
    setFilters((prev) => ({ ...INITIAL_FILTERS, sortBy: prev.sortBy }));
  };

  const viewAllProjects = () => {
    setFilters(INITIAL_FILTERS);
    setShowSecondaryFilters(false);
  };

  const hasData = records.length > 0;

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 flex flex-col">
      {/* Top Bar Contract (3 zones) */}
      <header className="bg-[#0B2545] text-white border-b border-[#13315C] no-print">
        <div className="max-w-[1360px] mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-6">
          {/* Zone 1: Brand Title */}
          <div className="flex items-center gap-3 min-w-0">
            <span className="font-display font-bold text-sm sm:text-base tracking-tight text-white truncate">
              SISTEMA DE CONSULTA DE EJECUCIÓN DE PROYECTOS {datasetTotals.year}
            </span>
          </div>

          {/* Zone 2: Period / Dataset selector when datasets exist */}
          <nav className="hidden md:flex items-center gap-6 text-xs font-medium text-blue-100 shrink-0">
            {datasets.length > 0 && (
              <div className="flex items-center gap-2">
                <span className="text-blue-200/80 whitespace-nowrap">Período activo:</span>
                <select
                  value={activeDataset?.id || ''}
                  onChange={(e) => {
                    const found = datasets.find((d) => d.id === e.target.value);
                    if (found) void handleSwitchDataset(found);
                  }}
                  aria-label="Seleccionar período cargado"
                  className="bg-[#13315C] text-white border border-blue-400/30 rounded-lg px-2.5 py-1.5 text-xs focus:outline-none focus:ring-2 focus:ring-blue-400"
                >
                  {datasets.map((ds) => (
                    <option key={ds.id} value={ds.id}>
                      {ds.name} ({ds.year})
                    </option>
                  ))}
                </select>
              </div>
            )}
          </nav>

          {/* Zone 3: Primary Action + Auth */}
          <div className="flex items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={() => setIsImportOpen(true)}
              className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-semibold text-white bg-[#1D4ED8] hover:bg-[#2563EB] rounded-lg transition-colors whitespace-nowrap shrink-0"
            >
              <Upload className="w-3.5 h-3.5" />
              <span>{hasData ? 'Actualizar Excel' : 'Importar Excel'}</span>
            </button>

            {authReady && (
              user ? (
                <div className="flex items-center gap-2 pl-2 border-l border-white/15">
                  <span className="hidden sm:inline text-xs text-blue-100 max-w-[140px] truncate">
                    {user.displayName || user.email}
                  </span>
                  <button
                    type="button"
                    onClick={handleSignOut}
                    title="Cerrar sesión"
                    className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium text-blue-100 hover:text-white hover:bg-white/10 rounded-lg transition-colors whitespace-nowrap"
                  >
                    <LogOut className="w-3.5 h-3.5" />
                    <span className="hidden sm:inline">Salir</span>
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  disabled={authLoading}
                  onClick={handleGoogleSignIn}
                  className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-white bg-white/10 hover:bg-white/20 rounded-lg transition-colors whitespace-nowrap shrink-0"
                >
                  <LogIn className="w-3.5 h-3.5" />
                  <span>{authLoading ? 'Conectando...' : 'Conectar Google'}</span>
                </button>
              )
            )}
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 max-w-[1360px] w-full mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-8 space-y-6 no-print">
        {/* Status Banner */}
        {statusNotice && (
          <div
            className={`px-4 py-3 rounded-xl border text-xs sm:text-sm flex items-center justify-between gap-3 ${
              statusNotice.type === 'success'
                ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                : statusNotice.type === 'error'
                  ? 'bg-red-50 border-red-200 text-red-900'
                  : 'bg-blue-50 border-blue-200 text-blue-900'
            }`}
          >
            <div className="flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              <span>{statusNotice.text}</span>
            </div>
            <button
              type="button"
              onClick={() => setStatusNotice(null)}
              className="text-xs font-medium underline shrink-0"
            >
              Ocultar
            </button>
          </div>
        )}

        {/* Top KPI Cards */}
        <KpiHeaderStrip
          year={datasetTotals.year}
          totalProjects={datasetTotals.validProjects}
          filteredProjectsCount={filteredAndSortedProjects.length}
          totalExecuted={datasetTotals.totalExecuted}
          filteredExecuted={filteredTotals.executed}
          totalRecords={datasetTotals.totalRecords}
          filteredRecordsCount={filteredTotals.count}
          excludedRecordsCount={datasetTotals.excludedRecords}
          hasActiveFilters={hasAnyFilter}
        />

        {/* Loading State */}
        {loadingData ? (
          <div className="bg-white border border-slate-200 rounded-xl p-10 text-center space-y-3">
            <div className="w-8 h-8 border-2 border-[#1D4ED8] border-t-transparent rounded-full animate-spin mx-auto" />
            <p className="text-sm font-medium text-slate-700">
              Cargando registros presupuestales desde Firestore...
            </p>
          </div>
        ) : !hasData ? (
          /* Empty State prompting user to import "Ejecución Proyectos 2026.xlsx" without fabricating mock data */
          <section className="bg-white border border-slate-200 rounded-xl p-8 sm:p-12 text-center max-w-3xl mx-auto">
            <div className="w-12 h-12 rounded-xl bg-[#EFF6FF] text-[#1D4ED8] flex items-center justify-center mx-auto mb-4">
              <FileSpreadsheet className="w-6 h-6" />
            </div>
            <h1 className="text-xl sm:text-2xl font-bold text-[#0B2545] text-balance">
              Importa el archivo &ldquo;Ejecución Proyectos 2026.xlsx&rdquo; para iniciar
            </h1>
            <p className="text-sm text-slate-600 mt-2.5 max-w-xl mx-auto leading-relaxed">
              Todos los cálculos, totales por proyecto y movimientos provienen exclusivamente de la hoja{' '}
              <strong className="text-slate-900">EJECUCIÓN TODOS</strong> (conservando la totalidad de los registros originales y excluyendo el código 0 del listado principal).
            </p>

            <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
              <button
                type="button"
                onClick={() => setIsImportOpen(true)}
                className="inline-flex items-center gap-2 px-5 py-3 text-sm font-semibold text-white bg-[#0B2545] hover:bg-[#13315C] rounded-xl transition-colors"
              >
                <Upload className="w-4 h-4" />
                <span>Seleccionar archivo Excel (.xlsx)</span>
              </button>

              {authReady && !user && (
                <button
                  type="button"
                  disabled={authLoading}
                  onClick={handleGoogleSignIn}
                  className="inline-flex items-center gap-2 px-5 py-3 text-sm font-medium text-[#0B2545] bg-slate-100 hover:bg-slate-200/80 rounded-xl transition-colors"
                >
                  <Database className="w-4 h-4 text-[#1D4ED8]" />
                  <span>Conectar con Google para guardar en la nube</span>
                </button>
              )}
            </div>
          </section>
        ) : (
          /* Main Search, Filters & Project Results Table */
          <>
            <SearchAndFilterBar
              filters={filters}
              options={filterOptions}
              showSecondaryFilters={showSecondaryFilters}
              onToggleSecondaryFilters={() => setShowSecondaryFilters((s) => !s)}
              onUpdateFilter={updateFilter}
              onClearFilters={clearFilters}
              onViewAllProjects={viewAllProjects}
              activeSecondaryCount={activeSecondaryCount}
              hasAnyFilter={hasAnyFilter}
            />

            <ProjectsTable
              projects={filteredAndSortedProjects}
              totalFilteredExecuted={filteredTotals.executed}
              totalFilteredRecords={filteredTotals.count}
              sortBy={filters.sortBy}
              onSortChange={(sort) => updateFilter('sortBy', sort)}
              onSelectProject={(proj) => setSelectedProject(proj)}
              onExportExcel={() =>
                exportProjectsToExcel(filteredAndSortedProjects, {
                  year: datasetTotals.year,
                  totalExecuted: filteredTotals.executed,
                  totalRecords: filteredTotals.count,
                  filterLabel: hasAnyFilter ? 'Resultados filtrados' : 'Todos los proyectos',
                })
              }
              onClearFilters={viewAllProjects}
              hasAnyFilter={hasAnyFilter}
            />

            {/* Dataset Management Strip */}
            {activeDataset && (
              <div className="bg-white border border-slate-200 rounded-xl px-5 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs text-slate-600">
                <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
                  <span className="inline-flex items-center gap-1.5 font-medium text-slate-800">
                    <FolderOpen className="w-4 h-4 text-[#1D4ED8]" />
                    Fuente actual: {activeDataset.fileName}
                  </span>
                  <span>Hoja: {activeDataset.sheetName}</span>
                  <span className="font-mono-tabular">
                    {formatIntegerCO(datasetTotals.totalRecords)} registros ·{' '}
                    {formatCOP(datasetTotals.totalExecuted)}
                  </span>
                </div>

                {user && activeDataset.ownerId === user.uid && (
                  <div className="flex items-center gap-2 shrink-0">
                    {confirmDeleteId === activeDataset.id ? (
                      <>
                        <span className="text-red-700 font-medium">¿Eliminar este período?</span>
                        <button
                          type="button"
                          onClick={() => void handleDeleteDataset(activeDataset.id)}
                          className="px-2.5 py-1 bg-red-600 text-white rounded font-medium hover:bg-red-700"
                        >
                          Sí, eliminar
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(null)}
                          className="px-2.5 py-1 bg-slate-100 text-slate-700 rounded hover:bg-slate-200"
                        >
                          Cancelar
                        </button>
                      </>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteId(activeDataset.id)}
                        className="inline-flex items-center gap-1 text-slate-500 hover:text-red-700 transition-colors"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        <span>Eliminar carga</span>
                      </button>
                    )}
                  </div>
                )}
              </div>
            )}
          </>
        )}
      </main>

      {/* Ficha Detallada del Proyecto */}
      {selectedProject && (
        <ProjectDetailModal
          project={selectedProject}
          allProjectMovements={selectedProjectMovements.all}
          filteredProjectMovements={selectedProjectMovements.filtered}
          hasActiveFilters={activeSecondaryCount > 0}
          year={datasetTotals.year}
          onClose={() => setSelectedProject(null)}
        />
      )}

      {/* Importar / Actualizar Excel Modal */}
      <ExcelImportModal
        isOpen={isImportOpen}
        onClose={() => setIsImportOpen(false)}
        existingDatasets={datasets}
        activeDataset={activeDataset}
        isAuthenticated={Boolean(user)}
        onConfirmImport={handleConfirmImport}
      />
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <DashboardApp />
    </ErrorBoundary>
  );
}
