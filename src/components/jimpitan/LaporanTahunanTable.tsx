"use client";

import { JimpitanAnnualReportRow } from "@/types/jimpitan";
import { useState } from "react";
import {
  ChevronDown,
  ChevronUp,
  FileSpreadsheet,
  FileText,
  Wallet,
} from "lucide-react";

interface Props {
  reports: JimpitanAnnualReportRow[];
  year: number;
  targetTahunIni: number;
  pengurus?: { ketua: string; sekretaris: string; bendahara: string };
}

const NAMA_BULAN = [
  "Januari", "Februari", "Maret", "April", "Mei", "Juni",
  "Juli", "Agustus", "September", "Oktober", "November", "Desember",
];

const formatRupiah = (angka: number) =>
  new Intl.NumberFormat("id-ID", { minimumFractionDigits: 0 }).format(angka);

function KeteranganBadge({ row }: { row: JimpitanAnnualReportRow }) {
  if (row.keterangan === "KURANG") {
    return (
      <span className="inline-flex items-center gap-1 rounded-full border border-rose-500/30 bg-rose-500/10 px-2 py-0.5 text-[10px] font-bold text-rose-400 whitespace-nowrap">
        Kurang
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-2 py-0.5 text-[10px] font-bold text-emerald-400 whitespace-nowrap">
      Lunas
    </span>
  );
}

// Nominal keterangan terpisah: kekurangan bila kurang, kelebihan bila lunas lebih.
function nominalKeterangan(row: JimpitanAnnualReportRow): number {
  return row.keterangan === "KURANG"
    ? row.nominal_kekurangan
    : row.saldo_akhir_tahun;
}

function MobileCard({ row }: { row: JimpitanAnnualReportRow }) {
  const [expanded, setExpanded] = useState(false);

  return (
    <div className="rounded-xl border border-slate-800/50 bg-slate-900/40 transition-colors">
      <button
        className="w-full flex items-center gap-3 p-3.5 text-left min-h-[56px]"
        onClick={() => setExpanded((v) => !v)}
        aria-expanded={expanded}
      >
        <div className="w-9 h-9 rounded-full flex items-center justify-center text-xs font-bold flex-shrink-0 border bg-slate-800 text-slate-300 border-slate-700/50">
          {row.nama_warga.substring(0, 2).toUpperCase()}
        </div>
        <div className="flex-1 min-w-0">
          <p className="text-sm font-semibold text-slate-100 truncate leading-tight">
            {row.nama_warga}
          </p>
          <div className="flex items-center gap-1.5 mt-1 flex-wrap">
            <KeteranganBadge row={row} />
            {nominalKeterangan(row) > 0 && (
              <span
                className={`text-[10px] font-bold ${
                  row.keterangan === "KURANG" ? "text-rose-400" : "text-emerald-400"
                }`}
              >
                Rp {formatRupiah(nominalKeterangan(row))}
              </span>
            )}
          </div>
        </div>
        <div className="flex items-center gap-2 flex-shrink-0">
          <div className="text-right">
            <p
              className={`text-xs font-bold ${
                row.total_masuk_tahun_ini > 0
                  ? "text-emerald-400"
                  : "text-slate-600"
              }`}
            >
              {row.total_masuk_tahun_ini > 0
                ? `+Rp${formatRupiah(row.total_masuk_tahun_ini)}`
                : "Rp 0"}
            </p>
          </div>
          {expanded ? (
            <ChevronUp className="w-4 h-4 text-slate-500 flex-shrink-0" />
          ) : (
            <ChevronDown className="w-4 h-4 text-slate-500 flex-shrink-0" />
          )}
        </div>
      </button>

      {expanded && (
        <div className="px-3.5 pb-3.5 space-y-3 border-t border-slate-800/50 pt-3">
          <div className="grid grid-cols-3 gap-2">
            {row.nominal_per_bulan.map((nominal, i) => (
              <div
                key={NAMA_BULAN[i]}
                className={`rounded-lg p-2.5 border ${
                  nominal < (row.target_per_bulan[i] || 0)
                    ? "border-rose-500/30 bg-rose-500/10"
                    : "border-slate-800/40 bg-slate-900/30"
                }`}
              >
                <p className="text-[10px] font-semibold text-indigo-300 mb-1">
                  {NAMA_BULAN[i].slice(0, 3)}
                </p>
                <p
                  className={`text-xs font-bold ${
                    nominal < (row.target_per_bulan[i] || 0)
                      ? "text-rose-400"
                      : nominal > 0
                        ? "text-slate-100"
                        : "text-slate-600"
                  }`}
                >
                  {nominal > 0 ? `Rp ${formatRupiah(nominal)}` : "-"}
                </p>
              </div>
            ))}
          </div>
          <p className="text-[10px] text-slate-500">
            Saldo awal tahun: Rp {formatRupiah(row.saldo_awal_tahun)} · Target
            tahun ini: Rp {formatRupiah(row.target_tahun_ini)}
          </p>
        </div>
      )}
    </div>
  );
}

export default function LaporanTahunanTable({
  reports,
  year,
  targetTahunIni,
  pengurus,
}: Props) {
  const totalMasuk = reports.reduce((s, r) => s + r.total_masuk_tahun_ini, 0);
  const jumlahKurang = reports.filter((r) => r.keterangan === "KURANG").length;

  if (!reports || reports.length === 0) {
    return (
      <div className="bg-slate-900/60 backdrop-blur-md rounded-2xl border border-slate-800/60 p-10 text-center">
        <Wallet className="w-10 h-10 text-slate-600 mx-auto mb-3" />
        <p className="text-slate-500 text-sm">
          Belum ada data laporan untuk tahun ini.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-4">
        <div className="grid grid-cols-3 gap-2 sm:gap-3">
          <div className="bg-slate-900/60 border border-slate-800/50 rounded-xl p-3 text-center">
            <p className="text-xs text-slate-500 mb-1">Total Masuk {year}</p>
            <p className="text-sm font-bold text-emerald-400">
              Rp {formatRupiah(totalMasuk)}
            </p>
          </div>
          <div className="bg-slate-900/60 border border-slate-800/50 rounded-xl p-3 text-center">
            <p className="text-xs text-slate-500 mb-1">Target per Warga</p>
            <p className="text-sm font-bold text-indigo-400">
              Rp {formatRupiah(targetTahunIni)}
            </p>
          </div>
          <div className="bg-slate-900/60 border border-slate-800/50 rounded-xl p-3 text-center">
            <p className="text-xs text-slate-500 mb-1">Belum Lunas</p>
            <p className="text-sm font-bold text-rose-400">
              {jumlahKurang} Warga
            </p>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-2">
          <button
            onClick={async () => {
              const { exportJimpitanTahunanToExcel } = await import("@/lib/utils/exportUtils");
              exportJimpitanTahunanToExcel(reports, year, pengurus);
            }}
            className="flex items-center justify-center gap-2 bg-emerald-600/10 hover:bg-emerald-600/20 border border-emerald-500/20 text-emerald-400 py-2.5 rounded-xl text-xs font-bold transition-all active:scale-95"
          >
            <FileSpreadsheet className="w-4 h-4" />
            Export Excel
          </button>
          <button
            onClick={async () => {
              const { exportJimpitanTahunanToPDF } = await import("@/lib/utils/exportUtils");
              exportJimpitanTahunanToPDF(reports, year, pengurus);
            }}
            className="flex items-center justify-center gap-2 bg-rose-600/10 hover:bg-rose-600/20 border border-rose-500/20 text-rose-400 py-2.5 rounded-xl text-xs font-bold transition-all active:scale-95"
          >
            <FileText className="w-4 h-4" />
            Export PDF
          </button>
        </div>
      </div>

      {/* Mobile: card list */}
      <div className="md:hidden space-y-2">
        {reports.map((row) => (
          <MobileCard key={row.warga_id} row={row} />
        ))}
      </div>

      {/* Desktop: table */}
      <div className="hidden md:block bg-slate-900/80 backdrop-blur-xl rounded-2xl shadow-2xl border border-slate-800/80 overflow-hidden">
        <div className="overflow-x-auto custom-scrollbar pb-1">
          <table className="w-full text-sm text-left border-collapse">
            <thead className="text-xs text-slate-400 uppercase bg-slate-950/50 border-b border-slate-800">
              <tr>
                <th
                  scope="col"
                  className="px-4 py-4 min-w-[140px] font-semibold tracking-wider"
                >
                  Warga
                </th>
                {NAMA_BULAN.map((bulan) => (
                  <th
                    key={bulan}
                    scope="col"
                    className="px-2 py-4 text-center min-w-[64px] font-semibold tracking-wider"
                  >
                    <div className="text-[11px] text-indigo-300 font-bold tracking-widest">
                      {bulan.slice(0, 3)}
                    </div>
                  </th>
                ))}
                <th
                  scope="col"
                  className="px-3 py-4 text-center min-w-[96px] font-semibold tracking-wider"
                >
                  Total
                </th>
                <th
                  scope="col"
                  className="px-3 py-4 text-center min-w-[84px] font-semibold tracking-wider"
                >
                  Keterangan
                </th>
                <th
                  scope="col"
                  className="px-3 py-4 text-center min-w-[84px] font-semibold tracking-wider"
                >
                  Nominal
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/50">
              {reports.map((row, idx) => (
                <tr
                  key={row.warga_id}
                  className={`transition-colors hover:bg-slate-800/30 ${
                    idx % 2 === 0 ? "bg-transparent" : "bg-slate-900/30"
                  }`}
                >
                  <td className="px-4 py-3.5 font-medium text-slate-200 whitespace-nowrap">
                    <div className="flex items-center gap-2.5">
                      <div className="w-7 h-7 rounded-full bg-slate-800 flex items-center justify-center text-[10px] font-bold text-indigo-400 border border-slate-700/50 flex-shrink-0">
                        {row.nama_warga.substring(0, 2).toUpperCase()}
                      </div>
                      <p className="text-sm font-semibold text-slate-100 leading-tight">
                        {row.nama_warga}
                      </p>
                    </div>
                  </td>
                  {row.nominal_per_bulan.map((nominal, i) => {
                    const kurangDariTarget =
                      nominal < (row.target_per_bulan[i] || 0);
                    return (
                      <td
                        key={i}
                        className={`px-2 py-3.5 text-center ${
                          kurangDariTarget ? "bg-rose-500/10" : ""
                        }`}
                      >
                        <span
                          className={`text-[11px] font-medium ${
                            kurangDariTarget
                              ? "text-rose-400 font-bold"
                              : nominal > 0
                                ? "text-slate-200"
                                : "text-slate-700"
                          }`}
                        >
                          {nominal > 0 ? `Rp ${formatRupiah(nominal)}` : "-"}
                        </span>
                      </td>
                    );
                  })}
                  <td className="px-3 py-3.5 text-center font-bold text-emerald-400 text-[11px] whitespace-nowrap">
                    Rp {formatRupiah(row.total_masuk_tahun_ini)}
                  </td>
                  <td className="px-3 py-3.5 text-center">
                    <KeteranganBadge row={row} />
                  </td>
                  <td
                    className={`px-3 py-3.5 text-center font-bold text-[11px] whitespace-nowrap ${
                      row.keterangan === "KURANG"
                        ? "text-rose-400"
                        : "text-emerald-400"
                    }`}
                  >
                    {nominalKeterangan(row) > 0
                      ? `Rp ${formatRupiah(nominalKeterangan(row))}`
                      : "-"}
                  </td>
                </tr>
              ))}
            </tbody>
            <tfoot className="border-t-2 border-slate-700/50 bg-slate-800/20">
              <tr>
                <td className="px-4 py-3.5 font-semibold text-slate-300 text-right text-xs uppercase tracking-wider">
                  Total:
                </td>
                {NAMA_BULAN.map((bulan, i) => {
                  const sum = reports.reduce(
                    (s, r) => s + (r.nominal_per_bulan[i] || 0),
                    0
                  );
                  return (
                    <td
                      key={bulan}
                      className="px-2 py-3.5 text-center font-bold text-emerald-400 text-[11px] whitespace-nowrap bg-emerald-500/5"
                    >
                      {sum > 0 ? `Rp ${formatRupiah(sum)}` : "-"}
                    </td>
                  );
                })}
                <td className="px-3 py-3.5 text-center font-bold text-emerald-400 text-[11px] whitespace-nowrap bg-emerald-500/5">
                  Rp {formatRupiah(totalMasuk)}
                </td>
                <td className="px-3 py-3.5" />
                <td className="px-3 py-3.5" />
              </tr>
            </tfoot>
          </table>
        </div>
      </div>
    </div>
  );
}
