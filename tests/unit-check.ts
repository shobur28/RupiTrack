import assert from "node:assert/strict";

const normalizeWalletCategory = (type?: string) => {
  const t = (type || "").toLowerCase().replace(/[\s_-]/g, "");
  if (t.includes("bank")) return "bank";
  if (t.includes("cash") || t.includes("tunai")) return "cash";
  return "e-wallet";
};

assert.equal(normalizeWalletCategory("e-wallet"), "e-wallet");
assert.equal(normalizeWalletCategory("E_WALLET"), "e-wallet");
assert.equal(normalizeWalletCategory("Bank BCA"), "bank");
assert.equal(normalizeWalletCategory("Tunai"), "cash");

console.log("UNIT CHECK PASSED");