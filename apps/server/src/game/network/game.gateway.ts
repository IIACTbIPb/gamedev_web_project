import {
  ConnectedSocket,
  MessageBody,
  SubscribeMessage,
  WebSocketGateway,
  type OnGatewayConnection,
  type OnGatewayDisconnect,
  type OnGatewayInit,
} from '@nestjs/websockets';
import type {
  CastRequest,
  CastResponse,
  EnterWorldRequest,
  EnterWorldResponse,
  MoveRequest,
} from '@game/shared';
import { AccountsService } from '../../accounts/accounts.service';
import { RateLimiter } from '../../common/rate-limiter';
import { WsPayloadPipe } from '../../common/zod-validation.pipe';
import { GameService } from '../game.service';
import {
  buyItemSchema,
  castSchema,
  enterWorldSchema,
  equipItemSchema,
  moveSchema,
  questSchema,
  refineItemSchema,
  sellItemSchema,
  unequipItemSchema,
  useItemSchema,
  type Payload,
} from './game.schemas';
import {
  SocketOutbox,
  type GameServer,
  type GameSocket,
} from './socket-outbox';

const MESSAGES_PER_SECOND = 60;
const MESSAGE_BURST = 120;

/** Тонкий сетевой слой: проверяет, кто прислал и что, и передаёт намерение в мир. */
@WebSocketGateway({ transports: ['websocket'], maxHttpBufferSize: 4096 })
export class GameGateway
  implements OnGatewayInit, OnGatewayConnection, OnGatewayDisconnect
{
  constructor(
    private readonly game: GameService,
    private readonly accounts: AccountsService,
    private readonly outbox: SocketOutbox,
  ) {}

  afterInit(server: GameServer): void {
    this.outbox.attach(server);
    server.use((socket, next) => {
      this.authenticate(socket).then(
        (isAllowed) => next(isAllowed ? undefined : new Error('unauthorized')),
        () => next(new Error('unavailable')),
      );
    });
  }

  handleConnection(client: GameSocket): void {
    const limiter = new RateLimiter(
      MESSAGES_PER_SECOND,
      MESSAGE_BURST,
      performance.now(),
    );
    client.use((_packet, next) => {
      // Лишние пакеты молча отбрасываем: разрыв соединения наказал бы и за всплеск после лага.
      if (limiter.tryConsume(performance.now())) next();
    });
  }

  async handleDisconnect(client: GameSocket): Promise<void> {
    await this.game.leave(client.data.accountId, client.id);
  }

  @SubscribeMessage('enterWorld')
  enterWorld(
    @ConnectedSocket() client: GameSocket,
    @MessageBody(new WsPayloadPipe(enterWorldSchema))
    { characterId }: EnterWorldRequest,
  ): Promise<EnterWorldResponse> {
    return this.game.enter(client.data.accountId, client.id, characterId);
  }

  @SubscribeMessage('leaveWorld')
  async leaveWorld(@ConnectedSocket() client: GameSocket): Promise<true> {
    await this.game.leave(client.data.accountId, client.id);
    return true;
  }

  @SubscribeMessage('move')
  move(
    @ConnectedSocket() client: GameSocket,
    @MessageBody(new WsPayloadPipe(moveSchema)) request: MoveRequest,
  ): void {
    this.game.world.move(client.id, request, performance.now());
  }

  @SubscribeMessage('cast')
  cast(
    @ConnectedSocket() client: GameSocket,
    @MessageBody(new WsPayloadPipe(castSchema)) request: CastRequest,
  ): CastResponse {
    const accepted = this.game.world.cast(
      client.id,
      request,
      performance.now(),
    );
    return { accepted };
  }

  @SubscribeMessage('useItem')
  useItem(
    @ConnectedSocket() client: GameSocket,
    @MessageBody(new WsPayloadPipe(useItemSchema)) { slot }: { slot: number },
  ): void {
    this.game.world.useItem(client.id, slot, performance.now());
  }

  @SubscribeMessage('equipItem')
  equipItem(
    @ConnectedSocket() client: GameSocket,
    @MessageBody(new WsPayloadPipe(equipItemSchema))
    { slot }: Payload<'equipItem'>,
  ): void {
    this.game.world.equip(client.id, slot, performance.now());
  }

  @SubscribeMessage('unequipItem')
  unequipItem(
    @ConnectedSocket() client: GameSocket,
    @MessageBody(new WsPayloadPipe(unequipItemSchema))
    { slot }: Payload<'unequipItem'>,
  ): void {
    this.game.world.unequip(client.id, slot, performance.now());
  }

  @SubscribeMessage('refineItem')
  refineItem(
    @ConnectedSocket() client: GameSocket,
    @MessageBody(new WsPayloadPipe(refineItemSchema))
    { npcId, target }: Payload<'refineItem'>,
  ): void {
    this.game.world.refine(client.id, npcId, target, performance.now());
  }

  @SubscribeMessage('buyItem')
  buyItem(
    @ConnectedSocket() client: GameSocket,
    @MessageBody(new WsPayloadPipe(buyItemSchema))
    { npcId, itemId, quantity }: Payload<'buyItem'>,
  ): void {
    this.game.world.buy(client.id, npcId, itemId, quantity, performance.now());
  }

  @SubscribeMessage('sellItem')
  sellItem(
    @ConnectedSocket() client: GameSocket,
    @MessageBody(new WsPayloadPipe(sellItemSchema))
    { npcId, slot }: Payload<'sellItem'>,
  ): void {
    this.game.world.sell(client.id, npcId, slot, performance.now());
  }

  @SubscribeMessage('acceptQuest')
  acceptQuest(
    @ConnectedSocket() client: GameSocket,
    @MessageBody(new WsPayloadPipe(questSchema))
    { questId }: Payload<'acceptQuest'>,
  ): void {
    this.game.world.acceptQuest(client.id, questId, performance.now());
  }

  @SubscribeMessage('completeQuest')
  completeQuest(
    @ConnectedSocket() client: GameSocket,
    @MessageBody(new WsPayloadPipe(questSchema))
    { questId }: Payload<'completeQuest'>,
  ): void {
    this.game.world.completeQuest(client.id, questId, performance.now());
  }

  @SubscribeMessage('fish')
  fish(@ConnectedSocket() client: GameSocket): void {
    this.game.world.fish(client.id, performance.now());
  }

  @SubscribeMessage('respawn')
  respawn(@ConnectedSocket() client: GameSocket): void {
    this.game.world.respawn(client.id, performance.now());
  }

  private async authenticate(socket: GameSocket): Promise<boolean> {
    const { token } = socket.handshake.auth as { token?: unknown };
    if (typeof token !== 'string') return false;
    const accountId = await this.accounts.authenticate(token);
    if (!accountId) return false;
    socket.data.accountId = accountId;
    return true;
  }
}
