import { MAX_CHARACTERS_PER_ACCOUNT, type CharacterSummary } from '@game/shared';
import { useEffect, useEffectEvent, useState, type CSSProperties } from 'react';
import { CLASS_INFO, getActorView } from '@/content/registry';
import { ZONE_NAMES } from '@/content/zones';
import { api } from '@/game/network/api';
import { session } from '@/game/network/session';
import { useGameStore, useSessionStore } from '@/state';
import { CharacterCreate } from '../CharacterCreate/CharacterCreate';
import panel from '../Panel.module.css';
import { useRequest } from '../useRequest';
import styles from './CharacterSelect.module.css';

export const CharacterSelect = () => {
  const [characters, setCharacters] = useState<CharacterSummary[] | null>(null);
  const [isCreating, setIsCreating] = useState(false);
  const { run, error, isPending } = useRequest();
  const notice = useGameStore((state) => state.notice);
  const signOut = useSessionStore((state) => state.signOut);

  const load = () => run(async () => setCharacters(await api.listCharacters()));
  const loadOnMount = useEffectEvent(load);
  useEffect(() => void loadOnMount(), []);

  if (isCreating) {
    return (
      <CharacterCreate
        onCancel={() => setIsCreating(false)}
        onCreated={(character) => {
          setCharacters([...(characters ?? []), character]);
          setIsCreating(false);
        }}
      />
    );
  }

  const handleDelete = ({ id, name }: CharacterSummary) => {
    if (!window.confirm(`Удалить героя ${name}? Вернуть его будет нельзя.`)) return;
    void run(async () => {
      await api.deleteCharacter(id);
      setCharacters((current) => current && current.filter((character) => character.id !== id));
    });
  };

  const handleSignOut = () => {
    // Даже если сервер недоступен, на этом устройстве из аккаунта выходим.
    api.logout().catch(() => undefined);
    signOut();
  };

  const message = error ?? notice;
  return (
    <div className={panel.overlay}>
      <div className={panel.panel}>
        <h1 className={panel.title}>Герои</h1>
        {characters?.length === 0 && <p className={panel.hint}>Пока никого. Создайте первого.</p>}
        <ul className={styles.list}>
          {characters?.map((character) => {
            const { id, name, classId, level, zoneId } = character;
            return (
              <li
                key={id}
                className={styles.item}
                style={{ '--class-color': CLASS_INFO[classId].color } as CSSProperties}
              >
                <button className={styles.enter} onClick={() => session.enter(id)}>
                  <span>{name}</span>
                  <span className={styles.details}>
                    {getActorView(classId).name}, ур. {level}, {ZONE_NAMES[zoneId]}
                  </span>
                </button>
                <button
                  className={styles.delete}
                  aria-label={`Удалить ${name}`}
                  disabled={isPending}
                  onClick={() => handleDelete(character)}
                >
                  ✕
                </button>
              </li>
            );
          })}
        </ul>
        {message && <p className={panel.message}>{message}</p>}
        {characters && characters.length < MAX_CHARACTERS_PER_ACCOUNT && (
          <button className={panel.primary} onClick={() => setIsCreating(true)}>
            Новый герой
          </button>
        )}
        {!characters && !isPending && (
          <button className={panel.primary} onClick={() => void load()}>
            Повторить
          </button>
        )}
        <button className={panel.link} onClick={handleSignOut}>
          Выйти из аккаунта
        </button>
      </div>
    </div>
  );
};
