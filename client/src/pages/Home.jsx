import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { api } from '../api.js';
import GameCard from '../components/GameCard.jsx';
import { GameGridSkeleton } from '../components/ui.jsx';

function FeaturedSection({ type, title }) {
  const { data, isLoading } = useQuery({
    queryKey: ['featured', type],
    queryFn: async () => (await api.get('/games/featured', { params: { type, limit: 8 } })).data.data,
  });

  if (!isLoading && !data?.length) return null;

  return (
    <section className="section">
      <div className="section-head">
        <h2>{title}</h2>
        <Link to="/catalog">Все игры →</Link>
      </div>
      {isLoading ? (
        <GameGridSkeleton count={4} />
      ) : (
        <div className="grid">
          {data.map((game) => <GameCard key={game.id} game={game} />)}
        </div>
      )}
    </section>
  );
}

export default function Home() {
  return (
    <>
      <section className="hero">
        <h1>Магазин игр GameStore</h1>
        <p>Новинки, скидки и бестселлеры — всё в одном месте</p>
        <Link to="/catalog" className="btn btn-primary btn-lg">Перейти в каталог</Link>
      </section>
      <FeaturedSection type="discount" title="🔥 Скидки" />
      <FeaturedSection type="new" title="✨ Новинки" />
      <FeaturedSection type="top" title="🏆 Топ по рейтингу" />
    </>
  );
}
