import { expect, test } from '@playwright/test';
import { card, plusDays, signInAs } from './helpers';

const NOTE = 'Dentist and a long weekend';

test('a member adds PTO: the Customer Portal forecast moves, teammates see dates only, admins see all', async ({
  browser,
}) => {
  // Dana is on the Customer Portal. Note its launch forecast first.
  const dana = await signInAs(browser, 'dana');
  const forecast = card(dana, 'Customer Portal').getByText(/launch forecast/);
  await expect(forecast).toBeVisible();
  const before = await forecast.textContent();

  // She adds three weeks of PTO with a note.
  await dana.getByRole('link', { name: 'Calendar' }).click();
  await dana.getByRole('button', { name: 'Add time off' }).click();
  const dialog = dana.getByRole('dialog');
  await dialog.getByLabel('From', { exact: true }).fill(plusDays(7));
  await dialog.getByLabel('To', { exact: true }).fill(plusDays(28));
  await dialog.getByLabel(/^Note/).fill(NOTE);
  await dialog.getByRole('button', { name: 'Add time off' }).click();
  await expect(dana.getByText(`PTO: ${NOTE}`)).toBeVisible(); // she sees her own details

  // The seeded project's card forecast moved.
  await dana.getByRole('link', { name: 'Projects' }).click();
  await expect(card(dana, 'Customer Portal').getByText(/launch forecast/)).not.toHaveText(before!);

  // A teammate sees the dates and that Dana is unavailable, but not the type or note.
  const casey = await signInAs(browser, 'casey');
  await casey.getByRole('link', { name: 'Calendar' }).click();
  const row = casey.getByRole('list', { name: 'Dana Reyes: time off' });
  await expect(row.getByText('Unavailable')).toBeVisible();
  await expect(row).toContainText(/to /); // the dates
  await expect(casey.getByText(NOTE)).toHaveCount(0);
  await expect(casey.getByText(/^PTO/)).toHaveCount(0);
  await expect(casey.getByRole('button', { name: /Edit$/ })).toHaveCount(0);

  // An admin sees everything.
  const avery = await signInAs(browser, 'avery');
  await avery.getByRole('link', { name: 'Calendar' }).click();
  await expect(avery.getByText(`PTO: ${NOTE}`)).toBeVisible();

  // Dana deletes it again: the forecast returns to where it was (and later tests start clean).
  await dana.getByRole('link', { name: 'Calendar' }).click();
  await dana.getByRole('button', { name: /Edit$/ }).click();
  await dana.getByRole('dialog').getByRole('button', { name: 'Delete' }).click();
  await expect(dana.getByText(`PTO: ${NOTE}`)).toHaveCount(0);
  await dana.getByRole('link', { name: 'Projects' }).click();
  await expect(card(dana, 'Customer Portal').getByText(/launch forecast/)).toHaveText(before!);
});

test('people can be added on the Team page', async ({ browser }) => {
  const page = await signInAs(browser, 'blake');
  await page.getByRole('link', { name: 'Team' }).click();
  const alias = `guest${Date.now()}`;
  await page.getByRole('button', { name: 'Add person' }).click();
  const dialog = page.getByRole('dialog');
  // Only the email is typed; the alias and name are filled in from it.
  await dialog.getByLabel('Email').fill(`${alias}@example.test`);
  await expect(dialog.getByLabel('Alias')).toHaveValue(alias);
  await dialog.getByRole('button', { name: 'Add person' }).click();
  await expect(page.getByRole('row', { name: new RegExp(alias) })).toBeVisible();
  // Blake can edit only their own row, and can't remove anyone.
  await expect(page.getByRole('button', { name: 'Edit Blake Moreno' })).toBeVisible();
  await expect(page.getByRole('button', { name: /^Edit Guest/ })).toHaveCount(0);
  await expect(page.getByRole('button', { name: /^Remove/ })).toHaveCount(0);
});
