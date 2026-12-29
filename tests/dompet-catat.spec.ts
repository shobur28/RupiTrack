import { test, expect } from "@playwright/test";
import path from "path";

const BASE_URL = process.env.APP_URL || "http://localhost:3000";

test.describe("Dompet & Catat Cepat AI", () => {
  test("TC-01: Tambah dompet E-Wallet", async ({ page }) => {
    await page.goto(`${BASE_URL}/dompet`);
    await page.getByRole("button", { name: /tambah/i }).click();

    await page.getByPlaceholder(/nama dompet/i).fill("GoPay QA");
    await page.locator("form").getByRole("button", { name: /^e-wallet$/i }).click();
    await page.getByPlaceholder(/saldo \(rp\)/i).fill("250000");
    await page.getByRole("button", { name: /simpan dompet/i }).click();

    await expect(page.getByText("GoPay QA")).toBeVisible();
  });

  test("TC-02 & TC-03: Transfer atomik & validasi saldo kurang", async ({ page }) => {
    await page.goto(`${BASE_URL}/dompet`);
    const transferBtn = page.getByRole("button", { name: /transfer antar dompet/i });
    await expect(transferBtn).toBeEnabled();
    await transferBtn.click();

    // Negative: nominal melebihi saldo
    await page.getByPlaceholder(/nominal transfer/i).fill("999999999");
    await page.getByRole("button", { name: /kirim transfer/i }).click();
    await expect(page.getByText(/tidak mencukupi/i)).toBeVisible();

    // Positive: nominal valid
    await page.getByPlaceholder(/nominal transfer/i).fill("10000");
    await page.getByRole("button", { name: /kirim transfer/i }).click();
    await expect(page.getByText(/berhasil transfer/i)).toBeVisible();
  });

  test("TC-04: Manual CategoryPicker sinkron dengan Pengeluaran & Pemasukan", async ({ page }) => {
    await page.goto(`${BASE_URL}/dompet`);
    await page.getByRole("button", { name: /catat transaksi/i }).click();
    await page.getByRole("button", { name: /^manual$/i }).click();

    // Buka picker kategori & cari "Shopping"
    await page.getByRole("button", { name: /makanan & minuman/i }).click();
    await page.getByPlaceholder(/cari kategori/i).fill("Shopping");
    await page.getByRole("button", { name: /shopping/i }).click();
    await expect(page.getByRole("button", { name: /shopping/i })).toBeVisible();

    // Switch ke Pemasukan -> kategori otomatis pindah ke grup income
    await page.getByRole("button", { name: /^pemasukan$/i }).click();
    await expect(page.getByRole("button", { name: /gaji/i })).toBeVisible();
  });

  test("TC-05: OCR re-upload struk yang sama tetap memicu change", async ({ page }) => {
    await page.goto(`${BASE_URL}/dompet`);
    await page.getByRole("button", { name: /catat transaksi/i }).click();
    await page.getByRole("button", { name: /scan struk/i }).click();

    const fixture = path.join(__dirname, "fixtures", "struk-sample.png");
    const fileInput = page.locator('input[type="file"]');

    const [req1] = await Promise.all([
      page.waitForRequest((r) => r.url().includes("/api/scan-receipt")),
      fileInput.setInputFiles(fixture),
    ]);
    expect(req1.method()).toBe("POST");

    // Reset state ke OCR lagi lalu upload file yang sama
    await page.getByRole("button", { name: /scan struk/i }).click();
    const [req2] = await Promise.all([
      page.waitForRequest((r) => r.url().includes("/api/scan-receipt")),
      fileInput.setInputFiles(fixture),
    ]);
    expect(req2.method()).toBe("POST");
  });
});