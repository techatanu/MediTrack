import { expect, test } from '@playwright/test';
import { expectAccessible, linkSentTo, newEmail, password, pdf, signUp } from './helpers';

const confirmEmail = async (page, request, email) => {
  await page.goto(await linkSentTo(request, email, 'Confirm your email'));
  await page.getByRole('button', { name: 'Confirm my email' }).click();
  await expect(page.getByText('Your email is confirmed')).toBeVisible();
};
const addRecord = async (page, name) => {
  await page.goto('/upload');
  await page.getByLabel('Choose files').setInputFiles(pdf(`${name}.pdf`));
  await page.getByRole('button', { name: 'Save record' }).click();
  await expect(page.getByRole('heading', { name, exact: true })).toBeVisible();
};

test('shares a record with a doctor by link and PIN, sees the visit, then turns it off', async ({ page, request, browser }) => {
  const email = await signUp(page, newEmail());
  await confirmEmail(page, request, email);
  await addRecord(page, 'private');
  await addRecord(page, 'for the doctor');

  await page.getByRole('link', { name: 'Share', exact: true }).last().click();
  await expect(page.getByLabel(/for the doctor/)).toBeChecked();
  await page.getByLabel('PIN (optional)').fill('4821');
  await expectAccessible(page);
  await page.getByRole('button', { name: 'Create link' }).click();
  await expect(page.getByAltText('QR code of the share link')).toBeVisible();
  const link = await page.getByLabel('Or send them the link').inputValue();

  const clinic = await browser.newContext();
  const doctor = await clinic.newPage();
  await doctor.goto(link);
  await doctor.getByLabel('PIN').fill('4821');
  await doctor.getByRole('button', { name: 'Open' }).click();
  await expect(doctor.getByRole('heading', { name: 'for the doctor' })).toBeVisible();
  await expect(doctor.getByText('private', { exact: true })).toHaveCount(0);
  await doctor.getByRole('button', { name: 'Show file' }).click();
  await expect(doctor.getByRole('img', { name: 'File, PDF page 1 of 1' })).toBeVisible();
  await expectAccessible(doctor);

  await page.goto('/access-history');
  await expect(page.getByText('Someone opened your share link')).toBeVisible();
  await expectAccessible(page);

  await page.goto('/share');
  await page.getByRole('button', { name: /^Turn off/ }).click();
  await expect(page.getByText('The link no longer works')).toBeVisible();
  await doctor.reload();
  await expect(doctor.getByText(/expired or was turned off/)).toBeVisible();
  await clinic.close();
});

test('exports everything, then deletes the account', async ({ page, request }) => {
  const email = await signUp(page, newEmail());
  await confirmEmail(page, request, email);
  await addRecord(page, 'mine');
  await page.goto('/profile');
  await expectAccessible(page);
  await page.getByLabel('Password, to export or delete').fill(password);
  const download = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Export your data' }).click();
  expect((await download).suggestedFilename()).toBe('meditrack-export.zip');

  await page.getByRole('button', { name: 'Delete account' }).click();
  await page.getByRole('button', { name: 'Delete everything' }).click();
  await expect(page).toHaveURL('/');
  await page.goto('/login');
  await page.getByPlaceholder('Enter email').fill(email);
  await page.getByPlaceholder('Enter Password').fill(password);
  await page.getByRole('button', { name: 'Submit' }).click();
  await expect(page.getByText('Invalid email or password')).toBeVisible();
});

test('production’s security headers are on, and nothing in the app breaks them', async ({ page }) => {
  const blocked = [];
  page.on('console', (m) => m.text().includes('Content Security Policy') && blocked.push(m.text()));
  const response = await page.goto('/');
  expect(response.headers()['content-security-policy']).toContain("frame-ancestors 'none'");
  await signUp(page);
  await addRecord(page, 'csp');
  await expect(page.getByRole('img', { name: 'File, PDF page 1 of 1' })).toBeVisible();
  for (const path of ['/dashboard', '/reports', '/family', '/share', '/profile', '/privacy', '/about']) await page.goto(path);
  expect(blocked).toEqual([]);
});
