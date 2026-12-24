import {
  Injectable,
  UnauthorizedException,
  createParamDecorator,
  type CanActivate,
  type ExecutionContext,
} from '@nestjs/common';
import type { Request } from 'express';
import { AccountsService } from './accounts.service';

type AuthenticatedRequest = Request & { accountId: string };

export const readBearerToken = ({ headers }: Request): string | undefined =>
  headers.authorization?.match(/^Bearer (.+)$/)?.[1];

/** Пускает только с действующим токеном и запоминает, чей он. */
@Injectable()
export class AuthGuard implements CanActivate {
  constructor(private readonly accounts: AccountsService) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest<AuthenticatedRequest>();
    const token = readBearerToken(request);
    const accountId = token && (await this.accounts.authenticate(token));
    if (!accountId) throw new UnauthorizedException('Нужно войти заново');
    request.accountId = accountId;
    return true;
  }
}

export const AccountId = createParamDecorator(
  (_: unknown, context: ExecutionContext): string =>
    context.switchToHttp().getRequest<AuthenticatedRequest>().accountId,
);
