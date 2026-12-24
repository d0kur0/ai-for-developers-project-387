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

  test('guest books a slot, owner cancels it, and the freed slot can be booked again', async ({
    page,
  }) => {
    await page.goto('/book');
    await page.getByTestId('event-type-intro-30').click();

    const targetDay = page.locator('.day-btn').nth(2);
    await expect(targetDay).toBeVisible();
    await targetDay.click();

    const targetSlot = page.locator('.slot-btn').first();
    await expect(targetSlot).toBeVisible();
    const bookedSlotTestId = await targetSlot.getAttribute('data-testid');
    expect(bookedSlotTestId).toBeTruthy();
    await targetSlot.click();

    await page.getByLabel('Ваше имя').fill('Ольга Кузнецова');
    await page.getByLabel('Email').fill('olga@example.com');
    await page.getByRole('button', { name: 'Подтвердить запись' }).click();

    await expect(page.getByTestId('booking-confirmation')).toBeVisible();
    await expect(page.getByTestId(bookedSlotTestId!)).toHaveCount(0);

    await page.getByRole('button', { name: 'Владелец' }).click();
    await expect(page.getByRole('heading', { name: 'Предстоящие встречи' })).toBeVisible();

    const bookingRow = page.locator('.booking-row', { hasText: 'Ольга Кузнецова' });
    await expect(bookingRow).toBeVisible();

    await bookingRow.getByRole('button', { name: 'Отменить' }).click();
    await expect(page.getByRole('status')).toContainText('Бронирование отменено');
    await expect(bookingRow).toHaveCount(0);

    // The freed slot is available again and can be booked by another guest.
    await page.getByRole('button', { name: 'Запись' }).click();
    await page.getByTestId('event-type-intro-30').click();
    const dayAfterCancel = page.locator('.day-btn').nth(2);
    await expect(dayAfterCancel).toBeVisible();
    await dayAfterCancel.click();
    await expect(page.getByTestId(bookedSlotTestId!)).toBeVisible();
    await page.getByTestId(bookedSlotTestId!).click();

    await page.getByLabel('Ваше имя').fill('Павел Орлов');
    await page.getByLabel('Email').fill('pavel@example.com');
    await page.getByRole('button', { name: 'Подтвердить запись' }).click();

    await expect(page.getByTestId('booking-confirmation')).toContainText('Павел Орлов');
  });

  test('owner sees a cancellation error message and keeps the booking on server error', async ({
    page,
  }) => {
    const slotsRes = await page.request.get('/api/event-types/intro-30/slots');
    expect(slotsRes.ok()).toBeTruthy();
    const slotsBody = (await slotsRes.json()) as { slots: { startAt: string }[] };
    const slot = slotsBody.slots[slotsBody.slots.length - 1];
    expect(slot).toBeTruthy();

    const createRes = await page.request.post('/api/bookings', {
      data: {
        eventTypeId: 'intro-30',
        guestName: 'Ирина Волкова',
        guestEmail: 'irina@example.com',
        startAt: slot.startAt,
      },
    });
    expect(createRes.ok()).toBeTruthy();
    const booking = (await createRes.json()) as { id: string };

    await page.route(`**/api/bookings/${booking.id}`, (route) =>
      route.fulfill({
        status: 409,
        contentType: 'application/json',
        body: JSON.stringify({
          code: 'BOOKING_NOT_CANCELLABLE',
          message: 'Нельзя отменить уже начавшуюся или прошедшую встречу.',
        }),
      }),
    );

    await page.goto('/owner');
    const bookingRow = page.locator('.booking-row', { hasText: 'Ирина Волкова' });
    await expect(bookingRow).toBeVisible();
    await bookingRow.getByRole('button', { name: 'Отменить' }).click();

    await expect(page.getByRole('alert')).toContainText(
      'Нельзя отменить уже начавшуюся или прошедшую встречу.',
    );
    await expect(bookingRow).toBeVisible();
  });

  test('owner sees cancellation error, refreshed list, and preserved alert after failed cancel', async ({
    page,
  }) => {
    const slotsRes = await page.request.get('/api/event-types/intro-30/slots');
    expect(slotsRes.ok()).toBeTruthy();
    const slotsBody = (await slotsRes.json()) as { slots: { startAt: string }[] };
    const slot = slotsBody.slots[slotsBody.slots.length - 2];
    expect(slot).toBeTruthy();

    const createRes = await page.request.post('/api/bookings', {
      data: {
        eventTypeId: 'intro-30',
        guestName: 'Мария Соколова',
        guestEmail: 'maria@example.com',
        startAt: slot.startAt,
      },
    });
    expect(createRes.ok()).toBeTruthy();
    const booking = (await createRes.json()) as { id: string };

    await page.goto('/owner');
    const bookingRow = page.locator('.booking-row', { hasText: 'Мария Соколова' });
    await expect(bookingRow).toBeVisible();

    // The booking is already gone on the server (e.g. cancelled in another tab),
    // so the owner's DELETE returns 404 and the UI must refresh stale list data.
    const cancelOnServer = await page.request.delete(`/api/bookings/${booking.id}`);
    expect(cancelOnServer.status()).toBe(204);

    await bookingRow.getByRole('button', { name: 'Отменить' }).click();

    const errorAlert = page.getByRole('alert');
    await expect(errorAlert).toBeVisible();
    await expect(errorAlert).toContainText('не найдено');
    await expect(bookingRow).toHaveCount(0);
    // Error text must stay visible after the list refresh completes.
    await expect(errorAlert).toBeVisible();
  });
});
