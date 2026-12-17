/** Format angka rupiah tanpa awalan Rp, misal 106000 -> "106.000". */
export const formatRupiah = (angka: number) =>
  new Intl.NumberFormat("id-ID", { minimumFractionDigits: 0 }).format(angka);
