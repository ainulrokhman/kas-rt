"use client";

import React, { useState } from "react";
import { useRouter } from "next/navigation";
import { Code2, Eye, EyeOff, LogIn } from "lucide-react";
import { AuthService } from "@/lib/services/authService";

export default function DevAccessPage() {
  const router = useRouter();
  const [code, setCode] = useState("");
  const [showCode, setShowCode] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setIsLoading(true);
    try {
      const res = await fetch("/api/dev-auth", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ code }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(data?.message || "Kode dev salah.");
        return;
      }
      AuthService.startDevSession();
      router.replace("/dashboard");
    } catch {
      setError("Tidak bisa menghubungi server. Coba lagi.");
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="flex min-h-screen items-center justify-center bg-[#0B1120] px-4 text-slate-200">
      <form
        onSubmit={handleSubmit}
        className="w-full max-w-sm space-y-5 rounded-2xl border border-slate-800 bg-slate-900/80 p-6 shadow-lg"
      >
        <div className="text-center">
          <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-full border border-indigo-500/30 bg-indigo-500/10">
            <Code2 className="h-6 w-6 text-indigo-400" />
          </div>
          <h1 className="text-xl font-bold text-slate-100">Akses Dev</h1>
          <p className="mt-1 text-sm text-slate-400">
            Masuk lihat saja tanpa akun petugas.
          </p>
        </div>

        <div>
          <label className="mb-1.5 ml-1 block text-xs font-medium text-slate-500">
            Kode Dev
          </label>
          <div className="relative">
            <input
              type={showCode ? "text" : "password"}
              value={code}
              onChange={(e) => setCode(e.target.value)}
              autoComplete="off"
              className="w-full rounded-xl border border-slate-700/60 bg-slate-950/50 px-4 py-3 pr-11 text-sm text-slate-200 shadow-inner transition-all hover:border-slate-600 focus:border-indigo-500 focus:outline-none"
              placeholder="Masukkan kode dev"
            />
            <button
              type="button"
              onClick={() => setShowCode((v) => !v)}
              className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-500 hover:text-slate-300"
              aria-label={showCode ? "Sembunyikan kode" : "Tampilkan kode"}
            >
              {showCode ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
            </button>
          </div>
        </div>

        {error && (
          <p className="rounded-xl border border-rose-500/30 bg-rose-500/10 px-4 py-3 text-sm text-rose-400">
            {error}
          </p>
        )}

        <button
          type="submit"
          disabled={isLoading || code.length === 0}
          className="flex w-full items-center justify-center gap-2 rounded-xl bg-indigo-600 px-6 py-3 text-sm font-medium text-white shadow-lg transition-all hover:bg-indigo-500 disabled:cursor-not-allowed disabled:opacity-50"
        >
          <LogIn className="h-4 w-4" />
          {isLoading ? "Memeriksa..." : "Masuk sebagai Dev"}
        </button>
      </form>
    </div>
  );
}
