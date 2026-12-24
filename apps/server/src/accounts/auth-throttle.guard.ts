import {
  HttpException,
  HttpStatus,
  Injectable,
  type CanActivate,
  type ExecutionContext,
} from '@nestjs/common';
import type { Request } from 'express';
import { RateLimiter } from '../common/rate-limiter';

const ATTEMPTS_PER_SECOND = 0.2;
const BURST = 15;
const MAX_TRACKED_IPS = 10_000;

/** Не даёт перебирать пароли и загружать процессор их хешированием. */
@Injectable()
export class AuthThrottleGuard implements CanActivate {
  private readonly limiters = new Map<string, RateLimiter>();

  canActivate(context: ExecutionContext): boolean {
    const { ip = '' } = context.switchToHttp().getRequest<Request>();
    const now = performance.now();
    let limiter = this.limiters.get(ip);
    if (!limiter) {
      // Самый старый адрес: Map хранит порядок добавления.
      const [oldest] = this.limiters.keys();
      if (this.limiters.size >= MAX_TRACKED_IPS) this.limiters.delete(oldest);
      limiter = new RateLimiter(ATTEMPTS_PER_SECOND, BURST, now);
      this.limiters.set(ip, limiter);
    }
    if (limiter.tryConsume(now)) return true;
    throw new HttpException(
      'Слишком много попыток, подождите минуту',
      HttpStatus.TOO_MANY_REQUESTS,
    );
  }
}
