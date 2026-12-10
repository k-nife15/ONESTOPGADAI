import React from "react";
import { prisma } from "@/lib/prisma";
import { CetakClient } from "@/components/backoffice/cetak-client";
import { requirePageSession } from "@/lib/session";

export const dynamic = "force-dynamic";
export const revalidate = 0;

export default async function CetakPage({
  searchParams,
}: {
  searchParams: Promise<{ sbr?: string }>;
}) {
  const session = await requirePageSession();
  const { sbr: targetSbr } = await searchParams;
  const branchScope =
    session.role === "PENAKSIR"
      ? { kantor: session.branch, petugasPenaksir: session.name }
      : {};

  const [activeRows, archiveRows, targetRow] = await Promise.all([
    prisma.transaksiRahn.findMany({
      where: { status: { in: ["Disetujui Pemutus", "Siap Cetak"] }, ...branchScope },
      include: { barang: true, nasabah: true },
      orderBy: { createdAt: "desc" },
    }),
    prisma.transaksiRahn.findMany({
      where: { status: { in: ["Tercetak", "Lunas"] }, ...branchScope },
      include: { barang: true, nasabah: true },
      orderBy: { createdAt: "desc" },
      take: 100,
    }),
    targetSbr
      ? prisma.transaksiRahn.findFirst({
          where: { sbr: targetSbr, ...branchScope },
          include: { barang: true, nasabah: true },
        })
      : Promise.resolve(null),
  ]);

  const seen = new Set<string>();
  const transaksis = [...(targetRow ? [targetRow] : []), ...activeRows, ...archiveRows].filter(
    (tx) => {
      if (seen.has(tx.sbr)) return false;
      seen.add(tx.sbr);
      return true;
    }
  );

  return <CetakClient transaksis={transaksis} defaultSbr={targetSbr} />;
}
