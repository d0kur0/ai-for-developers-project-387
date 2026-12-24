import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { createApp } from '../server/src/app.js';
import { BookingStore } from '../server/src/store.js';

// Fixed reference time: 2026-12-24 08:00:00 MSK (05:00:00 UTC)
const FIXED_NOW = () => new Date('2026-12-24T05:00:00.000Z');

describe('Booking API contract and domain rules', () => {
  it('lists default event types and allows owner to create a new event type', async () => {
    const store = new BookingStore({ now: FIXED_NOW });
    const app = createApp({ store });

    const listRes = await request(app).get('/api/event-types');
    expect(listRes.status).toBe(200);
    expect(listRes.body.length).toBeGreaterThanOrEqual(2);

    const createRes = await request(app).post('/api/event-types').send({
      id: 'review-45',
      title: 'Разбор кода',
      description: 'Ревью архитектуры и PR',
      durationMinutes: 45,
    });
    expect(createRes.status).toBe(201);
    expect(createRes.body).toEqual({
      id: 'review-45',
      title: 'Разбор кода',
      description: 'Ревью архитектуры и PR',
      durationMinutes: 45,
    });

    const dupRes = await request(app).post('/api/event-types').send({
      id: 'review-45',
      title: 'Дубликат',
      description: 'Дубликат',
      durationMinutes: 30,
    });
    expect(dupRes.status).toBe(409);
  });

  it('returns slots strictly within 14 calendar days and working hours 09:00-18:00 Europe/Moscow', async () => {
    const store = new BookingStore({ now: FIXED_NOW });
    const app = createApp({ store });

    const res = await request(app).get('/api/event-types/intro-30/slots');
    expect(res.status).toBe(200);
    expect(res.body.timezone).toBe('Europe/Moscow');
    expect(res.body.windowDays).toBe(14);
    expect(res.body.workHoursStart).toBe('09:00');
    expect(res.body.workHoursEnd).toBe('18:00');
    expect(res.body.stepMinutes).toBe(30);

    // 18 slots per day (09:00..17:30) * 14 days = 252 slots
    expect(res.body.slots).toHaveLength(18 * 14);
    expect(res.body.slots[0].startAt).toBe('2026-12-24T06:00:00.000Z'); // 09:00 MSK
    expect(res.body.slots[0].endAt).toBe('2026-12-24T06:30:00.000Z');
  });

  it('books a free slot, removes it from availability, shows it to owner, and allows adjacent booking', async () => {
    const store = new BookingStore({ now: FIXED_NOW });
    const app = createApp({ store });

    // Book 10:00-11:00 MSK (07:00-08:00 UTC)
    const first = await request(app).post('/api/bookings').send({
      eventTypeId: 'consultation-60',
      guestName: 'Анна',
      guestEmail: 'anna@example.com',
      startAt: '2026-12-24T07:00:00.000Z',
    });
    expect(first.status).toBe(201);
    expect(first.body.startAt).toBe('2026-12-24T07:00:00.000Z');
    expect(first.body.endAt).toBe('2026-12-24T08:00:00.000Z');

    // Adjacent booking at 11:00-11:30 MSK (08:00-08:30 UTC) is allowed
    const adjacent = await request(app).post('/api/bookings').send({
      eventTypeId: 'intro-30',
      guestName: 'Борис',
      guestEmail: 'boris@example.com',
      startAt: '2026-12-24T08:00:00.000Z',
    });
    expect(adjacent.status).toBe(201);

    // Occupied slot is no longer listed
    const slotsRes = await request(app).get('/api/event-types/intro-30/slots');
    const starts = slotsRes.body.slots.map((s: { startAt: string }) => s.startAt);
    expect(starts).not.toContain('2026-12-24T07:00:00.000Z');
    expect(starts).not.toContain('2026-12-24T07:30:00.000Z');
    expect(starts).not.toContain('2026-12-24T08:00:00.000Z');
    expect(starts).toContain('2026-12-24T08:30:00.000Z');

    // Owner sees all upcoming bookings
    const ownerList = await request(app).get('/api/bookings');
    expect(ownerList.status).toBe(200);
    expect(ownerList.body).toHaveLength(2);
    expect(ownerList.body[0].guestName).toBe('Анна');
    expect(ownerList.body[1].guestName).toBe('Борис');
  });

  it('rejects partial overlap across different event types (60m at 10:00 vs 30m at 10:30)', async () => {
    const store = new BookingStore({ now: FIXED_NOW });
    const app = createApp({ store });

    const first = await request(app).post('/api/bookings').send({
      eventTypeId: 'consultation-60',
      guestName: 'Анна',
      guestEmail: 'anna@example.com',
      startAt: '2026-12-24T07:00:00.000Z', // 10:00-11:00 MSK
    });
    expect(first.status).toBe(201);

    const overlap = await request(app).post('/api/bookings').send({
      eventTypeId: 'intro-30',
      guestName: 'Виктор',
      guestEmail: 'viktor@example.com',
      startAt: '2026-12-24T07:30:00.000Z', // 10:30-11:00 MSK
    });
    expect(overlap.status).toBe(409);
    expect(overlap.body.code).toBe('SLOT_CONFLICT');
    expect(overlap.body.message).toBeTruthy();
  });

  it('rejects one of two concurrent booking requests for the same slot', async () => {
    const store = new BookingStore({ now: FIXED_NOW });
    const app = createApp({ store });

    const payload = {
      eventTypeId: 'intro-30',
      guestName: 'Гость',
      guestEmail: 'guest@example.com',
      startAt: '2026-12-25T07:00:00.000Z',
    };

    const [r1, r2] = await Promise.all([
      request(app).post('/api/bookings').send(payload),
      request(app).post('/api/bookings').send(payload),
    ]);

    const statuses = [r1.status, r2.status].sort();
    expect(statuses).toEqual([201, 409]);
  });

  it('returns 400 for invalid data and outside-window slots, and 404 for unknown event types', async () => {
    const store = new BookingStore({ now: FIXED_NOW });
    const app = createApp({ store });

    const notFound = await request(app).get('/api/event-types/unknown/slots');
    expect(notFound.status).toBe(404);

    const badEmail = await request(app).post('/api/bookings').send({
      eventTypeId: 'intro-30',
      guestName: 'Гость',
      guestEmail: 'not-an-email',
      startAt: '2026-12-24T07:00:00.000Z',
    });
    expect(badEmail.status).toBe(400);

    const outsideWindow = await request(app).post('/api/bookings').send({
      eventTypeId: 'intro-30',
      guestName: 'Гость',
      guestEmail: 'guest@example.com',
      startAt: '2027-02-01T07:00:00.000Z',
    });
    expect(outsideWindow.status).toBe(400);

    const outsideWorkHours = await request(app).post('/api/bookings').send({
      eventTypeId: 'consultation-60',
      guestName: 'Гость',
      guestEmail: 'guest@example.com',
      startAt: '2026-12-24T14:30:00.000Z', // 17:30-18:30 MSK exceeds 18:00
    });
    expect(outsideWorkHours.status).toBe(400);
  });
});

describe('Booking cancellation API', () => {
  it('cancels an upcoming booking, frees its slot, and allows booking it again', async () => {
    const store = new BookingStore({ now: FIXED_NOW });
    const app = createApp({ store });

    const created = await request(app).post('/api/bookings').send({
      eventTypeId: 'consultation-60',
      guestName: 'Анна',
      guestEmail: 'anna@example.com',
      startAt: '2026-12-24T07:00:00.000Z', // 10:00-11:00 MSK
    });
    expect(created.status).toBe(201);

    const cancelRes = await request(app).delete(`/api/bookings/${created.body.id}`);
    expect(cancelRes.status).toBe(204);
    expect(cancelRes.text).toBe('');

    const ownerList = await request(app).get('/api/bookings');
    expect(ownerList.status).toBe(200);
    expect(ownerList.body).toHaveLength(0);

    const slotsRes = await request(app).get('/api/event-types/consultation-60/slots');
    expect(slotsRes.status).toBe(200);
    const starts = slotsRes.body.slots.map((slot: { startAt: string }) => slot.startAt);
    expect(starts).toContain('2026-12-24T07:00:00.000Z');

    const rebook = await request(app).post('/api/bookings').send({
      eventTypeId: 'consultation-60',
      guestName: 'Мария',
      guestEmail: 'maria@example.com',
      startAt: '2026-12-24T07:00:00.000Z',
    });
    expect(rebook.status).toBe(201);
  });

  it('returns 404 BOOKING_NOT_FOUND for unknown and already cancelled bookings', async () => {
    const store = new BookingStore({ now: FIXED_NOW });
    const app = createApp({ store });

    const unknown = await request(app).delete('/api/bookings/unknown-booking-id');
    expect(unknown.status).toBe(404);
    expect(unknown.body.code).toBe('BOOKING_NOT_FOUND');
    expect(unknown.body.message).toBeTruthy();

    const created = await request(app).post('/api/bookings').send({
      eventTypeId: 'intro-30',
      guestName: 'Борис',
      guestEmail: 'boris@example.com',
      startAt: '2026-12-24T08:00:00.000Z',
    });
    expect(created.status).toBe(201);

    const firstCancel = await request(app).delete(`/api/bookings/${created.body.id}`);
    expect(firstCancel.status).toBe(204);

    const repeatedCancel = await request(app).delete(`/api/bookings/${created.body.id}`);
    expect(repeatedCancel.status).toBe(404);
    expect(repeatedCancel.body.code).toBe('BOOKING_NOT_FOUND');
    expect(repeatedCancel.body.message).toBeTruthy();
  });

  it('returns 409 BOOKING_NOT_CANCELLABLE for a booking that has already started and keeps it', async () => {
    let now = new Date('2026-12-24T05:00:00.000Z');
    const store = new BookingStore({ now: () => now });
    const app = createApp({ store });

    const created = await request(app).post('/api/bookings').send({
      eventTypeId: 'consultation-60',
      guestName: 'Анна',
      guestEmail: 'anna@example.com',
      startAt: '2026-12-24T07:00:00.000Z', // 10:00-11:00 MSK
    });
    expect(created.status).toBe(201);

    // At startAt the meeting has already started: cancellation must be rejected.
    now = new Date('2026-12-24T07:00:00.000Z');
    const cancelRes = await request(app).delete(`/api/bookings/${created.body.id}`);
    expect(cancelRes.status).toBe(409);
    expect(cancelRes.body.code).toBe('BOOKING_NOT_CANCELLABLE');
    expect(cancelRes.body.message).toBeTruthy();

    const ownerList = await request(app).get('/api/bookings');
    expect(ownerList.body.some((b: { id: string }) => b.id === created.body.id)).toBe(true);
  });

  it('keeps other bookings and intersection/adjacency rules after cancelling one booking', async () => {
    const store = new BookingStore({ now: FIXED_NOW });
    const app = createApp({ store });

    const first = await request(app).post('/api/bookings').send({
      eventTypeId: 'intro-30',
      guestName: 'Первый',
      guestEmail: 'first@example.com',
      startAt: '2026-12-24T07:00:00.000Z', // 10:00-10:30 MSK
    });
    const cancelled = await request(app).post('/api/bookings').send({
      eventTypeId: 'intro-30',
      guestName: 'Второй',
      guestEmail: 'second@example.com',
      startAt: '2026-12-24T07:30:00.000Z', // 10:30-11:00 MSK, adjacent to first
    });
    const third = await request(app).post('/api/bookings').send({
      eventTypeId: 'intro-30',
      guestName: 'Третий',
      guestEmail: 'third@example.com',
      startAt: '2026-12-24T09:00:00.000Z', // 12:00-12:30 MSK
    });
    expect(first.status).toBe(201);
    expect(cancelled.status).toBe(201);
    expect(third.status).toBe(201);

    const cancelRes = await request(app).delete(`/api/bookings/${cancelled.body.id}`);
    expect(cancelRes.status).toBe(204);

    const remaining = await request(app).get('/api/bookings');
    expect(remaining.status).toBe(200);
    expect(remaining.body.map((b: { id: string }) => b.id)).toEqual([
      first.body.id,
      third.body.id,
    ]);

    // Overlap with a remaining booking is still rejected.
    const overlap = await request(app).post('/api/bookings').send({
      eventTypeId: 'consultation-60',
      guestName: 'Четвёртый',
      guestEmail: 'fourth@example.com',
      startAt: '2026-12-24T07:00:00.000Z', // 10:00-11:00 MSK overlaps first 10:00-10:30
    });
    expect(overlap.status).toBe(409);
    expect(overlap.body.code).toBe('SLOT_CONFLICT');

    // The cancelled slot is available again and adjacency to the remaining booking is allowed.
    const slotsRes = await request(app).get('/api/event-types/intro-30/slots');
    const starts = slotsRes.body.slots.map((slot: { startAt: string }) => slot.startAt);
    expect(starts).toContain('2026-12-24T07:30:00.000Z');

    const adjacent = await request(app).post('/api/bookings').send({
      eventTypeId: 'intro-30',
      guestName: 'Пятый',
      guestEmail: 'fifth@example.com',
      startAt: '2026-12-24T07:30:00.000Z',
    });
    expect(adjacent.status).toBe(201);
  });
});
