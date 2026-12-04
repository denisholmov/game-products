import { getErrorMessage, formatPrice } from '../api.js';

export function Spinner() {
  return <div className="spinner" />;
}

export function Price({ price, finalPrice, discountPercent, big = false }) {
  const discounted = discountPercent > 0 && finalPrice < price;
  return (
    <div className={`price${big ? ' big' : ''}`}>
      {discounted && <span className="price-old">{formatPrice(price)}</span>}
      <span className={`price-current${finalPrice === 0 ? ' free' : ''}`}>
        {finalPrice === 0 ? 'Бесплатно' : formatPrice(finalPrice)}
      </span>
    </div>
  );
}

export function Stars({ value }) {
  const v = Math.round(Number(value) || 0);
  return <span className="stars" title={`Рейтинг: ${value}`}>{'★'.repeat(v)}{'☆'.repeat(5 - v)}</span>;
}

export function GameGridSkeleton({ count = 8 }) {
  return (
    <div className="grid">
      {Array.from({ length: count }, (_, i) => (
        <div key={i} className="skeleton skeleton-card" />
      ))}
    </div>
  );
}

export function Empty({ title = 'Пусто', children }) {
  return (
    <div className="empty">
      <h1>{title}</h1>
      {children}
    </div>
  );
}

export function ErrorBox({ error }) {
  if (!error) return null;
  return <div className="alert alert-error">{getErrorMessage(error)}</div>;
}

export function Pagination({ page, totalPages, onChange }) {
  if (totalPages <= 1) return null;
  return (
    <div className="pagination">
      <button className="btn btn-ghost btn-sm" disabled={page <= 1} onClick={() => onChange(page - 1)}>
        ← Назад
      </button>
      <span className="dim">{page} из {totalPages}</span>
      <button className="btn btn-ghost btn-sm" disabled={page >= totalPages} onClick={() => onChange(page + 1)}>
        Вперёд →
      </button>
    </div>
  );
}
