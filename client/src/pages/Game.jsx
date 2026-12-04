import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api, formatDate } from '../api.js';
import { useAuthStore } from '../store.js';
import { AddToCartButton } from '../components/GameCard.jsx';
import { Price, Stars, Empty, ErrorBox } from '../components/ui.jsx';

function WishlistButton({ game }) {
  const status = useAuthStore((s) => s.status);
  const navigate = useNavigate();
  const queryClient = useQueryClient();

  const { data: wishlist } = useQuery({
    queryKey: ['wishlist'],
    queryFn: async () => (await api.get('/wishlist')).data.data,
    enabled: status === 'authenticated',
  });
  const inWishlist = wishlist?.some((item) => item.game.id === game.id);

  const toggle = useMutation({
    mutationFn: () =>
      inWishlist ? api.delete(`/wishlist/${game.id}`) : api.post('/wishlist', { gameId: game.id }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['wishlist'] }),
  });

  const handleClick = () => {
    if (status !== 'authenticated') {
      navigate('/login', { state: { from: `/game/${game.slug}` } });
      return;
    }
    toggle.mutate();
  };

  return (
    <button className="btn btn-ghost" onClick={handleClick} disabled={toggle.isPending}>
      {inWishlist ? '♥ В избранном' : '♡ В избранное'}
    </button>
  );
}

function ReviewForm({ game }) {
  const queryClient = useQueryClient();
  const [rating, setRating] = useState(5);
  const [text, setText] = useState('');

  const mutation = useMutation({
    mutationFn: () => api.post(`/games/${game.id}/reviews`, { rating, text }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['reviews', game.id] });
      queryClient.invalidateQueries({ queryKey: ['myReviews'] });
      queryClient.invalidateQueries({ queryKey: ['game', game.slug] });
    },
  });

  return (
    <form
      className="review-form"
      onSubmit={(e) => {
        e.preventDefault();
        mutation.mutate();
      }}
    >
      <h3>Ваш отзыв</h3>
      <ErrorBox error={mutation.error} />
      <div className="star-picker">
        {[1, 2, 3, 4, 5].map((star) => (
          <button
            key={star}
            type="button"
            className={star <= rating ? 'active' : ''}
            onClick={() => setRating(star)}
          >
            ★
          </button>
        ))}
      </div>
      <div className="field">
        <textarea
          className="textarea"
          placeholder="Расскажите, что понравилось, а что нет…"
          value={text}
          onChange={(e) => setText(e.target.value)}
          required
          maxLength={2000}
        />
      </div>
      <button className="btn btn-primary" type="submit" disabled={mutation.isPending}>
        {mutation.isPending ? 'Отправляем…' : 'Оставить отзыв'}
      </button>
    </form>
  );
}

function Reviews({ game }) {
  const { user, status } = useAuthStore();
  const queryClient = useQueryClient();
  const authed = status === 'authenticated';

  const { data } = useQuery({
    queryKey: ['reviews', game.id],
    queryFn: async () => (await api.get(`/games/${game.id}/reviews`)).data.data,
  });
  const { data: library } = useQuery({
    queryKey: ['library'],
    queryFn: async () => (await api.get('/library')).data.data,
    enabled: authed,
  });
  const { data: myReviews } = useQuery({
    queryKey: ['myReviews'],
    queryFn: async () => (await api.get('/users/me/reviews')).data.data,
    enabled: authed,
  });

  const removeReview = useMutation({
    mutationFn: (reviewId) => api.delete(`/reviews/${reviewId}`),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['reviews', game.id] });
      queryClient.invalidateQueries({ queryKey: ['myReviews'] });
      queryClient.invalidateQueries({ queryKey: ['game', game.slug] });
    },
  });

  const owned = library?.some((g) => g.id === game.id);
  const alreadyReviewed = myReviews?.some((r) => r.gameId === game.id);

  return (
    <section className="reviews">
      <h2>Отзывы {data ? `(${data.pagination.total})` : ''}</h2>

      {!authed && <p className="dim" style={{ margin: '12px 0' }}>Войдите, чтобы оставить отзыв.</p>}
      {authed && !owned && <p className="dim" style={{ margin: '12px 0' }}>Отзыв можно оставить после покупки игры.</p>}
      {authed && owned && !alreadyReviewed && <ReviewForm game={game} />}

      {data?.items.length === 0 && <p className="dim" style={{ marginTop: 12 }}>Пока нет отзывов — будьте первым!</p>}

      {data?.items.map((review) => (
        <div key={review.id} className="review">
          <div className="review-head">
            <b>{review.user?.username ?? 'Пользователь'}</b>
            <Stars value={review.rating} />
            <time>{formatDate(review.createdAt)}</time>
            {user?.id === review.user?.id && (
              <button
                className="btn btn-danger btn-sm"
                onClick={() => removeReview.mutate(review.id)}
                disabled={removeReview.isPending}
              >
                Удалить
              </button>
            )}
          </div>
          <p>{review.text}</p>
        </div>
      ))}
    </section>
  );
}

export default function Game() {
  const { slug } = useParams();
  const { data: game, isLoading, isError } = useQuery({
    queryKey: ['game', slug],
    queryFn: async () => (await api.get(`/games/${slug}`)).data.data,
  });

  const [activeImage, setActiveImage] = useState(null);
  useEffect(() => {
    setActiveImage(null);
  }, [slug]);

  if (isLoading) {
    return (
      <div className="game-layout">
        <div className="skeleton" style={{ aspectRatio: '16/9' }} />
        <div className="skeleton" style={{ height: 320 }} />
      </div>
    );
  }
  if (isError || !game) {
    return (
      <Empty title="Игра не найдена">
        <Link to="/catalog" className="btn btn-primary">В каталог</Link>
      </Empty>
    );
  }

  const images = [game.coverUrl, ...(game.screenshots ?? [])].filter(Boolean);
  const currentImage = activeImage ?? images[0];

  return (
    <>
      <div className="game-layout">
        <div>
          <div className="gallery-main">
            <img src={currentImage} alt={game.title} />
          </div>
          {images.length > 1 && (
            <div className="gallery-thumbs">
              {images.map((img) => (
                <button
                  key={img}
                  className={img === currentImage ? 'active' : ''}
                  onClick={() => setActiveImage(img)}
                >
                  <img src={img} alt="" />
                </button>
              ))}
            </div>
          )}
        </div>

        <aside className="game-info">
          <h1>{game.title}</h1>
          <div className="game-card-meta">
            <Stars value={game.rating} />
            <span className="dim">
              {game.reviewsCount > 0 ? `${Number(game.rating).toFixed(1)} · отзывов: ${game.reviewsCount}` : 'Нет отзывов'}
            </span>
          </div>

          <div className="badges">
            {game.genres.map((g) => (
              <Link key={g.id} to={`/catalog?genre=${g.slug}`} className="badge">{g.name}</Link>
            ))}
            {game.platforms.map((p) => (
              <Link key={p.id} to={`/catalog?platform=${p.slug}`} className="badge">{p.name}</Link>
            ))}
          </div>

          <div className="game-info-meta">
            <div>Дата выхода: <span>{formatDate(game.releaseDate)}</span></div>
            <div>Разработчик: <span>{game.developer || '—'}</span></div>
            <div>Издатель: <span>{game.publisher || '—'}</span></div>
          </div>

          <div className="game-buy">
            <Price price={game.price} finalPrice={game.finalPrice} discountPercent={game.discountPercent} big />
            <AddToCartButton game={game} block />
            <WishlistButton game={game} />
          </div>
        </aside>
      </div>

      <div className="game-description">
        <h2>Об игре</h2>
        <p>{game.description}</p>
      </div>

      <Reviews game={game} />
    </>
  );
}
