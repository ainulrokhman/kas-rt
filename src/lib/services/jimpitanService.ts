import { JimpitanRepository } from '@/lib/repositories/jimpitanRepository';
import { WargaRepository } from '@/lib/repositories/wargaRepository';
import { JimpitanReportRow, JimpitanAnnualReportRow, JimpitanWeeklyStatus, JimpitanMonthTarget } from '@/types/jimpitan';

export class JimpitanService {
  /**
   * Men-generate laporan bulanan Jimpitan 
   * @param targetYearMonth format "YYYY-MM"
   */
  static async getLaporanBulanan(targetYearMonth: string): Promise<{ reports: JimpitanReportRow[], currentTarget: JimpitanMonthTarget | null }> {
    // 1. Dapatkan daftar warga aktif
    const activeWargas = await WargaRepository.getAll();
    
    // 2. Dapatkan semua transaksi uang masuk hingga bulan ini
    const transactions = await JimpitanRepository.getTransactionsUpToMonth(targetYearMonth);

    // 3. Identifikasi warga yang sudah dihapus tapi punya transaksi
    const activeWargaIds = new Set(activeWargas.map(w => w.id));
    const deletedWargaIdsWithData = new Set(
      transactions
        .filter(t => !activeWargaIds.has(t.warga_id))
        .map(t => t.warga_id)
    );

    // Ambil detail warga yang sudah dihapus tersebut
    const deletedWargas = await WargaRepository.getByIds(Array.from(deletedWargaIdsWithData));

    // Gabungkan warga aktif dan warga dihapus yang punya data
    const wargasList = [...activeWargas, ...deletedWargas];
    
    // 4. Akses target bulan ini (otomatis dilock jika belum ada).
    // Sesi dev lihat-saja tidak mengunci: getMonthTarget mengembalikan null,
    // lalu target bulan ini disusun dari nominal global tanpa menulis.
    let currentMonthTarget = await JimpitanRepository.getMonthTarget(targetYearMonth, true);
    if (!currentMonthTarget) {
      const setting = await JimpitanRepository.getGlobalSetting();
      currentMonthTarget = {
        id: targetYearMonth,
        nominal_mingguan: setting.nominal_default,
        total_kamis: this.countThursdays(targetYearMonth),
        lokasi_tahlil: {},
        createdAt: 0
      };
    }

    // 5. Dapatkan semua target hingga bulan ini untuk perhitungan potongan saldo
    const targets = await JimpitanRepository.getAllTargetsUpToMonth(targetYearMonth);
    // Buat map target untuk kemudahan pembacaan
    const targetMap = new Map<string, typeof currentMonthTarget>();
    targets.forEach(t => targetMap.set(t.id, t));

    // 6. Kita butuh mencari 'Kapan arisan/jimpitan ini dimulai' agar kita tahu sejak kapan membebankan tagihan.
    // Asumsi: Jimpitan dimulai dari bulan transaksi paling awal di sistem, ATAU kalau kosong, ya bulan ini.
    let startYearMonth = targetYearMonth;
    if (transactions.length > 0) {
      startYearMonth = transactions.reduce((min, t) => t.bulan_tahun < min ? t.bulan_tahun : min, transactions[0].bulan_tahun);
    }

    // Bangun daftar semua bulan dari startYearMonth sampai targetYearMonth
    const allMonthsRange = this.getMonthsRange(startYearMonth, targetYearMonth);

    // Pastikan semua bulan di range punya target definition. Jika blm ada di database, kita anggap pakai global setting.
    // (Biar logicnya ga bocor)
    const globalSetting = await JimpitanRepository.getGlobalSetting();
    const finalTargets = allMonthsRange.map(ym => {
        if (targetMap.has(ym)) return targetMap.get(ym)!;
        return {
            id: ym,
            nominal_mingguan: globalSetting.nominal_default,
            total_kamis: this.countThursdays(ym),
            createdAt: 0
        };
    });

    const reports: JimpitanReportRow[] = [];

    // 7. Kalkulasi per warga
    for (const warga of wargasList) {
      // 7a. Kumpulkan semua transaksi milik warga ini
      const wargaTxs = transactions.filter(t => t.warga_id === warga.id);
      
      // Total uang masuk SEPANJANG MASA
      const totalUangMasuk = wargaTxs.reduce((sum, tx) => sum + tx.nominal, 0);
      
      // Uang masuk KHUSUS bulan tersebut (hanya untuk info di UI)
      const uangMasukBulanIni = wargaTxs
        .filter(t => t.bulan_tahun === targetYearMonth)
        .reduce((sum, tx) => sum + tx.nominal, 0);

      // 7b. Berapa tagihan masa lalu? (Semua bulan sebelum targetYearMonth)
      let totalTagihanLalu = 0;
      for (const t of finalTargets) {
          if (t.id < targetYearMonth) {
              totalTagihanLalu += (t.nominal_mingguan * t.total_kamis);
          }
      }

      // 7c. Saldo yang bisa dipakai untuk bulan ini
      // Saldo = Total Kas Masuk - Total Tagihan Masa Lalu
      const saldoTersediaBulanIni = totalUangMasuk - totalTagihanLalu;

      // --- LOGIKA PENGECEALIAN ---
      // Jika warga dikecualikan DAN tidak ada uang masuk di bulan ini, kita skip dari laporan.
      // Ini agar laporan tetap akurat terhadap kas riil tapi bersih dari warga non-aktif.
      if (warga.dikecualikan_jimpitan && uangMasukBulanIni === 0) {
        continue;
      }

      // Jika saldoTersediaBulanIni negatif, artinya dia punya tunggakan dari bulan sebelumnya.
      // Jika positif, kita alokasikan ke minggu-minggu di bulan ini.

      // 7d. Alokasi ke minggu-minggu di targetYearMonth
      const weeklyStatuses: JimpitanWeeklyStatus[] = [];
      const nominalPerMinggu = currentMonthTarget.nominal_mingguan;
      
      // Catatan: Walaupun punya tunggakan lama (saldo negatif),
      // untuk Laporan Bulan Ini (Ceklis Mingguan), tagihan dialokasikan berurut.
      // Skenario A: Warga bayar 10rb. Tapi saldo bulan lalu minus 6rb. Berarti saldo available cuma 4rb. 
      // 4rb ini yg dialokasikan ke bulan ini. (2 minggu lunas).

      let remainingToAllocate = saldoTersediaBulanIni;
      
      const [y, m] = targetYearMonth.split('-');
      const thursdays = [];
      const dateC = new Date(parseInt(y), parseInt(m)-1, 1);
      while(dateC.getMonth() === parseInt(m)-1) {
          if (dateC.getDay() === 4) thursdays.push(dateC.getDate());
          dateC.setDate(dateC.getDate() + 1);
      }

      for (let i = 1; i <= currentMonthTarget.total_kamis; i++) {
        // Tentukan batas rentang tanggal minggu ke-i bersangkutan
        const dateStart = i === 1 ? 1 : thursdays[i-2] + 1;
        const dateEnd = i === currentMonthTarget.total_kamis ? 31 : thursdays[i-1];
        
        // Cek total transaksi di minggu ini
        let nominalAsliMingguIni = 0;
        wargaTxs.filter(t => t.bulan_tahun === targetYearMonth).forEach(tx => {
             const txDate = new Date(tx.tanggal_bayar).getDate();
             if (txDate >= dateStart && txDate <= dateEnd) {
                 nominalAsliMingguIni += tx.nominal;
             }
        });

        if (remainingToAllocate >= nominalPerMinggu) {
            // Cukup untuk 1 minggu penuh
            weeklyStatuses.push({ minggu_ke: i, status: 'LUNAS', target: nominalPerMinggu, terbayar: nominalPerMinggu, nominal_asli_transaksi: nominalAsliMingguIni });
            remainingToAllocate -= nominalPerMinggu;
        } else if (remainingToAllocate > 0) {
            // Sisa tanggung (misal 1000)
            weeklyStatuses.push({ minggu_ke: i, status: 'PARSIAL', target: nominalPerMinggu, terbayar: remainingToAllocate, nominal_asli_transaksi: nominalAsliMingguIni });
            remainingToAllocate = 0; // Habis
        } else {
            // Gak ada sisa
            weeklyStatuses.push({ minggu_ke: i, status: 'BELUM', target: nominalPerMinggu, terbayar: 0, nominal_asli_transaksi: nominalAsliMingguIni });
        }
      }

      // Saldo akhir adalah remainingToAllocate setelah dikurangi seluruh tagihan bulan ini
      
      // Filter Akhir: Jika warga sudah dihapus, Tampilkan HANYA jika ada transaksi di bulan ini ATAU saldo tidak nol
      if (warga.isDeleted) {
        const hasTransactionsThisMonth = uangMasukBulanIni > 0;
        const hasBalance = Math.abs(remainingToAllocate) > 0;
        if (!hasTransactionsThisMonth && !hasBalance) {
          continue;
        }
      }

      reports.push({
          warga_id: warga.id,
          nama_warga: `${warga.nama_lengkap}${warga.isDeleted ? ' (Non-aktif)' : ''}`,
          total_masuk_bulan_ini: uangMasukBulanIni,
          status_mingguan: weeklyStatuses,
          saldo_akhir: remainingToAllocate // Bisa positif (deposit) atau negatif (tunggakan)
      });
    }

    reports.sort((a, b) => a.nama_warga.localeCompare(b.nama_warga, "id-ID"));
    return { reports, currentTarget: currentMonthTarget };
  }

  /**
   * Men-generate laporan tahunan Jimpitan per warga.
   * Keterangan lunas/kurang memperhitungkan saldo: saldo akhir tahun =
   * saldo awal tahun + setoran tahun ini - target tahun ini.
   * @param year tahun terpilih, misal 2026
   */
  static async getLaporanTahunan(year: number): Promise<{ reports: JimpitanAnnualReportRow[], targetTahunIni: number }> {
    const yearStr = String(year);
    const endYearMonth = `${yearStr}-12`;

    // 1. Warga aktif + warga terhapus yang punya transaksi (pola sama laporan bulanan)
    const activeWargas = await WargaRepository.getAll();
    const transactions = await JimpitanRepository.getTransactionsUpToMonth(endYearMonth);

    const activeWargaIds = new Set(activeWargas.map(w => w.id));
    const deletedWargaIdsWithData = new Set(
      transactions
        .filter(t => !activeWargaIds.has(t.warga_id))
        .map(t => t.warga_id)
    );
    const deletedWargas = await WargaRepository.getByIds(Array.from(deletedWargaIdsWithData));
    const wargasList = [...activeWargas, ...deletedWargas];

    // 2. Target tiap bulan dari awal jimpitan sampai Desember tahun terpilih.
    // Bulan tanpa snapshot target memakai nominal global (pola sama laporan bulanan).
    // Laporan tahunan tidak mengunci target bulan apa pun.
    const targets = await JimpitanRepository.getAllTargetsUpToMonth(endYearMonth);
    const targetMap = new Map<string, JimpitanMonthTarget>();
    targets.forEach(t => targetMap.set(t.id, t));

    let startYearMonth = `${yearStr}-01`;
    if (transactions.length > 0) {
      startYearMonth = transactions.reduce((min, t) => t.bulan_tahun < min ? t.bulan_tahun : min, transactions[0].bulan_tahun);
    }
    if (startYearMonth > endYearMonth) startYearMonth = endYearMonth;

    const globalSetting = await JimpitanRepository.getGlobalSetting();
    const finalTargets = this.getMonthsRange(startYearMonth, endYearMonth).map(ym => {
      if (targetMap.has(ym)) return targetMap.get(ym)!;
      return {
        id: ym,
        nominal_mingguan: globalSetting.nominal_default,
        total_kamis: this.countThursdays(ym),
        createdAt: 0
      };
    });

    // Target sebelum tahun ini dan target tahun ini (berlaku sama tiap warga)
    let targetSebelumTahunIni = 0;
    let targetTahunIni = 0;
    const targetPerBulan = Array.from({ length: 12 }, () => 0);
    for (const t of finalTargets) {
      const nominalBulan = t.nominal_mingguan * t.total_kamis;
      if (t.id < `${yearStr}-01`) {
        targetSebelumTahunIni += nominalBulan;
      } else {
        targetTahunIni += nominalBulan;
        const monthIndex = parseInt(t.id.slice(5, 7), 10) - 1;
        if (monthIndex >= 0 && monthIndex < 12) targetPerBulan[monthIndex] = nominalBulan;
      }
    }

    // 3. Kalkulasi per warga
    const reports: JimpitanAnnualReportRow[] = [];
    for (const warga of wargasList) {
      const wargaTxs = transactions.filter(t => t.warga_id === warga.id);

      const nominalPerBulan = Array.from({ length: 12 }, () => 0);
      let setoranSebelumTahunIni = 0;
      for (const tx of wargaTxs) {
        if (tx.bulan_tahun < `${yearStr}-01`) {
          setoranSebelumTahunIni += tx.nominal;
        } else if (tx.bulan_tahun.startsWith(`${yearStr}-`)) {
          const monthIndex = parseInt(tx.bulan_tahun.slice(5, 7), 10) - 1;
          if (monthIndex >= 0 && monthIndex < 12) nominalPerBulan[monthIndex] += tx.nominal;
        }
      }
      const totalMasukTahunIni = nominalPerBulan.reduce((sum, n) => sum + n, 0);

      // Warga dikecualikan tanpa setoran tahun ini tidak ditampilkan
      // (pola sama laporan bulanan).
      if (warga.dikecualikan_jimpitan && totalMasukTahunIni === 0) {
        continue;
      }

      const saldoAwalTahun = setoranSebelumTahunIni - targetSebelumTahunIni;
      const saldoAkhirTahun = saldoAwalTahun + totalMasukTahunIni - targetTahunIni;

      // Warga terhapus hanya tampil bila ada setoran tahun ini atau saldo tidak nol
      // (pola sama laporan bulanan).
      if (warga.isDeleted && totalMasukTahunIni === 0 && saldoAkhirTahun === 0) {
        continue;
      }

      reports.push({
        warga_id: warga.id,
        nama_warga: `${warga.nama_lengkap}${warga.isDeleted ? ' (Non-aktif)' : ''}`,
        nominal_per_bulan: nominalPerBulan,
        target_per_bulan: targetPerBulan,
        total_masuk_tahun_ini: totalMasukTahunIni,
        target_tahun_ini: targetTahunIni,
        saldo_awal_tahun: saldoAwalTahun,
        saldo_akhir_tahun: saldoAkhirTahun,
        keterangan: saldoAkhirTahun >= 0 ? 'LUNAS' : 'KURANG',
        nominal_kekurangan: saldoAkhirTahun < 0 ? -saldoAkhirTahun : 0
      });
    }

    reports.sort((a, b) => a.nama_warga.localeCompare(b.nama_warga, "id-ID"));
    return { reports, targetTahunIni };
  }

  // Utility List Range YYYY-MM
  private static getMonthsRange(start: string, end: string): string[] {
      const dates: string[] = [];
      let current = start;
      while (current <= end) {
          dates.push(current);
          const [y, m] = current.split('-').map(Number);
          let nY = y;
          let nM = m + 1;
          if (nM > 12) { nM = 1; nY++; }
          current = `${nY}-${nM.toString().padStart(2, '0')}`;
      }
      return dates;
  }

  // Utility Hitung Kamis
  private static countThursdays(yearMonth: string): number {
    const [yearStr, monthStr] = yearMonth.split('-');
    const year = parseInt(yearStr);
    const month = parseInt(monthStr) - 1; 
    let total_kamis = 0;
    const date = new Date(year, month, 1);
    while (date.getMonth() === month) {
      if (date.getDay() === 4) { 
        total_kamis++;
      }
      date.setDate(date.getDate() + 1);
    }
    return total_kamis;
  }
}
