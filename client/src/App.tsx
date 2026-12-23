import React, { useEffect, useState } from 'react';
import { BookingPage } from './pages/BookingPage.tsx';
import { HomePage } from './pages/HomePage.tsx';
import { OwnerPage } from './pages/OwnerPage.tsx';

type RoutePath = '/' | '/book' | '/owner';

function normalizePath(pathname: string): RoutePath {
  if (pathname.startsWith('/book')) return '/book';
  if (pathname.startsWith('/owner')) return '/owner';
  return '/';
}

export const App: React.FC = () => {
  const [route, setRoute] = useState<RoutePath>(() => normalizePath(window.location.pathname));

  useEffect(() => {
    const onPopState = () => setRoute(normalizePath(window.location.pathname));
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  const navigate = (next: RoutePath) => {
    if (window.location.pathname !== next) {
      window.history.pushState({}, '', next);
    }
    setRoute(next);
  };

  return (
    <>
      <header className="topbar">
        <a
          href="/"
          className="brand"
          onClick={(e) => {
            e.preventDefault();
            navigate('/');
          }}
        >
          Календарь звонков
        </a>
        <nav className="nav">
          <button
            type="button"
            className={route === '/' ? 'active' : ''}
            onClick={() => navigate('/')}
          >
            Главная
          </button>
          <button
            type="button"
            className={route === '/book' ? 'active' : ''}
            onClick={() => navigate('/book')}
          >
            Запись
          </button>
          <button
            type="button"
            className={route === '/owner' ? 'active' : ''}
            onClick={() => navigate('/owner')}
          >
            Владелец
          </button>
        </nav>
      </header>
      <main className="container">
        {route === '/' && <HomePage onNavigate={navigate} />}
        {route === '/book' && <BookingPage />}
        {route === '/owner' && <OwnerPage />}
      </main>
    </>
  );
};
