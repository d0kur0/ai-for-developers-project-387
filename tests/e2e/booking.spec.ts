import { expect, test } from '@playwright/test';

test.describe('End-to-end booking flow against real server', () => {
  test('guest books a free slot from home page, slot disappears, and owner sees the booking', async ({
    page,
  }) => {
    await page.goto('/');
    await expect(page.getByRole('heading', { name: 'Календарь звонков' })).toBeVisible();

    await page.getByRole('link', { name: 'Записаться на звонок' }).click();
    await expect(page.getByRole('heading', { name: 'Каталог типов встреч' })).toBeVisible();

    await page.getByTestId('event-type-intro-30').click();
    const firstDay = page.locator('.day-btn').first();
    await expect(firstDay).toBeVisible();
    await firstDay.click();

    const firstSlot = page.locator('.slot-btn').first();
    await expect(firstSlot).toBeVisible();
    const bookedSlotTestId = await firstSlot.getAttribute('data-testid');
    expect(bookedSlotTestId).toBeTruthy();
    await firstSlot.click();

    await page.getByLabel('Ваше имя').fill('Елена Смирнова');
    await page.getByLabel('Email').fill('elena@example.com');
    await page.getByLabel('Комментарий (необязательно)').fill('Обсудить интеграцию');
    await page.getByRole('button', { name: 'Подтвердить запись' }).click();

    await expect(page.getByTestId('booking-confirmation')).toBeVisible();
    await expect(page.getByTestId('booking-confirmation')).toContainText('Елена Смирнова');

    // Booked slot must disappear from available slots immediately after booking
    await expect(page.getByTestId(bookedSlotTestId!)).toHaveCount(0);

    // Owner sees the booking in upcoming meetings list
    await page.getByRole('button', { name: 'Владелец' }).click();
    await expect(page.getByRole('heading', { name: 'Предстоящие встречи' })).toBeVisible();
    await expect(page.locator('.booking-row', { hasText: 'Елена Смирнова' })).toBeVisible();
    await expect(page.locator('.booking-row', { hasText: 'elena@example.com' })).toBeVisible();
  });

  test('two tabs competing for the same slot: first succeeds, second keeps visible conflict error and refreshes slots', async ({
    browser,
  }) => {
    const context = await browser.newContext();
    const pageA = await context.newPage();
    const pageB = await context.newPage();

    try {
      await Promise.all([pageA.goto('/book'), pageB.goto('/book')]);

      await Promise.all([
        pageA.getByTestId('event-type-consultation-60').click(),
        pageB.getByTestId('event-type-consultation-60').click(),
      ]);

      // Select the second day to avoid any overlap with the previous test
      const dayA = pageA.locator('.day-btn').nth(1);
      const dayB = pageB.locator('.day-btn').nth(1);
      await Promise.all([expect(dayA).toBeVisible(), expect(dayB).toBeVisible()]);
      await Promise.all([dayA.click(), dayB.click()]);

      const slotA = pageA.locator('.slot-btn').first();
      await expect(slotA).toBeVisible();
      const targetSlotTestId = await slotA.getAttribute('data-testid');
      expect(targetSlotTestId).toBeTruthy();

      await Promise.all([
        pageA.getByTestId(targetSlotTestId!).click(),
        pageB.getByTestId(targetSlotTestId!).click(),
      ]);

      // Tab A books the slot
      await pageA.getByLabel('Ваше имя').fill('Первый Гость');
      await pageA.getByLabel('Email').fill('first@example.com');
      await pageA.getByRole('button', { name: 'Подтвердить запись' }).click();
      await expect(pageA.getByTestId('booking-confirmation')).toBeVisible();
      await expect(pageA.getByTestId(targetSlotTestId!)).toHaveCount(0);

      // Tab B tries to book the exact same slot -> must see conflict error and refreshed slots
      await pageB.getByLabel('Ваше имя').fill('Второй Гость');
      await pageB.getByLabel('Email').fill('second@example.com');
      await pageB.getByRole('button', { name: 'Подтвердить запись' }).click();

      const errorAlert = pageB.getByTestId('booking-error');
      await expect(errorAlert).toBeVisible();
      await expect(errorAlert).toContainText('уже занято');
      await expect(pageB.getByTestId(targetSlotTestId!)).toHaveCount(0);
      // Verify conflict message persists even after slot refresh completes
      await expect(errorAlert).toBeVisible();
    } finally {
      await context.close();
    }
  });
});
