/**
 * Format angka ke format mata uang Rupiah Indonesia (Rp 1.000.000)
 */
export function fmtRp(value: number | string | null | undefined): string {
  const n = typeof value === "string" ? parseFloat(value.replace(/[^0-9.-]+/g, "")) : value;
  if (!n || isNaN(n)) return "Rp 0";
  return "Rp " + Math.round(n).toLocaleString("id-ID");
}

/**
 * Format berat emas dengan koma desimal (contoh: 12,40 g)
 */
export function fmtBerat(value: number | string | null | undefined): string {
  const n = typeof value === "string" ? parseFloat(value.replace(",", ".")) : value;
  if (n === null || n === undefined || isNaN(n)) return "0,00 g";
  return n.toFixed(2).replace(".", ",") + " g";
}

/**
 * Parse string berat yang mengandung koma atau titik menjadi number float
 */
export function parseBerat(value: string | number): number {
  if (typeof value === "number") return value;
  if (!value) return 0;
  const normalized = value.toString().trim().replace(",", ".");
  const num = parseFloat(normalized);
  return isNaN(num) ? 0 : num;
}

/**
 * Menyeragamkan nomor HP/WhatsApp menjadi digit lokal tanpa tanda hubung (contoh: 081234567890)
 */
export function formatNoWaLocal(value: string | null | undefined): string {
  const digits = String(value || "").replace(/\D/g, "");
  if (!digits) return "";
  if (digits.startsWith("62")) return `0${digits.slice(2)}`.slice(0, 15);
  return digits.slice(0, 15);
}

/**
 * Harga STLE emas 24K default per gram
 */
export const DEFAULT_STLE = 1_350_000;

const INDO_MONTH_MAP: Record<string, number> = {
  jan: 0, januari: 0,
  feb: 1, februari: 1,
  mar: 2, maret: 2,
  apr: 3, april: 3,
  mei: 4, may: 4,
  jun: 5, juni: 5,
  jul: 6, juli: 6,
  agu: 7, agt: 7, agustus: 7, aug: 7,
  sep: 8, sept: 8, september: 8,
  okt: 9, oktober: 9, oct: 9,
  nov: 10, november: 10,
  des: 11, desember: 11, dec: 11,
};

/**
 * Parse tanggal dari format ISO (YYYY-MM-DD) atau format Indonesia ("29 Okt 2026").
 */
export function parseDateIndoOrIso(dateStr?: string | null): Date | null {
  if (!dateStr) return null;
  const trimmed = dateStr.trim();
  if (!trimmed || trimmed === "-") return null;

  const isoMatch = /^(\d{4})-(\d{1,2})-(\d{1,2})/.exec(trimmed);
  if (isoMatch) {
    const d = new Date(Number(isoMatch[1]), Number(isoMatch[2]) - 1, Number(isoMatch[3]));
    return Number.isNaN(d.getTime()) ? null : d;
  }

  const indoMatch = /^(\d{1,2})\s+([A-Za-z]+)\s+(\d{4})$/.exec(trimmed);
  if (indoMatch) {
    const day = Number(indoMatch[1]);
    const monthIdx = INDO_MONTH_MAP[indoMatch[2].toLowerCase()];
    const year = Number(indoMatch[3]);
    if (monthIdx !== undefined) {
      const d = new Date(year, monthIdx, day);
      return Number.isNaN(d.getTime()) ? null : d;
    }
  }

  const fallback = new Date(trimmed);
  return Number.isNaN(fallback.getTime()) ? null : fallback;
}

/**
 * Format tanggal dalam format Indonesia formal (12 Okt 2026)
 */
export function formatDateIndo(dateStrOrObj?: string | Date): string {
  if (!dateStrOrObj) return "-";
  const date = typeof dateStrOrObj === "string" ? new Date(dateStrOrObj) : dateStrOrObj;
  if (isNaN(date.getTime())) return String(dateStrOrObj);

  const months = ["Jan", "Feb", "Mar", "Apr", "Mei", "Jun", "Jul", "Agu", "Sep", "Okt", "Nov", "Des"];
  const d = String(date.getDate()).padStart(2, "0");
  const m = months[date.getMonth()];
  const y = date.getFullYear();
  return `${d} ${m} ${y}`;
}

/**
 * Konversi angka bulan ke angka Romawi (1 -> I, 9 -> IX, 10 -> X, dst.)
 */
export function getRomanMonth(monthZeroIndexed: number): string {
  const romanMonths = ["I", "II", "III", "IV", "V", "VI", "VII", "VIII", "IX", "X", "XI", "XII"];
  return romanMonths[monthZeroIndexed] || "I";
}

/**
 * Generator No. Akad resmi: [NomorUrut]/MMS/RAHN/[BulanRomawi]/[Tahun]
 * Contoh: 001/MMS/RAHN/IX/2026
 */
export function generateNoAkad(seq: number, date: Date = new Date()): string {
  const padSeq = String(seq).padStart(3, "0");
  const romanMonth = getRomanMonth(date.getMonth());
  const year = date.getFullYear();
  return `${padSeq}/MMS/RAHN/${romanMonth}/${year}`;
}

/**
 * Generator No. SBG (Surat Bukti Gadai) 11 Digit
 * Contoh: 26092856186
 */
export function generateNoSbg(seq: number, date: Date = new Date()): string {
  const yy = String(date.getFullYear()).slice(-2);
  const mm = String(date.getMonth() + 1).padStart(2, "0");
  const dd = String(date.getDate()).padStart(2, "0");
  const randFive = String((seq * 71 + 56186) % 100000).padStart(5, "0");
  return `${yy}${mm}${dd}${randFive}`;
}

/**
 * Generator No. Kontrak Permanen Nasabah (10 Digit CBS)
 * Contoh: 4420101123
 */
export function generateNoKontrakPermanen(cif: string): string {
  const cleanDigits = cif.replace(/\D/g, "");
  const baseNum = cleanDigits.slice(-6) || "010388";
  return `442${baseNum.padStart(7, "0")}`;
}
