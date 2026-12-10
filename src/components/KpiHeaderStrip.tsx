import { Calendar, DollarSign, FileSpreadsheet, FolderKanban } from 'lucide-react';
import { formatCOP, formatIntegerCO } from '../lib/formatters';

interface KpiHeaderStripProps {
  year: number;
  totalProjects: number;
  filteredProjectsCount: number;
  totalExecuted: number;
  filteredExecuted: number;
  totalRecords: number;
  filteredRecordsCount: number;
  excludedRecordsCount: number;
  hasActiveFilters: boolean;
}

export function KpiHeaderStrip({
  year,
  totalProjects,
  filteredProjectsCount,
  totalExecuted,
  filteredExecuted,
  totalRecords,
  filteredRecordsCount,
  excludedRecordsCount,
  hasActiveFilters,
}: KpiHeaderStripProps) {
  const displayedProjects = hasActiveFilters ? filteredProjectsCount : totalProjects;
  const displayedExecuted = hasActiveFilters ? filteredExecuted : totalExecuted;
  const displayedRecords = hasActiveFilters ? filteredRecordsCount : totalRecords;

  return (
    <section
      aria-label="Indicadores generales de ejecución"
      className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4"
    >
      {/* Año de ejecución */}
      <div className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col justify-between">
        <div className="flex items-center justify-between gap-2 text-slate-500 mb-3">
          <span className="text-xs font-medium tracking-wide text-slate-500">
            Año de ejecución
          </span>
          <Calendar className="w-4 h-4 text-[#1D4ED8] shrink-0" />
        </div>
        <div>
          <p className="text-3xl font-bold tracking-tight text-[#0B2545] font-mono-tabular">
            {year}
          </p>
          <p className="text-xs text-slate-500 mt-1.5">
            Vigencia fiscal · Fuente EJECUCIÓN TODOS
          </p>
        </div>
      </div>

      {/* Total de proyectos identificados */}
      <div className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col justify-between">
        <div className="flex items-center justify-between gap-2 text-slate-500 mb-3">
          <span className="text-xs font-medium tracking-wide text-slate-500">
            {hasActiveFilters ? 'Proyectos filtrados' : 'Proyectos identificados'}
          </span>
          <FolderKanban className="w-4 h-4 text-[#1D4ED8] shrink-0" />
        </div>
        <div>
          <p className="text-3xl font-bold tracking-tight text-[#0B2545] font-mono-tabular">
            {formatIntegerCO(displayedProjects)}
          </p>
          <p className="text-xs text-slate-500 mt-1.5">
            {hasActiveFilters
              ? `De ${formatIntegerCO(totalProjects)} proyectos válidos totales`
              : 'Códigos válidos (código 0 excluido del listado)'}
          </p>
        </div>
      </div>

      {/* Total general ejecutado */}
      <div className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col justify-between">
        <div className="flex items-center justify-between gap-2 text-slate-500 mb-3">
          <span className="text-xs font-medium tracking-wide text-slate-500">
            {hasActiveFilters ? 'Total ejecutado (filtrado)' : 'Total general ejecutado'}
          </span>
          <DollarSign className="w-4 h-4 text-[#15803D] shrink-0" />
        </div>
        <div>
          <p
            className="text-2xl sm:text-[26px] font-bold tracking-tight text-[#15803D] font-mono-tabular truncate"
            title={formatCOP(displayedExecuted)}
          >
            {formatCOP(displayedExecuted)}
          </p>
          <p className="text-xs text-slate-500 mt-1.5">
            {hasActiveFilters
              ? `Base total: ${formatCOP(totalExecuted)}`
              : 'Suma consolidada columna Valor Orden (COP)'}
          </p>
        </div>
      </div>

      {/* Total de registros de ejecución */}
      <div className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col justify-between">
        <div className="flex items-center justify-between gap-2 text-slate-500 mb-3">
          <span className="text-xs font-medium tracking-wide text-slate-500">
            {hasActiveFilters ? 'Registros filtrados' : 'Registros de ejecución'}
          </span>
          <FileSpreadsheet className="w-4 h-4 text-[#1D4ED8] shrink-0" />
        </div>
        <div>
          <p className="text-3xl font-bold tracking-tight text-[#0B2545] font-mono-tabular">
            {formatIntegerCO(displayedRecords)}
          </p>
          <p className="text-xs text-slate-500 mt-1.5">
            {hasActiveFilters
              ? `De ${formatIntegerCO(totalRecords)} registros importados`
              : excludedRecordsCount > 0
                ? `${formatIntegerCO(excludedRecordsCount)} sin código válido conservados en BD`
                : 'Todos los registros preservados en base de datos'}
          </p>
        </div>
      </div>
    </section>
  );
}
