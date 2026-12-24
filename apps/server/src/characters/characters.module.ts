import { Module } from '@nestjs/common';
import { AccountsModule } from '../accounts/accounts.module';
import { CharactersController } from './characters.controller';
import { CharactersRepository } from './characters.repository';

@Module({
  imports: [AccountsModule],
  controllers: [CharactersController],
  providers: [CharactersRepository],
  exports: [CharactersRepository],
})
export class CharactersModule {}
