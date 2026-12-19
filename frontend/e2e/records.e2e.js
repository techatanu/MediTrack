import { devices, expect, test } from '@playwright/test';
import { expectAccessible, pdf, photo, signUp } from './helpers';

test.use({ ...devices['Pixel 7'] });

const noSidewaysScroll = async (page) =>
  expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0);

test('on a phone: photograph three pages, view, edit, find and delete the record', async ({ page }) => {
  await signUp(page);
  await page.goto('/dashboard');
  await expect(page.getByRole('heading', { name: 'Get started' })).toBeVisible();
  await expectAccessible(page);
  await noSidewaysScroll(page);
  await page.getByRole('link', { name: 'Add a record', exact: true }).click();

  const camera = page.getByLabel('Take a photo');
  await expect(camera).toHaveAttribute('capture', 'environment');
  const first = await photo(page, 'page-1.png');
  await camera.setInputFiles(first);
  await page.getByLabel('Photo of next page').setInputFiles(await photo(page, 'page-2.png'));
  await page.getByLabel('Add pages').setInputFiles(pdf('page-3.pdf'));
  await page.getByRole('button', { name: 'Move page 3 earlier' }).click();
  await page.getByLabel('Title').fill('Fever prescription');
  await page.getByLabel('Tags (optional)').fill('Fever, 2026');
  await expectAccessible(page);
  await noSidewaysScroll(page);

  let sentBytes = 0;
  page.on('request', (r) => {
    if (r.url().includes('/local-files/') && r.method() === 'POST') sentBytes ||= Number(r.headers()['content-length'] ?? 0) || r.postDataBuffer()?.length || 0;
  });
  await page.getByRole('button', { name: 'Save record' }).click();
  await expect(page.getByRole('heading', { name: 'Fever prescription' })).toBeVisible({ timeout: 20_000 });
  if (sentBytes) expect(sentBytes).toBeLessThan(first.buffer.length); // compressed on the device

  // Page 2 is the PDF that was moved earlier. naturalWidth proves the photo really loaded.
  const shown = page.getByAltText('Page 1 of 3');
  await expect.poll(() => shown.evaluate((img) => img.naturalWidth)).toBeGreaterThan(0);
  expect(await shown.evaluate((img) => Math.max(img.naturalWidth, img.naturalHeight))).toBeLessThanOrEqual(2200);
  await expect(page.getByRole('img', { name: 'Page 2 of 3, PDF page 1 of 1' })).toBeVisible();
  await expectAccessible(page);

  await page.getByRole('link', { name: 'Edit' }).click();
  await page.getByLabel('Type').selectOption('Consultation');
  await page.getByLabel('Notes (optional)').fill('Drink more water');
  await page.getByRole('button', { name: 'Save changes' }).click();
  await expect(page.getByText('Consultation note')).toBeVisible();

  await page.goto('/reports');
  await page.getByLabel('Search records').fill('water');
  await expect(page.getByText('1 record', { exact: true })).toBeVisible();
  await expectAccessible(page);
  await page.getByRole('link', { name: /Fever prescription/ }).click();

  await page.getByRole('button', { name: 'Delete' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Delete' }).click();
  await expect(page.getByRole('heading', { name: 'No records yet' })).toBeVisible();
});

test('uploads 20 files at once', async ({ page }) => {
  await signUp(page);
  await page.goto('/upload');
  await page.getByLabel('Choose files').setInputFiles(Array.from({ length: 20 }, (_, i) => pdf(`scan ${i + 1}.pdf`)));
  await page.getByRole('button', { name: 'Save 20 records' }).click();
  await expect(page.getByText('20 records', { exact: true })).toBeVisible({ timeout: 25_000 });
});

test('keeps a parent’s records apart, and deletes them with the profile', async ({ page }) => {
  await signUp(page);
  await page.goto('/dashboard');
  await page.getByRole('button', { name: 'Open menu' }).click();
  await page.getByRole('link', { name: 'Family', exact: true }).click();
  await page.getByRole('button', { name: 'Add a family member' }).click();
  await page.getByLabel('Name', { exact: true }).fill('Meena');
  await page.getByLabel('Allergies').fill('Penicillin');
  await expectAccessible(page);
  await page.getByRole('button', { name: 'Save' }).click();
  await expect(page.getByText('Penicillin')).toBeVisible();
  await expectAccessible(page);

  await page.getByLabel('Show records for').selectOption({ label: 'Meena' });
  await page.goto('/upload');
  await page.getByLabel('Choose files').setInputFiles(pdf('mum.pdf'));
  await expect(page.getByLabel('Who is it for?').locator('option:checked')).toHaveText('Meena');
  await page.getByRole('button', { name: 'Save record' }).click();
  await expect(page.getByRole('heading', { name: 'mum' })).toBeVisible();

  await page.goto('/reports');
  await expect(page.getByRole('link', { name: /mum/ })).toBeVisible();
  await page.getByLabel('Show records for').selectOption({ label: 'Asha' });
  await expect(page.getByRole('heading', { name: 'No records yet' })).toBeVisible();

  await page.goto('/family');
  await page.getByRole('button', { name: 'Delete Meena' }).click();
  await expectAccessible(page);
  await page.getByRole('button', { name: 'Delete everything' }).click();
  await expect(page.getByRole('button', { name: 'Delete Meena' })).toHaveCount(0);
  await page.goto('/reports');
  await expect(page.getByRole('heading', { name: 'No records yet' })).toBeVisible();
});

test('finds a record by words inside its PDF, read by the background worker', async ({ page }) => {
  await signUp(page);
  await page.goto('/upload');
  await page.getByLabel('Choose files').setInputFiles(pdf('scan.pdf', 'Haemoglobin low'));
  await page.getByRole('button', { name: 'Save record' }).click();
  await expect(page.getByRole('heading', { name: 'scan' })).toBeVisible();
  await expect(async () => {
    await page.goto('/reports?search=haemoglobin');
    await expect(page.getByRole('link', { name: /scan/ })).toBeVisible({ timeout: 1500 });
  }).toPass({ timeout: 20_000 });
});

test('reads a lab value from a PDF, and charts it only after the user checks it', async ({ page }) => {
  await signUp(page);
  for (const [name, value] of [['first', '7.9'], ['second', '6.4']]) {
    await page.goto('/upload');
    await page.getByLabel('Choose files').setInputFiles(pdf(`${name}.pdf`, `HbA1c ${value} % 4 - 5.6`));
    if (name === 'first') await page.getByLabel('Date on the document').fill('2025-01-15');
    await page.getByRole('button', { name: 'Save record' }).click();
    await expect(page.getByRole('heading', { name, exact: true })).toBeVisible();
    await expect(async () => {
      await page.reload();
      await expect(page.getByRole('link', { name: 'Check them' })).toBeVisible({ timeout: 2000 });
    }).toPass({ timeout: 20_000 });
    await page.getByRole('link', { name: 'Check them' }).click();
    await expect(page.getByLabel('Result', { exact: true })).toHaveValue(value);
    await expectAccessible(page);
    await noSidewaysScroll(page);
    await page.getByRole('button', { name: /I have checked this/ }).click();
    await expect(page.getByText('Saved')).toBeVisible();
  }
  await page.goto('/trends');
  await expect(page.getByRole('img', { name: /HbA1c over time/ })).toBeVisible();
  await expect(page.getByText('7.9 (outside range)')).toBeVisible();
  await expectAccessible(page);
  await noSidewaysScroll(page);
  await page.goto('/visit');
  await expect(page.getByText('HbA1c: 6.4 %')).toBeVisible();
  await expectAccessible(page);
});
