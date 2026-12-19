import { expect, test } from '@playwright/test';
import { linkSentTo, newEmail, signUp } from './helpers';

test('confirms an email address, then resets a forgotten password', async ({ page, request }) => {
  const email = newEmail();
  await signUp(page, email);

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
