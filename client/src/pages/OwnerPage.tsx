import React, { useEffect, useState } from 'react';
import { apiClient, type Booking, type EventType } from '../api/client.ts';

function formatDateTime(iso: string): string {
  return new Intl.DateTimeFormat('ru-RU', {
    timeZone: 'Europe/Moscow',
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(new Date(iso));
}

export const OwnerPage: React.FC = () => {
  const [bookings, setBookings] = useState<Booking[]>([]);
  const [eventTypes, setEventTypes] = useState<EventType[]>([]);
  const [id, setId] = useState('');
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [durationMinutes, setDurationMinutes] = useState('30');
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [cancellingId, setCancellingId] = useState<string | null>(null);

  const loadData = async () => {
    const [bRes, etRes] = await Promise.all([
      apiClient.GET('/bookings'),
      apiClient.GET('/event-types'),
    ]);
    if (bRes.data) setBookings(bRes.data);
    if (etRes.data) setEventTypes(etRes.data);
  };

  useEffect(() => {
    void loadData();
  }, []);

  const handleCancelBooking = async (bookingId: string) => {
    setErrorMessage(null);
    setSuccessMessage(null);
    setCancellingId(bookingId);

    try {
      const { error } = await apiClient.DELETE('/bookings/{bookingId}', {
        params: { path: { bookingId } },
      });

      if (error) {
        setErrorMessage(error.message ?? 'Не удалось отменить бронирование.');
        await loadData();
        return;
      }

      setSuccessMessage('Бронирование отменено.');
      await loadData();
    } catch {
      setErrorMessage('Не удалось отменить бронирование. Проверьте соединение и попробуйте ещё раз.');
    } finally {
      setCancellingId(null);
    }
  };

  const handleCreateEventType = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);
    setSuccessMessage(null);

    const { data, error } = await apiClient.POST('/event-types', {
      body: {
        id,
        title,
        description,
        durationMinutes: Number(durationMinutes),
      },
    });

    if (error || !data) {
      setErrorMessage(error?.message ?? 'Не удалось создать тип встречи.');
      return;
    }

    setSuccessMessage(`Тип встречи «${data.title}» (${data.durationMinutes} мин) создан.`);
    setId('');
    setTitle('');
    setDescription('');
    setDurationMinutes('30');
    await loadData();
  };

  return (
    <div>
      {errorMessage && (
        <div className="alert alert-error" role="alert">
          {errorMessage}
        </div>
      )}
      {successMessage && (
        <div className="alert alert-success" role="status">
          {successMessage}
        </div>
      )}
      <section className="card">
        <h2>Предстоящие встречи</h2>
        {bookings.length === 0 ? (
          <p className="muted">Предстоящих записей пока нет.</p>
        ) : (
          <div className="booking-list">
            {bookings.map((b) => (
              <div key={b.id} className="booking-row">
                <div>
                  <strong>{b.eventTypeTitle}</strong>
                  <div className="muted">
                    Гость: {b.guestName} ({b.guestEmail})
                  </div>
                  {b.notes && <div className="muted">Комментарий: {b.notes}</div>}
                </div>
                <div className="booking-actions">
                  <span className="badge">
                    {formatDateTime(b.startAt)} — {formatDateTime(b.endAt)} (МСК)
                  </span>
                  <button
                    type="button"
                    className="btn btn-danger"
                    data-testid={`cancel-booking-${b.id}`}
                    aria-label={`Отменить встречу ${b.eventTypeTitle} (${b.guestName})`}
                    disabled={cancellingId === b.id}
                    onClick={() => void handleCancelBooking(b.id)}
                  >
                    {cancellingId === b.id ? 'Отмена…' : 'Отменить'}
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      <section className="card">
        <h2>Создать тип встречи</h2>
        <form className="form-grid" onSubmit={(e) => void handleCreateEventType(e)}>
          <div className="field">
            <label htmlFor="et-id">Идентификатор (id)</label>
            <input
              id="et-id"
              required
              value={id}
              onChange={(e) => setId(e.target.value)}
              placeholder="code-review-45"
            />
          </div>
          <div className="field">
            <label htmlFor="et-title">Название</label>
            <input
              id="et-title"
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Разбор кода"
            />
          </div>
          <div className="field">
            <label htmlFor="et-description">Описание</label>
            <textarea
              id="et-description"
              rows={2}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Совместный разбор пул-реквеста"
            />
          </div>
          <div className="field">
            <label htmlFor="et-duration">Длительность (минуты)</label>
            <input
              id="et-duration"
              type="number"
              min={30}
              max={540}
              step={15}
              required
              value={durationMinutes}
              onChange={(e) => setDurationMinutes(e.target.value)}
            />
          </div>
          <div>
            <button type="submit" className="btn btn-primary">
              Добавить тип встречи
            </button>
          </div>
        </form>

        <h3 style={{ marginTop: 24 }}>Текущие типы встреч</h3>
        <div className="grid">
          {eventTypes.map((et) => (
            <div key={et.id} className="event-card" style={{ cursor: 'default' }}>
              <span className="badge">{et.durationMinutes} мин</span>
              <h4 style={{ margin: '8px 0 4px' }}>{et.title}</h4>
              <div className="muted">id: {et.id}</div>
              <p className="muted" style={{ marginBottom: 0 }}>
                {et.description}
              </p>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
};
