import crypto from 'node:crypto';
import { BOOKING_CONFIG } from './config.js';

export interface EventType {
  id: string;
  title: string;
  description: string;
  durationMinutes: number;
}

export interface TimeSlot {
  startAt: string;
  endAt: string;
}

export interface SlotsResponse {
  eventTypeId: string;
  timezone: string;
  workHoursStart: string;
  workHoursEnd: string;
  stepMinutes: number;
  windowDays: number;
  slots: TimeSlot[];
}

export interface Booking {
  id: string;
  eventTypeId: string;
  eventTypeTitle: string;
  guestName: string;
  guestEmail: string;
  notes?: string;
  startAt: string;
  endAt: string;
  createdAt: string;
}

export interface CreateEventTypeInput {
  id: string;
  title: string;
  description: string;
  durationMinutes: number;
}

export interface CreateBookingInput {
  eventTypeId: string;
  guestName: string;
  guestEmail: string;
  notes?: string;
  startAt: string;
}

export class DomainError extends Error {
  readonly statusCode: number;
  readonly code: string;

  constructor(statusCode: number, code: string, message: string) {
    super(message);
    this.statusCode = statusCode;
    this.code = code;
  }
}

const DEFAULT_EVENT_TYPES: EventType[] = [
  {
    id: 'intro-30',
    title: 'Знакомство',
    description: 'Короткий звонок-знакомство, обсуждение задач и формата работы',
    durationMinutes: 30,
  },
  {
    id: 'consultation-60',
    title: 'Консультация',
    description: 'Глубокий разбор архитектуры, кода или технических вопросов',
    durationMinutes: 60,
  },
];

const OFFSET_MS = BOOKING_CONFIG.utcOffsetMinutes * 60 * 1000;
const DAY_MS = 24 * 60 * 60 * 1000;
const MINUTE_MS = 60 * 1000;

function startOfLocalDayUtcMs(reference: Date): number {
  const shifted = new Date(reference.getTime() + OFFSET_MS);
  const localMidnightShifted = Date.UTC(
    shifted.getUTCFullYear(),
    shifted.getUTCMonth(),
    shifted.getUTCDate(),
    0,
    0,
    0,
    0,
  );
  return localMidnightShifted - OFFSET_MS;
}

function intervalsOverlap(startA: number, endA: number, startB: number, endB: number): boolean {
  return startA < endB && startB < endA;
}

export class BookingStore {
  private readonly eventTypes: Map<string, EventType>;
  private readonly bookings: Booking[];
  private readonly nowFn: () => Date;

  constructor(options?: { now?: () => Date; initialEventTypes?: EventType[] }) {
    this.nowFn = options?.now ?? (() => new Date());
    const initial = options?.initialEventTypes ?? DEFAULT_EVENT_TYPES;
    this.eventTypes = new Map(initial.map((et) => [et.id, { ...et }]));
    this.bookings = [];
  }

  listEventTypes(): EventType[] {
    return Array.from(this.eventTypes.values());
  }

  createEventType(input: CreateEventTypeInput): EventType {
    const id = typeof input.id === 'string' ? input.id.trim() : '';
    const title = typeof input.title === 'string' ? input.title.trim() : '';
    const description = typeof input.description === 'string' ? input.description.trim() : '';
    const durationMinutes = Number(input.durationMinutes);

    if (!id || !/^[a-zA-Z0-9_-]{2,64}$/.test(id)) {
      throw new DomainError(
        400,
        'VALIDATION_ERROR',
        'Поле id должно содержать от 2 до 64 латинских букв, цифр, дефисов или подчёркиваний.',
      );
    }
    if (!title) {
      throw new DomainError(400, 'VALIDATION_ERROR', 'Название типа встречи обязательно.');
    }
    if (
      !Number.isInteger(durationMinutes) ||
      durationMinutes < BOOKING_CONFIG.stepMinutes ||
      durationMinutes > BOOKING_CONFIG.workEndMinutes - BOOKING_CONFIG.workStartMinutes ||
      durationMinutes % 15 !== 0
    ) {
      throw new DomainError(
        400,
        'VALIDATION_ERROR',
        'Длительность должна быть целым числом минут (от 30 до 540, кратно 15).',
      );
    }
    if (this.eventTypes.has(id)) {
      throw new DomainError(409, 'EVENT_TYPE_EXISTS', `Тип встречи с id "${id}" уже существует.`);
    }

    const eventType: EventType = { id, title, description, durationMinutes };
    this.eventTypes.set(id, eventType);
    return eventType;
  }

  listSlots(eventTypeId: string): SlotsResponse {
    const eventType = this.eventTypes.get(eventTypeId);
    if (!eventType) {
      throw new DomainError(404, 'EVENT_TYPE_NOT_FOUND', `Тип встречи "${eventTypeId}" не найден.`);
    }

    const now = this.nowFn();
    const nowMs = now.getTime();
    const firstDayUtcMs = startOfLocalDayUtcMs(now);
    const durationMs = eventType.durationMinutes * MINUTE_MS;
    const slots: TimeSlot[] = [];

    for (let dayOffset = 0; dayOffset < BOOKING_CONFIG.windowDays; dayOffset += 1) {
      const dayBaseMs = firstDayUtcMs + dayOffset * DAY_MS;
      for (
        let minute = BOOKING_CONFIG.workStartMinutes;
        minute + eventType.durationMinutes <= BOOKING_CONFIG.workEndMinutes;
        minute += BOOKING_CONFIG.stepMinutes
      ) {
        const startMs = dayBaseMs + minute * MINUTE_MS;
        const endMs = startMs + durationMs;
        if (startMs < nowMs) {
          continue;
        }
        const hasConflict = this.bookings.some((b) =>
          intervalsOverlap(startMs, endMs, Date.parse(b.startAt), Date.parse(b.endAt)),
        );
        if (!hasConflict) {
          slots.push({
            startAt: new Date(startMs).toISOString(),
            endAt: new Date(endMs).toISOString(),
          });
        }
      }
    }

    return {
      eventTypeId: eventType.id,
      timezone: BOOKING_CONFIG.timezone,
      workHoursStart: BOOKING_CONFIG.workHoursStart,
      workHoursEnd: BOOKING_CONFIG.workHoursEnd,
      stepMinutes: BOOKING_CONFIG.stepMinutes,
      windowDays: BOOKING_CONFIG.windowDays,
      slots,
    };
  }

  listBookings(): Booking[] {
    const nowMs = this.nowFn().getTime();
    return this.bookings
      .filter((b) => Date.parse(b.endAt) >= nowMs)
      .sort((a, b) => Date.parse(a.startAt) - Date.parse(b.startAt));
  }

  createBooking(input: CreateBookingInput): Booking {
    const eventTypeId = typeof input.eventTypeId === 'string' ? input.eventTypeId.trim() : '';
    const guestName = typeof input.guestName === 'string' ? input.guestName.trim() : '';
    const guestEmail = typeof input.guestEmail === 'string' ? input.guestEmail.trim() : '';
    const notes = typeof input.notes === 'string' ? input.notes.trim() : undefined;
    const startAtRaw = typeof input.startAt === 'string' ? input.startAt.trim() : '';

    if (!eventTypeId) {
      throw new DomainError(400, 'VALIDATION_ERROR', 'Не указан тип встречи.');
    }
    if (!guestName) {
      throw new DomainError(400, 'VALIDATION_ERROR', 'Укажите имя гостя.');
    }
    if (!guestEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(guestEmail)) {
      throw new DomainError(400, 'VALIDATION_ERROR', 'Укажите корректный email гостя.');
    }

    const startMs = Date.parse(startAtRaw);
    if (!startAtRaw || Number.isNaN(startMs)) {
      throw new DomainError(400, 'VALIDATION_ERROR', 'Некорректный формат времени начала (ISO-8601).');
    }

    const eventType = this.eventTypes.get(eventTypeId);
    if (!eventType) {
      throw new DomainError(404, 'EVENT_TYPE_NOT_FOUND', `Тип встречи "${eventTypeId}" не найден.`);
    }

    const now = this.nowFn();
    const nowMs = now.getTime();
    const firstDayUtcMs = startOfLocalDayUtcMs(now);
    const windowEndUtcMs = firstDayUtcMs + BOOKING_CONFIG.windowDays * DAY_MS;

    if (startMs < nowMs) {
      throw new DomainError(400, 'VALIDATION_ERROR', 'Нельзя записаться на прошедшее время.');
    }
    if (startMs < firstDayUtcMs || startMs >= windowEndUtcMs) {
      throw new DomainError(
        400,
        'VALIDATION_ERROR',
        `Запись доступна только в окне ближайших ${BOOKING_CONFIG.windowDays} календарных дней.`,
      );
    }

    const shiftedStart = new Date(startMs + OFFSET_MS);
    const secondsAndMs = shiftedStart.getUTCSeconds() * 1000 + shiftedStart.getUTCMilliseconds();
    const minuteOfDay = shiftedStart.getUTCHours() * 60 + shiftedStart.getUTCMinutes();

    if (secondsAndMs !== 0 || minuteOfDay % BOOKING_CONFIG.stepMinutes !== 0) {
      throw new DomainError(
        400,
        'VALIDATION_ERROR',
        `Время начала должно быть кратно шагу ${BOOKING_CONFIG.stepMinutes} минут.`,
      );
    }

    if (
      minuteOfDay < BOOKING_CONFIG.workStartMinutes ||
      minuteOfDay + eventType.durationMinutes > BOOKING_CONFIG.workEndMinutes
    ) {
      throw new DomainError(
        400,
        'VALIDATION_ERROR',
        `Слот должен полностью помещаться в рабочие часы владельца (${BOOKING_CONFIG.workHoursStart}–${BOOKING_CONFIG.workHoursEnd} ${BOOKING_CONFIG.timezone}).`,
      );
    }

    const endMs = startMs + eventType.durationMinutes * MINUTE_MS;

    const conflicting = this.bookings.find((b) =>
      intervalsOverlap(startMs, endMs, Date.parse(b.startAt), Date.parse(b.endAt)),
    );
    if (conflicting) {
      throw new DomainError(
        409,
        'SLOT_CONFLICT',
        'Выбранное время уже занято или пересекается с другой встречей. Выберите другой слот.',
      );
    }

    const booking: Booking = {
      id: crypto.randomUUID(),
      eventTypeId: eventType.id,
      eventTypeTitle: eventType.title,
      guestName,
      guestEmail,
      ...(notes ? { notes } : {}),
      startAt: new Date(startMs).toISOString(),
      endAt: new Date(endMs).toISOString(),
      createdAt: now.toISOString(),
    };

    this.bookings.push(booking);
    return booking;
  }

  cancelBooking(bookingId: string): void {
    const index = this.bookings.findIndex((b) => b.id === bookingId);
    if (index === -1) {
      throw new DomainError(404, 'BOOKING_NOT_FOUND', `Бронирование "${bookingId}" не найдено.`);
    }

    const booking = this.bookings[index];
    const nowMs = this.nowFn().getTime();
    if (Date.parse(booking.startAt) <= nowMs) {
      throw new DomainError(
        409,
        'BOOKING_NOT_CANCELLABLE',
        'Нельзя отменить уже начавшуюся или прошедшую встречу.',
      );
    }

    this.bookings.splice(index, 1);
  }
}
