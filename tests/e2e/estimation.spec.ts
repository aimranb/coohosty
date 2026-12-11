import { test, expect } from '@playwright/test';
test('two-step estimate keeps the property across navigation and opens WhatsApp with the details in one click', async ({ page }) => {
  let submitted = false;
  await page.route('**/api/estimate', async route => {
    expect(route.request().postDataJSON()).toMatchObject({ plan: 'COHOST', type: 'riad', bedrooms: '2', city: 'Sidi Ifni', address: 'Port', fullName: 'Test', phone: '+212600000000', email: '', consent: true, channel: 'whatsapp' });
    submitted = true;
    await route.fulfill({ status: 201, contentType: 'application/json', body: JSON.stringify({ ok: true, delivery: 'whatsapp_prepared', benchmark: null }) });
  });
  // Stand-in for wa.me so the test can read the prepared message without leaving for WhatsApp.
  await page.route(/wa\.me/, route => route.fulfill({ status: 200, contentType: 'text/html', body: '<p>WhatsApp</p>' }));
  await page.goto('/en');
  await page.locator('[data-plan-card=COHOST] .package-cta').click();
  const bar = page.locator('#estimate');
  await bar.locator('.estimate-next').click();
  await expect(bar.locator('#estimate-city')).toBeFocused();
  await bar.locator('#estimate-type').selectOption('riad');
  await bar.locator('#estimate-city').fill('Sidi Ifni');
  await bar.locator('#estimate-address').fill('Port');
  await bar.locator('.estimate-next').click();
  await expect(page).toHaveURL(/\/en\/estimate$/);
  await expect(bar.locator('#estimate-fullName')).toBeVisible();
  await page.reload();
  await expect(bar.locator('#estimate-fullName')).toBeVisible();
  await bar.locator('.estimate-back').click();
  await expect(bar.locator('#estimate-city')).toHaveValue('Sidi Ifni');
  await bar.locator('.estimate-next').click();
  await bar.locator('#estimate-fullName').fill('Test');
  await bar.locator('#estimate-phone').fill('+212600000000');
  await bar.locator('.estimate-next').click();
  await page.waitForURL(/wa\.me/);
  const message = new URL(page.url()).searchParams.get('text')!;
  for (const value of ['COHOST', 'Riad or house', 'Sidi Ifni', 'Port', 'Test', '+212600000000']) expect(message).toContain(value);
  expect(message).not.toContain('Email');
  expect(submitted).toBe(true);
});
test('the WhatsApp number is required while the email stays optional', async ({ page }) => {
  await page.route('**/api/estimate', route => route.abort());
  await page.goto('/en/estimate');
  const bar = page.locator('#estimate');
  await bar.locator('#estimate-city').fill('Rabat');
  await bar.locator('#estimate-address').fill('Agdal');
  await bar.locator('.estimate-next').click();
  await bar.locator('#estimate-fullName').fill('Test');
  await bar.locator('.estimate-next').click();
  await expect(bar.locator('#estimate-phone-error')).toBeVisible();
  await expect(bar.locator('#estimate-email-error')).toHaveCount(0);
  await expect(bar.locator('#estimate-fullName')).toHaveValue('Test');
});
