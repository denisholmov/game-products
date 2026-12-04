import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api, formatDate, formatPrice } from '../api.js';
import { useAuthStore } from '../store.js';
import GameCard, { AddToCartButton } from '../components/GameCard.jsx';
import { Stars, Empty, ErrorBox, GameGridSkeleton } from '../components/ui.jsx';

const TABS = [
  ['profile', 'Профиль'],
  ['orders', 'Заказы'],
  ['library', 'Библиотека'],
  ['wishlist', 'Избранное'],
  ['reviews', 'Мои отзывы'],
];

function ProfileTab() {
  const { user, setUser, clear } = useAuthStore();
  const navigate = useNavigate();
  const [username, setUsername] = useState(user.username);
  const [avatarUrl, setAvatarUrl] = useState(user.avatarUrl ?? '');
  const [profileMsg, setProfileMsg] = useState('');
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [passwordMsg, setPasswordMsg] = useState('');

  const saveProfile = useMutation({
    mutationFn: () => api.patch('/users/me', { username, avatarUrl: avatarUrl || null }),
    onSuccess: (res) => {
      setUser(res.data.data);
      setProfileMsg('Профиль сохранён');
    },
  });

  const savePassword = useMutation({
    mutationFn: () => api.patch('/users/me/password', { currentPassword, newPassword }),
    onSuccess: () => {
      setPasswordMsg('Пароль изменён. Через пару секунд вы будете разлогинены — войдите заново.');
      // сервер отозвал все сессии — чистим локальное состояние и ведём на логин
      setTimeout(() => {
        clear();
        navigate('/login');
      }, 2000);
    },
  });

  return (
    <div style={{ maxWidth: 480 }}>
      <h2 style={{ marginBottom: 14 }}>Данные профиля</h2>
      {profileMsg && <div className="alert alert-success">{profileMsg}</div>}
      <ErrorBox error={saveProfile.error} />
      <form
        onSubmit={(e) => {
          e.preventDefault();
          setProfileMsg('');
          saveProfile.mutate();
        }}
      >
        <div className="field">
          <label>Email</label>
          <input className="input" value={user.email} disabled />
        </div>
        <div className="field">
          <label>Имя пользователя</label>
          <input className="input" value={username} onChange={(e) => setUsername(e.target.value)} minLength={3} maxLength={30} required />
        </div>
        <div className="field">
          <label>URL аватара</label>
          <input className="input" value={avatarUrl} onChange={(e) => setAvatarUrl(e.target.value)} placeholder="https://…" />
        </div>
        <button className="btn btn-primary" type="submit" disabled={saveProfile.isPending}>
          Сохранить
        </button>
      </form>

      <h2 style={{ margin: '32px 0 14px' }}>Смена пароля</h2>
      {passwordMsg && <div className="alert alert-success">{passwordMsg}</div>}
      <ErrorBox error={savePassword.error} />
      <form
        onSubmit={(e) => {
          e.preventDefault();
          setPasswordMsg('');
          savePassword.mutate();
        }}
      >
        <div className="field">
          <label>Текущий пароль</label>
          <input className="input" type="password" value={currentPassword} onChange={(e) => setCurrentPassword(e.target.value)} required />
        </div>
        <div className="field">
          <label>Новый пароль (мин. 8 символов, буква и цифра)</label>
          <input className="input" type="password" value={newPassword} onChange={(e) => setNewPassword(e.target.value)} minLength={8} required />
        </div>
        <button className="btn btn-primary" type="submit" disabled={savePassword.isPending}>
          Изменить пароль
        </button>
      </form>
    </div>
  );
}

function OrdersTab() {
  const { data: orders, isLoading } = useQuery({
    queryKey: ['orders'],
    queryFn: async () => (await api.get('/orders')).data.data,
  });

  if (isLoading) return <GameGridSkeleton count={2} />;
  if (!orders?.length) {
    return <Empty title="Заказов пока нет"><Link to="/catalog" className="btn btn-primary">В каталог</Link></Empty>;
  }

  return (
    <div>
      {orders.map((order) => (
        <div key={order.id} className="order-card">
          <div className="order-head">
            <b>Заказ №{order.id}</b>
            <span className={`status-badge status-${order.status}`}>
              {order.status === 'paid' ? 'Оплачен' : 'Отменён'}
            </span>
            <time>{formatDate(order.createdAt)}</time>
            <span className="order-total">{formatPrice(order.total)}</span>
          </div>
          <div className="order-items">
            {order.items.map((item) => (
              <div key={item.id}>
                <Link to={`/game/${item.game.slug}`}>{item.game.title}</Link>
                {' — '}{formatPrice(item.priceAtPurchase)}
              </div>
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}

function LibraryTab() {
  const { data: library, isLoading } = useQuery({
    queryKey: ['library'],
    queryFn: async () => (await api.get('/library')).data.data,
  });

  if (isLoading) return <GameGridSkeleton />;
  if (!library?.length) {
    return <Empty title="Библиотека пуста"><p>Купленные игры появятся здесь</p></Empty>;
  }

  return (
    <div className="grid">
      {library.map((game) => (
        <GameCard key={game.id} game={game} action={false} />
      ))}
    </div>
  );
}

function WishlistTab() {
  const queryClient = useQueryClient();
  const { data: wishlist, isLoading } = useQuery({
    queryKey: ['wishlist'],
    queryFn: async () => (await api.get('/wishlist')).data.data,
  });

  const remove = useMutation({
    mutationFn: (gameId) => api.delete(`/wishlist/${gameId}`),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['wishlist'] }),
  });

  if (isLoading) return <GameGridSkeleton count={2} />;
  if (!wishlist?.length) {
    return <Empty title="В избранном пусто"><p>Добавляйте игры сердечком на странице игры</p></Empty>;
  }

  return (
    <div>
      {wishlist.map(({ game }) => (
        <div key={game.id} className="wishlist-row">
          <Link to={`/game/${game.slug}`}>
            <img src={game.coverUrl} alt={game.title} />
          </Link>
          <div className="grow">
            <Link to={`/game/${game.slug}`}><b>{game.title}</b></Link>
            <div className="dim">{formatPrice(game.finalPrice)}</div>
          </div>
          <div className="actions">
            <AddToCartButton game={game} />
            <button className="btn btn-danger btn-sm" onClick={() => remove.mutate(game.id)} disabled={remove.isPending}>
              Убрать
            </button>
          </div>
        </div>
      ))}
    </div>
  );
}

function ReviewsTab() {
  const queryClient = useQueryClient();
  const { data: reviews, isLoading } = useQuery({
    queryKey: ['myReviews'],
    queryFn: async () => (await api.get('/users/me/reviews')).data.data,
  });

  const remove = useMutation({
    mutationFn: (reviewId) => api.delete(`/reviews/${reviewId}`),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['myReviews'] }),
  });

  if (isLoading) return <GameGridSkeleton count={2} />;
  if (!reviews?.length) {
    return <Empty title="Отзывов пока нет"><p>Отзывы можно оставлять на купленные игры</p></Empty>;
  }

  return (
    <div>
      {reviews.map((review) => (
        <div key={review.id} className="review">
          <div className="review-head">
            <Link to={`/game/${review.game.slug}`}><b>{review.game.title}</b></Link>
            <Stars value={review.rating} />
            <time>{formatDate(review.createdAt)}</time>
            <button className="btn btn-danger btn-sm" onClick={() => remove.mutate(review.id)} disabled={remove.isPending}>
              Удалить
            </button>
          </div>
          <p>{review.text}</p>
        </div>
      ))}
    </div>
  );
}

export default function Profile() {
  const [tab, setTab] = useState('profile');

  return (
    <>
      <h1 style={{ marginBottom: 20 }}>Личный кабинет</h1>
      <div className="tabs">
        {TABS.map(([key, label]) => (
          <button key={key} className={tab === key ? 'active' : ''} onClick={() => setTab(key)}>
            {label}
          </button>
        ))}
      </div>
      {tab === 'profile' && <ProfileTab />}
      {tab === 'orders' && <OrdersTab />}
      {tab === 'library' && <LibraryTab />}
      {tab === 'wishlist' && <WishlistTab />}
      {tab === 'reviews' && <ReviewsTab />}
    </>
  );
}
