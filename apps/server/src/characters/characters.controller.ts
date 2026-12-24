import {
  Body,
  ConflictException,
  Controller,
  Delete,
  Get,
  HttpCode,
  NotFoundException,
  Param,
  ParseUUIDPipe,
  Post,
  UseGuards,
} from '@nestjs/common';
import {
  CLASS_IDS,
  MAX_CHARACTERS_PER_ACCOUNT,
  NAME_LENGTH,
  type CharacterSummary,
  type CreateCharacterRequest,
} from '@game/shared';
import { z } from 'zod';
import { AccountId, AuthGuard } from '../accounts/auth.guard';
import { HttpBodyPipe } from '../common/zod-validation.pipe';
import { isUniqueViolation } from '../database/database';
import { CharactersRepository } from './characters.repository';

const createSchema: z.ZodType<CreateCharacterRequest> = z.object({
  name: z
    .string()
    .trim()
    .min(NAME_LENGTH.min)
    .max(NAME_LENGTH.max)
    .regex(/^[\p{L}\d_-]+$/u),
  classId: z.enum(CLASS_IDS),
});

@Controller('characters')
@UseGuards(AuthGuard)
export class CharactersController {
  constructor(private readonly characters: CharactersRepository) {}

  @Get()
  list(@AccountId() accountId: string): Promise<CharacterSummary[]> {
    return this.characters.list(accountId);
  }

  @Post()
  async create(
    @AccountId() accountId: string,
    @Body(new HttpBodyPipe(createSchema)) request: CreateCharacterRequest,
  ): Promise<CharacterSummary> {
    if ((await this.characters.count(accountId)) >= MAX_CHARACTERS_PER_ACCOUNT)
      throw new ConflictException('Достигнут предел персонажей на аккаунте');
    try {
      return await this.characters.create(accountId, request);
    } catch (error) {
      if (isUniqueViolation(error))
        throw new ConflictException('Это имя уже занято');
      throw error;
    }
  }

  @Delete(':id')
  @HttpCode(204)
  async delete(
    @AccountId() accountId: string,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<void> {
    if (!(await this.characters.delete(accountId, id)))
      throw new NotFoundException('Персонаж не найден');
  }
}
