import React from 'react';

interface HomePageProps {
  onNavigate: (path: '/book' | '/owner') => void;
}

export const HomePage: React.FC<HomePageProps> = ({ onNavigate }) => {
  return (
    <section className="card hero">
      <h1>Календарь звонков</h1>
      <p>
        Простой сервис записи на звонки без регистрации. Выберите подходящий тип встречи,
        откройте свободные слоты на ближайшие 14 дней и забронируйте удобное время.
      </p>
      <div className="actions">
        <a
          href="/book"
          className="btn btn-primary"
          onClick={(e) => {
            e.preventDefault();
            onNavigate('/book');
          }}
        >
          Записаться на звонок
        </a>
        <a
          href="/owner"
          className="btn"
          onClick={(e) => {
            e.preventDefault();
            onNavigate('/owner');
          }}
        >
          Кабинет владельца
        </a>
      </div>
    </section>
  );
};
