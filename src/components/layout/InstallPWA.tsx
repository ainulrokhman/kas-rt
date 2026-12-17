"use client";

import { usePWAInstall } from "@/hooks/usePWAInstall";
import { Download, X } from "lucide-react";
import { useState, useEffect } from "react";

const DISMISS_KEY = "kas-rt-install-dismissed-at";
const DISMISS_DAYS = 30;

export default function InstallPWA() {
  const { isInstallable, handleInstall } = usePWAInstall();
  const [isVisible, setIsVisible] = useState(false);
  const [isDismissed, setIsDismissed] = useState(false);

  // Sekali ditutup, jangan tampil lagi selama 30 hari di perangkat ini.
  useEffect(() => {
    try {
      const dismissedAt = Number(localStorage.getItem(DISMISS_KEY) || 0);
      if (dismissedAt && Date.now() - dismissedAt < DISMISS_DAYS * 24 * 60 * 60 * 1000) {
        setIsDismissed(true);
      }
    } catch {
      // localStorage tidak tersedia, banner berperilaku seperti sebelumnya
    }
  }, []);

  const handleDismiss = () => {
    setIsDismissed(true);
    try {
      localStorage.setItem(DISMISS_KEY, String(Date.now()));
    } catch {
      // abaikan, penutupan sesi ini tetap berlaku
    }
  };

  useEffect(() => {
    if (isInstallable && !isDismissed) {
      // Delay visibility for better UX
      const timer = setTimeout(() => setIsVisible(true), 3000);
      return () => clearTimeout(timer);
    }
  }, [isInstallable, isDismissed]);

  if (!isVisible || isDismissed) return null;

  return (
    <div className="fixed bottom-20 left-4 right-4 z-[100] animate-slideUp">

      <div className="bg-white/80 dark:bg-zinc-900/80 backdrop-blur-xl border border-zinc-200 dark:border-zinc-800 p-4 rounded-2xl shadow-2xl flex items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="w-12 h-12 rounded-xl bg-emerald-500 flex items-center justify-center text-white shadow-lg shadow-emerald-500/20 flex-shrink-0">
            <Download size={24} />
          </div>
          <div className="flex flex-col">
            <h3 className="font-bold text-zinc-900 dark:text-white text-sm">Install Kas RT</h3>
            <p className="text-zinc-500 dark:text-zinc-400 text-xs">Akses cepat dari layar utama Anda</p>
          </div>
        </div>
        
        <div className="flex items-center gap-2">
          <button
            onClick={handleInstall}
            className="px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold rounded-lg transition-colors shadow-md active:scale-95"
          >
            Install
          </button>
          <button
            onClick={handleDismiss}
            className="p-2 text-zinc-400 hover:text-zinc-600 dark:hover:text-zinc-200 transition-colors"
          >
            <X size={18} />
          </button>
        </div>
      </div>
    </div>
  );
}
