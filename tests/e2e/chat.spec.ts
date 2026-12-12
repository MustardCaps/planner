import { expect, test } from '@playwright/test';
import { signInAs } from './helpers';

test('ask the chatbot for a change, and nothing happens until Apply', async ({ browser }) => {
  const projectName = `Chat ${Date.now()}`;
  const page = await signInAs(browser, 'blake');
  await page.getByRole('button', { name: 'New project' }).click();
  await page.getByLabel('Name').fill(projectName);
  await page.getByRole('button', { name: 'Create project' }).click();
  await page.getByRole('link', { name: projectName }).click();
  await page.getByRole('link', { name: 'RAID' }).click();

  await page.getByRole('button', { name: 'Chat' }).click();
  const chat = page.getByRole('dialog', { name: 'Chat' });
  await chat.getByLabel('Message').fill('Add a risk that the vendor ships late');
  await chat.getByRole('button', { name: 'Send' }).click();
  await expect(chat.getByText('Click Apply if it looks right.')).toBeVisible();
  const main = page.getByRole('main');
  await expect(main.getByText('The vendor may ship late')).toHaveCount(0);

  await chat.getByRole('button', { name: 'Apply' }).click();
  await expect(chat.getByText('Applied')).toBeVisible();
  await expect(main.getByText('The vendor may ship late')).toBeVisible();
});
