import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import * as XLSX from 'xlsx';
import { AggregatedProjectSummary, ExecutionRecord } from '../types/budget';
import { formatCOP, formatIntegerCO } from './formatters';

export function exportProjectsToExcel(
  projects: AggregatedProjectSummary[],
  meta: {
    year: number;
    totalExecuted: number;
    totalRecords: number;
    filterLabel?: string;
  }
): void {
  const rows = projects.map((p) => ({
    'Número del Proyecto': p.proyecto,
    'Nombre del Proyecto': p.nombreProyecto || 'Sin nombre registrado',
    'Total Ejecutado (COP)': Math.round(p.totalExecuted),
    'Registros Asociados': p.recordCount,
    'Unidad Ejecutora': p.unidadEjecutora || '',
    Sector: p.sector || '',
    'Nombre del Sector': p.nombreSector || '',
    Programa: p.programa || '',
    'Nombre del Programa': p.nombrePrograma || '',
    Subprograma: p.subprograma || '',
    Producto: p.producto || '',
    'Nombre del Producto': p.nombreProducto || '',
  }));

  // Summary total row
  rows.push({
    'Número del Proyecto': 'TOTAL GENERAL',
    'Nombre del Proyecto': `${projects.length} proyectos (${meta.filterLabel || 'Consolidado'})`,
    'Total Ejecutado (COP)': Math.round(meta.totalExecuted),
    'Registros Asociados': meta.totalRecords,
    'Unidad Ejecutora': '',
    Sector: '',
    'Nombre del Sector': '',
    Programa: '',
    'Nombre del Programa': '',
    Subprograma: '',
    Producto: '',
    'Nombre del Producto': '',
  });

  const worksheet = XLSX.utils.json_to_sheet(rows);
  worksheet['!cols'] = [
    { wch: 20 },
    { wch: 55 },
    { wch: 24 },
    { wch: 18 },
    { wch: 30 },
    { wch: 12 },
    { wch: 28 },
    { wch: 14 },
    { wch: 32 },
    { wch: 28 },
    { wch: 14 },
    { wch: 32 },
  ];

  // Format currency column C in Excel
  const range = XLSX.utils.decode_range(worksheet['!ref'] || 'A1');
  for (let R = 1; R <= range.e.r; ++R) {
    const cellAddr = XLSX.utils.encode_cell({ r: R, c: 2 });
    const cell = worksheet[cellAddr];
    if (cell && typeof cell.v === 'number') {
      cell.z = '"$"#,##0';
    }
  }

  const workbook = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(workbook, worksheet, `Proyectos ${meta.year}`);

  const dateTag = new Date().toISOString().slice(0, 10);
  XLSX.writeFile(workbook, `Ejecucion_Proyectos_${meta.year}_${dateTag}.xlsx`);
}

export function exportProjectMovementsToExcel(
  project: AggregatedProjectSummary,
  movements: ExecutionRecord[],
  year: number
): void {
  const rows = movements.map((m) => ({
    Fecha: m.fechaDisplay || m.fecha || '',
    Artículo: m.articulo || '',
    Código: m.codigo || '',
    'Fuente del Recurso': m.fuenteRecurso || '',
    Identificación: m.identificacion || '',
    Tercero: m.tercero || '',
    'Valor Orden (COP)': Math.round(m.valorOrden),
    'Saldo Actual (COP)': Math.round(m.saldoActual),
    'Devoluciones (COP)': Math.round(m.devoluciones),
    Objeto: m.objeto || '',
  }));

  const worksheet = XLSX.utils.json_to_sheet(rows);
  worksheet['!cols'] = [
    { wch: 14 },
    { wch: 20 },
    { wch: 18 },
    { wch: 28 },
    { wch: 18 },
    { wch: 34 },
    { wch: 20 },
    { wch: 20 },
    { wch: 20 },
    { wch: 52 },
  ];

  const range = XLSX.utils.decode_range(worksheet['!ref'] || 'A1');
  for (let R = 1; R <= range.e.r; ++R) {
    [6, 7, 8].forEach((colIdx) => {
      const cellAddr = XLSX.utils.encode_cell({ r: R, c: colIdx });
      const cell = worksheet[cellAddr];
      if (cell && typeof cell.v === 'number') {
        cell.z = '"$"#,##0';
      }
    });
  }

  const workbook = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(workbook, worksheet, 'Movimientos');
  const safeCode = project.proyecto.replace(/[^a-zA-Z0-9_-]/g, '_');
  XLSX.writeFile(workbook, `Proyecto_${safeCode}_Movimientos_${year}.xlsx`);
}

export function exportProjectDetailToPDF(
  project: AggregatedProjectSummary,
  movements: ExecutionRecord[],
  year: number
): void {
  const doc = new jsPDF({
    orientation: 'landscape',
    unit: 'mm',
    format: 'letter',
  });

  const pageWidth = doc.internal.pageSize.getWidth();

  // Institutional Navy Header Banner
  doc.setFillColor(11, 37, 69); // #0B2545
  doc.rect(0, 0, pageWidth, 24, 'F');

  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(13);
  doc.text(`SISTEMA DE CONSULTA DE EJECUCIÓN DE PROYECTOS ${year}`, 14, 10.5);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.5);
  doc.text(`Ficha Detallada de Ejecución Presupuestal · Generado el ${new Date().toLocaleDateString('es-CO')}`, 14, 17);

  // Project Title & Prominent Total Executed Box (Displayed FIRST per requirement)
  doc.setTextColor(15, 23, 42);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10);
  doc.text(`PROYECTO N° ${project.proyecto}`, 14, 33);

  doc.setFontSize(12);
  const titleLines = doc.splitTextToSize(project.nombreProyecto || 'Sin nombre registrado', pageWidth - 95);
  doc.text(titleLines, 14, 39);

  // Highlighted Total Executed KPI box on right
  const boxX = pageWidth - 78;
  doc.setFillColor(240, 253, 244); // light emerald tint
  doc.setDrawColor(22, 163, 74); // #16A34A
  doc.roundedRect(boxX, 29, 64, 22, 2, 2, 'FD');

  doc.setTextColor(21, 128, 61);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8);
  doc.text('TOTAL EJECUTADO (VALOR ORDEN)', boxX + 4, 35);
  doc.setFontSize(13.5);
  doc.text(formatCOP(project.totalExecuted), boxX + 4, 43);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8);
  doc.setTextColor(51, 65, 85);
  doc.text(`${formatIntegerCO(project.recordCount)} registros asociados`, boxX + 4, 48.5);

  const titleBottomY = 39 + titleLines.length * 5;
  const metaStartY = Math.max(56, titleBottomY + 4);

  // Structured Project Metadata Table
  autoTable(doc, {
    startY: metaStartY,
    theme: 'grid',
    styles: {
      fontSize: 8,
      cellPadding: 2.2,
      textColor: [15, 23, 42],
      lineColor: [203, 213, 225],
      lineWidth: 0.2,
    },
    headStyles: {
      fillColor: [241, 245, 249],
      textColor: [15, 23, 42],
      fontStyle: 'bold',
    },
    body: [
      [
        'Unidad Ejecutora',
        project.unidadEjecutora || '—',
        'Sector / Nombre',
        [project.sector, project.nombreSector].filter(Boolean).join(' - ') || '—',
      ],
      [
        'Programa / Nombre',
        [project.programa, project.nombrePrograma].filter(Boolean).join(' - ') || '—',
        'Subprograma',
        project.subprograma || '—',
      ],
      [
        'Producto / Nombre',
        [project.producto, project.nombreProducto].filter(Boolean).join(' - ') || '—',
        'Saldo Actual / Devoluciones',
        `${formatCOP(project.totalSaldoActual)} / ${formatCOP(project.totalDevoluciones)}`,
      ],
    ],
    columnStyles: {
      0: { fontStyle: 'bold', fillColor: [248, 250, 252], cellWidth: 36 },
      1: { cellWidth: 88 },
      2: { fontStyle: 'bold', fillColor: [248, 250, 252], cellWidth: 42 },
      3: { cellWidth: 'auto' },
    },
    margin: { left: 14, right: 14 },
  });

  const afterMetaY = (doc as unknown as { lastAutoTable: { finalY: number } }).lastAutoTable.finalY + 6;

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9.5);
  doc.setTextColor(11, 37, 69);
  doc.text(`Detalle de Movimientos Asociados (${formatIntegerCO(movements.length)})`, 14, afterMetaY);

  autoTable(doc, {
    startY: afterMetaY + 3,
    theme: 'striped',
    styles: {
      fontSize: 7.2,
      cellPadding: 1.8,
      overflow: 'linebreak',
      textColor: [15, 23, 42],
    },
    headStyles: {
      fillColor: [11, 37, 69],
      textColor: [255, 255, 255],
      fontStyle: 'bold',
      fontSize: 7.5,
    },
    head: [[
      'Fecha',
      'Artículo',
      'Código',
      'Fuente del Recurso',
      'Identificación',
      'Tercero',
      'Valor Orden',
      'Saldo Actual',
      'Devoluciones',
      'Objeto',
    ]],
    body: movements.map((m) => [
      m.fechaDisplay || '—',
      m.articulo || '—',
      m.codigo || '—',
      m.fuenteRecurso || '—',
      m.identificacion || '—',
      m.tercero || '—',
      formatCOP(m.valorOrden),
      formatCOP(m.saldoActual),
      formatCOP(m.devoluciones),
      m.objeto || '—',
    ]),
    columnStyles: {
      0: { cellWidth: 18 },
      1: { cellWidth: 20 },
      2: { cellWidth: 18 },
      3: { cellWidth: 26 },
      4: { cellWidth: 20 },
      5: { cellWidth: 32 },
      6: { halign: 'right', cellWidth: 24, fontStyle: 'bold' },
      7: { halign: 'right', cellWidth: 22 },
      8: { halign: 'right', cellWidth: 20 },
      9: { cellWidth: 'auto' },
    },
    margin: { left: 14, right: 14 },
    didDrawPage: (data) => {
      const pageCount = doc.getNumberOfPages();
      doc.setFontSize(7.5);
      doc.setTextColor(100, 116, 139);
      doc.text(
        `Página ${data.pageNumber} de ${pageCount}`,
        pageWidth - 32,
        doc.internal.pageSize.getHeight() - 7
      );
    },
  });

  const safeCode = project.proyecto.replace(/[^a-zA-Z0-9_-]/g, '_');
  doc.save(`Ficha_Proyecto_${safeCode}_${year}.pdf`);
}
