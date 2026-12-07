import test from "node:test";
import assert from "node:assert/strict";
import { hitungNtItem, kalkulasiHitcep, tentukanWewenangPemutus } from "../hitcep";
import { parseDateIndoOrIso, formatDateIndo, formatNoWaLocal } from "../formatters";
import { createSessionToken, verifySessionToken } from "../session";

test("hitungNtItem calculates gold appraisal accurately and rejects invalid bounds", () => {
  // 24K, 10g, STLE 1.500.000 => 15.000.000
  assert.equal(hitungNtItem(24, 10, 1_500_000), 15_000_000);
  // 22K, 4.8g, STLE 2.100.000 => round((22/24)*4.8*2100000) = 9.240.000
  assert.equal(hitungNtItem(22, 4.8, 2_100_000), 9_240_000);
  // Invalid karat (< 8 or > 24) or zero weight returns 0
  assert.equal(hitungNtItem(7, 5, 1_500_000), 0);
  assert.equal(hitungNtItem(25, 5, 1_500_000), 0);
  assert.equal(hitungNtItem(22, 0, 1_500_000), 0);
});

test("kalkulasiHitcep enforces 94% LTV, ujroh tiering, and committee authority", () => {
  const res = kalkulasiHitcep([{ karat: 22, berat: 4.8 }], 8_000_000, 2_100_000);
  assert.equal(res.totalTaksiran, 9_240_000);
  assert.equal(res.upMaks, Math.round(9_240_000 * 0.94));
  assert.equal(res.isUpValid, true);
  // Tier 2 (5jt - 20jt): 1.15% per month of totalTaksiran
  assert.equal(res.ujrohBulanan, Math.round(9_240_000 * 0.0115));
  assert.equal(res.ujroh4Bulan, res.ujrohBulanan * 4);
  assert.equal(res.wewenangPemutus, "Kabag Marketing");

  const over = kalkulasiHitcep([{ karat: 22, berat: 4.8 }], 9_000_000, 2_100_000);
  assert.equal(over.isUpValid, false);

  assert.equal(tentukanWewenangPemutus(50_000_000), "Kabag Marketing");
  assert.equal(tentukanWewenangPemutus(50_000_001), "Kabag Mkt + Dir. Bisnis");
  assert.equal(tentukanWewenangPemutus(100_000_001), "Kabag Mkt + Dir. Bisnis + Dekom");
});

test("parseDateIndoOrIso and formatDateIndo handle Indonesian months and ISO dates", () => {
  const mei = parseDateIndoOrIso("15 Mei 2026");
  assert.ok(mei);
  assert.equal(mei.getFullYear(), 2026);
  assert.equal(mei.getMonth(), 4);
  assert.equal(mei.getDate(), 15);
  assert.equal(formatDateIndo(mei), "15 Mei 2026");

  const agu = parseDateIndoOrIso("07 Agu 2026");
  assert.ok(agu);
  assert.equal(agu.getMonth(), 7);

  const des = parseDateIndoOrIso("2026-12-07");
  assert.ok(des);
  assert.equal(des.getMonth(), 11);
  assert.equal(des.getDate(), 7);

  assert.equal(parseDateIndoOrIso("-"), null);
  assert.equal(formatNoWaLocal("+62 812-3456-7890"), "081234567890");
});

test("session tokens verify valid payloads, reject tampering, and reject expiry", () => {
  const now = 1_700_000_000;
  const token = createSessionToken(
    {
      id: "u-penaksir",
      username: "19940812.ahmad",
      name: "Ahmad Hidayat",
      role: "PENAKSIR",
      branch: "Kantor Pusat Ponorogo",
    },
    now
  );

  const verified = verifySessionToken(token, now + 60);
  assert.ok(verified);
  assert.equal(verified.role, "PENAKSIR");
  assert.equal(verified.username, "19940812.ahmad");

  // Tampered signature
  const tampered = token.slice(0, -4) + "AAAA";
  assert.equal(verifySessionToken(tampered, now + 60), null);

  // Expired token (> 12h)
  assert.equal(verifySessionToken(token, now + 60 * 60 * 13), null);
});
