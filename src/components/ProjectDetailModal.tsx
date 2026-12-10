import { useEffect, useMemo, useState } from 'react';
import {
  FileDown,
  FileSpreadsheet,
  Printer,
  Search,
  X,
} from 'lucide-react';
import {
  exportProjectDetailToPDF,
  exportProjectMovementsToExcel,
} from '../lib/exporters';
import { formatCOP, formatIntegerCO, normalizeSearchText } from '../lib/formatters';
import { AggregatedProjectSummary, ExecutionRecord } from '../types/budget';

interface ProjectDetailModalProps {
  project: AggregatedProjectSummary;
  allProjectMovements: ExecutionRecord[];
  filteredProjectMovements: ExecutionRecord[];
  hasActiveFilters: boolean;
  year: number;
  onClose: () => void;
}

export function ProjectDetailModal({
  project,
  allProjectMovements,
  filteredProjectMovements,
  hasActiveFilters,
  year,
  onClose,
}: ProjectDetailModalProps) {
  const [movementScope, setMovementScope] = useState<'all' | 'filtered'>(
    hasActiveFilters ? 'filtered' : 'all'
  );
  const [movementSearch, setMovementSearch] = useState('');

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

  const baseMovements =
    movementScope === 'filtered' && hasActiveFilters
      ? filteredProjectMovements
      : allProjectMovements;

  const displayedMovements = useMemo(() => {
    const q = normalizeSearchText(movementSearch);
    if (!q) return baseMovements;
    const tokens = q.split(' ').filter(Boolean);
    return baseMovements.filter((m) => {
      const hay = normalizeSearchText(
        [
          m.fechaDisplay,
          m.articulo,
          m.codigo,
          m.fuenteRecurso,
          m.identificacion,
          m.tercero,
          m.objeto,
        ].join(' ')
      );
      return tokens.every((t) => hay.includes(t));
    });
  }, [baseMovements, movementSearch]);

  const scopeTotals = useMemo(() => {
    let valorOrden = 0;
    let saldoActual = 0;
    let devoluciones = 0;
    for (const m of displayedMovements) {
      valorOrden += m.valorOrden;
      saldoActual += m.saldoActual;
      devoluciones += m.devoluciones;
    }
    return { valorOrden, saldoActual, devoluciones };
  }, [displayedMovements]);

  const fullSummaryForExport = useMemo<AggregatedProjectSummary>(
    () => ({
      ...project,
      totalExecuted: scopeTotals.valorOrden,
      recordCount: displayedMovements.length,
      totalSaldoActual: scopeTotals.saldoActual,
      totalDevoluciones: scopeTotals.devoluciones,
    }),
    [project, scopeTotals, displayedMovements.length]
  );

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-[1px] flex items-start justify-center p-0 sm:p-4 md:p-6 overflow-y-auto print:static print:bg-white print:p-0"
      role="dialog"
      aria-modal="true"
      aria-labelledby="ficha-proyecto-titulo"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="bg-white w-full max-w-6xl sm:rounded-2xl border border-slate-200 shadow-xl overflow-hidden my-auto print-only-container">
        {/* Top Action Bar */}
        <div className="bg-[#0B2545] text-white px-5 py-4 flex flex-wrap items-center justify-between gap-3 no-print">
          <div className="flex items-center gap-3 min-w-0">
            <span className="text-xs font-medium text-blue-200 uppercase tracking-wider whitespace-nowrap">
              Ficha del Proyecto · {year}
            </span>
            <span className="text-slate-400" aria-hidden="true">
              /
            </span>
            <span className="font-mono-tabular font-semibold text-sm truncate">
              N° {project.proyecto}
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() =>
                exportProjectDetailToPDF(fullSummaryForExport, displayedMovements, year)
              }
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-[#1D4ED8] hover:bg-[#2563EB] text-white rounded-lg transition-colors whitespace-nowrap"
            >
              <FileDown className="w-3.5 h-3.5" />
              <span>Exportar a PDF</span>
            </button>

            <button
              type="button"
              onClick={() =>
                exportProjectMovementsToExcel(fullSummaryForExport, displayedMovements, year)
              }
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-[#15803D] hover:bg-[#166534] text-white rounded-lg transition-colors whitespace-nowrap"
            >
              <FileSpreadsheet className="w-3.5 h-3.5" />
              <span>Excel</span>
            </button>

            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-white/10 hover:bg-white/20 text-white rounded-lg transition-colors whitespace-nowrap"
            >
              <Printer className="w-3.5 h-3.5" />
              <span>Imprimir</span>
            </button>

            <button
              type="button"
              onClick={onClose}
              aria-label="Cerrar ficha del proyecto"
              className="p-1.5 text-blue-100 hover:text-white hover:bg-white/10 rounded-lg transition-colors"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Print-only Institutional Header */}
        <div className="hidden print:block px-6 pt-4 pb-2 border-b border-slate-300">
          <p className="text-xs font-semibold text-slate-600">
            SISTEMA DE CONSULTA DE EJECUCIÓN DE PROYECTOS {year}
          </p>
        </div>

        <div className="p-5 sm:p-7 space-y-6">
          {/* FIRST: Valor Total Ejecutado + Identificación del Proyecto (per §11 requirement) */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch border-b border-slate-200 pb-6">
            {/* Total Ejecutado Highlighted First */}
            <div className="lg:col-span-5 bg-emerald-50/70 border border-emerald-200 rounded-xl p-5 flex flex-col justify-between">
              <div>
                <p className="text-xs font-semibold text-[#15803D] uppercase tracking-wide">
                  Total ejecutado (Valor Orden)
                </p>
                <p className="text-3xl sm:text-4xl font-bold text-[#15803D] font-mono-tabular mt-2 tracking-tight">
                  {formatCOP(scopeTotals.valorOrden)}
                </p>
              </div>
              <div className="mt-4 pt-3 border-t border-emerald-200/80 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-700">
                <span>
                  Registros asociados:{' '}
                  <strong className="font-mono-tabular text-[#0B2545]">
                    {formatIntegerCO(displayedMovements.length)}
                  </strong>
                </span>
                <span className="font-mono-tabular text-slate-600">
                  Saldo actual: {formatCOP(scopeTotals.saldoActual)}
                </span>
              </div>
            </div>

            {/* Project Number & Full Name */}
            <div className="lg:col-span-7 flex flex-col justify-center">
              <div className="flex items-center gap-2 text-xs text-slate-500 mb-1.5">
                <span className="font-semibold text-[#0B2545]">Número del proyecto</span>
                <span aria-hidden="true">·</span>
                <span className="font-mono-tabular font-semibold text-[#1D4ED8] text-sm">
                  {project.proyecto}
                </span>
              </div>
              <h2
                id="ficha-proyecto-titulo"
                className="text-xl sm:text-2xl font-bold text-[#0B2545] leading-snug"
              >
                {project.nombreProyecto || 'Sin nombre registrado'}
              </h2>
              <div className="mt-3 flex flex-wrap items-center gap-x-5 gap-y-1 text-xs text-slate-600">
                <span>
                  Devoluciones acumuladas:{' '}
                  <strong className="font-mono-tabular text-slate-800">
                    {formatCOP(scopeTotals.devoluciones)}
                  </strong>
                </span>
                {hasActiveFilters && (
                  <span className="text-[#1D4ED8] font-medium">
                    Total completo del proyecto ({formatIntegerCO(allProjectMovements.length)} reg.):{' '}
                    <span className="font-mono-tabular">
                      {formatCOP(
                        allProjectMovements.reduce((sum, item) => sum + item.valorOrden, 0)
                      )}
                    </span>
                  </span>
                )}
              </div>
            </div>
          </div>

          {/* Institutional Classification Details (§5) */}
          <div>
            <h3 className="text-xs font-semibold text-slate-500 uppercase tracking-wider mb-3">
              Clasificación presupuestal y administrativa
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-x-6 gap-y-4 bg-slate-50 border border-slate-200 rounded-xl p-4 sm:p-5 text-sm">
              <div>
                <dt className="text-xs font-medium text-slate-500">Unidad ejecutora</dt>
                <dd className="font-medium text-slate-900 mt-0.5">
                  {project.unidadEjecutora || '—'}
                </dd>
              </div>
              <div>
                <dt className="text-xs font-medium text-slate-500">Sector</dt>
                <dd className="font-medium text-slate-900 mt-0.5 font-mono-tabular">
                  {project.sector || '—'}
                </dd>
              </div>
              <div>
                <dt className="text-xs font-medium text-slate-500">Nombre del sector</dt>
                <dd className="font-medium text-slate-900 mt-0.5">
                  {project.nombreSector || '—'}
                </dd>
              </div>
              <div>
                <dt className="text-xs font-medium text-slate-500">Programa y nombre</dt>
                <dd className="font-medium text-slate-900 mt-0.5">
                  {[project.programa, project.nombrePrograma].filter(Boolean).join(' — ') || '—'}
                </dd>
              </div>
              <div>
                <dt className="text-xs font-medium text-slate-500">Subprograma</dt>
                <dd className="font-medium text-slate-900 mt-0.5">
                  {project.subprograma || '—'}
                </dd>
              </div>
              <div>
                <dt className="text-xs font-medium text-slate-500">Producto y nombre</dt>
                <dd className="font-medium text-slate-900 mt-0.5">
                  {[project.producto, project.nombreProducto].filter(Boolean).join(' — ') || '—'}
                </dd>
              </div>
            </div>
          </div>

          {/* Movements Table Section (§5) */}
          <div className="space-y-3">
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-3">
                <h3 className="text-sm font-semibold text-[#0B2545]">
                  Movimientos asociados ({formatIntegerCO(displayedMovements.length)})
                </h3>

                {hasActiveFilters && (
                  <div className="inline-flex items-center p-0.5 bg-slate-100 rounded-lg border border-slate-200 no-print">
                    <button
                      type="button"
                      onClick={() => setMovementScope('filtered')}
                      className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors ${
                        movementScope === 'filtered'
                          ? 'bg-white text-[#0B2545] shadow-xs'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      Solo filtrados ({filteredProjectMovements.length})
                    </button>
                    <button
                      type="button"
                      onClick={() => setMovementScope('all')}
                      className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors ${
                        movementScope === 'all'
                          ? 'bg-white text-[#0B2545] shadow-xs'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      Todos ({allProjectMovements.length})
                    </button>
                  </div>
                )}
              </div>

              <div className="relative w-full md:w-80 no-print">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={movementSearch}
                  onChange={(e) => setMovementSearch(e.target.value)}
                  placeholder="Filtrar movimientos por tercero, objeto, código..."
                  className="w-full pl-9 pr-3 py-1.5 text-xs bg-slate-50 border border-slate-300 rounded-lg text-slate-800 placeholder:text-slate-400 focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#1D4ED8]/25 focus:border-[#1D4ED8]"
                />
              </div>
            </div>

            <div className="border border-slate-200 rounded-xl overflow-hidden">
              <div className="overflow-x-auto max-h-[420px] print:max-h-none print:overflow-visible">
                <table className="w-full text-left border-collapse text-xs">
                  <thead className="sticky top-0 bg-[#0B2545] text-white z-10 print:static">
                    <tr>
                      <th className="py-2.5 px-3 whitespace-nowrap font-semibold">Fecha</th>
                      <th className="py-2.5 px-3 whitespace-nowrap font-semibold">Artículo</th>
                      <th className="py-2.5 px-3 whitespace-nowrap font-semibold">Código</th>
                      <th className="py-2.5 px-3 whitespace-nowrap font-semibold">
                        Fuente del recurso
                      </th>
                      <th className="py-2.5 px-3 whitespace-nowrap font-semibold">Identificación</th>
                      <th className="py-2.5 px-3 whitespace-nowrap font-semibold">Tercero</th>
                      <th className="py-2.5 px-3 whitespace-nowrap font-semibold text-right">
                        Valor Orden
                      </th>
                      <th className="py-2.5 px-3 whitespace-nowrap font-semibold text-right">
                        SaldoActual
                      </th>
                      <th className="py-2.5 px-3 whitespace-nowrap font-semibold text-right">
                        Devoluciones
                      </th>
                      <th className="py-2.5 px-3 min-w-[220px] font-semibold">Objeto</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {displayedMovements.length === 0 ? (
                      <tr>
                        <td colSpan={10} className="py-8 text-center text-slate-500">
                          No hay movimientos que coincidan con el filtro aplicado.
                        </td>
                      </tr>
                    ) : (
                      displayedMovements.map((mov) => (
                        <tr key={mov.rowHash} className="hover:bg-slate-50">
                          <td className="py-2.5 px-3 whitespace-nowrap font-mono-tabular text-slate-700 align-top">
                            {mov.fechaDisplay || '—'}
                          </td>
                          <td className="py-2.5 px-3 font-mono-tabular text-slate-700 align-top">
                            {mov.articulo || '—'}
                          </td>
                          <td className="py-2.5 px-3 font-mono-tabular text-slate-700 align-top">
                            {mov.codigo || '—'}
                          </td>
                          <td className="py-2.5 px-3 text-slate-700 align-top">
                            {mov.fuenteRecurso || '—'}
                          </td>
                          <td className="py-2.5 px-3 whitespace-nowrap font-mono-tabular text-slate-700 align-top">
                            {mov.identificacion || '—'}
                          </td>
                          <td className="py-2.5 px-3 text-slate-900 font-medium align-top">
                            {mov.tercero || '—'}
                          </td>
                          <td className="py-2.5 px-3 text-right whitespace-nowrap font-mono-tabular font-semibold text-[#15803D] align-top">
                            {formatCOP(mov.valorOrden)}
                          </td>
                          <td className="py-2.5 px-3 text-right whitespace-nowrap font-mono-tabular text-slate-700 align-top">
                            {formatCOP(mov.saldoActual)}
                          </td>
                          <td className="py-2.5 px-3 text-right whitespace-nowrap font-mono-tabular text-slate-700 align-top">
                            {formatCOP(mov.devoluciones)}
                          </td>
                          <td className="py-2.5 px-3 text-slate-700 leading-relaxed align-top">
                            {mov.objeto || '—'}
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                  {displayedMovements.length > 0 && (
                    <tfoot>
                      <tr className="bg-slate-100 border-t border-slate-300 font-semibold text-slate-900">
                        <td colSpan={6} className="py-2.5 px-3 text-right">
                          Totales ({formatIntegerCO(displayedMovements.length)} registros):
                        </td>
                        <td className="py-2.5 px-3 text-right whitespace-nowrap font-mono-tabular text-[#15803D]">
                          {formatCOP(scopeTotals.valorOrden)}
                        </td>
                        <td className="py-2.5 px-3 text-right whitespace-nowrap font-mono-tabular">
                          {formatCOP(scopeTotals.saldoActual)}
                        </td>
                        <td className="py-2.5 px-3 text-right whitespace-nowrap font-mono-tabular">
                          {formatCOP(scopeTotals.devoluciones)}
                        </td>
                        <td className="py-2.5 px-3" />
                      </tr>
                    </tfoot>
                  )}
                </table>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
