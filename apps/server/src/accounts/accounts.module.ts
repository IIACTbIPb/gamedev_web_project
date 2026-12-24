import { Module } from '@nestjs/common';
import { AccountsController } from './accounts.controller';
import { AccountsService } from './accounts.service';
import { AuthGuard } from './auth.guard';
import { AuthThrottleGuard } from './auth-throttle.guard';

@Module({
  controllers: [AccountsController],
  providers: [AccountsService, AuthGuard, AuthThrottleGuard],
  exports: [AccountsService, AuthGuard],
})
export class AccountsModule {}
