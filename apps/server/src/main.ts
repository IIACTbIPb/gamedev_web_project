import { Logger } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module';
import { ENV } from './config/config.module';
import type { Env } from './config/env';

async function bootstrap() {
  const app = await NestFactory.create(AppModule);
  const { PORT, CORS_ORIGIN, DATABASE_URL } = app.get<Env>(ENV);
  app.enableCors({ origin: CORS_ORIGIN });
  // Без этого при остановке не вызовется onModuleDestroy и игроки не сохранятся.
  app.enableShutdownHooks();

  await app.listen(PORT);
  const logger = new Logger('Bootstrap');
  logger.log(`Server is running on ${await app.getUrl()}`);
  logger.log(`База: ${DATABASE_URL ? 'PostgreSQL' : 'встроенная (PGlite)'}`);
}

void bootstrap();
