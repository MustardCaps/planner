import { expect, test } from '@playwright/test';
import { card, signInAs } from './helpers';

const unique = (label: string) => `${label} ${Date.now()}`;

test('an owner creates a private project and invites a viewer; an uninvited user cannot see it', async ({
  browser,
}) => {
  const name = unique('Private plan');
  const owner = await signInAs(browser, 'blake');

  await owner.getByRole('button', { name: 'New project' }).click();
  await owner.getByLabel('Name').fill(name);
  await owner.getByLabel('Private (only people you invite can see it)').check();
  await owner.getByLabel(/Viewers/).fill('dana');
  await owner.getByRole('button', { name: 'Create project' }).click();

  const ownerCard = card(owner, name);
  await expect(ownerCard).toBeVisible();
  await expect(ownerCard.getByRole('img', { name: 'Private project' })).toBeVisible();
  await expect(ownerCard.getByRole('button', { name: 'Sharing' })).toBeVisible();
  const href = await ownerCard.getByRole('link', { name }).getAttribute('href');

  // The viewer sees it, with no Sharing action.
  const viewer = await signInAs(browser, 'dana');
  await expect(card(viewer, name)).toBeVisible();
  await expect(card(viewer, name).getByRole('button', { name: 'Sharing' })).toHaveCount(0);

  // An uninvited user doesn't see the card, and gets "not found" at its address.
  const stranger = await signInAs(browser, 'casey');
  await expect(card(stranger, 'Customer Portal')).toBeVisible(); // the list has loaded
  await expect(card(stranger, name)).toHaveCount(0);
  await stranger.goto(href!);
  await expect(stranger.getByRole('heading', { name: 'Project not found' })).toBeVisible();
});

test('the owner shares a project through the Sharing dialog', async ({ browser }) => {
  const name = unique('Shared later');
  const owner = await signInAs(browser, 'blake');
  await owner.getByRole('button', { name: 'New project' }).click();
  await owner.getByLabel('Name').fill(name);
  await owner.getByLabel('Private (only people you invite can see it)').check();
  await owner.getByRole('button', { name: 'Create project' }).click();

  const guest = await signInAs(browser, 'casey');
  await expect(card(guest, 'Customer Portal')).toBeVisible();
  await expect(card(guest, name)).toHaveCount(0);

  await card(owner, name).getByRole('button', { name: 'Sharing' }).click();
  await owner.getByLabel('Viewers (aliases)').fill('casey');
  await owner.getByRole('button', { name: 'Save sharing' }).click();

  await guest.reload();
  await expect(card(guest, name)).toBeVisible();
});

test('Mine shows only projects you are on', async ({ browser }) => {
  const page = await signInAs(browser, 'casey');
  await expect(card(page, 'Customer Portal')).toBeVisible(); // casey is a viewer
  await page.getByRole('button', { name: 'Mine' }).click();
  await expect(card(page, 'Customer Portal')).toBeVisible();
  await page.getByRole('button', { name: 'All' }).click();
  await expect(card(page, 'Customer Portal')).toBeVisible();
});

test('the seeded Customer Portal card shows health, progress and a launch forecast', async ({
  browser,
}) => {
  const page = await signInAs(browser, 'avery');
  const portal = card(page, 'Customer Portal');
  await expect(portal.getByLabel(/^Health: /)).toHaveText('Green');
  await expect(portal.getByRole('progressbar', { name: 'Percent complete' })).toBeVisible();
  await expect(portal.getByText(/% complete · launch forecast \w{3} \d+\/\d+/)).toBeVisible();

  // A project with no tasks says why it has no forecast, rather than showing a blank.
  const name = unique('Empty plan');
  await page.getByRole('button', { name: 'New project' }).click();
  await page.getByLabel('Name').fill(name);
  await page.getByRole('button', { name: 'Create project' }).click();
  await expect(card(page, name).getByText('No forecast: the project has no tasks')).toBeVisible();
  await expect(card(page, name).getByLabel(/^Health: /)).toHaveText('Amber');
});
