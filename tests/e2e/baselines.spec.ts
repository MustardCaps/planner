import { expect, test, type Page } from '@playwright/test';
import { signInAs } from './helpers';

async function addTask(page: Page, name: string, days: string, after?: string) {
  await page.getByRole('button', { name: '+ Task' }).click();
  const panel = page.getByRole('complementary', { name: 'Task details' });
  await panel.getByLabel('Name').fill(name);
  await panel.getByLabel(/Estimate/).fill(days);
  await panel.getByLabel('Owner').selectOption({ label: 'Blake Moreno' });
  if (after) {
    await panel.getByLabel('Search tasks to add as a predecessor').fill(after);
    await panel.getByRole('button', { name: new RegExp(after) }).click();
  }
}

test('set a baseline, lengthen a task, and see the slip everywhere', async ({ browser }) => {
  const projectName = `Baseline ${Date.now()}`;
  const page = await signInAs(browser, 'blake');
  await page.getByRole('button', { name: 'New project' }).click();
  await page.getByLabel('Name').fill(projectName);
  await page.getByRole('button', { name: 'Create project' }).click();
  await page.getByRole('link', { name: projectName }).click();
  await page.getByRole('link', { name: 'Work Plan' }).click();
  await addTask(page, 'Research', '3');
  await addTask(page, 'Design', '2', 'Research');
  await expect(page.getByText('All changes saved')).toBeVisible();

  // Milestones: add one.
  await page.getByRole('link', { name: 'Milestones' }).click();
  await page.getByRole('button', { name: '+ Milestone' }).click();
  await page.getByRole('dialog').getByLabel('Name').fill('Pilot live');
  await page.getByRole('dialog').getByRole('button', { name: 'Save' }).click();
  await expect(page.getByRole('table').getByText('Pilot live')).toBeVisible();
  await expect(page.getByText('All changes saved')).toBeVisible();

  // Settings: set the baseline.
  await page.getByRole('link', { name: 'Settings' }).click();
  await page.getByRole('button', { name: 'Set baseline' }).click();
  await page.getByRole('dialog').getByLabel('Label').fill('Plan approved');
  await page.getByRole('dialog').getByRole('button', { name: 'Set baseline' }).click();
  await expect(page.getByText('Plan approved')).toBeVisible();
  await expect(page.getByText('Active', { exact: true })).toBeVisible();

  // Lengthen Research from 3 to 6 days.
  await page.getByRole('link', { name: 'Work Plan' }).click();
  await page
    .getByRole('table', { name: 'Work plan' })
    .getByRole('button', { name: 'Research', exact: true })
    .click();
  await page
    .getByRole('complementary', { name: 'Task details' })
    .getByLabel(/Estimate/)
    .fill('6');
  await expect(page.getByText('All changes saved')).toBeVisible();

  // Summary shows the slip.
  await page.getByRole('link', { name: 'Summary' }).click();
  const slips = page.getByRole('region', { name: 'Slips since the baseline' });
  await expect(slips).toContainText('Research');
  await expect(slips).toContainText('+3 wd');
  await expect(slips).toContainText('Design');

  // The project card shows it too.
  await page.getByRole('link', { name: 'Projects', exact: true }).first().click();
  const card = page.getByRole('listitem').filter({ hasText: projectName });
  await expect(card).toContainText(/\+\d+ wd vs baseline/);
});
