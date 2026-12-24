import { BadRequestException, type PipeTransform } from '@nestjs/common';
import { WsException } from '@nestjs/websockets';
import type { ZodType } from 'zod';

abstract class ZodPipe<T> implements PipeTransform<unknown, T> {
  constructor(private readonly schema: ZodType<T>) {}

  transform(value: unknown): T {
    const result = this.schema.safeParse(value);
    if (!result.success) throw this.createError();
    return result.data;
  }

  protected abstract createError(): Error;
}

/** Проверка тела HTTP-запроса. */
export class HttpBodyPipe<T> extends ZodPipe<T> {
  protected createError(): Error {
    return new BadRequestException('Некорректные данные');
  }
}

/** Проверка сообщения сокета. */
export class WsPayloadPipe<T> extends ZodPipe<T> {
  protected createError(): Error {
    return new WsException('Invalid payload');
  }
}
