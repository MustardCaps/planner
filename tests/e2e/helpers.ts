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

/** Today plus n days as YYYY-MM-DD, in the configured time zone (the e2e config uses Los Angeles). */
export function plusDays(n: number): string {
  const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Los_Angeles' }).format(
    new Date(),
  );
  const d = new Date(`${today}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}
