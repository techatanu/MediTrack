import { expect, test } from '@playwright/test';

// Real browser, API and database: the parts of login that mocked tests can't prove.
const password = 'correct-horse-battery';
const newEmail = () => `e2e-${Date.now()}-${Math.random().toString(36).slice(2)}@example.com`;

const signUp = async (page, email) => {
  await page.goto('/signup');
  await page.getByPlaceholder('Enter first name').fill('Asha');
  await page.getByPlaceholder('Enter email').fill(email);
  await page.getByPlaceholder('Enter password').fill(password);
  await page.getByRole('button', { name: 'Sign Up' }).click();
  await expect(page).toHaveURL(/\/complete-profile$/);
};

const logIn = async (page, email) => {
  await page.goto('/login');
  await page.getByPlaceholder('Enter email').fill(email);
  await page.getByPlaceholder('Enter Password').fill(password);
  await page.getByRole('button', { name: 'Submit' }).click();
  await expect(page).toHaveURL(/\/dashboard$/);
};

const refreshCookie = async (context) =>
  (await context.cookies('http://localhost:5050/api/users/refresh')).find(
    (c) => c.name === 'refreshToken'
  );

test('stays signed in across reloads and tabs, with nothing for scripts to steal', async ({
  page,
  context,
}) => {
  await signUp(page, newEmail());

  const cookie = await refreshCookie(context);
  expect(cookie).toMatchObject({ httpOnly: true, sameSite: 'Strict' });
  const readable = await page.evaluate(() => [document.cookie, { ...localStorage }]);
  expect(readable).toEqual(['', { hasSession: '1' }]);

  await page.goto('/profile');
  await expect(page.getByText('This device')).toBeVisible();
  expect((await refreshCookie(context)).value).not.toBe(cookie.value);

  const second = await context.newPage();
  await Promise.all([page.reload(), second.goto('/profile')]);
  await expect(page.getByText('This device')).toBeVisible();
  await expect(second.getByText('This device')).toBeVisible();
});

test('signs out another device, then every device', async ({ page, context, browser }) => {
  const email = newEmail();
  await signUp(page, email);
  const otherContext = await browser.newContext();
  const other = await otherContext.newPage();
  await logIn(other, email);

  await page.goto('/profile');
  await page.getByRole('button', { name: /^Sign out / }).click();
  await expect(page.getByRole('button', { name: /^Sign out / })).toHaveCount(0);
  await other.goto('/reports');
  await expect(other).toHaveURL(/\/login$/);

  await page.getByRole('button', { name: 'Log out of all devices' }).click();
  await expect(page).toHaveURL(/\/login$/);
  expect(await refreshCookie(context)).toBeUndefined();
  await page.goto('/reports');
  await expect(page).toHaveURL(/\/login$/);
  await otherContext.close();
});
