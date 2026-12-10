import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { notifyNasabahWa } from "@/lib/wa-notifier";
import { requireSession } from "@/lib/session";
import { DEFAULT_STLE } from "@/lib/formatters";
import { hitungNtItem, kalkulasiHitcep } from "@/lib/hitcep";

interface MarhunInput {
  jenis: string;
  karat: number | string;
  jumlah?: number;
  beratKotor: number;
  beratBersih: number;
  nilaiTaksiran: number;
  keterangan?: string;
  kondisi?: string;
}

export async function GET() {
  const auth = await requireSession();
  if (!auth.ok) return auth.response;
  try {
    const transaksis = await prisma.transaksiRahn.findMany({
      where:
        auth.user.role === "PENAKSIR"
          ? { kantor: auth.user.branch, petugasPenaksir: auth.user.name }
          : undefined,
      include: { barang: true },
      orderBy: { createdAt: "desc" },
    });
    return NextResponse.json({ success: true, data: transaksis });
  } catch (error) {
    console.error("Gagal mengambil transaksi:", error);
    return NextResponse.json(
      { success: false, error: "Gagal mengambil data transaksi." },
      { status: 500 }
    );
  }
}

export async function POST(request: Request) {
  const auth = await requireSession(["PENAKSIR", "ADMIN_IT"]);
  if (!auth.ok) return auth.response;
  try {
    const body = await request.json();
    const {
      sbr,
      cif,
      nama,
      nik,
      hp,
      alamat,
      noRek,
      noKontrak,
      barang,
      marhunBih,
      tanggalAkad,
      tanggalJatuhTempo,
      keteranganGadai,
      catatan,
      status,
      akadAsal,
    } = body;

    if (!sbr || !nama || !nik || !Array.isArray(barang) || barang.length === 0) {
      return NextResponse.json(
        { success: false, error: "Nomor SBR, Identitas Nasabah, dan Minimal 1 Barang Emas wajib diisi." },
        { status: 400 }
      );
    }

    const allowedStatuses = ["Draft", "Menunggu Pemutus"];
    const targetStatus = status || "Menunggu Pemutus";
    if (!allowedStatuses.includes(targetStatus)) {
      return NextResponse.json(
        { success: false, error: "Status awal pengajuan hanya boleh Draft atau Menunggu Pemutus." },
        { status: 400 }
      );
    }

    if (typeof marhunBih !== "number" || !Number.isFinite(marhunBih) || marhunBih <= 0) {
      return NextResponse.json(
        { success: false, error: "Uang Pinjaman (Marhun Bih) harus lebih besar dari Rp 0." },
        { status: 400 }
      );
    }

    for (const b of barang as MarhunInput[]) {
      const karatNum = typeof b.karat === "number" ? b.karat : parseInt(String(b.karat).replace(/\D/g, ""), 10);
      if (!b.jenis || !String(b.jenis).trim()) {
        return NextResponse.json(
          { success: false, error: "Jenis barang jaminan tidak boleh kosong." },
          { status: 400 }
        );
      }
      if (!karatNum || karatNum < 8 || karatNum > 24) {
        return NextResponse.json(
          { success: false, error: `Kadar karat pada "${b.jenis}" harus antara 8 sampai 24 Karat.` },
          { status: 400 }
        );
      }
      if (!b.beratBersih || b.beratBersih <= 0 || b.beratBersih > b.beratKotor) {
        return NextResponse.json(
          { success: false, error: `Berat bersih pada "${b.jenis}" harus > 0 dan tidak boleh melebihi berat kotor.` },
          { status: 400 }
        );
      }
    }

    // Cek duplikasi nomor SBR
    const existing = await prisma.transaksiRahn.findUnique({
      where: { sbr },
    });

    if (existing) {
      return NextResponse.json(
        { success: false, error: `Nomor SBR ${sbr} sudah pernah digunakan sebelumnya. Silakan gunakan nomor unik lain.` },
        { status: 400 }
      );
    }

    // Hitung ulang nilai taksiran, ujroh, dan batas 94% di server dengan STLE resmi DB
    const stleCfg = await prisma.systemConfig.findUnique({
      where: { key: "STLE_PER_GRAM" },
    });
    const serverStle = stleCfg ? Number(stleCfg.value) || DEFAULT_STLE : DEFAULT_STLE;
    const normalizedItems = (barang as MarhunInput[]).map((b) => {
      const karatNum =
        typeof b.karat === "number"
          ? b.karat
          : parseInt(String(b.karat).replace(/\D/g, ""), 10);
      return {
        ...b,
        karatNum,
        serverNt: hitungNtItem(karatNum, b.beratBersih, serverStle),
      };
    });
    const hitcep = kalkulasiHitcep(
      normalizedItems.map((b) => ({ karat: b.karatNum, berat: b.beratBersih })),
      marhunBih,
      serverStle
    );
    const totalBeratKotor = normalizedItems.reduce((s, b) => s + (b.beratKotor || 0), 0);
    const totalBeratBersih = normalizedItems.reduce((s, b) => s + (b.beratBersih || 0), 0);
    const serverCatatan =
      !hitcep.isUpValid && (!catatan || !String(catatan).includes("MELEBIHI UP MAKS"))
        ? `${catatan ? catatan + " | " : ""}[MELEBIHI UP MAKS 94%]`
        : catatan || null;

    const createdTx = await prisma.$transaction(async (tx) => {
      const created = await tx.transaksiRahn.create({
        data: {
          sbr,
          cif: cif || null,
          nama,
          nik,
          hp,
          alamat,
          noRek: noRek || null,
          noKontrak: noKontrak || null,
          totalBeratKotor,
          totalBeratBersih,
          totalTaksiran: hitcep.totalTaksiran,
          marhunBih,
          ujroh: hitcep.ujroh4Bulan,
          biayaAdmin: hitcep.biayaAdmin,
          nominalBersih: Math.max(0, marhunBih - hitcep.biayaAdmin),
          tanggalAkad,
          tanggalJatuhTempo,
          keteranganGadai: keteranganGadai || "Baru",
          akadAsal: akadAsal || null,
          kantor: auth.user.branch || "Kantor Pusat Ponorogo",
          petugasPenaksir: auth.user.name || "Ahmad Hidayat",
          status: targetStatus,
          catatan: serverCatatan,
        },
      });

      for (const b of normalizedItems) {
        await tx.marhunItem.create({
          data: {
            sbr: created.sbr,
            jenis: b.jenis,
            karat: `${b.karatNum}K`,
            jumlah: b.jumlah || 1,
            beratKotor: b.beratKotor,
            beratBersih: b.beratBersih,
            nilaiTaksiran: b.serverNt,
            keterangan: b.keterangan || b.kondisi || null,
          },
        });
      }

      await tx.auditLog.create({
        data: {
          user: auth.user.name || "Ahmad Hidayat",
          role: auth.user.role || "PENAKSIR",
          action: "Pengajuan Transaksi",
          refId: created.sbr,
          notes: `Pengajuan gadai baru ${created.sbr} sebesar ${fmtRpNumber(marhunBih)} atas nasabah ${nama}`,
        },
      });

      return created;
    });

    return NextResponse.json({ success: true, data: createdTx });
  } catch (error) {
    console.error("Gagal menyimpan transaksi:", error);
    return NextResponse.json(
      { success: false, error: "Terjadi kesalahan server saat menyimpan transaksi." },
      { status: 500 }
    );
  }
}

export async function DELETE(request: Request) {
  const auth = await requireSession(["PENAKSIR", "ADMIN_IT"]);
  if (!auth.ok) return auth.response;
  try {
    const { searchParams } = new URL(request.url);
    const sbr = searchParams.get("sbr");
    const user = searchParams.get("user") || "Ahmad Hidayat";

    if (!sbr) {
      return NextResponse.json(
        { success: false, error: "Nomor SBR wajib disertakan." },
        { status: 400 }
      );
    }

    const tx = await prisma.transaksiRahn.findUnique({
      where: { sbr },
    });

    if (!tx) {
      return NextResponse.json(
        { success: false, error: "Transaksi tidak ditemukan." },
        { status: 404 }
      );
    }

    if (auth.user.role === "PENAKSIR" && tx.kantor !== auth.user.branch) {
      return NextResponse.json(
        { success: false, error: "Anda tidak berwenang menghapus berkas milik kantor lain." },
        { status: 403 }
      );
    }

    // Hanya Draft yang dapat dihapus secara permanen
    if (tx.status !== "Draft") {
      return NextResponse.json(
        { success: false, error: "Hanya transaksi berstatus Draft yang dapat dihapus." },
        { status: 400 }
      );
    }

    await prisma.transaksiRahn.delete({
      where: { sbr },
    });

    await prisma.auditLog.create({
      data: {
        user,
        role: "PENAKSIR",
        action: "Hapus Draft Transaksi",
        refId: sbr,
        notes: `Draft transaksi ${sbr} berhasil dihapus oleh penaksir.`,
      },
    });

    return NextResponse.json({ success: true, message: `Draft ${sbr} berhasil dihapus.` });
  } catch (error) {
    console.error("Gagal menghapus draft:", error);
    return NextResponse.json(
      { success: false, error: "Gagal menghapus draft transaksi." },
      { status: 500 }
    );
  }
}

export async function PATCH(request: Request) {
  const auth = await requireSession(["PENAKSIR", "ADMIN_IT"]);
  if (!auth.ok) return auth.response;
  try {
    const body = await request.json();
    const { sbr, action, user, alasan } = body;

    if (!sbr || !action) {
      return NextResponse.json(
        { success: false, error: "SBR dan Aksi wajib disertakan." },
        { status: 400 }
      );
    }

    const tx = await prisma.transaksiRahn.findUnique({
      where: { sbr },
    });

    if (!tx) {
      return NextResponse.json(
        { success: false, error: "Transaksi tidak ditemukan." },
        { status: 404 }
      );
    }

    if (auth.user.role === "PENAKSIR" && tx.kantor !== auth.user.branch) {
      return NextResponse.json(
        { success: false, error: "Anda tidak berwenang memproses berkas milik kantor lain." },
        { status: 403 }
      );
    }

    // Aksi 1: Tarik pengajuan (Menunggu Pemutus -> Dibatalkan oleh Penaksir)
    if (action === "CANCEL_SUBMISSION") {
      if (tx.status !== "Menunggu Pemutus") {
        return NextResponse.json(
          { success: false, error: "Hanya berkas berstatus Menunggu Pemutus yang dapat ditarik/dibatalkan penaksir." },
          { status: 400 }
        );
      }

      const updated = await prisma.transaksiRahn.update({
        where: { sbr },
        data: {
          status: "Dibatalkan",
          batalAlasan: alasan || "Dibatalkan oleh Penaksir di loket (Nasabah batal)",
        },
      });

      await prisma.auditLog.create({
        data: {
          user: user || "Ahmad Hidayat",
          role: "PENAKSIR",
          action: "Tarik Pengajuan Transaksi",
          refId: sbr,
          notes: `Pengajuan ${sbr} ditarik/dibatalkan sebelum diputus. Alasan: ${alasan || "Nasabah batal"}`,
        },
      });

      return NextResponse.json({ success: true, data: updated });
    }

    // Aksi 2: Submit Draft ke Pemutus (Draft -> Menunggu Pemutus)
    if (action === "SUBMIT_DRAFT") {
      if (tx.status !== "Draft") {
        return NextResponse.json(
          { success: false, error: "Hanya berkas berstatus Draft yang dapat diajukan ke Pemutus." },
          { status: 400 }
        );
      }

      const updated = await prisma.transaksiRahn.update({
        where: { sbr },
        data: {
          status: "Menunggu Pemutus",
        },
      });

      await prisma.auditLog.create({
        data: {
          user: user || "Ahmad Hidayat",
          role: "PENAKSIR",
          action: "Kirim Draft ke Pemutus",
          refId: sbr,
          notes: `Draft ${sbr} diteruskan ke antrean otorisasi Pemutus.`,
        },
      });

      return NextResponse.json({ success: true, data: updated });
    }

    // Aksi 3: Konfirmasi Persetujuan Nasabah di Loket (Disetujui Pemutus -> Menunggu Back Office)
    if (action === "CONFIRM_NASABAH") {
      if (tx.status !== "Disetujui Pemutus") {
        return NextResponse.json(
          {
            success: false,
            error: "Hanya berkas berstatus Disetujui Pemutus yang dapat dikonfirmasi ke nasabah.",
          },
          { status: 400 }
        );
      }

      const updated = await prisma.$transaction(async (db) => {
        const updatedTx = await db.transaksiRahn.update({
          where: { sbr },
          data: {
            status: "Menunggu Back Office",
          },
        });

        await db.auditLog.create({
          data: {
            user: user || "Ahmad Hidayat",
            role: "PENAKSIR",
            action: "Persetujuan Nasabah di Loket",
            refId: sbr,
            notes: `Nasabah ${tx.nama} menyetujui hasil putusan Pemutus untuk ${sbr}. Berkas diteruskan ke antrean Back Office.`,
          },
        });

        return updatedTx;
      });

      return NextResponse.json({ success: true, data: updated });
    }

    // Aksi 4: Nasabah Menolak / Batal Setelah Putusan Pemutus (Disetujui Pemutus -> Dibatalkan)
    if (action === "CANCEL_NASABAH") {
      if (tx.status !== "Disetujui Pemutus") {
        return NextResponse.json(
          {
            success: false,
            error: "Hanya berkas berstatus Disetujui Pemutus yang dapat dibatalkan melalui konfirmasi nasabah.",
          },
          { status: 400 }
        );
      }

      const reason = alasan || "Nasabah menolak nominal taksiran/ketentuan pemutus di loket.";
      const updated = await prisma.$transaction(async (db) => {
        const updatedTx = await db.transaksiRahn.update({
          where: { sbr },
          data: {
            status: "Dibatalkan",
            batalAlasan: reason,
          },
        });

        await db.auditLog.create({
          data: {
            user: user || "Ahmad Hidayat",
            role: "PENAKSIR",
            action: "Penolakan Nasabah di Loket",
            refId: sbr,
            notes: `Nasabah ${tx.nama} menolak putusan untuk ${sbr}. Alasan: ${reason}`,
          },
        });

        return updatedTx;
      });

      return NextResponse.json({ success: true, data: updated });
    }

    // Aksi 5: Penaksir Menandai Nomor Legalitas Sudah Dicatat ke Kertas SBR (Siap Cetak -> Tercetak)
    if (action === "MARK_SBR_RECORDED") {
      if (tx.status !== "Siap Cetak") {
        return NextResponse.json(
          {
            success: false,
            error: "Hanya berkas berstatus Siap Cetak yang dapat ditandai sudah dicatat di SBR.",
          },
          { status: 400 }
        );
      }

      const updated = await prisma.$transaction(async (db) => {
        const updatedTx = await db.transaksiRahn.update({
          where: { sbr },
          data: { status: "Tercetak" },
        });

        if (tx.akadAsal) {
          const oldTx = await db.transaksiRahn.findUnique({ where: { sbr: tx.akadAsal } });
          if (oldTx && oldTx.status !== "Lunas" && oldTx.status !== "Dibatalkan") {
            await db.transaksiRahn.update({
              where: { sbr: tx.akadAsal },
              data: { status: "Lunas" },
            });
            await db.auditLog.create({
              data: {
                user: user || "Ahmad Hidayat",
                role: "PENAKSIR",
                action: "Pelunasan Akad Asal",
                refId: tx.akadAsal,
                notes: `Akad ${tx.akadAsal} otomatis ditutup menjadi Lunas karena digantikan oleh akad baru ${sbr} (${tx.keteranganGadai}).`,
              },
            });
          }
        }

        await db.auditLog.create({
          data: {
            user: user || "Ahmad Hidayat",
            role: "PENAKSIR",
            action: "Nomor Legalitas Dicatat di SBR",
            refId: sbr,
            notes: `Penaksir menandai No. Akad (${tx.noAkad || "-"}), No. SBG (${tx.noSbg || "-"}), No. Kontrak (${tx.noKontrak || "-"}) sudah dicatat manual ke kertas SBR.`,
          },
        });

        return updatedTx;
      });

      void notifyNasabahWa({
        event: "BACKOFFICE_REGISTERED",
        sbr: updated.sbr,
        nama: updated.nama,
        hp: updated.hp,
        marhunBih: updated.marhunBih,
        ujroh: updated.ujroh,
        noAkad: updated.noAkad,
        noSbg: updated.noSbg,
        tanggalAkad: updated.tanggalAkad,
        tanggalJatuhTempo: updated.tanggalJatuhTempo,
      });

      return NextResponse.json({ success: true, data: updated });
    }

    return NextResponse.json(
      { success: false, error: "Aksi PATCH tidak dikenali." },
      { status: 400 }
    );
  } catch (error) {
    console.error("Gagal update status transaksi:", error);
    return NextResponse.json(
      { success: false, error: "Terjadi kesalahan server saat memperbarui transaksi." },
      { status: 500 }
    );
  }
}

function fmtRpNumber(n: number) {
  return "Rp " + Math.round(n || 0).toLocaleString("id-ID");
}
