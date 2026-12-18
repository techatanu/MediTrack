import { expect, test } from '@playwright/test';

// Reads the fake inbox that docker-compose.yml runs.
const linkSentTo = async (request, email, subject) => {
  let id;
  await expect(async () => {
    const query = encodeURIComponent(`to:${email} subject:"${subject}"`);
    const res = await request.get(`http://localhost:8025/api/v1/search?query=${query}`);
    id = (await res.json()).messages[0]?.ID;
    expect(id).toBeTruthy();
  }).toPass({ timeout: 10_000 });
  const { Text } = await (await request.get(`http://localhost:8025/api/v1/message/${id}`)).json();
  return /http:\S+#token=\S+/.exec(Text)[0];
};

test('confirms an email address, then resets a forgotten password', async ({ page, request }) => {
  const email = `e2e-${Date.now()}@example.com`;
  await page.goto('/signup');
  await page.getByPlaceholder('Enter first name').fill('Asha');
  await page.getByPlaceholder('Enter email').fill(email);
  await page.getByPlaceholder('Enter password').fill('correct-horse-battery');
  await page.getByRole('button', { name: 'Sign Up' }).click();
  await expect(page).toHaveURL(/\/complete-profile$/);

  await page.goto('/dashboard');
  await expect(page.getByText('Please confirm your email address')).toBeVisible();
  await page.goto(await linkSentTo(request, email, 'Confirm your email'));
  await page.getByRole('button', { name: 'Confirm my email' }).click();
  await expect(page.getByText('Your email is confirmed')).toBeVisible();
  expect(page.url()).not.toContain('token');
  await page.getByRole('link', { name: 'Go to MediTrack' }).click();
  await expect(page.getByText('Welcome, Asha')).toBeVisible();
  await expect(page.getByText('Please confirm your email address')).toHaveCount(0);

  await page.getByRole('button', { name: 'Logout' }).click();
  await page.getByRole('link', { name: 'Forgot password?' }).click();
  await page.getByLabel('Email address').fill(email);
  await page.getByRole('button', { name: 'Send reset link' }).click();
  await expect(page.getByText('If that email has an account')).toBeVisible();

  await page.goto(await linkSentTo(request, email, 'Reset your MediTrack password'));
  await page.getByLabel('New password', { exact: true }).fill('a-brand-new-password');
  await page.getByLabel('Confirm new password').fill('a-brand-new-password');
  await page.getByRole('button', { name: 'Set new password' }).click();
  await page.getByRole('link', { name: 'Log in' }).click();
  await page.getByPlaceholder('Enter email').fill(email);
  await page.getByPlaceholder('Enter Password').fill('a-brand-new-password');
  await page.getByRole('button', { name: 'Submit' }).click();
  await expect(page).toHaveURL(/\/dashboard$/);
});
