import React from "react";
import { prisma } from "@/lib/prisma";
import { MonitoringClient } from "@/components/shared/monitoring-client";
import { requirePageSession } from "@/lib/session";

export const dynamic = "force-dynamic";
export const revalidate = 0;

export default async function MonitoringPage() {
  const session = await requirePageSession();
  const transaksis = await prisma.transaksiRahn.findMany({
    where:
      session.role === "PENAKSIR"
        ? { kantor: session.branch, petugasPenaksir: session.name }
        : undefined,
    include: {
      barang: true,
    },
    orderBy: { createdAt: "desc" },
  });

  return <MonitoringClient initialTransaksi={transaksis} />;
}
