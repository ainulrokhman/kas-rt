import { NextRequest, NextResponse } from "next/server";
import {
  DEV_SESSION_COOKIE,
  DEV_SESSION_MAX_AGE,
  createDevSessionValue,
  isValidDevCode,
} from "@/lib/server/devSession";

/**
 * Pintu masuk dev lihat-saja.
 * Kode dev dicek di server dari variabel lingkungan DEV_ACCESS_CODE,
 * tidak pernah dikirim ke browser. Percobaan salah dibatasi per IP.
 */

// Pembatas percobaan sederhana di memori proses server.
const attempts = new Map<string, { count: number; resetAt: number }>();
const MAX_ATTEMPTS = 5;
const WINDOW_MS = 15 * 60 * 1000;

function isRateLimited(ip: string): boolean {
  const now = Date.now();
  const entry = attempts.get(ip);
  if (!entry || entry.resetAt <= now) return false;
  return entry.count >= MAX_ATTEMPTS;
}

function recordFailedAttempt(ip: string): void {
  const now = Date.now();
  const entry = attempts.get(ip);
  if (!entry || entry.resetAt <= now) {
    attempts.set(ip, { count: 1, resetAt: now + WINDOW_MS });
  } else {
    entry.count += 1;
  }
}

export async function POST(request: NextRequest) {
  const code = process.env.DEV_ACCESS_CODE;
  if (!code) {
    return NextResponse.json(
      { message: "Akses dev belum diaktifkan." },
      { status: 503 }
    );
  }

  const ip =
    request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "unknown";
  if (isRateLimited(ip)) {
    return NextResponse.json(
      { message: "Terlalu banyak percobaan. Coba lagi nanti." },
      { status: 429 }
    );
  }

  let input: unknown;
  try {
    const body = await request.json();
    input = body?.code;
  } catch {
    input = undefined;
  }

  if (typeof input !== "string" || !isValidDevCode(input, code)) {
    recordFailedAttempt(ip);
    return NextResponse.json(
      { message: "Kode dev salah." },
      { status: 401 }
    );
  }

  attempts.delete(ip);
  const response = NextResponse.json({ success: true });
  response.cookies.set(DEV_SESSION_COOKIE, await createDevSessionValue(code), {
    path: "/",
    maxAge: DEV_SESSION_MAX_AGE,
    httpOnly: true,
    sameSite: "strict",
    secure: process.env.NODE_ENV === "production",
  });
  return response;
}

export async function DELETE() {
  const response = NextResponse.json({ success: true });
  response.cookies.set(DEV_SESSION_COOKIE, "", {
    path: "/",
    maxAge: 0,
    httpOnly: true,
    sameSite: "strict",
  });
  return response;
}
