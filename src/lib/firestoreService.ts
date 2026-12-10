import { User } from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import {
  AggregatedProjectSummary,
  BudgetDatasetMeta,
  ExecutionRecord,
} from '../types/budget';
import { aggregateProjectsFromRecords } from './excelParser';
import { db, handleFirestoreError, OperationType } from './firebase';

const CHUNK_SIZE = 300;
const WRITE_BATCH_CONCURRENCY = 4;

function sanitizeId(raw: string): string {
  const cleaned = raw.replace(/[^a-zA-Z0-9_\-]/g, '_').slice(0, 120);
  return cleaned || `ds_${Date.now()}`;
}

function stripUndefined<T extends Record<string, unknown>>(obj: T): T {
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(obj)) {
    if (v !== undefined) {
      out[k] = v;
    }
  }
  return out as T;
}

function chunkArray<T>(items: T[], size: number): T[][] {
  const chunks: T[][] = [];
  for (let i = 0; i < items.length; i += size) {
    chunks.push(items.slice(i, i + size));
  }
  return chunks;
}

async function runInBatches<T>(
  items: T[],
  concurrency: number,
  worker: (item: T, index: number) => Promise<void>
): Promise<void> {
  for (let i = 0; i < items.length; i += concurrency) {
    const slice = items.slice(i, i + concurrency);
    await Promise.all(slice.map((item, offset) => worker(item, i + offset)));
  }
}

export async function ensureUserProfile(user: User): Promise<void> {
  const path = `users/${user.uid}`;
  const ref = doc(db, 'users', user.uid);
  try {
    const snap = await getDoc(ref);
    const safeDisplayName = (user.displayName || 'Analista Presupuestal').slice(0, 200);
    const safeEmail = (user.email || '').slice(0, 256);

    if (!snap.exists()) {
      await setDoc(ref, {
        uid: user.uid,
        email: safeEmail,
        displayName: safeDisplayName,
        role: 'analyst',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      const existing = snap.data();
      if (existing.displayName !== safeDisplayName) {
        await updateDoc(ref, {
          displayName: safeDisplayName,
          updatedAt: serverTimestamp(),
        });
      }
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function listUserDatasets(uid: string): Promise<BudgetDatasetMeta[]> {
  const path = 'datasets';
  try {
    const q = query(
      collection(db, path),
      where('ownerId', '==', uid),
      orderBy('updatedAt', 'desc'),
      limit(50)
    );
    const snapshot = await getDocs(q);
    return snapshot.docs.map((d) => d.data() as BudgetDatasetMeta);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function loadDatasetData(
  datasetId: string,
  uid: string
): Promise<{ records: ExecutionRecord[]; projects: AggregatedProjectSummary[] }> {
  const rawPath = `datasets/${datasetId}/rawChunks`;
  const projPath = `datasets/${datasetId}/projectChunks`;

  let rawRecords: ExecutionRecord[] = [];
  let projects: AggregatedProjectSummary[] = [];

  try {
    const rawQuery = query(
      collection(db, rawPath),
      where('ownerId', '==', uid),
      orderBy('chunkIndex', 'asc'),
      limit(200)
    );
    const rawSnap = await getDocs(rawQuery);
    for (const d of rawSnap.docs) {
      const data = d.data() as { records?: ExecutionRecord[] };
      if (Array.isArray(data.records)) {
        rawRecords = rawRecords.concat(data.records);
      }
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, rawPath);
  }

  try {
    const projQuery = query(
      collection(db, projPath),
      where('ownerId', '==', uid),
      orderBy('chunkIndex', 'asc'),
      limit(200)
    );
    const projSnap = await getDocs(projQuery);
    for (const d of projSnap.docs) {
      const data = d.data() as { projects?: AggregatedProjectSummary[] };
      if (Array.isArray(data.projects)) {
        projects = projects.concat(data.projects);
      }
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, projPath);
  }

  return { records: rawRecords, projects };
}

export interface SaveDatasetProgress {
  phase: 'preparing' | 'saving_raw' | 'saving_projects' | 'finalizing';
  percent: number;
  detail: string;
}

export async function createDatasetInFirestore(params: {
  uid: string;
  year: number;
  name: string;
  fileName: string;
  sheetName: string;
  records: ExecutionRecord[];
  projects: AggregatedProjectSummary[];
  totalExecuted: number;
  validProjectCount: number;
  excludedRecordsCount: number;
  onProgress?: (progress: SaveDatasetProgress) => void;
}): Promise<BudgetDatasetMeta> {
  const {
    uid,
    year,
    name,
    fileName,
    sheetName,
    records,
    projects,
    totalExecuted,
    validProjectCount,
    excludedRecordsCount,
    onProgress,
  } = params;

  const datasetId = sanitizeId(`ej_${year}_${Date.now()}`);
  const datasetPath = `datasets/${datasetId}`;
  const datasetRef = doc(db, 'datasets', datasetId);

  const sanitizedRecords = records.map((r) => stripUndefined({ ...r }));
  const sanitizedProjects = projects.map((p) => stripUndefined({ ...p }));

  const rawChunks = chunkArray(sanitizedRecords, CHUNK_SIZE);
  const projectChunks = chunkArray(sanitizedProjects, CHUNK_SIZE);

  onProgress?.({
    phase: 'preparing',
    percent: 10,
    detail: `Creando registro maestro del período ${year}...`,
  });

  try {
    await setDoc(datasetRef, {
      id: datasetId,
      ownerId: uid,
      year: Math.trunc(year),
      name: name.slice(0, 200),
      fileName: fileName.slice(0, 255),
      sheetName: sheetName.slice(0, 100),
      totalRecords: sanitizedRecords.length,
      validProjectCount,
      excludedRecordsCount,
      totalExecuted,
      rawChunkCount: rawChunks.length,
      summaryChunkCount: projectChunks.length,
      status: 'importing',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, datasetPath);
  }

  // Write raw execution records chunks
  let completedRaw = 0;
  try {
    await runInBatches(rawChunks, WRITE_BATCH_CONCURRENCY, async (chunk, idx) => {
      const chunkId = `chunk_${idx}`;
      const chunkRef = doc(db, 'datasets', datasetId, 'rawChunks', chunkId);
      await setDoc(chunkRef, {
        ownerId: uid,
        datasetId,
        chunkIndex: idx,
        recordCount: chunk.length,
        records: chunk,
        createdAt: serverTimestamp(),
      });
      completedRaw += 1;
      const pct = 15 + Math.round((completedRaw / Math.max(1, rawChunks.length)) * 55);
      onProgress?.({
        phase: 'saving_raw',
        percent: pct,
        detail: `Guardando registros originales (${completedRaw}/${rawChunks.length} bloques)...`,
      });
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `${datasetPath}/rawChunks`);
  }

  // Write aggregated project summaries chunks
  let completedProj = 0;
  try {
    await runInBatches(projectChunks, WRITE_BATCH_CONCURRENCY, async (chunk, idx) => {
      const chunkId = `pchunk_${idx}`;
      const chunkRef = doc(db, 'datasets', datasetId, 'projectChunks', chunkId);
      await setDoc(chunkRef, {
        ownerId: uid,
        datasetId,
        chunkIndex: idx,
        projectCount: chunk.length,
        projects: chunk,
        createdAt: serverTimestamp(),
      });
      completedProj += 1;
      const pct = 70 + Math.round((completedProj / Math.max(1, projectChunks.length)) * 20);
      onProgress?.({
        phase: 'saving_projects',
        percent: pct,
        detail: `Guardando resumen agregado de proyectos (${completedProj}/${projectChunks.length})...`,
      });
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `${datasetPath}/projectChunks`);
  }

  // Finalize dataset status
  onProgress?.({
    phase: 'finalizing',
    percent: 95,
    detail: 'Finalizando verificación de base de datos...',
  });

  try {
    await updateDoc(datasetRef, {
      status: 'ready',
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, datasetPath);
  }

  onProgress?.({
    phase: 'finalizing',
    percent: 100,
    detail: 'Importación completada.',
  });

  return {
    id: datasetId,
    ownerId: uid,
    year: Math.trunc(year),
    name: name.slice(0, 200),
    fileName: fileName.slice(0, 255),
    sheetName: sheetName.slice(0, 100),
    totalRecords: sanitizedRecords.length,
    validProjectCount,
    excludedRecordsCount,
    totalExecuted,
    rawChunkCount: rawChunks.length,
    summaryChunkCount: projectChunks.length,
    status: 'ready',
  };
}

/**
 * Merges new Excel records into an existing dataset while strictly avoiding duplicates
 * and preserving all original records in Firestore.
 */
export async function mergeIntoExistingDataset(params: {
  uid: string;
  existingMeta: BudgetDatasetMeta;
  existingRecords: ExecutionRecord[];
  incomingRecords: ExecutionRecord[];
  newFileName: string;
  sheetName: string;
  onProgress?: (progress: SaveDatasetProgress) => void;
}): Promise<{
  updatedMeta: BudgetDatasetMeta;
  combinedRecords: ExecutionRecord[];
  combinedProjects: AggregatedProjectSummary[];
  newRowsAdded: number;
  duplicateRowsSkipped: number;
}> {
  const {
    uid,
    existingMeta,
    existingRecords,
    incomingRecords,
    newFileName,
    sheetName,
    onProgress,
  } = params;

  const existingHashes = new Set(existingRecords.map((r) => r.rowHash));
  const newRecords: ExecutionRecord[] = [];
  let duplicateRowsSkipped = 0;

  for (const rec of incomingRecords) {
    if (existingHashes.has(rec.rowHash)) {
      duplicateRowsSkipped += 1;
    } else {
      existingHashes.add(rec.rowHash);
      newRecords.push(
        stripUndefined({
          ...rec,
          rowIndex: existingRecords.length + newRecords.length + 1,
        })
      );
    }
  }

  const combinedRecords = [...existingRecords, ...newRecords];
  const aggregated = aggregateProjectsFromRecords(combinedRecords);

  if (newRecords.length === 0) {
    return {
      updatedMeta: existingMeta,
      combinedRecords,
      combinedProjects: aggregated.projects,
      newRowsAdded: 0,
      duplicateRowsSkipped,
    };
  }

  const datasetId = existingMeta.id;
  const datasetPath = `datasets/${datasetId}`;
  const datasetRef = doc(db, 'datasets', datasetId);

  const newRawChunks = chunkArray(newRecords, CHUNK_SIZE);
  const startChunkIndex = existingMeta.rawChunkCount;

  onProgress?.({
    phase: 'saving_raw',
    percent: 20,
    detail: `Agregando ${newRecords.length} registros nuevos sin duplicar los ${existingRecords.length} existentes...`,
  });

  // Append only new raw chunks (preserving existing original rawChunks)
  let completedRaw = 0;
  try {
    await runInBatches(newRawChunks, WRITE_BATCH_CONCURRENCY, async (chunk, offset) => {
      const idx = startChunkIndex + offset;
      const chunkId = `chunk_${idx}_${Date.now()}`;
      const chunkRef = doc(db, 'datasets', datasetId, 'rawChunks', chunkId);
      await setDoc(chunkRef, {
        ownerId: uid,
        datasetId,
        chunkIndex: idx,
        recordCount: chunk.length,
        records: chunk,
        createdAt: serverTimestamp(),
      });
      completedRaw += 1;
      const pct = 20 + Math.round((completedRaw / Math.max(1, newRawChunks.length)) * 40);
      onProgress?.({
        phase: 'saving_raw',
        percent: pct,
        detail: `Guardando nuevos bloques originales (${completedRaw}/${newRawChunks.length})...`,
      });
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `${datasetPath}/rawChunks`);
  }

  // Delete old projectChunks and recreate updated aggregated projectChunks
  onProgress?.({
    phase: 'saving_projects',
    percent: 65,
    detail: 'Recalculando resumen agregado de proyectos...',
  });

  try {
    const oldProjQuery = query(
      collection(db, `${datasetPath}/projectChunks`),
      where('ownerId', '==', uid),
      limit(200)
    );
    const oldProjSnap = await getDocs(oldProjQuery);
    const batch = writeBatch(db);
    oldProjSnap.docs.forEach((d) => batch.delete(d.ref));
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `${datasetPath}/projectChunks`);
  }

  const sanitizedProjects = aggregated.projects.map((p) => stripUndefined({ ...p }));
  const newProjectChunks = chunkArray(sanitizedProjects, CHUNK_SIZE);

  try {
    await runInBatches(newProjectChunks, WRITE_BATCH_CONCURRENCY, async (chunk, idx) => {
      const chunkId = `pchunk_${Date.now()}_${idx}`;
      const chunkRef = doc(db, 'datasets', datasetId, 'projectChunks', chunkId);
      await setDoc(chunkRef, {
        ownerId: uid,
        datasetId,
        chunkIndex: idx,
        projectCount: chunk.length,
        projects: chunk,
        createdAt: serverTimestamp(),
      });
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `${datasetPath}/projectChunks`);
  }

  onProgress?.({
    phase: 'finalizing',
    percent: 90,
    detail: 'Actualizando totales consolidados...',
  });

  const nextRawChunkCount = startChunkIndex + newRawChunks.length;
  try {
    await updateDoc(datasetRef, {
      fileName: newFileName.slice(0, 255),
      sheetName: sheetName.slice(0, 100),
      totalRecords: combinedRecords.length,
      validProjectCount: aggregated.validProjectCount,
      excludedRecordsCount: aggregated.excludedRecordsCount,
      totalExecuted: aggregated.totalExecuted,
      rawChunkCount: nextRawChunkCount,
      summaryChunkCount: newProjectChunks.length,
      status: 'ready',
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, datasetPath);
  }

  onProgress?.({
    phase: 'finalizing',
    percent: 100,
    detail: 'Actualización finalizada.',
  });

  const updatedMeta: BudgetDatasetMeta = {
    ...existingMeta,
    fileName: newFileName.slice(0, 255),
    sheetName: sheetName.slice(0, 100),
    totalRecords: combinedRecords.length,
    validProjectCount: aggregated.validProjectCount,
    excludedRecordsCount: aggregated.excludedRecordsCount,
    totalExecuted: aggregated.totalExecuted,
    rawChunkCount: nextRawChunkCount,
    summaryChunkCount: newProjectChunks.length,
    status: 'ready',
  };

  return {
    updatedMeta,
    combinedRecords,
    combinedProjects: aggregated.projects,
    newRowsAdded: newRecords.length,
    duplicateRowsSkipped,
  };
}

export async function deleteDatasetFromFirestore(datasetId: string, uid: string): Promise<void> {
  const datasetPath = `datasets/${datasetId}`;

  try {
    const rawQ = query(
      collection(db, `${datasetPath}/rawChunks`),
      where('ownerId', '==', uid),
      limit(200)
    );
    const rawSnap = await getDocs(rawQ);
    const rawChunksDocs = chunkArray(rawSnap.docs, 400);
    for (const group of rawChunksDocs) {
      const batch = writeBatch(db);
      group.forEach((d) => batch.delete(d.ref));
      await batch.commit();
    }

    const projQ = query(
      collection(db, `${datasetPath}/projectChunks`),
      where('ownerId', '==', uid),
      limit(200)
    );
    const projSnap = await getDocs(projQ);
    const projChunksDocs = chunkArray(projSnap.docs, 400);
    for (const group of projChunksDocs) {
      const batch = writeBatch(db);
      group.forEach((d) => batch.delete(d.ref));
      await batch.commit();
    }

    await deleteDoc(doc(db, 'datasets', datasetId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, datasetPath);
  }
}
