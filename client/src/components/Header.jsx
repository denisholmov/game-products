import { Link, NavLink, useNavigate } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from '../api.js';
import { useAuthStore } from '../store.js';

export default function Header() {
  const { user, status, clear } = useAuthStore();
  const navigate = useNavigate();
  const queryClient = useQueryClient();

  const { data: cart } = useQuery({
    queryKey: ['cart'],
    queryFn: async () => (await api.get('/cart')).data.data,
    enabled: status === 'authenticated',
  });

  const logout = async () => {
    try {
      await api.post('/auth/logout');
    } catch {
      // даже если запрос упал — локально выходим
    }
    clear();
    queryClient.clear();
    navigate('/');
  };

  return (
    <header className="header">
      <div className="container header-inner">
        <Link to="/" className="logo">🎮 GameStore</Link>
        <nav className="nav">
          <NavLink to="/" end>Главная</NavLink>
          <NavLink to="/catalog">Каталог</NavLink>
        </nav>
        <div className="header-actions">
          {status === 'authenticated' ? (
            <>
              <Link to="/cart" className="cart-link">
                🛒 Корзина
                {cart?.items?.length > 0 && <span className="cart-count">{cart.items.length}</span>}
              </Link>
              <Link to="/profile" className="user-link">{user.username}</Link>
              <button className="btn btn-ghost btn-sm" onClick={logout}>Выйти</button>
            </>
          ) : (
            <>
              <Link to="/login" className="btn btn-ghost btn-sm">Войти</Link>
              <Link to="/register" className="btn btn-primary btn-sm">Регистрация</Link>
            </>
          )}
        </div>
      </div>
    </header>
  );
}
