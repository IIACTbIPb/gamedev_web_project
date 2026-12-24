import { Module } from '@nestjs/common';
import { AccountsModule } from '../accounts/accounts.module';
import { CharactersModule } from '../characters/characters.module';
import { GameService } from './game.service';
import { GameGateway } from './network/game.gateway';
import { SocketOutbox } from './network/socket-outbox';
import { ZoneStateRepository } from './zone-state.repository';

@Module({
  imports: [AccountsModule, CharactersModule],
  providers: [GameService, GameGateway, SocketOutbox, ZoneStateRepository],
})
export class GameModule {}
