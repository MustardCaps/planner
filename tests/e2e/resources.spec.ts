import { expect, test, type Page } from '@playwright/test';
import { signInAs } from './helpers';

async function addTask(page: Page, name: string, days: string) {
  await page.getByRole('button', { name: '+ Task' }).click();
  const panel = page.getByRole('complementary', { name: 'Task details' });
  await panel.getByLabel('Name').fill(name);
  await panel.getByLabel(/Estimate/).fill(days);
  await panel.getByLabel('Owner').selectOption({ label: 'Blake Moreno' });
}

test('overlapping tasks show over 100% load, and an open High issue turns health Red', async ({
  browser,
}) => {
  const projectName = `Resources ${Date.now()}`;
  const page = await signInAs(browser, 'blake');
  await page.getByRole('button', { name: 'New project' }).click();
  await page.getByLabel('Name').fill(projectName);
  await page.getByRole('button', { name: 'Create project' }).click();
  await page.getByRole('link', { name: projectName }).click();
  await page.getByRole('link', { name: 'Work Plan' }).click();
  await addTask(page, 'Build A', '5');
  await addTask(page, 'Build B', '5');
  const grid = page.getByRole('table', { name: 'Work plan' });
  await expect(
    grid
      .getByRole('row')
      .filter({ hasText: 'Build B' })
      .getByRole('img', { name: /Over-allocated/ }),
  ).toBeVisible();
  await expect(page.getByText('All changes saved')).toBeVisible();

  // The heatmap shows the first week above 100%.
  await page.getByRole('link', { name: 'Resources' }).click();
  const heatmap = page.getByRole('table', { name: 'Weekly load' });
  await expect(
    heatmap.getByRole('cell', { name: /^(1[0-9]{2}|[2-9][0-9]{2})%$/ }).first(),
  ).toBeVisible();

  // An open High-severity issue turns the health Red.
  await page.getByRole('link', { name: 'RAID' }).click();
  await page.getByRole('button', { name: '+ Item' }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByLabel('Type').selectOption('Issue');
  await dialog.getByLabel('Description').fill('Test environment is down');
  await dialog.getByLabel('Impact').selectOption('High');
  await dialog.getByRole('button', { name: 'Save' }).click();
  await expect(page.getByText('All changes saved')).toBeVisible();
  await page.getByRole('link', { name: 'Summary' }).click();
  await expect(page.getByRole('region', { name: 'Health' })).toContainText(
    'Red: open High-severity issue R-1',
  );

  // Closing it takes the Red away.
  await page.getByRole('link', { name: 'RAID' }).click();
  await page.getByRole('button', { name: 'Edit R-1' }).click();
  await page.getByRole('dialog').getByLabel('Status').selectOption('Closed');
  await page.getByRole('dialog').getByRole('button', { name: 'Save' }).click();
  await expect(page.getByText('All changes saved')).toBeVisible();
  await page.getByRole('link', { name: 'Summary' }).click();
  await expect(page.getByRole('region', { name: 'Health' })).not.toContainText('Red: open High');
});
