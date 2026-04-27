import { test, expect } from '@playwright/test';

// Smoke test for the kiosk happy path. Stubs the API so the test runs
// without a Postgres backend.

test.describe('kiosk check-in', () => {
  test.beforeEach(async ({ page }) => {
    await page.route('**/api/v1/employees/search**', async (route) =>
      route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          employees: [
            { id: '11111111-1111-1111-1111-111111111111', fullName: 'Asha Patel', email: 'asha@x.com' },
            { id: '22222222-2222-2222-2222-222222222222', fullName: 'Rohan Iyer', email: 'rohan@x.com' },
          ],
        }),
      }),
    );

    await page.route('**/api/v1/visits/kiosk', async (route) =>
      route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          visitId: '99999999-9999-9999-9999-999999999999',
          hostName: 'Asha Patel',
          checkedInAt: new Date().toISOString(),
        }),
      }),
    );
  });

  test('walks through the full check-in flow without a photo', async ({ page }) => {
    await page.goto('/kiosk');
    await expect(page.getByTestId('kiosk-root')).toBeVisible();

    await page.getByTestId('kiosk-start').click();

    await page.getByTestId('visitor-name').fill('Mira Sharma');
    await page.getByTestId('visitor-phone').fill('+910000000099');
    await page.getByRole('button', { name: 'Next' }).click();

    await page.getByTestId('host-search').fill('Asha');
    await page.getByTestId('host-option-11111111-1111-1111-1111-111111111111').click();
    await page.getByRole('button', { name: 'Next' }).click();

    await page.getByTestId('purpose-MEETING').click();
    await page.getByRole('button', { name: 'Next' }).click();

    // Skip photo capture (consent off).
    await page.getByRole('button', { name: 'Next' }).click();

    await page.getByTestId('kiosk-submit').click();

    await expect(page.getByTestId('kiosk-confirmation')).toBeVisible({ timeout: 10_000 });
    await expect(page.getByText('Asha Patel has been notified.')).toBeVisible();
  });
});
