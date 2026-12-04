import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api, formatPrice } from '../api.js';
import { Price, Empty, ErrorBox, Spinner } from '../components/ui.jsx';

const PAYMENT_METHODS = [
  ['card', 'Банковская карта'],
  ['sbp', 'СБП'],
  ['paypal', 'PayPal'],
];

export default function Cart() {
  const queryClient = useQueryClient();
  const [paymentMethod, setPaymentMethod] = useState('card');
  const [order, setOrder] = useState(null);

  const { data: cart, isLoading } = useQuery({
    queryKey: ['cart'],
    queryFn: async () => (await api.get('/cart')).data.data,
  });

  const removeItem = useMutation({
    mutationFn: (gameId) => api.delete(`/cart/items/${gameId}`),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['cart'] }),
  });

  const checkout = useMutation({
    mutationFn: () => api.post('/orders', { paymentMethod }),
    onSuccess: (res) => {
      setOrder(res.data.data);
      queryClient.invalidateQueries({ queryKey: ['cart'] });
      queryClient.invalidateQueries({ queryKey: ['orders'] });
      queryClient.invalidateQueries({ queryKey: ['library'] });
    },
  });

  if (isLoading) {
    return <div className="fullscreen-loader"><Spinner /></div>;
  }

  // экран успешной оплаты
  if (order) {
    return (
      <div className="empty">
        <h1>✅</h1>
        <p>
          Заказ №{order.id} оплачен — {order.items.length}{' '}
          {order.items.length === 1 ? 'игра' : 'игр'} на сумму {formatPrice(order.total)}
        </p>
        <div style={{ display: 'flex', gap: 12, justifyContent: 'center' }}>
          <Link to="/profile" className="btn btn-primary">В библиотеку</Link>
          <Link to="/catalog" className="btn btn-ghost">Продолжить покупки</Link>
        </div>
      </div>
    );
  }

  if (!cart || cart.items.length === 0) {
    return (
      <Empty title="Корзина пуста">
        <p>Загляните в каталог — там скидки</p>
        <Link to="/catalog" className="btn btn-primary">В каталог</Link>
      </Empty>
    );
  }

  return (
    <div className="cart-layout">
      <section>
        <h1 style={{ marginBottom: 16 }}>Корзина</h1>
        {cart.items.map(({ game }) => (
          <div key={game.id} className="cart-item">
            <Link to={`/game/${game.slug}`}>
              <img src={game.coverUrl} alt={game.title} />
            </Link>
            <div className="cart-item-info">
              <Link to={`/game/${game.slug}`}><b>{game.title}</b></Link>
              <Price price={game.price} finalPrice={game.finalPrice} discountPercent={game.discountPercent} />
            </div>
            <button
              className="btn btn-danger btn-sm"
              onClick={() => removeItem.mutate(game.id)}
              disabled={removeItem.isPending}
            >
              Удалить
            </button>
          </div>
        ))}
      </section>

      <aside className="summary">
        <h2>Итого</h2>
        <div className="summary-row">
          <span>Игр: {cart.items.length}</span>
          <span>{formatPrice(cart.totalBase)}</span>
        </div>
        {cart.discount > 0 && (
          <div className="summary-row">
            <span>Скидка</span>
            <span className="discount">−{formatPrice(cart.discount)}</span>
          </div>
        )}
        <div className="summary-row total">
          <span>К оплате</span>
          <span>{formatPrice(cart.total)}</span>
        </div>

        <div className="payment-methods">
          {PAYMENT_METHODS.map(([value, label]) => (
            <label key={value}>
              <input
                type="radio"
                name="payment"
                checked={paymentMethod === value}
                onChange={() => setPaymentMethod(value)}
              />
              {label}
            </label>
          ))}
        </div>

        <ErrorBox error={checkout.error} />

        <button
          className="btn btn-primary btn-block btn-lg"
          onClick={() => checkout.mutate()}
          disabled={checkout.isPending}
        >
          {checkout.isPending ? 'Оплата…' : `Оплатить ${formatPrice(cart.total)}`}
        </button>
      </aside>
    </div>
  );
}
