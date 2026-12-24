import {
  Global,
  Inject,
  Module,
  type OnApplicationShutdown,
} from '@nestjs/common';
import { ENV } from '../config/config.module';
import type { Env } from '../config/env';
import { connectDatabase, type DatabaseConnection } from './database';

const CONNECTION = Symbol('DATABASE_CONNECTION');
export const DATABASE = Symbol('DATABASE');

@Global()
@Module({
  providers: [
    {
      provide: CONNECTION,
      inject: [ENV],
      useFactory: (env: Env) => connectDatabase(env),
    },
    {
      provide: DATABASE,
      inject: [CONNECTION],
      useFactory: ({ db }: DatabaseConnection) => db,
    },
  ],
  exports: [DATABASE],
})
export class DatabaseModule implements OnApplicationShutdown {
  constructor(
    @Inject(CONNECTION) private readonly connection: DatabaseConnection,
  ) {}

  // Самый поздний хук: к этому моменту игра уже сохранила всех игроков.
  async onApplicationShutdown(): Promise<void> {
    await this.connection.close();
  }
}
