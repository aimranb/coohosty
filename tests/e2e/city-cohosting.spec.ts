import { expect, test } from '@playwright/test';

test('city cohosting keeps the same services, transparent arithmetic and city on form continuation', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', error => errors.push(error.message));
  // Full on-site management (Casablanca, Meknès) is 20%; digital management elsewhere is 15%.
  for (const [city, name, onTenThousand, onFifteenHundred] of [['marrakech', 'Marrakech', '1.500', '225'], ['casablanca', 'Casablanca', '2.000', '300'], ['meknes', 'Meknès', '2.000', '300'], ['tanger', 'Tanger', '1.500', '225']]) {
    // Wait until the page is interactive before clicking FAQ items.
    await page.goto(`/fr/services/conciergerie-${city}`, { waitUntil: 'networkidle' });
    await expect(page.locator('main h1')).toHaveCount(1);
    await expect(page.locator('main h1')).toContainText(name);
    await expect(page.locator('#services li')).toHaveCount(12);
    await expect(page.locator('main a[href*="/blog/"]')).toHaveCount(0);
    const tools = await page.locator('[data-flow-source]').evaluateAll(nodes => nodes.map(node => node.getBoundingClientRect().height));
    expect(Math.max(...tools) - Math.min(...tools)).toBeLessThan(1);
    const questions = page.locator('#faq details');
    await questions.nth(0).locator('summary').click();
    await expect(questions.nth(0)).toHaveAttribute('open', '');
    await questions.nth(1).locator('summary').click();
    await expect(questions.nth(0)).not.toHaveAttribute('open', '');
    await expect(questions.nth(1).locator('.faq-answer')).toBeVisible();
    const calculator = page.locator('[data-commission]');
    await calculator.scrollIntoViewIfNeeded();
    await expect(calculator.locator('[data-commission-value]')).toContainText(onTenThousand);
    const range = calculator.getByRole('slider');
    await range.focus();
    await range.press('Home');
    await range.press('ArrowRight');
    await expect(range).toHaveValue('1500');
    await expect(calculator.locator('[data-commission-value]')).toContainText(onFifteenHundred);
    await expect(calculator.locator('[data-balance-value]')).toContainText('1');
    await calculator.getByRole('button', { name: 'Le total du mois' }).click();
    await expect(calculator.locator('[data-commission-value]')).toContainText(onFifteenHundred);
    await expect(calculator.getByRole('button', { name: 'Le total du mois' })).toHaveAttribute('aria-pressed', 'true');
    await expect(page.locator('#estimate-city')).toHaveValue(name);
    await page.locator('#estimate-address').fill('Résidence test, appartement 4');
    await page.locator('#estimate button.estimate-next').click();
    await expect(page).toHaveURL(new RegExp(`/fr/estimate\\?market=${city}$`));
    await expect(page.locator('#estimate-objective')).toBeVisible();
    await page.reload();
    await expect(page.locator('#estimate-objective')).toBeVisible();
    const property = await page.evaluate(market => JSON.parse(sessionStorage.getItem(`coohosty-estimate-property-fr-${market}`)!), city);
    expect(property.city).toBe(name);
    expect(property.plan).toBe('COHOST');
    await expect(page.locator('.estimate-home-link')).toHaveAttribute('href', `/fr/services/conciergerie-${city}#estimate`);
  }
  expect(errors).toEqual([]);
});

test('city pages support translated layouts and reduced motion', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  for (const locale of ['en', 'ar']) {
    await page.goto(`/${locale}/services/conciergerie-tanger`);
    await expect(page.locator('html')).toHaveAttribute('lang', locale);
    await expect(page.locator('html')).toHaveAttribute('dir', locale === 'ar' ? 'rtl' : 'ltr');
    await page.locator('#commission').scrollIntoViewIfNeeded();
    expect(await page.locator('#commission').evaluate(element => element.getAnimations({ subtree: true }).length)).toBe(0);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)).toBe(true);
    await expect(page.locator('#cohosting a')).toHaveCount(6);
  }
});


test('switching city through site links updates the form and its continuation', async ({ page }) => {
  await page.goto('/fr/services/conciergerie-marrakech');
  await page.locator('#estimate-address').fill('Adresse Marrakech');
  for (const [city, name] of [['casablanca', 'Casablanca'], ['tanger', 'Tanger'], ['marrakech', 'Marrakech']]) {
    await page.locator(`#cohosting a[href="/fr/services/conciergerie-${city}"]`).click();
    await expect(page.locator('#estimate-city')).toHaveValue(name);
    await expect(page.locator('#estimate-address')).toHaveValue('');
    await page.locator('#estimate-address').fill(`Adresse ${name}`);
    await page.locator('#estimate .estimate-next').click();
    await expect(page).toHaveURL(new RegExp(`/fr/estimate\\?market=${city}$`));
    await expect(page.locator('#estimate-objective')).toBeVisible();
    await page.locator('.estimate-home-link').click();
    await expect(page.locator('#estimate-city')).toHaveValue(name);
  }
});
