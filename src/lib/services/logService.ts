import {
  collection,
  query,
  orderBy,
  limit,
  getDocs,
  startAfter,
  type QueryDocumentSnapshot,
  type DocumentData,
} from "firebase/firestore";
import { db } from "@/lib/firebase/config";

export interface AuditLogEntry {
  id: string;
  timestamp: number;
  type: 'KAS' | 'JIMPITAN' | 'TABUNGAN';
  action: string;
  petugas_id: string;
  nominal: number;
  keterangan: string;
}

/** Kursor paginasi audit: dokumen terakhir tiap koleksi. */
export interface AuditLogCursor {
  kas: QueryDocumentSnapshot<DocumentData> | null;
  jimpitan: QueryDocumentSnapshot<DocumentData> | null;
  tabungan: QueryDocumentSnapshot<DocumentData> | null;
  // Koleksi yang sudah habis tidak diambil lagi.
  done: { kas: boolean; jimpitan: boolean; tabungan: boolean };
}

const EMPTY_CURSOR: AuditLogCursor = {
  kas: null,
  jimpitan: null,
  tabungan: null,
  done: { kas: false, jimpitan: false, tabungan: false },
};

type LogType = AuditLogEntry['type'];

const COLLECTIONS: Record<LogType, string> = {
  KAS: "kas_transactions",
  JIMPITAN: "jimpitan_transactions",
  TABUNGAN: "tabungan_transactions",
};

function toEntry(type: LogType, docSnap: QueryDocumentSnapshot<DocumentData>): AuditLogEntry {
  const data = docSnap.data();
  if (type === 'KAS') {
    return {
      id: docSnap.id,
      timestamp: data.createdAt?.toMillis() || 0,
      type,
      action: data.jenis === 'MASUK' ? 'Kas Masuk' : 'Kas Keluar',
      petugas_id: data.petugas_id,
      nominal: data.nominal,
      keterangan: data.keterangan,
    };
  }
  if (type === 'JIMPITAN') {
    return {
      id: docSnap.id,
      timestamp: data.createdAt || 0,
      type,
      action: 'Tarikan Jimpitan',
      petugas_id: data.petugas_id,
      nominal: data.nominal,
      keterangan: `Penarikan jimpitan warga`,
    };
  }
  return {
    id: docSnap.id,
    timestamp: data.createdAt?.toMillis() || 0,
    type,
    action: data.jenis === 'SETOR' ? 'Setoran Tabungan' : 'Penarikan Tabungan',
    petugas_id: data.petugas_id,
    nominal: data.nominal,
    keterangan: data.keterangan || (data.jenis === 'SETOR' ? 'Setoran masal/individu' : 'Penarikan tabungan'),
  };
}

export class LogService {
  /**
   * Placeholder untuk addLog jika dibutuhkan di masa depan.
   * Saat ini log ditarik dinamis dari koleksi transaksi masing-masing.
   */
  static async addLog(petugasId: string, type: string, action: string) {
    console.log(`[Log] ${type} - ${action} by ${petugasId}`);
    // Untuk saat ini kita tidak menulis ke koleksi khusus log
    // karena LogService.getRecentLogs menarik langsung dari koleksi transaksi.
  }

  /**
   * Satu halaman audit gabungan tiga koleksi, urut waktu terbaru dulu.
   * Tiap koleksi diambil pageSize dokumen dari kursornya, digabung,
   * lalu dipotong pageSize. Sisa yang belum tampil tidak hilang:
   * kursor hanya maju sejauh dokumen yang benar-benar ditampilkan,
   * jadi halaman berikutnya melanjutkan tanpa mengulang dan tanpa melompat.
   */
  static async getLogsPage(
    pageSize: number,
    cursor: AuditLogCursor = EMPTY_CURSOR
  ): Promise<{ logs: AuditLogEntry[]; cursor: AuditLogCursor; hasMore: boolean }> {
    if (!db) return { logs: [], cursor, hasMore: false };

    const types: LogType[] = ['KAS', 'JIMPITAN', 'TABUNGAN'];
    const keyOf = (t: LogType) => t.toLowerCase() as 'kas' | 'jimpitan' | 'tabungan';

    const fetched = await Promise.all(
      types.map(async (type) => {
        const key = keyOf(type);
        if (cursor.done[key]) return { type, docs: [] as QueryDocumentSnapshot<DocumentData>[] };
        const constraints = [
          orderBy("createdAt", "desc"),
          ...(cursor[key] ? [startAfter(cursor[key])] : []),
          limit(pageSize),
        ];
        const snapshot = await getDocs(
          query(collection(db!, COLLECTIONS[type]), ...constraints)
        );
        return { type, docs: snapshot.docs };
      })
    );

    // Gabung semua calon, urut waktu, ambil satu halaman.
    const candidates = fetched
      .flatMap(({ type, docs }) => docs.map((d) => ({ type, doc: d, entry: toEntry(type, d) })))
      .sort((a, b) => b.entry.timestamp - a.entry.timestamp);

    const page = candidates.slice(0, pageSize);
    const shownIds = new Set(page.map((c) => `${c.type}:${c.doc.id}`));

    // Kursor baru: dokumen terakhir yang ditampilkan per koleksi.
    // Koleksi habis bila dokumen yang diambil kurang dari pageSize
    // dan semuanya sudah ditampilkan.
    const nextCursor: AuditLogCursor = {
      kas: cursor.kas,
      jimpitan: cursor.jimpitan,
      tabungan: cursor.tabungan,
      done: { ...cursor.done },
    };
    for (const { type, docs } of fetched) {
      const key = keyOf(type);
      const shown = docs.filter((d) => shownIds.has(`${type}:${d.id}`));
      if (shown.length > 0) {
        nextCursor[key] = shown[shown.length - 1];
      }
      if (docs.length < pageSize && shown.length === docs.length) {
        nextCursor.done[key] = true;
      }
    }

    const hasMore =
      candidates.length > pageSize ||
      types.some((t) => !nextCursor.done[keyOf(t)]);

    return { logs: page.map((c) => c.entry), cursor: nextCursor, hasMore };
  }

  static async getRecentLogs(limitCount: number = 50): Promise<AuditLogEntry[]> {
    const { logs } = await this.getLogsPage(limitCount);
    return logs;
  }
}
