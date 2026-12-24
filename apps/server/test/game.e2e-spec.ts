import { eq } from 'drizzle-orm';
import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import type {
  AuthResponse,
  CastRequest,
  CharacterSummary,
  ClassId,
  ClientToServerEvents,
  EnterWorldResponse,
  ServerEvent,
  ServerEventArgs,
  ServerToClientEvents,
} from '@game/shared';
import { mkdtempSync, rmSync } from 'node:fs';
import type { AddressInfo, Server } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { io, type Socket } from 'socket.io-client';
import { AccountsService } from './../src/accounts/accounts.service';
import { AppModule } from './../src/app.module';
import { CharactersRepository } from './../src/characters/characters.repository';
import { ENV } from './../src/config/config.module';
import type { Database } from './../src/database/database';
import { DATABASE } from './../src/database/database.module';
import { characters } from './../src/database/schema';

type Client = Socket<ServerToClientEvents, ClientToServerEvents>;

const PASSWORD = 'e2e-password';

describe('Сервер (e2e)', () => {
  const dataDir = mkdtempSync(join(tmpdir(), 'game-e2e-'));
  let app: INestApplication<Server>;
  let url: string;
  let clients: Client[] = [];
  let logins = 0;

  const start = async () => {
    const module = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(ENV)
      .useValue({
        PGLITE_DIR: dataDir,
        // Для прогона на настоящем PostgreSQL, например в CI; база должна быть пустой.
        DATABASE_URL: process.env.TEST_DATABASE_URL,
      })
      .compile();
    app = module.createNestApplication();
    await app.listen(0);
    url = `http://localhost:${(app.getHttpServer().address() as AddressInfo).port}`;
  };

  const request = async <T>(
    method: string,
    path: string,
    { token, body }: { token?: string; body?: unknown } = {},
  ): Promise<{ status: number; data: T }> => {
    const response = await fetch(url + path, {
      method,
      headers: {
        'Content-Type': 'application/json',
        ...(token && { Authorization: `Bearer ${token}` }),
      },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    const text = await response.text();
    return {
      status: response.status,
      data: (text ? JSON.parse(text) : undefined) as T,
    };
  };

  /** Аккаунт с одним персонажем. */
  const signUp = async (classId: ClassId) => {
    const login = `player${++logins}`;
    const { data } = await request<AuthResponse>('POST', '/auth/register', {
      body: { login, password: PASSWORD },
    });
    const { data: character } = await request<CharacterSummary>(
      'POST',
      '/characters',
      { token: data.token, body: { name: `Hero_${logins}`, classId } },
    );
    return { login, token: data.token, character };
  };

  const connect = async (token: string): Promise<Client> => {
    const client: Client = io(url, {
      transports: ['websocket'],
      forceNew: true,
      reconnection: false,
      auth: { token },
    });
    clients.push(client);
    await new Promise<void>((resolve, reject) => {
      client.on('connect', resolve);
      client.on('connect_error', reject);
    });
    return client;
  };

  const next = <E extends ServerEvent>(client: Client, event: E) =>
    new Promise<ServerEventArgs<E>[0]>((resolve) => {
      const listener = (payload: ServerEventArgs<E>[0]) => resolve(payload);
      (client as unknown as Socket).once(event as string, listener);
    });

  const enter = async (client: Client, characterId: string) => {
    const entered = next(client, 'zoneEntered');
    const response = (await client
      .timeout(2000)
      .emitWithAck('enterWorld', { characterId })) as EnterWorldResponse;
    expect(response).toEqual({ ok: true });
    return entered;
  };

  beforeAll(start, 30_000);
  afterEach(() => {
    clients.forEach((client) => client.disconnect());
    clients = [];
  });
  afterAll(async () => {
    await app.close();
    rmSync(dataDir, { recursive: true, force: true });
  });

  it('регистрирует, пускает по паролю и не выдаёт чужое', async () => {
    const owner = await signUp('Warrior');
    const stranger = await signUp('Warrior');
    const credentials = {
      login: owner.login.toUpperCase(),
      password: PASSWORD,
    };

    const login = await request<AuthResponse>('POST', '/auth/login', {
      body: credentials,
    });
    expect(login.status).toBe(200);
    const list = await request('GET', '/characters', {
      token: login.data.token,
    });
    expect(list.data).toEqual([owner.character]);

    const statuses = await Promise.all([
      request('POST', '/auth/register', { body: credentials }),
      request('POST', '/auth/login', {
        body: { ...credentials, password: 'wrong-password' },
      }),
      request('GET', '/characters', { token: 'fake' }),
      request('DELETE', `/characters/${owner.character.id}`, {
        token: stranger.token,
      }),
      request('POST', '/characters', {
        token: stranger.token,
        body: { name: 'hero_1', classId: 'Warrior' },
      }),
      request('POST', '/characters', {
        token: stranger.token,
        body: { name: 'Valid', classId: 'Dragon' },
      }),
    ]);
    expect(statuses.map(({ status }) => status)).toEqual([
      409, 401, 401, 404, 409, 400,
    ]);

    await expect(connect('fake')).rejects.toThrow('unauthorized');
    const client = await connect(stranger.token);
    await expect(
      client.emitWithAck('enterWorld', { characterId: owner.character.id }),
    ).resolves.toEqual({ ok: false, error: 'notFound' });

    await request('POST', '/auth/logout', { token: login.data.token });
    const afterLogout = await request('GET', '/characters', {
      token: login.data.token,
    });
    expect(afterLogout.status).toBe(401);
  });

  it('сводит двух игроков: вход, снапшоты, навык, выход', async () => {
    const [watcher, fighter] = [
      await signUp('Warrior'),
      await signUp('Warrior'),
    ];
    const a = await connect(watcher.token);
    const b = await connect(fighter.token);
    const { self: selfA } = await enter(a, watcher.character.id);

    const appeared = next(a, 'actorsEntered');
    const { self: selfB, time } = await enter(b, fighter.character.id);
    await expect(appeared).resolves.toMatchObject([
      { id: selfB.id, archetypeId: 'Warrior', name: fighter.character.name },
    ]);
    const snapshot = await next(a, 'snapshot');
    expect(snapshot.actors.map(([id]) => id)).toEqual(
      expect.arrayContaining([selfA.id, selfB.id]),
    );

    const seenByA = next(a, 'abilityCast');
    const cast: CastRequest = {
      castId: 1,
      slot: 'primary',
      yaw: 0,
      direction: { x: 0, y: 0, z: 1 },
      viewTime: time,
    };
    await expect(b.emitWithAck('cast', cast)).resolves.toEqual({
      accepted: true,
    });
    await expect(seenByA).resolves.toMatchObject({ actorId: selfB.id });
    await expect(b.emitWithAck('cast', cast)).resolves.toEqual({
      accepted: false,
    });

    const left = next(a, 'actorsLeft');
    b.disconnect();
    await expect(left).resolves.toEqual([selfB.id]);
  });

  it('второй вход вытесняет первый, а прогресс при этом не теряется', async () => {
    const { token, character } = await signUp('Warrior');
    const first = await connect(token);
    const { self } = await enter(first, character.id);
    const position = { ...self.position, x: self.position.x + 0.5 };
    await new Promise((resolve) => setTimeout(resolve, 500));
    first.emit('move', {
      position,
      yaw: 1,
      locomotion: 'run',
      aiming: false,
    });

    const replaced = next(first, 'sessionReplaced');
    const second = await connect(token);
    const again = await enter(second, character.id);
    await replaced;
    expect(again.self.position.x).toBeCloseTo(position.x, 3);
  });

  it('сохраняет персонажа при остановке сервера', async () => {
    const { token, character } = await signUp('Warrior');
    const client = await connect(token);
    const { self } = await enter(client, character.id);
    const position = { ...self.position, z: self.position.z + 0.7 };
    await new Promise((resolve) => setTimeout(resolve, 500));
    client.emit('move', {
      position,
      yaw: 2,
      locomotion: 'idle',
      aiming: false,
    });
    await client.emitWithAck('cast', {
      castId: 1,
      slot: 'primary',
      yaw: 2,
      direction: { x: 0, y: 1, z: 0 },
      viewTime: 0,
    });

    await app.close();
    await start();

    const reconnected = await connect(token);
    const restored = await enter(reconnected, character.id);
    expect(restored.self.position.z).toBeCloseTo(position.z, 3);
    expect(restored.self.yaw).toBeCloseTo(2, 3);
  }, 30_000);

  it('хранит монеты, предметы, надетое и задания', async () => {
    const { token, character } = await signUp('Warrior');
    const client = await connect(token);
    await enter(client, character.id);
    await client.timeout(2000).emitWithAck('leaveWorld');

    const repository = app.get(CharactersRepository, { strict: false });
    const { data: accounts } = await request<CharacterSummary[]>(
      'GET',
      '/characters',
      { token },
    );
    expect(accounts).toHaveLength(1);
    const accountId = (await app
      .get(AccountsService, { strict: false })
      .authenticate(token))!;
    const state = (await repository.load(accountId, character.id))!;
    expect(state).toMatchObject({ gold: 0, quests: {} });
    state.gold = 120;
    state.inventory[3] = { itemId: 'carp', quantity: 2 };
    state.equipment.armor = { itemId: 'warriorArmor10', refine: 7 };
    state.inventory[4] = { itemId: 'warriorArmor10', quantity: 1, refine: 2 };
    state.quests.strayDogs = { progress: 4, isDone: false };
    await repository.save(state);
    state.quests.strayDogs = { progress: 6, isDone: true };
    await repository.save(state);
    expect(await repository.load(accountId, character.id)).toEqual(state);

    delete state.equipment.armor;
    await repository.save(state);
    expect(await repository.load(accountId, character.id)).toEqual(state);
  });

  it('не показывает героев убранных классов и не пускает их в игру', async () => {
    const { token, character } = await signUp('Warrior');
    const db = app.get<Database>(DATABASE, { strict: false });
    await db
      .update(characters)
      .set({ classId: 'Rogue' })
      .where(eq(characters.id, character.id));

    const list = await request('GET', '/characters', { token });
    expect(list.data).toEqual([]);
    const client = await connect(token);
    await expect(
      client.emitWithAck('enterWorld', { characterId: character.id }),
    ).resolves.toEqual({ ok: false, error: 'notFound' });
    const rows = await db
      .select()
      .from(characters)
      .where(eq(characters.id, character.id));
    expect(rows).toHaveLength(1);
  });

  it('отклоняет мусор и не шлёт бой тем, кто не вошёл в мир', async () => {
    const { token } = await signUp('Warrior');
    const lurker = await connect(token);
    const received: string[] = [];
    lurker.onAny((event: string) => received.push(event));
    await expect(
      lurker
        .timeout(200)
        .emitWithAck('enterWorld', { characterId: 'x' } as never),
    ).rejects.toThrow();
    lurker.emit('respawn');
    await new Promise((resolve) => setTimeout(resolve, 150));
    expect(received).toEqual(['exception']);
  });
});
