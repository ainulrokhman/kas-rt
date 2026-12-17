import {
  collection,
  getDocs,
  addDoc,
  doc,
  query,
  where,
  deleteDoc,
  serverTimestamp,
  onSnapshot,
  orderBy,
  limit,
  startAfter,
  getAggregateFromServer,
  sum,
  count,
  type QueryDocumentSnapshot,
  type DocumentData
} from "firebase/firestore";
import { db } from "@/lib/firebase/config";
import { KasTransaction } from "@/types/kas";
import { assertNotDevReadOnly } from "@/lib/utils/devReadOnly";

export class KasRepository {
  private static collectionName = "kas_transactions";

  /**
   * Menambah transaksi kas baru
   */
  static async addTransaction(data: Omit<KasTransaction, "id" | "createdAt">): Promise<string> {
    assertNotDevReadOnly();
    if (!db) throw new Error("Firestore instance belum terinisialisasi");

    const insertedData = {
      ...data,
      createdAt: serverTimestamp(),
    };

    const docRef = await addDoc(collection(db, this.collectionName), insertedData);
    return docRef.id;
  }

  /**
   * Mengambil semua transaksi kas
   * Diurutkan berdasarkan tanggal_timestamp desc
   */
  static async getAllTransactions(): Promise<KasTransaction[]> {
    if (!db) throw new Error("Firestore instance belum terinisialisasi");

    const q = query(
      collection(db, this.collectionName),
      orderBy("tanggal_timestamp", "desc")
    );

    const snapshot = await getDocs(q);
    return snapshot.docs.map(docSnap => ({
      id: docSnap.id,
      ...docSnap.data(),
      createdAt: docSnap.data().createdAt?.toMillis() || 0
    })) as KasTransaction[];
  }

  /**
   * Mengamati perubahan transaksi kas secara real-time
   */
  static observeTransactions(callback: (txs: KasTransaction[]) => void): () => void {
    if (!db) return () => {};

    const q = query(
      collection(db, this.collectionName),
      orderBy("tanggal_timestamp", "desc")
    );

    return onSnapshot(q, (snapshot) => {
      const results = snapshot.docs.map(docSnap => ({
        id: docSnap.id,
        ...docSnap.data(),
        createdAt: docSnap.data().createdAt?.toMillis() || 0
      })) as KasTransaction[];
      callback(results);
    }, (error) => {
      console.error("Error observing kas transactions:", error);
    });
  }

  /**
   * Satu halaman transaksi kas, tanggal terbaru dulu, dengan kursor.
   * Mengembalikan dokumen terakhir sebagai kursor halaman berikutnya.
   */
  static async getTransactionsPage(
    pageSize: number,
    cursor?: QueryDocumentSnapshot<DocumentData> | null
  ): Promise<{
    transactions: KasTransaction[];
    lastDoc: QueryDocumentSnapshot<DocumentData> | null;
    hasMore: boolean;
  }> {
    if (!db) throw new Error("Firestore instance belum terinisialisasi");

    const constraints = [
      orderBy("tanggal_timestamp", "desc"),
      ...(cursor ? [startAfter(cursor)] : []),
      limit(pageSize + 1),
    ];
    const snapshot = await getDocs(
      query(collection(db, this.collectionName), ...constraints)
    );

    const hasMore = snapshot.docs.length > pageSize;
    const pageDocs = hasMore ? snapshot.docs.slice(0, pageSize) : snapshot.docs;
    const transactions = pageDocs.map(docSnap => ({
      id: docSnap.id,
      ...docSnap.data(),
      createdAt: docSnap.data().createdAt?.toMillis() || 0
    })) as KasTransaction[];

    return {
      transactions,
      lastDoc: pageDocs.length > 0 ? pageDocs[pageDocs.length - 1] : null,
      hasMore,
    };
  }

  /**
   * Ringkasan seluruh masa lewat agregat server: total masuk, total keluar,
   * jumlah transaksi. Tidak membaca semua dokumen.
   */
  static async getSummaryAggregate(): Promise<{
    totalMasuk: number;
    totalKeluar: number;
    saldo: number;
    totalRecords: number;
  }> {
    if (!db) throw new Error("Firestore instance belum terinisialisasi");

    const col = collection(db, this.collectionName);
    const [masukSnap, keluarSnap, countSnap] = await Promise.all([
      getAggregateFromServer(query(col, where("jenis", "==", "MASUK")), {
        total: sum("nominal"),
      }),
      getAggregateFromServer(query(col, where("jenis", "==", "KELUAR")), {
        total: sum("nominal"),
      }),
      getAggregateFromServer(query(col), { total: count() }),
    ]);

    const totalMasuk = masukSnap.data().total || 0;
    const totalKeluar = keluarSnap.data().total || 0;
    return {
      totalMasuk,
      totalKeluar,
      saldo: totalMasuk - totalKeluar,
      totalRecords: countSnap.data().total || 0,
    };
  }

  /**
   * Menghapus transaksi kas berdasarkan ID
   */
  static async deleteTransaction(id: string): Promise<void> {
    assertNotDevReadOnly();
    if (!db) throw new Error("Firestore instance");
    const docRef = doc(db, this.collectionName, id);
    await deleteDoc(docRef);
  }

  /**
   * Mengecek apakah referensi_id sudah ada (untuk mencegah duplikasi sync jimpitan)
   */
  static async isReferenceExists(referensiId: string): Promise<boolean> {
    if (!db) throw new Error("Firestore instance");

    const q = query(
      collection(db, this.collectionName),
      where("referensi_id", "==", referensiId),
      limit(1)
    );

    const snapshot = await getDocs(q);
    return !snapshot.empty;
  }
}
