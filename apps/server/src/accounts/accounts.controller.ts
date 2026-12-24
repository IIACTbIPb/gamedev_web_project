import {
  Body,
  Controller,
  HttpCode,
  Post,
  Req,
  UseGuards,
} from '@nestjs/common';
import {
  NAME_LENGTH,
  PASSWORD_LENGTH,
  type AuthResponse,
  type Credentials,
} from '@game/shared';
import type { Request } from 'express';
import { z } from 'zod';
import { HttpBodyPipe } from '../common/zod-validation.pipe';
import { AccountsService } from './accounts.service';
import { AuthGuard, readBearerToken } from './auth.guard';
import { AuthThrottleGuard } from './auth-throttle.guard';

const credentialsSchema: z.ZodType<Credentials> = z.object({
  login: z
    .string()
    .trim()
    .min(NAME_LENGTH.min)
    .max(NAME_LENGTH.max)
    .regex(/^[\w-]+$/),
  password: z.string().min(PASSWORD_LENGTH.min).max(PASSWORD_LENGTH.max),
});

@Controller('auth')
export class AccountsController {
  constructor(private readonly accounts: AccountsService) {}

  @Post('register')
  @UseGuards(AuthThrottleGuard)
  async register(
    @Body(new HttpBodyPipe(credentialsSchema)) credentials: Credentials,
  ): Promise<AuthResponse> {
    return { token: await this.accounts.register(credentials) };
  }

  @Post('login')
  @HttpCode(200)
  @UseGuards(AuthThrottleGuard)
  async login(
    @Body(new HttpBodyPipe(credentialsSchema)) credentials: Credentials,
  ): Promise<AuthResponse> {
    return { token: await this.accounts.login(credentials) };
  }

  @Post('logout')
  @HttpCode(204)
  @UseGuards(AuthGuard)
  async logout(@Req() request: Request): Promise<void> {
    await this.accounts.logout(readBearerToken(request)!);
  }
}
