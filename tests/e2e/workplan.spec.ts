import { expect, test, type Page } from '@playwright/test';
import { signInAs } from './helpers';

const DATES = /\d+\/\d+ – \d+\/\d+/;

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

test('an editor builds a plan, sees dates, and a viewer cannot change it', async ({ browser }) => {
  const projectName = `Plan ${Date.now()}`;
  const editor = await signInAs(browser, 'blake');
  await editor.getByRole('button', { name: 'New project' }).click();
  await editor.getByLabel('Name').fill(projectName);
  await editor.getByRole('button', { name: 'Create project' }).click();
  await editor.getByRole('link', { name: projectName }).click();
  await expect(editor.getByRole('heading', { name: projectName })).toBeVisible();
  await editor.getByRole('link', { name: 'Work Plan' }).click();

  await addTask(editor, 'Research', '3');
  await addTask(editor, 'Design', '2', 'Research');
  await addTask(editor, 'Build', '4', 'Design');

  const grid = editor.getByRole('table', { name: 'Work plan' });
  for (const name of ['Research', 'Design', 'Build']) {
    await expect(grid.getByRole('row').filter({ hasText: name })).toContainText(DATES);
  }
  // The same tasks are bars on the chart.
  await expect(editor.getByRole('group', { name: 'Gantt chart' }).getByRole('button')).toHaveCount(
    3,
  );

  // Take away the first estimate: it has no forecast, and what waits on it gets "Earliest possible".
  await grid.getByRole('button', { name: 'Research' }).click();
  await editor
    .getByRole('complementary', { name: 'Task details' })
    .getByLabel(/Estimate/)
    .fill('');
  const research = grid.getByRole('row').filter({ hasText: 'Research' });
  await expect(research).toContainText('No forecast');
  await expect(research).toContainText('has no estimate');
  const design = grid.getByRole('row').filter({ hasText: 'Design' });
  await expect(design).toContainText('Earliest possible');

  // It saves by itself and survives a reload.
  await expect(editor.getByText('All changes saved')).toBeVisible();
  await editor.reload();
  await expect(
    editor.getByRole('table', { name: 'Work plan' }).getByRole('row').filter({ hasText: 'Build' }),
  ).toContainText('Earliest possible');
  await editor.screenshot({
    path: process.env.PLAN_SHOT ?? 'test-results/work-plan.png',
    fullPage: true,
  });

  // Someone who can only view sees the plan but has nothing to change it with.
  const viewer = await signInAs(browser, 'dana');
  await viewer.getByRole('link', { name: projectName }).click();
  await expect(viewer.getByRole('table', { name: 'Work plan' })).toBeVisible();
  await expect(viewer.getByRole('button', { name: '+ Task' })).toHaveCount(0);
  await viewer
    .getByRole('table', { name: 'Work plan' })
    .getByRole('button', { name: 'Design', exact: true })
    .click();
  const panel = viewer.getByRole('complementary', { name: 'Task details' });
  await expect(panel.getByLabel('Name')).toBeDisabled();
  await expect(panel.getByRole('button', { name: 'Delete task' })).toHaveCount(0);
});
