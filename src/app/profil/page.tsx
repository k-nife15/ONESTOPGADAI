import React from "react";
import { ProfilClient } from "@/components/shared/profil-client";
import { RoleGate } from "@/components/shared/role-gate";
import { requirePageSession } from "@/lib/session";

export const dynamic = "force-dynamic";

export default async function ProfilPage() {
  await requirePageSession();
  return (
    <RoleGate
      allowedRoles={["PENAKSIR", "PEMUTUS", "BACK_OFFICE", "ADMIN_IT", "VIEWER"]}
      pageTitle="Pengaturan Profil & Sandi"
    >
      <ProfilClient />
    </RoleGate>
  );
}
