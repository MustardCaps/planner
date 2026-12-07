import { expect, test } from '@playwright/test';

test('real sign-in: redirect to the identity provider and back, survive a reload, sign out', async ({
  page,
}) => {
  await page.goto('/');
  await expect(page.getByRole('heading', { name: 'Example Co' })).toBeVisible();
  await expect(page.getByRole('button', { name: /\(avery\)/ })).toHaveCount(0); // no dev switcher in real sign-in

  await page.getByRole('button', { name: 'Sign in' }).click();
  await expect(page).toHaveURL(/\/projects$/); // back from the provider, code exchanged
  await expect(page.getByRole('heading', { name: 'Projects' })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Admin' })).toBeVisible(); // avery is the configured admin

  // The API accepts the real token: create a project and see it.
  await page.getByRole('button', { name: 'New project' }).click();
  await page.getByLabel('Name').fill('Signed in for real');
  await page.getByRole('button', { name: 'Create project' }).click();
  await expect(page.getByRole('listitem').filter({ hasText: 'Signed in for real' })).toBeVisible();

  await page.reload();
  await expect(page.getByRole('heading', { name: 'Projects' })).toBeVisible();

  await page.getByRole('button', { name: 'Sign out' }).click();
  await expect(page.getByRole('button', { name: 'Sign in' })).toBeVisible();
});
