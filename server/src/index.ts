// Сервер игры по сети: Cloudflare Worker и по одному Durable Object на комнату.
// Комната хранит партию и гоняет тот же движок, что и браузер: ходы проверяются здесь, а не у игроков.
import { DurableObject } from 'cloudflare:workers';
import { PLAYABLE } from '../../src/game/data';
import { migrate } from '../../src/game/engine';
import type { ScenarioId } from '../../src/game/types';
import { type ClientMsg, createRoom, handle, newCode, type PublicRoom, publicRoom, type Room as RoomState, seatIndex, type ServerMsg } from './room';

interface Env {
  ROOMS: DurableObjectNamespace<Room>;
}

const CODE = /^[A-Z2-9]{5}$/;
/** Комната без гостей живёт неделю. */
const IDLE_MS = 7 * 24 * 60 * 60 * 1000;
const MAX_MESSAGE = 4096;
/** Браузер шлёт «ping» чаще раза в минуту. Молчит дольше — телефон выключен или без сети, хотя соединение ещё числится живым. */
const SILENT_MS = 3 * 60 * 1000;

const seed = () => crypto.getRandomValues(new Uint32Array(1))[0] >>> 1;

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type',
};
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json', ...CORS } });

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);
    if (request.method === 'OPTIONS') return new Response(null, { headers: CORS });

    if (url.pathname === '/rooms' && request.method === 'POST') {
      const body = (await request.json().catch(() => ({}))) as { scenario?: string };
      const scenario: ScenarioId = body.scenario && Object.hasOwn(PLAYABLE, body.scenario) ? (body.scenario as ScenarioId) : 'europe';
      for (let i = 0; i < 5; i++) {
        const code = newCode(5);
        const room = env.ROOMS.get(env.ROOMS.idFromName(code));
        if (await room.init(code, scenario)) return json({ code });
      }
      return json({ error: 'Не удалось создать комнату' }, 500);
    }

    const match = url.pathname.match(/^\/rooms\/([A-Za-z0-9]+)\/ws$/);
    if (match) {
      const code = match[1].toUpperCase();
      if (!CODE.test(code)) return json({ error: 'Нет такой комнаты' }, 404);
      if (request.headers.get('Upgrade') !== 'websocket') return json({ error: 'Нужен WebSocket' }, 426);
      return env.ROOMS.get(env.ROOMS.idFromName(code)).fetch(request);
    }

    if (url.pathname === '/') return json({ ok: true, game: 'roman-conquest' });
    return json({ error: 'Не найдено' }, 404);
  },
} satisfies ExportedHandler<Env>;

export class Room extends DurableObject<Env> {
  constructor(ctx: DurableObjectState, env: Env) {
    super(ctx, env);
    // отвечает сама площадка, комнату это не будит
    ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair('ping', 'pong'));
  }

  /** Создаёт комнату; false, если код уже занят. */
  async init(code: string, scenario: ScenarioId): Promise<boolean> {
    if (await this.ctx.storage.get('room')) return false;
    await this.save(createRoom(code, scenario));
    return true;
  }

  async fetch(): Promise<Response> {
    const [client, server] = Object.values(new WebSocketPair());
    // hibernation API: комната засыпает, пока все молчат, и не тратит время работы
    this.ctx.acceptWebSocket(server);
    const room = await this.load();
    if (!room) {
      server.send(JSON.stringify({ t: 'error', text: 'Нет такой комнаты' } satisfies ServerMsg));
      server.close(4404, 'no room');
    }
    return new Response(null, { status: 101, webSocket: client });
  }

  async webSocketMessage(ws: WebSocket, data: string | ArrayBuffer) {
    if (typeof data !== 'string' || data.length > MAX_MESSAGE) return;
    let msg: ClientMsg;
    try {
      msg = JSON.parse(data);
    } catch {
      return;
    }
    const room = await this.load();
    if (!room) return;

    if (msg.t === 'hello') {
      if (typeof msg.id !== 'string' || msg.id.length < 16 || msg.id.length > 64) return this.error(ws, 'Плохой id');
      ws.serializeAttachment({ id: msg.id });
    }
    const id = (ws.deserializeAttachment() as { id?: string } | null)?.id;
    if (!id) return this.error(ws, 'Сначала представься');

    if (msg.t === 'look') return this.tell(ws, id, room, publicRoom(room, this.online()));

    // кто прислал сообщение, тот точно в сети
    const next = handle(room, id, msg, this.online().add(id), seed());
    if (typeof next === 'string') return this.error(ws, next);
    await this.save(next);
    this.broadcast(next);
  }

  async webSocketClose(ws: WebSocket) {
    ws.close();
    const room = await this.load();
    if (room) this.broadcast(room, ws);
  }

  async webSocketError(ws: WebSocket) {
    await this.webSocketClose(ws);
  }

  async alarm() {
    const last = (await this.ctx.storage.get<number>('touched')) ?? 0;
    if (Date.now() - last >= IDLE_MS && !this.ctx.getWebSockets().length) await this.ctx.storage.deleteAll();
    else await this.ctx.storage.setAlarm(Date.now() + IDLE_MS);
  }

  private load = async () => {
    const room = await this.ctx.storage.get<RoomState>('room');
    // партии, начатые до раздела на провинции, продолжаются на новой карте
    return room?.game ? { ...room, game: migrate(room.game) } : room;
  };

  private async save(room: RoomState) {
    await this.ctx.storage.put({ room, touched: Date.now() });
    if (!(await this.ctx.storage.getAlarm())) await this.ctx.storage.setAlarm(Date.now() + IDLE_MS);
  }

  private sockets(except?: WebSocket) {
    return this.ctx
      .getWebSockets()
      .filter((ws) => ws !== except)
      .map((ws) => ({ ws, id: (ws.deserializeAttachment() as { id?: string } | null)?.id }))
      .filter((s): s is { ws: WebSocket; id: string } => !!s.id);
  }

  private online(except?: WebSocket) {
    const silent = (ws: WebSocket) => {
      const last = this.ctx.getWebSocketAutoResponseTimestamp(ws);
      return !!last && Date.now() - last.getTime() > SILENT_MS;
    };
    return new Set(this.sockets(except).filter((s) => !silent(s.ws)).map((s) => s.id));
  }

  private broadcast(room: RoomState, except?: WebSocket) {
    const pub = publicRoom(room, this.online(except));
    for (const { ws, id } of this.sockets(except)) {
      try {
        this.tell(ws, id, room, pub);
      } catch {
        // сокет уже закрыт
      }
    }
  }

  private tell(ws: WebSocket, id: string, room: RoomState, pub: PublicRoom) {
    const you = seatIndex(room, id);
    ws.send(JSON.stringify({ t: 'state', room: pub, you, key: room.seats[you]?.key } satisfies ServerMsg));
  }

  private error(ws: WebSocket, text: string) {
    ws.send(JSON.stringify({ t: 'error', text } satisfies ServerMsg));
  }
}
