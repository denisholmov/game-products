import { useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { api, getErrorMessage } from '../api.js';
import { useAuthStore } from '../store.js';
import { Price, Stars } from './ui.jsx';

export function AddToCartButton({ game, block = false }) {
  const status = useAuthStore((s) => s.status);
  const navigate = useNavigate();
  const location = useLocation();
  const queryClient = useQueryClient();
  const [added, setAdded] = useState(false);
  const [error, setError] = useState('');

  const mutation = useMutation({
    mutationFn: () => api.post('/cart/items', { gameId: game.id }),
    onSuccess: () => {
      setAdded(true);
      queryClient.invalidateQueries({ queryKey: ['cart'] });
    },
    onError: (err) => setError(getErrorMessage(err)),
  });

  const handleClick = () => {
    if (status !== 'authenticated') {
      navigate('/login', { state: { from: location.pathname } });
      return;
    }
    setError('');
    mutation.mutate();
  };

  if (added) {
    return <button className={`btn btn-ghost btn-sm${block ? ' btn-block' : ''}`} disabled>✓ В корзине</button>;
  }

  return (
    <div className={block ? 'btn-block' : undefined}>
      <button
        className={`btn btn-primary btn-sm${block ? ' btn-block' : ''}`}
        onClick={handleClick}
        disabled={mutation.isPending}
      >
        {mutation.isPending ? 'Добавляем…' : 'В корзину'}
      </button>
      {error && <div className="dim" style={{ fontSize: 13, marginTop: 6 }}>{error}</div>}
    </div>
  );
}

export default function GameCard({ game, action = true }) {
  return (
    <div className="game-card">
      <Link to={`/game/${game.slug}`} className="game-card-cover">
        <img src={game.coverUrl} alt={game.title} loading="lazy" />
        {game.discountPercent > 0 && <span className="badge-discount">−{game.discountPercent}%</span>}
      </Link>
      <div className="game-card-body">
        <Link to={`/game/${game.slug}`} className="game-card-title">{game.title}</Link>
        <div className="game-card-meta">
          <Stars value={game.rating} />
          {game.reviewsCount > 0 && <span className="dim">({game.reviewsCount})</span>}
        </div>
        <div className="game-card-footer">
          <Price price={game.price} finalPrice={game.finalPrice} discountPercent={game.discountPercent} />
          {action && <AddToCartButton game={game} />}
        </div>
      </div>
    </div>
  );
}
