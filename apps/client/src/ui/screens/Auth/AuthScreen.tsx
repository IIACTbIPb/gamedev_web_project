import { NAME_LENGTH, PASSWORD_LENGTH } from '@game/shared';
import { useState, type FormEvent } from 'react';
import { api } from '@/game/network/api';
import { useGameStore, useSessionStore } from '@/state';
import styles from '../Panel.module.css';
import { useRequest } from '../useRequest';

export const AuthScreen = () => {
  const [isNew, setIsNew] = useState(false);
  const [login, setLogin] = useState('');
  const [password, setPassword] = useState('');
  const { run, error, isPending } = useRequest();
  const notice = useGameStore((state) => state.notice);
  const signIn = useSessionStore((state) => state.signIn);

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault();
    const send = isNew ? api.register : api.login;
    void run(async () => signIn((await send({ login: login.trim(), password })).token));
  };

  const message = error ?? notice;
  return (
    <div className={styles.overlay}>
      <form className={styles.panel} onSubmit={handleSubmit}>
        <h1 className={styles.title}>{isNew ? 'Регистрация' : 'Вход'}</h1>
        <input
          className={styles.input}
          placeholder="Логин"
          aria-label="Логин"
          autoComplete="username"
          required
          minLength={NAME_LENGTH.min}
          maxLength={NAME_LENGTH.max}
          pattern="[A-Za-z0-9_\-]+"
          title="Латинские буквы, цифры, _ и -"
          value={login}
          onChange={(event) => setLogin(event.target.value)}
        />
        <input
          className={styles.input}
          type="password"
          placeholder={`Пароль, от ${PASSWORD_LENGTH.min} символов`}
          aria-label="Пароль"
          autoComplete={isNew ? 'new-password' : 'current-password'}
          required
          minLength={PASSWORD_LENGTH.min}
          maxLength={PASSWORD_LENGTH.max}
          value={password}
          onChange={(event) => setPassword(event.target.value)}
        />
        {message && <p className={styles.message}>{message}</p>}
        <button className={styles.primary} type="submit" disabled={isPending}>
          {isNew ? 'Создать аккаунт' : 'Войти'}
        </button>
        <button className={styles.link} type="button" onClick={() => setIsNew(!isNew)}>
          {isNew ? 'У меня уже есть аккаунт' : 'Создать аккаунт'}
        </button>
      </form>
    </div>
  );
};
