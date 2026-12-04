import { useEffect } from 'react';
import { Routes, Route, Navigate, useLocation, Link } from 'react-router-dom';
import axios from 'axios';
import { useAuthStore } from './store.js';
import Header from './components/Header.jsx';
import { Spinner } from './components/ui.jsx';
import Home from './pages/Home.jsx';
import Catalog from './pages/Catalog.jsx';
import Game from './pages/Game.jsx';
import Cart from './pages/Cart.jsx';
import Profile from './pages/Profile.jsx';
import Login from './pages/Login.jsx';
import Register from './pages/Register.jsx';

function ScrollToTop() {
  const { pathname } = useLocation();
  useEffect(() => {
    window.scrollTo(0, 0);
  }, [pathname]);
  return null;
}

function RequireAuth({ children }) {
  const status = useAuthStore((s) => s.status);
  const location = useLocation();
  if (status !== 'authenticated') {
    return <Navigate to="/login" state={{ from: location.pathname }} replace />;
  }
  return children;
}

function NotFound() {
  return (
    <div className="empty">
      <h1>404</h1>
      <p>Страница не найдена</p>
      <Link to="/" className="btn btn-primary">На главную</Link>
    </div>
  );
}

export default function App() {
  const { status, setAuth, clear } = useAuthStore();

  // восстановление сессии после перезагрузки страницы:
  // refresh-cookie есть → получаем новую пару токенов, нет → гость
  useEffect(() => {
    axios
      .post('/api/v1/auth/refresh', {}, { withCredentials: true })
      .then(({ data }) => setAuth(data.data))
      .catch(() => clear());
  }, [setAuth, clear]);

  if (status === 'loading') {
    return (
      <div className="fullscreen-loader">
        <Spinner />
      </div>
    );
  }

  return (
    <>
      <ScrollToTop />
      <Header />
      <main className="container main">
        <Routes>
          <Route path="/" element={<Home />} />
          <Route path="/catalog" element={<Catalog />} />
          <Route path="/game/:slug" element={<Game />} />
          <Route path="/cart" element={<RequireAuth><Cart /></RequireAuth>} />
          <Route path="/profile" element={<RequireAuth><Profile /></RequireAuth>} />
          <Route path="/login" element={<Login />} />
          <Route path="/register" element={<Register />} />
          <Route path="*" element={<NotFound />} />
        </Routes>
      </main>
      <footer className="footer">
        <div className="container">GameStore — учебный проект: React + Express + PostgreSQL</div>
      </footer>
    </>
  );
}
