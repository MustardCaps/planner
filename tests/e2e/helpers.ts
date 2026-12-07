import { expect, type Browser, type Page } from '@playwright/test';

/** A separate browser session (own sessionStorage) signed in as one of the seeded people. */
export async function signInAs(browser: Browser, alias: string): Promise<Page> {
  const page = await (await browser.newContext()).newPage();
  await page.goto('/');
  await page.getByRole('button', { name: new RegExp(`\\(${alias}\\)`) }).click();
  await expect(page.getByRole('heading', { name: 'Projects' })).toBeVisible();
  return page;
}

export const card = (page: Page, name: string) =>
  page.getByRole('listitem').filter({ hasText: name });
