import React, { useRef, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  FileSpreadsheet,
  Upload,
  X,
} from 'lucide-react';
import { parseExecutionExcelBuffer } from '../lib/excelParser';
import { formatCOP, formatIntegerCO } from '../lib/formatters';
import { SaveDatasetProgress } from '../lib/firestoreService';
import { BudgetDatasetMeta, ImportParseResult } from '../types/budget';

interface ExcelImportModalProps {
  isOpen: boolean;
  onClose: () => void;
  existingDatasets: BudgetDatasetMeta[];
  activeDataset: BudgetDatasetMeta | null;
  isAuthenticated: boolean;
  onConfirmImport: (params: {
    parsed: ImportParseResult;
    year: number;
    datasetName: string;
    mode: 'new' | 'merge';
    targetDatasetId?: string;
    onProgress: (p: SaveDatasetProgress) => void;
  }) => Promise<{ newRowsAdded?: number; duplicateRowsSkipped?: number }>;
}

export function ExcelImportModal({
  isOpen,
  onClose,
  existingDatasets,
  activeDataset,
  isAuthenticated,
  onConfirmImport,
}: ExcelImportModalProps) {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [parsing, setParsing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [parsed, setParsed] = useState<ImportParseResult | null>(null);

  const [year, setYear] = useState<number>(activeDataset?.year || 2026);
  const [datasetName, setDatasetName] = useState<string>('Ejecución Proyectos 2026');
  const [importMode, setImportMode] = useState<'new' | 'merge'>(
    activeDataset ? 'merge' : 'new'
  );
  const [targetDatasetId, setTargetDatasetId] = useState<string>(activeDataset?.id || '');
  const [progress, setProgress] = useState<SaveDatasetProgress | null>(null);

  if (!isOpen) return null;

  const handleFile = async (file: File) => {
    setErrorMsg(null);
    setParsed(null);
    setParsing(true);

    try {
      const buffer = await file.arrayBuffer();
      const result = parseExecutionExcelBuffer(buffer, file.name);
      setParsed(result);

      // Infer fiscal year from filename if present (e.g. 2026, 2027)
      const yearMatch = /(20\d{2})/.exec(file.name);
      if (yearMatch) {
        const inferredYear = Number(yearMatch[1]);
        setYear(inferredYear);
        setDatasetName(`Ejecución Proyectos ${inferredYear}`);
      } else {
        setDatasetName(file.name.replace(/\.(xlsx|xls|xlsm)$/i, ''));
      }

      if (activeDataset) {
        setTargetDatasetId(activeDataset.id);
      } else if (existingDatasets.length > 0) {
        setTargetDatasetId(existingDatasets[0].id);
      }
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : 'No se pudo procesar el archivo Excel seleccionado.'
      );
    } finally {
      setParsing(false);
    }
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(false);
    const file = e.dataTransfer.files?.[0];
    if (file) void handleFile(file);
  };

  const handleConfirm = async () => {
    if (!parsed) return;
    setErrorMsg(null);
    setSaving(true);
    try {
      await onConfirmImport({
        parsed,
        year,
        datasetName: datasetName.trim() || `Ejecución Proyectos ${year}`,
        mode: importMode,
        targetDatasetId: importMode === 'merge' ? targetDatasetId : undefined,
        onProgress: (p) => setProgress(p),
      });
      setParsed(null);
      setProgress(null);
      onClose();
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : 'Error al guardar los registros importados.'
      );
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-[1px] flex items-center justify-center p-4 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-labelledby="import-excel-title"
    >
      <div className="bg-white w-full max-w-2xl rounded-2xl border border-slate-200 shadow-xl overflow-hidden">
        <div className="bg-[#0B2545] text-white px-6 py-4 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <FileSpreadsheet className="w-5 h-5 text-blue-200" />
            <h2 id="import-excel-title" className="text-base font-semibold">
              Importar / Actualizar Archivo Excel de Ejecución
            </h2>
          </div>
          <button
            type="button"
            disabled={saving}
            onClick={onClose}
            aria-label="Cerrar ventana de importación"
            className="p-1 text-blue-100 hover:text-white rounded-lg disabled:opacity-40"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-6 space-y-5">
          {/* File Dropzone */}
          <div
            onDragOver={(e) => {
              e.preventDefault();
              setIsDragging(true);
            }}
            onDragLeave={() => setIsDragging(false)}
            onDrop={handleDrop}
            onClick={() => !saving && fileInputRef.current?.click()}
            className={`border-2 border-dashed rounded-xl p-7 text-center cursor-pointer transition-colors ${
              isDragging
                ? 'border-[#1D4ED8] bg-[#EFF6FF]'
                : 'border-slate-300 hover:border-[#1D4ED8] bg-slate-50/70'
            }`}
          >
            <input
              ref={fileInputRef}
              type="file"
              accept=".xlsx,.xls,.xlsm"
              className="hidden"
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (file) void handleFile(file);
                e.target.value = '';
              }}
            />
            <Upload className="w-8 h-8 text-[#1D4ED8] mx-auto mb-2.5" />
            <p className="text-sm font-semibold text-[#0B2545]">
              {parsing
                ? 'Analizando hoja "EJECUCIÓN TODOS"...'
                : 'Selecciona o arrastra el archivo "Ejecución Proyectos 2026.xlsx"'}
            </p>
            <p className="text-xs text-slate-500 mt-1">
              Lee exclusivamente la hoja <strong>EJECUCIÓN TODOS</strong> (omite la hoja RESUMEN) y conserva todos los registros originales.
            </p>
          </div>

          {errorMsg && (
            <div className="p-3.5 bg-red-50 border border-red-200 rounded-xl flex items-start gap-2.5 text-xs text-red-800">
              <AlertCircle className="w-4 h-4 text-red-600 shrink-0 mt-0.5" />
              <span>{errorMsg}</span>
            </div>
          )}

          {/* Parsed Verification Summary */}
          {parsed && (
            <div className="space-y-4">
              <div className="p-4 bg-emerald-50/70 border border-emerald-200 rounded-xl space-y-3">
                <div className="flex items-center gap-2 text-sm font-semibold text-[#15803D]">
                  <CheckCircle2 className="w-4 h-4 shrink-0" />
                  <span>Archivo validado: {parsed.fileName}</span>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
                  <div>
                    <span className="text-slate-500 block">Hoja importada</span>
                    <strong className="text-slate-900">{parsed.sheetName}</strong>
                  </div>
                  <div>
                    <span className="text-slate-500 block">Registros leídos</span>
                    <strong className="font-mono-tabular text-slate-900">
                      {formatIntegerCO(parsed.totalRecords)} ({parsed.detectedColumnsCount} col.)
                    </strong>
                  </div>
                  <div>
                    <span className="text-slate-500 block">Proyectos válidos</span>
                    <strong className="font-mono-tabular text-[#0B2545]">
                      {formatIntegerCO(parsed.validProjectCount)}
                    </strong>
                  </div>
                  <div>
                    <span className="text-slate-500 block">Total ejecutado</span>
                    <strong className="font-mono-tabular text-[#15803D]">
                      {formatCOP(parsed.totalExecuted)}
                    </strong>
                  </div>
                </div>

                <div className="text-xs text-slate-600 pt-2 border-t border-emerald-200/70 flex flex-wrap gap-x-4 gap-y-1">
                  <span>
                    Registros con código 0 / sin proyecto:{' '}
                    <strong className="font-mono-tabular">
                      {formatIntegerCO(parsed.excludedRecordsCount)}
                    </strong>{' '}
                    (se conservan en la base de datos, excluidos del listado principal)
                  </span>
                  {parsed.ignoredSheets.length > 0 && (
                    <span>Hojas omitidas: {parsed.ignoredSheets.join(', ')}</span>
                  )}
                </div>
              </div>

              {/* Configuration Options */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Año de ejecución
                  </label>
                  <input
                    type="number"
                    min={2020}
                    max={2099}
                    value={year}
                    onChange={(e) => setYear(Number(e.target.value) || 2026)}
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg font-mono-tabular"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Nombre del conjunto de datos
                  </label>
                  <input
                    type="text"
                    maxLength={200}
                    value={datasetName}
                    onChange={(e) => setDatasetName(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                  />
                </div>
              </div>

              {existingDatasets.length > 0 && isAuthenticated && (
                <div className="p-3.5 bg-slate-50 border border-slate-200 rounded-xl space-y-2.5">
                  <span className="block text-xs font-semibold text-slate-700">
                    Modo de actualización en la base de datos
                  </span>
                  <div className="flex flex-col gap-2 text-xs">
                    <label className="flex items-start gap-2 cursor-pointer">
                      <input
                        type="radio"
                        name="importMode"
                        checked={importMode === 'merge'}
                        onChange={() => setImportMode('merge')}
                        className="mt-0.5"
                      />
                      <span>
                        <strong>Actualizar período existente sin duplicar registros</strong> — conserva todos los registros originales anteriores y agrega únicamente los registros nuevos detectados.
                      </span>
                    </label>
                    {importMode === 'merge' && (
                      <select
                        value={targetDatasetId}
                        onChange={(e) => setTargetDatasetId(e.target.value)}
                        className="ml-5 px-2.5 py-1.5 bg-white border border-slate-300 rounded-lg text-xs"
                      >
                        {existingDatasets.map((ds) => (
                          <option key={ds.id} value={ds.id}>
                            {ds.name} ({ds.year} · {formatIntegerCO(ds.totalRecords)} reg.)
                          </option>
                        ))}
                      </select>
                    )}

                    <label className="flex items-start gap-2 cursor-pointer">
                      <input
                        type="radio"
                        name="importMode"
                        checked={importMode === 'new'}
                        onChange={() => setImportMode('new')}
                        className="mt-0.5"
                      />
                      <span>
                        <strong>Crear nueva versión independiente</strong> — ideal para nuevas vigencias (ej. 2027) o cortes históricos completos.
                      </span>
                    </label>
                  </div>
                </div>
              )}

              {!isAuthenticated && (
                <p className="text-xs text-amber-800 bg-amber-50 border border-amber-200 rounded-lg p-3">
                  Los datos se cargarán en esta sesión de consulta. Inicia sesión con Google en la barra superior para guardarlos permanentemente en Firebase Firestore.
                </p>
              )}

              {progress && (
                <div className="space-y-1.5">
                  <div className="flex justify-between text-xs text-slate-700">
                    <span>{progress.detail}</span>
                    <span className="font-mono-tabular font-semibold">{progress.percent}%</span>
                  </div>
                  <div className="w-full h-2 bg-slate-200 rounded-full overflow-hidden">
                    <div
                      className="h-full bg-[#1D4ED8] transition-all duration-200"
                      style={{ width: `${progress.percent}%` }}
                    />
                  </div>
                </div>
              )}

              <div className="flex items-center justify-end gap-2.5 pt-2">
                <button
                  type="button"
                  disabled={saving}
                  onClick={onClose}
                  className="px-4 py-2 text-sm font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-lg disabled:opacity-40"
                >
                  Cancelar
                </button>
                <button
                  type="button"
                  disabled={saving}
                  onClick={handleConfirm}
                  className="px-5 py-2 text-sm font-semibold text-white bg-[#0B2545] hover:bg-[#13315C] rounded-lg disabled:opacity-50 transition-colors"
                >
                  {saving
                    ? 'Guardando registros...'
                    : isAuthenticated
                      ? 'Confirmar e importar a Firestore'
                      : 'Cargar datos en la plataforma'}
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
