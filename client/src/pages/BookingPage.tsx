import React, { useEffect, useMemo, useState } from 'react';
import {
  apiClient,
  type Booking,
  type EventType,
  type SlotsResponse,
  type TimeSlot,
} from '../api/client.ts';

function formatDayKey(iso: string, timeZone: string): string {
  return new Intl.DateTimeFormat('sv-SE', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date(iso));
}

function formatDayLabel(iso: string, timeZone: string): string {
  return new Intl.DateTimeFormat('ru-RU', {
    timeZone,
    weekday: 'short',
    day: 'numeric',
    month: 'short',
  }).format(new Date(iso));
}

function formatTime(iso: string, timeZone: string): string {
  return new Intl.DateTimeFormat('ru-RU', {
    timeZone,
    hour: '2-digit',
    minute: '2-digit',
  }).format(new Date(iso));
}

export const BookingPage: React.FC = () => {
  const [eventTypes, setEventTypes] = useState<EventType[]>([]);
  const [selectedEventType, setSelectedEventType] = useState<EventType | null>(null);
  const [slotsData, setSlotsData] = useState<SlotsResponse | null>(null);
  const [selectedDay, setSelectedDay] = useState<string>('');
  const [selectedSlot, setSelectedSlot] = useState<TimeSlot | null>(null);

  const [guestName, setGuestName] = useState('');
  const [guestEmail, setGuestEmail] = useState('');
  const [notes, setNotes] = useState('');

  const [loadingTypes, setLoadingTypes] = useState(true);
  const [loadingSlots, setLoadingSlots] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [confirmedBooking, setConfirmedBooking] = useState<Booking | null>(null);

  useEffect(() => {
    let cancelled = false;
    setLoadingTypes(true);
    apiClient
      .GET('/event-types')
      .then(({ data, error }) => {
        if (cancelled) return;
        if (error || !data) {
          setErrorMessage('Не удалось загрузить каталог типов встреч.');
          return;
        }
        setEventTypes(data);
      })
      .finally(() => {
        if (!cancelled) setLoadingTypes(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const loadSlots = async (
    eventType: EventType,
    options?: { preserveError?: boolean; preserveConfirmation?: boolean; preferredDay?: string },
  ) => {
    setSelectedEventType(eventType);
    setSelectedSlot(null);
    if (!options?.preserveConfirmation) {
      setConfirmedBooking(null);
    }
    if (!options?.preserveError) {
      setErrorMessage(null);
    }
    setLoadingSlots(true);

    const { data, error } = await apiClient.GET('/event-types/{eventTypeId}/slots', {
      params: { path: { eventTypeId: eventType.id } },
    });

    setLoadingSlots(false);
    if (error || !data) {
      if (!options?.preserveError) {
        setErrorMessage(error?.message ?? 'Не удалось загрузить свободные слоты.');
      }
      return;
    }

    setSlotsData(data);
    const hasPreferredDay =
      options?.preferredDay &&
      data.slots.some((s) => formatDayKey(s.startAt, data.timezone) === options.preferredDay);
    if (hasPreferredDay && options?.preferredDay) {
      setSelectedDay(options.preferredDay);
    } else {
      const firstSlot = data.slots[0];
      setSelectedDay(firstSlot ? formatDayKey(firstSlot.startAt, data.timezone) : '');
    }
  };

  const slotsByDay = useMemo(() => {
    if (!slotsData) return new Map<string, TimeSlot[]>();
    const grouped = new Map<string, TimeSlot[]>();
    for (const slot of slotsData.slots) {
      const key = formatDayKey(slot.startAt, slotsData.timezone);
      const list = grouped.get(key) ?? [];
      list.push(slot);
      grouped.set(key, list);
    }
    return grouped;
  }, [slotsData]);

  const availableDays = useMemo(() => Array.from(slotsByDay.entries()), [slotsByDay]);
  const daySlots = selectedDay ? (slotsByDay.get(selectedDay) ?? []) : [];

  const handleBook = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedEventType || !selectedSlot) return;

    const currentDay = selectedDay;
    setSubmitting(true);
    setErrorMessage(null);

    const { data, error } = await apiClient.POST('/bookings', {
      body: {
        eventTypeId: selectedEventType.id,
        guestName,
        guestEmail,
        ...(notes.trim() ? { notes: notes.trim() } : {}),
        startAt: selectedSlot.startAt,
      },
    });

    setSubmitting(false);
    if (error || !data) {
      setConfirmedBooking(null);
      setErrorMessage(error?.message ?? 'Не удалось забронировать слот.');
      await loadSlots(selectedEventType, { preserveError: true, preferredDay: currentDay });
      return;
    }

    setConfirmedBooking(data);
    setGuestName('');
    setGuestEmail('');
    setNotes('');
    setSelectedSlot(null);
    await loadSlots(selectedEventType, { preserveConfirmation: true, preferredDay: currentDay });
  };

  return (
    <div>
      <section className="card">
        <h2>Каталог типов встреч</h2>
        {loadingTypes && <p className="muted">Загрузка типов встреч…</p>}
        {!loadingTypes && eventTypes.length === 0 && (
          <p className="muted">Типы встреч ещё не созданы.</p>
        )}
        <div className="grid">
          {eventTypes.map((et) => (
            <div
              key={et.id}
              role="button"
              tabIndex={0}
              data-testid={`event-type-${et.id}`}
              className={`event-card ${selectedEventType?.id === et.id ? 'selected' : ''}`}
              onClick={() => void loadSlots(et)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  void loadSlots(et);
                }
              }}
            >
              <span className="badge">{et.durationMinutes} мин</span>
              <h3 style={{ margin: '10px 0 6px' }}>{et.title}</h3>
              <p className="muted" style={{ margin: 0 }}>
                {et.description}
              </p>
            </div>
          ))}
        </div>
      </section>

      {errorMessage && (
        <div className="alert alert-error" role="alert" data-testid="booking-error">
          {errorMessage}
        </div>
      )}

      {confirmedBooking && slotsData && (
        <div className="alert alert-success" role="status" data-testid="booking-confirmation">
          <strong>Встреча забронирована!</strong> {confirmedBooking.eventTypeTitle} —{' '}
          {formatDayLabel(confirmedBooking.startAt, slotsData.timezone)},{' '}
          {formatTime(confirmedBooking.startAt, slotsData.timezone)}–
          {formatTime(confirmedBooking.endAt, slotsData.timezone)} ({slotsData.timezone}). Гость:{' '}
          {confirmedBooking.guestName} ({confirmedBooking.guestEmail}).
        </div>
      )}

      {selectedEventType && slotsData && (
        <section className="card">
          <h3>
            Свободное время: {selectedEventType.title} ({selectedEventType.durationMinutes} мин)
          </h3>
          <p className="muted">
            Часовой пояс: {slotsData.timezone} · Рабочие часы: {slotsData.workHoursStart}–
            {slotsData.workHoursEnd} · Окно: {slotsData.windowDays} дней
          </p>

          {loadingSlots ? (
            <p className="muted">Загрузка слотов…</p>
          ) : availableDays.length === 0 ? (
            <p className="muted">Свободных слотов в ближайшие {slotsData.windowDays} дней нет.</p>
          ) : (
            <>
              <div className="days-row">
                {availableDays.map(([dayKey, slots]) => (
                  <button
                    key={dayKey}
                    type="button"
                    data-testid={`day-${dayKey}`}
                    className={`day-btn ${selectedDay === dayKey ? 'selected' : ''}`}
                    onClick={() => {
                      setSelectedDay(dayKey);
                      setSelectedSlot(null);
                    }}
                  >
                    {formatDayLabel(slots[0].startAt, slotsData.timezone)}
                  </button>
                ))}
              </div>

              <div className="slots-grid">
                {daySlots.map((slot) => (
                  <button
                    key={slot.startAt}
                    type="button"
                    data-testid={`slot-${slot.startAt}`}
                    className={`slot-btn ${selectedSlot?.startAt === slot.startAt ? 'selected' : ''}`}
                    onClick={() => setSelectedSlot(slot)}
                  >
                    {formatTime(slot.startAt, slotsData.timezone)}
                  </button>
                ))}
              </div>
            </>
          )}

          {selectedSlot && (
            <form className="form-grid" onSubmit={(e) => void handleBook(e)}>
              <h4>
                Запись на {formatDayLabel(selectedSlot.startAt, slotsData.timezone)} в{' '}
                {formatTime(selectedSlot.startAt, slotsData.timezone)}
              </h4>
              <div className="field">
                <label htmlFor="guest-name">Ваше имя</label>
                <input
                  id="guest-name"
                  type="text"
                  required
                  value={guestName}
                  onChange={(e) => setGuestName(e.target.value)}
                  placeholder="Иван Петров"
                />
              </div>
              <div className="field">
                <label htmlFor="guest-email">Email</label>
                <input
                  id="guest-email"
                  type="email"
                  required
                  value={guestEmail}
                  onChange={(e) => setGuestEmail(e.target.value)}
                  placeholder="ivan@example.com"
                />
              </div>
              <div className="field">
                <label htmlFor="guest-notes">Комментарий (необязательно)</label>
                <textarea
                  id="guest-notes"
                  rows={2}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Кратко опишите тему звонка"
                />
              </div>
              <div>
                <button type="submit" className="btn btn-primary" disabled={submitting}>
                  {submitting ? 'Бронируем…' : 'Подтвердить запись'}
                </button>
              </div>
            </form>
          )}
        </section>
      )}
    </div>
  );
};
