import { Filter, RotateCcw, Search, SlidersHorizontal, X } from 'lucide-react';
import { FilterState } from '../types/budget';

interface ProjectFilterOption {
  code: string;
  name: string;
}

interface FilterOptions {
  proyectos: ProjectFilterOption[];
  unidades: string[];
  sectores: string[];
  programas: string[];
  fuentes: string[];
}

interface SearchAndFilterBarProps {
  filters: FilterState;
  options: FilterOptions;
  showSecondaryFilters: boolean;
  onToggleSecondaryFilters: () => void;
  onUpdateFilter: <K extends keyof FilterState>(key: K, value: FilterState[K]) => void;
  onClearFilters: () => void;
  onViewAllProjects: () => void;
  activeSecondaryCount: number;
  hasAnyFilter: boolean;
}

export function SearchAndFilterBar({
  filters,
  options,
  showSecondaryFilters,
  onToggleSecondaryFilters,
  onUpdateFilter,
  onClearFilters,
  onViewAllProjects,
  activeSecondaryCount,
  hasAnyFilter,
}: SearchAndFilterBarProps) {
  return (
    <section
      aria-label="Buscador principal y filtros de proyectos"
      className="bg-white border border-slate-200 rounded-xl p-5 sm:p-6 space-y-4"
    >
      {/* Buscador Principal */}
      <div className="flex flex-col lg:flex-row lg:items-center gap-3">
        <div className="relative flex-1">
          <Search
            className="w-5 h-5 text-[#1D4ED8] absolute left-4 top-1/2 -translate-y-1/2 pointer-events-none"
            aria-hidden="true"
          />
          <input
            type="text"
            value={filters.searchQuery}
            onChange={(e) => onUpdateFilter('searchQuery', e.target.value)}
            placeholder="Buscar por número de proyecto, código parcial, nombre completo o palabras clave..."
            aria-label="Buscar proyecto por código o nombre"
            autoFocus
            className="w-full pl-12 pr-10 py-3.5 text-base bg-slate-50 border border-slate-300 rounded-xl text-slate-900 placeholder:text-slate-400 focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#1D4ED8]/25 focus:border-[#1D4ED8] transition-colors"
          />
          {filters.searchQuery && (
            <button
              type="button"
              onClick={() => onUpdateFilter('searchQuery', '')}
              aria-label="Borrar texto de búsqueda"
              className="absolute right-3 top-1/2 -translate-y-1/2 p-1.5 text-slate-400 hover:text-slate-700 rounded-md transition-colors"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={onToggleSecondaryFilters}
            className={`inline-flex items-center gap-2 px-4 py-3 text-sm font-medium rounded-xl border transition-colors whitespace-nowrap shrink-0 ${
              showSecondaryFilters || activeSecondaryCount > 0
                ? 'bg-[#EFF6FF] text-[#1D4ED8] border-[#BFDBFE]'
                : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-50'
            }`}
          >
            <SlidersHorizontal className="w-4 h-4" />
            <span>Filtros{activeSecondaryCount > 0 ? ` (${activeSecondaryCount})` : ''}</span>
          </button>

          {hasAnyFilter && (
            <button
              type="button"
              onClick={onClearFilters}
              className="inline-flex items-center gap-2 px-4 py-3 text-sm font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-xl transition-colors whitespace-nowrap shrink-0"
            >
              <RotateCcw className="w-4 h-4" />
              <span>Limpiar filtros</span>
            </button>
          )}

          <button
            type="button"
            onClick={onViewAllProjects}
            className="inline-flex items-center gap-2 px-4 py-3 text-sm font-medium text-[#0B2545] bg-slate-100 hover:bg-slate-200/80 rounded-xl transition-colors whitespace-nowrap shrink-0"
          >
            <Filter className="w-4 h-4" />
            <span>Ver todos</span>
          </button>
        </div>
      </div>

      {/* Filtros Secundarios */}
      {showSecondaryFilters && (
        <div className="pt-4 border-t border-slate-200 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          {/* Número de Proyecto */}
          <div>
            <label htmlFor="filter-numero-proyecto" className="block text-xs font-medium text-slate-600 mb-1">
              Número de proyecto ({options.proyectos.length})
            </label>
            <select
              id="filter-numero-proyecto"
              value={filters.numeroProyecto}
              onChange={(e) => onUpdateFilter('numeroProyecto', e.target.value)}
              className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg text-slate-800 font-mono-tabular focus:outline-none focus:ring-2 focus:ring-[#1D4ED8]/25 focus:border-[#1D4ED8]"
            >
              <option value="">Todos los números de proyecto</option>
              {options.proyectos.map((p) => (
                <option key={p.code} value={p.code}>
                  {p.name ? `${p.code} — ${p.name.length > 48 ? `${p.name.slice(0, 48)}…` : p.name}` : p.code}
                </option>
              ))}
            </select>
          </div>

          {/* Unidad Ejecutora */}
          <div>
            <label className="block text-xs font-medium text-slate-600 mb-1">
              Unidad ejecutora
            </label>
            <select
              value={filters.unidadEjecutora}
              onChange={(e) => onUpdateFilter('unidadEjecutora', e.target.value)}
              className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg text-slate-800 focus:outline-none focus:ring-2 focus:ring-[#1D4ED8]/25 focus:border-[#1D4ED8]"
            >
              <option value="">Todas las unidades</option>
              {options.unidades.map((u) => (
                <option key={u} value={u}>
                  {u}
                </option>
              ))}
            </select>
          </div>

          {/* Sector */}
          <div>
            <label className="block text-xs font-medium text-slate-600 mb-1">
              Sector
            </label>
            <select
              value={filters.sector}
              onChange={(e) => onUpdateFilter('sector', e.target.value)}
              className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg text-slate-800 focus:outline-none focus:ring-2 focus:ring-[#1D4ED8]/25 focus:border-[#1D4ED8]"
            >
              <option value="">Todos los sectores</option>
              {options.sectores.map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </select>
          </div>

          {/* Programa */}
          <div>
            <label className="block text-xs font-medium text-slate-600 mb-1">
              Programa
            </label>
            <select
              value={filters.programa}
              onChange={(e) => onUpdateFilter('programa', e.target.value)}
              className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg text-slate-800 focus:outline-none focus:ring-2 focus:ring-[#1D4ED8]/25 focus:border-[#1D4ED8]"
            >
              <option value="">Todos los programas</option>
              {options.programas.map((p) => (
                <option key={p} value={p}>
                  {p}
                </option>
              ))}
            </select>
          </div>

          {/* Fuente de Recursos */}
          <div>
            <label className="block text-xs font-medium text-slate-600 mb-1">
              Fuente de recursos
            </label>
            <select
              value={filters.fuenteRecurso}
              onChange={(e) => onUpdateFilter('fuenteRecurso', e.target.value)}
              className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg text-slate-800 focus:outline-none focus:ring-2 focus:ring-[#1D4ED8]/25 focus:border-[#1D4ED8]"
            >
              <option value="">Todas las fuentes</option>
              {options.fuentes.map((f) => (
                <option key={f} value={f}>
                  {f}
                </option>
              ))}
            </select>
          </div>

          {/* Tercero */}
          <div>
            <label className="block text-xs font-medium text-slate-600 mb-1">
              Tercero / Beneficiario
            </label>
            <input
              type="text"
              value={filters.tercero}
              onChange={(e) => onUpdateFilter('tercero', e.target.value)}
              placeholder="Nombre o NIT..."
              className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg text-slate-800 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#1D4ED8]/25 focus:border-[#1D4ED8]"
            />
          </div>

          {/* Rango de Fecha */}
          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">
                Fecha desde
              </label>
              <input
                type="date"
                value={filters.fechaDesde}
                onChange={(e) => onUpdateFilter('fechaDesde', e.target.value)}
                className="w-full px-2 py-2 text-xs bg-white border border-slate-300 rounded-lg text-slate-800 focus:outline-none focus:ring-2 focus:ring-[#1D4ED8]/25 focus:border-[#1D4ED8]"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">
                Fecha hasta
              </label>
              <input
                type="date"
                value={filters.fechaHasta}
                onChange={(e) => onUpdateFilter('fechaHasta', e.target.value)}
                className="w-full px-2 py-2 text-xs bg-white border border-slate-300 rounded-lg text-slate-800 focus:outline-none focus:ring-2 focus:ring-[#1D4ED8]/25 focus:border-[#1D4ED8]"
              />
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
