import React from "react";
import { prisma } from "@/lib/prisma";
import { DashboardClient } from "@/components/shared/dashboard-client";
import { requirePageSession } from "@/lib/session";

export const dynamic = "force-dynamic";
export const revalidate = 0;

export default async function DashboardPage() {
  await requirePageSession();
  const transaksiList = await prisma.transaksiRahn.findMany({
    include: { barang: true },
    orderBy: { createdAt: "desc" },
  });

  return <DashboardClient initialTransaksi={transaksiList} />;
}
