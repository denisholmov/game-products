import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { api } from '../api.js';
import GameCard from '../components/GameCard.jsx';
import { GameGridSkeleton, Empty, ErrorBox, Pagination } from '../components/ui.jsx';

const SORTS = [
  ['newest', 'Сначала новые'],
  ['popular', 'По популярности'],
  ['rating', 'По рейтингу'],
  ['price_asc', 'Цена: по возрастанию'],
  ['price_desc', 'Цена: по убыванию'],
];

function toggleCsv(value, slug) {
  const set = new Set(value.split(',').filter(Boolean));
  if (set.has(slug)) set.delete(slug);
  else set.add(slug);
  return [...set].join(',');
}

export default function Catalog() {
  const [params, setParams] = useSearchParams();

  const search = params.get('search') ?? '';
  const genre = params.get('genre') ?? '';
  const platform = params.get('platform') ?? '';
  const minPrice = params.get('minPrice') ?? '';
  const maxPrice = params.get('maxPrice') ?? '';
  const sort = params.get('sort') ?? 'newest';
  const page = Number(params.get('page') ?? 1);

  // поиск с задержкой, чтобы не дёргать API на каждый символ
  const [searchInput, setSearchInput] = useState(search);
  useEffect(() => {
    if (searchInput === search) return undefined;
    const timer = setTimeout(() => update({ search: searchInput }), 400);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [searchInput]);

  const update = (patch) => {
    const next = new URLSearchParams(params);
    for (const [key, value] of Object.entries(patch)) {
      if (value === '' || value == null) next.delete(key);
      else next.set(key, String(value));
    }
    if (!('page' in patch)) next.delete('page'); // любой фильтр сбрасывает страницу
    setParams(next);
  };

  const { data: genres } = useQuery({
    queryKey: ['genres'],
    queryFn: async () => (await api.get('/genres')).data.data,
  });
  const { data: platforms } = useQuery({
    queryKey: ['platforms'],
    queryFn: async () => (await api.get('/platforms')).data.data,
  });

  const { data, isLoading, isError, error } = useQuery({
    queryKey: ['games', params.toString()],
    queryFn: async () => (await api.get('/games', { params: Object.fromEntries(params) })).data.data,
    placeholderData: keepPreviousData,
  });

  return (
    <div className="catalog-layout">
      <aside className="filters">
        <h3>Поиск</h3>
        <input
          className="input"
          placeholder="Название игры…"
          value={searchInput}
          onChange={(e) => setSearchInput(e.target.value)}
        />

        <h3>Жанр</h3>
        {genres?.map((g) => (
          <label key={g.id} className="filter-option">
            <input
              type="checkbox"
              checked={genre.split(',').includes(g.slug)}
              onChange={() => update({ genre: toggleCsv(genre, g.slug) })}
            />
            {g.name}
          </label>
        ))}

        <h3>Платформа</h3>
        {platforms?.map((p) => (
          <label key={p.id} className="filter-option">
            <input
              type="checkbox"
              checked={platform.split(',').includes(p.slug)}
              onChange={() => update({ platform: toggleCsv(platform, p.slug) })}
            />
            {p.name}
          </label>
        ))}

        <h3>Цена, ₽</h3>
        <div className="price-inputs">
          <input
            className="input"
            type="number"
            placeholder="от"
            min="0"
            value={minPrice}
            onChange={(e) => update({ minPrice: e.target.value })}
          />
          <input
            className="input"
            type="number"
            placeholder="до"
            min="0"
            value={maxPrice}
            onChange={(e) => update({ maxPrice: e.target.value })}
          />
        </div>
      </aside>

      <section>
        <div className="catalog-toolbar">
          <span className="dim">
            {data ? `Найдено: ${data.pagination.total}` : 'Загрузка…'}
          </span>
          <select className="select" value={sort} onChange={(e) => update({ sort: e.target.value })}>
            {SORTS.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
          </select>
        </div>

        <ErrorBox error={isError ? error : null} />

        {isLoading ? (
          <GameGridSkeleton />
        ) : data?.items.length === 0 ? (
          <Empty title="Ничего не найдено">
            <p>Попробуйте изменить фильтры</p>
          </Empty>
        ) : (
          <>
            <div className="grid">
              {data?.items.map((game) => <GameCard key={game.id} game={game} />)}
            </div>
            <Pagination
              page={page}
              totalPages={data?.pagination.totalPages ?? 1}
              onChange={(p) => update({ page: p })}
            />
          </>
        )}
      </section>
    </div>
  );
}
