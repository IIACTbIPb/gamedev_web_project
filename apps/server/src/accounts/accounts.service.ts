import {
  ConflictException,
  Inject,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import type { Credentials } from '@game/shared';
import { and, eq, gt, lt } from 'drizzle-orm';
import { createHash, randomBytes } from 'node:crypto';
import { isUniqueViolation, type Database } from '../database/database';
import { DATABASE } from '../database/database.module';
import { accounts, sessions } from '../database/schema';
import { hashPassword, verifyPassword } from './password';

const SESSION_MS = 30 * 24 * 60 * 60 * 1000;

const hashToken = (token: string): string =>
  createHash('sha256').update(token).digest('hex');

/** Учётные записи и вход. Про персонажей и игру не знает. */
@Injectable()
export class AccountsService {
  /** С ним сверяем пароль несуществующего логина, чтобы время ответа его не выдавало. */
  private readonly decoyHash = hashPassword(randomBytes(16).toString('hex'));

  constructor(@Inject(DATABASE) private readonly db: Database) {}

  async register({ login, password }: Credentials): Promise<string> {
    const passwordHash = await hashPassword(password);
    try {
      const [account] = await this.db
        .insert(accounts)
        .values({ login: login.toLowerCase(), passwordHash })
        .returning({ id: accounts.id });
      return await this.openSession(account.id);
    } catch (error) {
      if (isUniqueViolation(error))
        throw new ConflictException('Этот логин уже занят');
      throw error;
    }
  }

  async login({ login, password }: Credentials): Promise<string> {
    const [account] = await this.db
      .select()
      .from(accounts)
      .where(eq(accounts.login, login.toLowerCase()));
    const hash = account?.passwordHash ?? (await this.decoyHash);
    const isValid = await verifyPassword(password, hash);
    if (!account || !isValid)
      throw new UnauthorizedException('Неверный логин или пароль');
    return this.openSession(account.id);
  }

  async logout(token: string): Promise<void> {
    await this.db
      .delete(sessions)
      .where(eq(sessions.tokenHash, hashToken(token)));
  }

  /** id аккаунта по токену или null, если сессии нет или она истекла. */
  async authenticate(token: string): Promise<string | null> {
    const [session] = await this.db
      .select({ accountId: sessions.accountId })
      .from(sessions)
      .where(
        and(
          eq(sessions.tokenHash, hashToken(token)),
          gt(sessions.expiresAt, new Date()),
        ),
      );
    return session?.accountId ?? null;
  }

  private async openSession(accountId: string): Promise<string> {
    const token = randomBytes(32).toString('base64url');
    await this.db
      .delete(sessions)
      .where(
        and(
          eq(sessions.accountId, accountId),
          lt(sessions.expiresAt, new Date()),
        ),
      );
    await this.db.insert(sessions).values({
      tokenHash: hashToken(token),
      accountId,
      expiresAt: new Date(Date.now() + SESSION_MS),
    });
    return token;
  }
}
