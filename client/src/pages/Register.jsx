import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useMutation } from '@tanstack/react-query';
import { api } from '../api.js';
import { useAuthStore } from '../store.js';
import { ErrorBox } from '../components/ui.jsx';

export default function Register() {
  const [email, setEmail] = useState('');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const setAuth = useAuthStore((s) => s.setAuth);
  const navigate = useNavigate();

  const mutation = useMutation({
    mutationFn: () => api.post('/auth/register', { email, username, password }),
    onSuccess: (res) => {
      setAuth(res.data.data);
      navigate('/', { replace: true });
    },
  });

  return (
    <div className="form-card">
      <h1>Регистрация</h1>
      <ErrorBox error={mutation.error} />
      <form
        onSubmit={(e) => {
          e.preventDefault();
          mutation.mutate();
        }}
      >
        <div className="field">
          <label>Email</label>
          <input
            className="input"
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            autoComplete="email"
            required
          />
        </div>
        <div className="field">
          <label>Имя пользователя</label>
          <input
            className="input"
            value={username}
            onChange={(e) => setUsername(e.target.value)}
            minLength={3}
            maxLength={30}
            autoComplete="username"
            required
          />
        </div>
        <div className="field">
          <label>Пароль (мин. 8 символов, буква и цифра)</label>
          <input
            className="input"
            type="password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            minLength={8}
            autoComplete="new-password"
            required
          />
        </div>
        <button className="btn btn-primary btn-block" type="submit" disabled={mutation.isPending}>
          {mutation.isPending ? 'Создаём аккаунт…' : 'Зарегистрироваться'}
        </button>
      </form>
      <p className="switch">
        Уже есть аккаунт? <Link to="/login">Войти</Link>
      </p>
    </div>
  );
}
