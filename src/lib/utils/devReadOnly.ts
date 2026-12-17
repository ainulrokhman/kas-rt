import { SESSION_KEY } from "@/lib/utils/sessionKey";

/**
 * Penjaga lihat-saja untuk sesi dev.
 * Dipanggil di awal setiap fungsi repository yang menulis data,
 * supaya sesi dev tidak bisa mengubah data lewat tampilan mana pun.
 * Ini pagar di aplikasi; pagar data sungguhan tetap aturan Firestore.
 */
export function assertNotDevReadOnly(): void {
  if (typeof window === "undefined") return;
  try {
    const raw = localStorage.getItem(SESSION_KEY);
    if (!raw) return;
    const session = JSON.parse(raw) as { is_dev?: boolean };
    if (session.is_dev === true) {
      throw new Error("Sesi dev hanya bisa melihat, tidak bisa mengubah data.");
    }
  } catch (e) {
    if (e instanceof Error && e.message.includes("Sesi dev")) throw e;
    // Session rusak bukan urusan penjaga ini.
  }
}
