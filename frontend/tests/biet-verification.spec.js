import { test, expect } from '@playwright/test';

test.describe('BIET USN Verification Feature', () => {
  let userEmail;
  let userName;

  test.beforeEach(async ({ page }) => {
    const uniqueId = Date.now();
    userName = `Test User ${uniqueId}`;
    userEmail = `test${uniqueId}@example.com`;
    const password = 'password123';

    await page.goto('/signup');
    await page.fill('input[placeholder="John Doe"]', userName);
    await page.fill('input[type="email"]', userEmail);
    await page.fill('input[type="password"]', password);
    await page.selectOption('select', { index: 1 });
    await page.fill('input[placeholder*="Fluffy"]', 'Fluffy');
    await page.click('button[type="submit"]');

    await expect(page).toHaveURL(/\/home/, { timeout: 10000 });
  });

  test('BIET verification section renders on profile page with locked logged-in email and USN input', async ({ page }) => {
    await page.goto('/profile');

    await expect(page.getByText('BIET Verification (USN)')).toBeVisible();
    const emailField = page.locator('#bietLoggedInEmail');
    await expect(emailField).toBeVisible();
    await expect(emailField).toBeDisabled();
    await expect(emailField).toHaveValue(userEmail);

    const usnInput = page.locator('#bietUsn');
    await expect(usnInput).toBeVisible();
    await usnInput.fill('4BD23CS001');
    await expect(page.getByText(/Computer Science & Engineering/)).toBeVisible();
    await expect(page.getByRole('button', { name: 'Send Verification Code' })).toBeEnabled();
  });

  test('BIET verification badge does not show for unverified users', async ({ page }) => {
    await page.goto('/profile');
    await expect(page.locator('h1')).toContainText(userName);
    await expect(page.getByText('Verified (BIET)')).not.toBeVisible();
  });

  test('validates BIET USN format before allowing OTP request', async ({ page }) => {
    await page.goto('/profile');
    const usnInput = page.locator('#bietUsn');
    await usnInput.fill('INVALID123');
    await expect(page.getByText(/Enter a valid BIET Davangere USN/i)).toBeVisible();
    await expect(page.getByRole('button', { name: 'Send Verification Code' })).toBeDisabled();
  });

  test('profile page loads verification status from BIET API and /api/auth/me includes bietVerificationStatus', async ({ page }) => {
    let meResponse;
    page.on('response', async (response) => {
      if (response.url().includes('/api/auth/me') && response.status() === 200) {
        meResponse = await response.json();
      }
    });

    const statusPromise = page.waitForResponse(
      (response) => response.url().includes('/api/biet-verification/status') && response.status() === 200
    );

    await page.goto('/profile');
    const statusRes = await statusPromise;
    const statusJson = await statusRes.json();

    expect(statusJson).toHaveProperty('status', 'none');
    expect(statusJson).toHaveProperty('accountEmail', userEmail);

    if (meResponse?.user) {
      expect(meResponse.user).toHaveProperty('bietVerificationStatus', null);
    }
  });

  test('rejects sending BIET OTP code when logged-in email is not a valid deliverable domain', async ({ page }) => {
    await page.goto('/profile');
    await page.locator('#bietUsn').fill('4BD23CS001');

    const startPromise = page.waitForResponse(
      (response) => response.url().includes('/api/biet-verification/start')
    );

    await page.getByRole('button', { name: 'Send Verification Code' }).click();
    const startRes = await startPromise;
    expect(startRes.status()).toBe(400);
    const body = await startRes.json();
    expect(body.message).toMatch(/Valid email required/i);
  });
});

test.describe('Mentor Browse Page BIET Badge Integration', () => {
  test('mentors endpoint includes bietVerificationStatus field', async ({ page }) => {
    const mentorsPromise = page.waitForResponse(
      (response) => response.url().includes('/api/mentors') && response.status() === 200
    );

    await page.goto('/mentors');
    const res = await mentorsPromise;
    const mentorsResponse = await res.json();

    if (mentorsResponse?.mentors?.length > 0) {
      expect(mentorsResponse.mentors[0]).toHaveProperty('bietVerificationStatus');
    }
  });
});
