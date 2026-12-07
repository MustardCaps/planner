import { expect, test } from '@playwright/test';
import { signInAs } from './helpers';

test('draft and publish a weekly status, see it in History, then delete and restore the project', async ({
  browser,
}) => {
  const name = `Status ${Date.now()}`;
  const page = await signInAs(browser, 'blake');
  await page.getByRole('button', { name: 'New project' }).click();
  await page.getByLabel('Name').fill(name);
  await page.getByRole('button', { name: 'Create project' }).click();
  await page.getByRole('link', { name }).click();

  // Weekly Status: draft, write, publish.
  await page.getByRole('link', { name: 'Weekly Status' }).click();
  await page.getByRole('button', { name: 'Draft this week' }).click();
  await page.getByLabel('Highlights').fill('Kicked off the project');
  await expect(page.getByText('All changes saved')).toBeVisible();
  await page.getByRole('button', { name: 'Publish' }).click();
  await expect(page.getByText(/Published \d{4}-\d{2}-\d{2} by blake/)).toBeVisible();
  await expect(page.getByLabel('Highlights')).toHaveAttribute('readonly', '');
  await page.reload();
  await expect(page.getByText(/Published .* by blake/)).toBeVisible();

  // History records it, and anyone can filter it.
  await page.getByRole('link', { name: 'History' }).click();
  const history = page.getByRole('table', { name: 'History' });
  await expect(history.getByRole('row').filter({ hasText: 'Weekly status' }).first()).toBeVisible();
  await page.getByLabel('Search').fill('Kicked off');
  await expect(history.getByRole('row').nth(1)).toContainText('Kicked off');
  await page.getByLabel('Search').fill('no such text');
  await expect(page.getByText('No changes match.')).toBeVisible();

  // The owner deletes it; an admin finds it in the trash and restores it.
  await page.getByRole('link', { name: 'Settings' }).click();
  await page.getByRole('button', { name: 'Delete this project' }).click();
  await page.getByRole('button', { name: 'Delete project' }).click();
  await expect(page.getByRole('link', { name })).toHaveCount(0);

  const admin = await signInAs(browser, 'avery');
  await admin.getByRole('link', { name: 'Admin' }).click();
  const trash = admin.getByRole('table', { name: 'Trash' });
  await expect(trash.getByText(name)).toBeVisible();
  await trash.getByRole('button', { name: `Restore ${name}` }).click();
  await expect(admin.getByText(name)).toHaveCount(0);
  await admin.getByRole('link', { name: 'Projects', exact: true }).click();
  await expect(admin.getByRole('link', { name })).toBeVisible();
});

test('only admins see the Admin page', async ({ browser }) => {
  const page = await signInAs(browser, 'casey');
  await expect(page.getByRole('link', { name: 'Admin' })).toHaveCount(0);
  await page.goto('/admin');
  await expect(page.getByRole('alert')).toContainText('Only planner admins');
});
