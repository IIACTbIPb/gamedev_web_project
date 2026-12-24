import { Module } from '@nestjs/common';
import { AccountsModule } from './accounts/accounts.module';
import { CharactersModule } from './characters/characters.module';
import { ConfigModule } from './config/config.module';
import { DatabaseModule } from './database/database.module';
import { GameModule } from './game/game.module';
import { HealthController } from './health.controller';

@Module({
  imports: [
    ConfigModule,
    DatabaseModule,
    AccountsModule,
    CharactersModule,
    GameModule,
  ],
  controllers: [HealthController],
})
export class AppModule {}
