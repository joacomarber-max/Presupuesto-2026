import { useMemo, useState } from 'react';
import { ArrowDown, ArrowUp, ArrowUpDown, ChevronRight, Download, SearchX } from 'lucide-react';
import { formatCOP, formatIntegerCO } from '../lib/formatters';
import { AggregatedProjectSummary, SortOption } from '../types/budget';

interface ProjectsTableProps {
  projects: AggregatedProjectSummary[];
  totalFilteredExecuted: number;
  totalFilteredRecords: number;
  sortBy: SortOption;
  onSortChange: (sort: SortOption) => void;
  onSelectProject: (project: AggregatedProjectSummary) => void;
  onExportExcel: () => void;
  onClearFilters: () => void;
  hasAnyFilter: boolean;
}

export function ProjectsTable({
  projects,
  totalFilteredExecuted,
  totalFilteredRecords,
  sortBy,
  onSortChange,
  onSelectProject,
  onExportExcel,
  onClearFilters,
  hasAnyFilter,
}: ProjectsTableProps) {
  const [pageSize, setPageSize] = useState<number>(50);
  const [currentPage, setCurrentPage] = useState<number>(1);

  const effectivePageSize = pageSize === -1 ? Math.max(1, projects.length) : pageSize;
  const totalPages = Math.max(1, Math.ceil(projects.length / effectivePageSize));
  const safePage = Math.min(currentPage, totalPages);

  const visibleProjects = useMemo(() => {
    if (pageSize === -1) return projects;
    const start = (safePage - 1) * effectivePageSize;
    return projects.slice(start, start + effectivePageSize);
  }, [projects, pageSize, safePage, effectivePageSize]);

  const handleSortClick = (column: 'proyecto' | 'nombre' | 'valor') => {
    setCurrentPage(1);
    if (column === 'proyecto') {
      onSortChange(sortBy === 'proyecto_asc' ? 'proyecto_desc' : 'proyecto_asc');
    } else if (column === 'nombre') {
      onSortChange('nombre_asc');
    } else {
      onSortChange(sortBy === 'valor_desc' ? 'valor_asc' : 'valor_desc');
    }
  };

  return (
    <section
      aria-label="Resultados de ejecución de proyectos"
      className="bg-white border border-slate-200 rounded-xl overflow-hidden"
    >
      {/* Toolbar */}
      <div className="px-5 py-4 border-b border-slate-200 flex flex-col md:flex-row md:items-center md:justify-between gap-3 bg-slate-50/70">
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
          <h2 className="text-sm font-semibold text-[#0B2545]">
            Resultados encontrados:{' '}
            <span className="font-mono-tabular text-[#1D4ED8]">
              {formatIntegerCO(projects.length)}
            </span>{' '}
            {projects.length === 1 ? 'proyecto' : 'proyectos'}
          </h2>
          <span className="text-xs text-slate-500 font-mono-tabular">
            {formatIntegerCO(totalFilteredRecords)} registros ·{' '}
            <strong className="font-semibold text-[#15803D]">
              {formatCOP(totalFilteredExecuted)}
            </strong>
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <div className="flex items-center gap-2">
            <label htmlFor="sort-select" className="text-xs text-slate-600 whitespace-nowrap">
              Ordenar por:
            </label>
            <select
              id="sort-select"
              value={sortBy}
              onChange={(e) => {
                setCurrentPage(1);
                onSortChange(e.target.value as SortOption);
              }}
              className="px-3 py-1.5 text-xs font-medium bg-white border border-slate-300 rounded-lg text-slate-800 focus:outline-none focus:ring-2 focus:ring-[#1D4ED8]/25 focus:border-[#1D4ED8]"
            >
              <option value="valor_desc">Mayor valor ejecutado</option>
              <option value="valor_asc">Menor valor ejecutado</option>
              <option value="proyecto_asc">Número de proyecto (A–Z)</option>
              <option value="proyecto_desc">Número de proyecto (Z–A)</option>
              <option value="nombre_asc">Nombre del proyecto (A–Z)</option>
            </select>
          </div>

          <button
            type="button"
            onClick={onExportExcel}
            disabled={projects.length === 0}
            className="inline-flex items-center gap-2 px-3.5 py-1.5 text-xs font-semibold text-white bg-[#15803D] hover:bg-[#166534] disabled:opacity-40 disabled:pointer-events-none rounded-lg transition-colors whitespace-nowrap shrink-0"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Exportar resultados a Excel</span>
          </button>
        </div>
      </div>

      {/* Empty Search Result State */}
      {projects.length === 0 ? (
        <div className="py-16 px-6 text-center">
          <SearchX className="w-10 h-10 text-slate-300 mx-auto mb-3" />
          <h3 className="text-base font-semibold text-slate-800">
            No se encontraron proyectos con los criterios actuales
          </h3>
          <p className="text-sm text-slate-500 mt-1 max-w-md mx-auto">
            Verifica el número o las palabras clave del proyecto, o limpia los filtros activos para consultar el consolidado completo.
          </p>
          {hasAnyFilter && (
            <button
              type="button"
              onClick={onClearFilters}
              className="mt-4 inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-white bg-[#1D4ED8] hover:bg-[#1E40AF] rounded-lg transition-colors"
            >
              Ver todos los proyectos
            </button>
          )}
        </div>
      ) : (
        <>
          {/* Responsive Table */}
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
                  <th className="py-3 px-4 w-40">
                    <button
                      type="button"
                      onClick={() => handleSortClick('proyecto')}
                      className="inline-flex items-center gap-1.5 hover:text-[#0B2545] transition-colors"
                    >
                      <span>Número del proyecto</span>
                      {sortBy === 'proyecto_asc' ? (
                        <ArrowUp className="w-3.5 h-3.5 text-[#1D4ED8]" />
                      ) : sortBy === 'proyecto_desc' ? (
                        <ArrowDown className="w-3.5 h-3.5 text-[#1D4ED8]" />
                      ) : (
                        <ArrowUpDown className="w-3.5 h-3.5 text-slate-400" />
                      )}
                    </button>
                  </th>
                  <th className="py-3 px-4">
                    <button
                      type="button"
                      onClick={() => handleSortClick('nombre')}
                      className="inline-flex items-center gap-1.5 hover:text-[#0B2545] transition-colors"
                    >
                      <span>Nombre del proyecto</span>
                      {sortBy === 'nombre_asc' ? (
                        <ArrowUp className="w-3.5 h-3.5 text-[#1D4ED8]" />
                      ) : (
                        <ArrowUpDown className="w-3.5 h-3.5 text-slate-400" />
                      )}
                    </button>
                  </th>
                  <th className="py-3 px-4 text-right w-56">
                    <button
                      type="button"
                      onClick={() => handleSortClick('valor')}
                      className="inline-flex items-center justify-end gap-1.5 hover:text-[#0B2545] transition-colors ml-auto"
                    >
                      <span>Total ejecutado</span>
                      {sortBy === 'valor_desc' ? (
                        <ArrowDown className="w-3.5 h-3.5 text-[#15803D]" />
                      ) : sortBy === 'valor_asc' ? (
                        <ArrowUp className="w-3.5 h-3.5 text-[#15803D]" />
                      ) : (
                        <ArrowUpDown className="w-3.5 h-3.5 text-slate-400" />
                      )}
                    </button>
                  </th>
                  <th className="py-3 px-4 w-28 text-right">Ficha</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-sm">
                {visibleProjects.map((project) => (
                  <tr
                    key={project.proyecto}
                    onClick={() => onSelectProject(project)}
                    className="hover:bg-[#EFF6FF]/60 cursor-pointer transition-colors group"
                  >
                    <td className="py-3.5 px-4 align-top">
                      <span className="font-mono-tabular font-semibold text-[#0B2545] group-hover:text-[#1D4ED8]">
                        {project.proyecto}
                      </span>
                    </td>
                    <td className="py-3.5 px-4 align-top">
                      <p className="font-medium text-slate-900 leading-snug">
                        {project.nombreProyecto || 'Sin nombre registrado'}
                      </p>
                      <p className="text-xs text-slate-500 mt-1">
                        {[
                          project.unidadEjecutora,
                          project.nombreSector || project.sector,
                          `${formatIntegerCO(project.recordCount)} ${
                            project.recordCount === 1 ? 'registro' : 'registros'
                          }`,
                        ]
                          .filter(Boolean)
                          .join(' · ')}
                      </p>
                    </td>
                    <td className="py-3.5 px-4 text-right align-top">
                      <span className="font-mono-tabular font-bold text-[#15803D] text-[15px] whitespace-nowrap">
                        {formatCOP(project.totalExecuted)}
                      </span>
                    </td>
                    <td className="py-3.5 px-4 text-right align-top">
                      <span className="inline-flex items-center gap-1 text-xs font-medium text-[#1D4ED8] group-hover:underline whitespace-nowrap">
                        <span>Consultar</span>
                        <ChevronRight className="w-3.5 h-3.5" />
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* Pagination Footer */}
          <div className="px-5 py-3.5 border-t border-slate-200 bg-slate-50/50 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 text-xs text-slate-600">
            <div className="flex items-center gap-2">
              <span>Mostrar:</span>
              <select
                value={pageSize}
                onChange={(e) => {
                  setPageSize(Number(e.target.value));
                  setCurrentPage(1);
                }}
                aria-label="Cantidad de proyectos por página"
                className="px-2 py-1 bg-white border border-slate-300 rounded text-slate-800"
              >
                <option value={50}>50 filas</option>
                <option value={100}>100 filas</option>
                <option value={250}>250 filas</option>
                <option value={-1}>Todos ({projects.length})</option>
              </select>
              {pageSize !== -1 && (
                <span className="tabular-nums">
                  Mostrando {(safePage - 1) * effectivePageSize + 1}–
                  {Math.min(safePage * effectivePageSize, projects.length)} de{' '}
                  {formatIntegerCO(projects.length)}
                </span>
              )}
            </div>

            {pageSize !== -1 && totalPages > 1 && (
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  disabled={safePage <= 1}
                  onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                  className="px-3 py-1.5 bg-white border border-slate-300 rounded-md hover:bg-slate-50 disabled:opacity-40 disabled:pointer-events-none"
                >
                  Anterior
                </button>
                <span className="px-2 font-mono-tabular">
                  Página {safePage} / {totalPages}
                </span>
                <button
                  type="button"
                  disabled={safePage >= totalPages}
                  onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
                  className="px-3 py-1.5 bg-white border border-slate-300 rounded-md hover:bg-slate-50 disabled:opacity-40 disabled:pointer-events-none"
                >
                  Siguiente
                </button>
              </div>
            )}
          </div>
        </>
      )}
    </section>
  );
}
