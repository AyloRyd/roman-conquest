import { AI_FACTIONS, BALANCE as B, CAPITAL, FACTIONS, NEIGHBORS, REGION_IDS, REGIONS, SEASONS, startingRegions, UNION_IDS, UNIONS } from './data';
import { EVENTS, VICTORY_QUOTES } from './texts';
import type { Action, GameState, LogKind, RegionId, UnionId } from './types';

/* ---------- чтение состояния ---------- */

export const season = (s: GameState) => SEASONS[(s.turn - 1) % 4];
export const isWinter = (s: GameState) => (s.turn - 1) % 4 === 3;
export const ownedBy = (s: GameState, owner: string) => REGION_IDS.filter((id) => s.regions[id].owner === owner);
export const income = (s: GameState) =>
  ownedBy(s, 'R').reduce((sum, id) => sum + REGIONS[id].income, B.baseIncome) +
  s.unions.reduce((sum, id) => sum + UNIONS[id].bonus, 0);
/** Союз, в который входит земля. */
export const unionOf = (id: RegionId): UnionId | undefined => UNION_IDS.find((u) => UNIONS[u].parts.includes(id));
export const canMarch = (s: GameState, id: RegionId) =>
  s.regions[id].owner === 'R' && s.regions[id].troops > 1 && !s.acted.includes(id);
export const marchSize = (s: GameState, id: RegionId) => {
  const { troops } = s.regions[id];
  return s.share === 'half' ? Math.max(1, Math.floor(troops / 2)) : troops - 1;
};

/* ---------- помощники: меняют черновик, который создаёт reduce ---------- */

/** mulberry32: случайность с зерном внутри состояния. */
function random(s: GameState) {
  s.seed = (s.seed + 0x6d2b79f5) | 0;
  let t = Math.imul(s.seed ^ (s.seed >>> 15), 1 | s.seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}
const luck = (s: GameState) => 0.75 + random(s) * 0.5;
const pick = <T>(s: GameState, items: T[]) => items[Math.floor(random(s) * items.length)];

function log(s: GameState, text: string, kind: LogKind = 'plain') {
  s.log.unshift({ id: s.nextLogId++, text, kind });
  s.log.length = Math.min(s.log.length, 200);
}
function notify(s: GameState, text: string, vibrate?: number[]) {
  s.notice = { id: (s.notice?.id ?? 0) + 1, text, vibrate };
}

/** Провозглашает союзы, чьи земли все у Романа, и распускает те, что развалились. */
function updateUnions(s: GameState) {
  for (const id of UNION_IDS) {
    const { name, parts, bonus } = UNIONS[id];
    const whole = parts.every((p) => s.regions[p].owner === 'R');
    const formed = s.unions.includes(id);
    if (whole && !formed) {
      s.unions.push(id);
      log(s, `🦅 Провозглашено «${name}»! Каждый ход +${bonus} рекрутов, пока все его земли у Романа.`, 'good');
      notify(s, `🦅 ${name}!`, [30, 60, 30, 60, 30]);
    } else if (!whole && formed) {
      s.unions = s.unions.filter((u) => u !== id);
      log(s, `💔 «${name}» распалось: часть его земель потеряна.`, 'bad');
    }
  }
}

function startTurn(s: GameState, first = false) {
  const recruits = income(s);
  Object.assign(s, { reserve: s.reserve + recruits, acted: [], selected: null, viewed: null, mode: 'deploy' });
  log(s, `Ход ${s.turn} · ${season(s)} · рекруты +${recruits}`, 'turn');
  if (!first && random(s) < B.eventChance) {
    const event = pick(s, EVENTS);
    s.reserve = Math.max(0, s.reserve + (event.reserve ?? 0));
    s.regions[CAPITAL].troops += event.capital ?? 0;
    log(s, event.text, 'event');
  }
  if (isWinter(s)) log(s, 'Зима! Поход в Россию сейчас — плохая идея…', 'bad');
}

/* ---------- бой ---------- */

function battle(s: GameState, attackers: number, defenders: number, byRoman: boolean, atCapital = false) {
  const attack = attackers * luck(s) * (byRoman ? B.attackBonus : 1);
  const defense = defenders * luck(s) * B.defenderEdge * (byRoman ? 1 : B.defenseBonus) * (atCapital ? B.capitalBonus : 1);
  if (attack > defense) {
    return { won: true as const, left: Math.max(1, attackers - Math.round(attackers * (defense / attack) * B.casualties)) };
  }
  return {
    won: false as const,
    left: Math.max(1, defenders - Math.round(defenders * (attack / defense) * B.casualties)),
    retreat: Math.floor(attackers * B.retreatShare),
  };
}

function attack(s: GameState, from: RegionId, to: RegionId) {
  const source = s.regions[from];
  const target = s.regions[to];
  const { name } = REGIONS[to];
  let army = marchSize(s, from);
  source.troops -= army;
  s.acted.push(from);

  if (to === 'rus' && isWinter(s)) {
    const lost = Math.ceil(army * B.winterLoss);
    army -= lost;
    log(s, `❄️ Русская зима! Потери армии Романа по дороге: ${lost}.`, 'bad');
    if (army < 1) return log(s, 'До Москвы никто не дошёл…', 'bad');
  }

  const result = battle(s, army, target.troops, true);
  if (!result.won) {
    target.troops = result.left;
    source.troops += result.retreat;
    log(s, `💥 Поражение у «${name}». Вернулось солдат: ${result.retreat}. Роман хмурится.`, 'bad');
    return notify(s, `💥 Отступаем от «${name}»`);
  }
  const victim = target.owner;
  s.regions[to] = { owner: 'R', troops: result.left };
  s.acted.push(to);
  s.wins++;
  log(s, `⚔️ Победа! «${name}» под властью Романа (осталось ${result.left}). ${pick(s, VICTORY_QUOTES)}`, 'good');
  notify(s, `⚔️ «${name}» под властью Романа!`, [20, 40, 20]);
  if (victim !== 'NEU' && !ownedBy(s, victim).length) log(s, `🏳️ ${FACTIONS[victim].name}: капитуляция перед Романом!`, 'good');
}

/* ---------- ход игрока ---------- */

function tap(s: GameState, id: RegionId) {
  const region = s.regions[id];
  const own = region.owner === 'R';

  if (s.mode === 'deploy') {
    if (!own) return void (s.viewed = id);
    if (s.reserve <= 0) return notify(s, 'Резерв пуст — переходи в «Поход»');
    const n = s.step === 'all' ? s.reserve : Math.min(s.step, s.reserve);
    region.troops += n;
    s.reserve -= n;
    s.viewed = id;
    if (s.reserve === 0) {
      s.mode = 'march';
      s.viewed = null;
      notify(s, 'Все рекруты на местах. Время похода!', [10]);
    }
    return;
  }

  if (!s.selected) {
    if (canMarch(s, id)) return void Object.assign(s, { selected: id, viewed: null });
    if (own) notify(s, s.acted.includes(id) ? 'Эта армия уже ходила в этом ходу' : 'Нужно больше 1 солдата');
    return void (s.viewed = id);
  }
  if (id === s.selected) return void (s.selected = null);
  if (!NEIGHBORS[s.selected].includes(id)) {
    if (canMarch(s, id)) s.selected = id;
    else notify(s, 'Не граничит с выбранной землёй');
    return;
  }

  const from = s.selected;
  s.selected = s.viewed = null;
  if (own) {
    const n = marchSize(s, from);
    s.regions[from].troops -= n;
    region.troops += n;
    s.acted.push(from, id);
    return log(s, `Переброска войск (${n}): ${REGIONS[from].name} → ${REGIONS[id].name}.`);
  }
  attack(s, from, id);
  updateUnions(s);
  if (ownedBy(s, 'R').length === REGION_IDS.length) Object.assign(s, { over: true, dialog: 'victory' });
}

/* ---------- ход противников ---------- */

function enemiesTurn(s: GameState) {
  const at = (id: RegionId) => s.regions[id];
  const coalition = s.turn % B.coalitionEvery === 0;
  if (coalition) {
    s.coalitions++;
    log(s, `📜 Образована ${s.coalitions}-я коалиция против Романа! Враги получают подкрепления.`, 'bad');
  }

  for (const faction of AI_FACTIONS) {
    const lands = ownedBy(s, faction);
    if (!lands.length) continue;
    const border = lands.filter((id) => NEIGHBORS[id].some((n) => at(n).owner === 'R'));
    const pool = border.length ? border : [...lands];
    if (coalition) for (const id of pool) at(id).troops += B.coalitionTroops;

    let recruits = Math.ceil(lands.reduce((sum, id) => sum + REGIONS[id].income, 0) * B.aiIncome) + (faction === 'GBR' ? 1 : 0);
    while (recruits-- > 0) {
      pool.sort((a, b) => at(a).troops - at(b).troops);
      at(pool[0]).troops++;
    }

    for (const id of lands) {
      const army = at(id);
      if (army.troops < 4) continue;
      const targetId = NEIGHBORS[id].filter((n) => at(n).owner === 'R').sort((a, b) => at(a).troops - at(b).troops)[0];
      if (!targetId) continue;
      const target = at(targetId);
      const ratio = targetId === CAPITAL ? B.aiCapitalRatio : B.aiAttackRatio;
      if (army.troops <= target.troops * ratio + 2 || random(s) >= B.aiAttackChance) continue;

      const n = army.troops - 1;
      army.troops = 1;
      const result = battle(s, n, target.troops, false, targetId === CAPITAL);
      target.troops = result.left;
      if (result.won) {
        target.owner = faction;
        log(s, `🔥 ${FACTIONS[faction].name}: «${REGIONS[targetId].name}» отбита у Романа!`, 'bad');
      } else {
        army.troops += result.retreat;
        log(s, `🛡️ ${FACTIONS[faction].name}: атака на «${REGIONS[targetId].name}» отбита, Роман выстоял.`, 'good');
      }
      break; // не больше одной атаки за ход
    }
  }

  for (const id of REGION_IDS) {
    const land = at(id);
    if (land.owner === 'NEU' && s.turn % 2 === 0) land.troops++;
    // слишком большие вражеские армии голодают
    if (land.owner !== 'R' && land.troops > B.supplyLimit) land.troops -= Math.ceil((land.troops - B.supplyLimit) * B.starvation);
  }
}

function endTurn(s: GameState) {
  if (s.reserve > 0) {
    s.regions[CAPITAL].troops += s.reserve;
    log(s, `Нераспределённые рекруты (${s.reserve}) ушли в «${REGIONS[CAPITAL].name}».`);
    s.reserve = 0;
  }
  enemiesTurn(s);
  updateUnions(s);
  const capital = s.regions[CAPITAL];
  if (capital.owner !== 'R') {
    if (s.elbaUsed) return void Object.assign(s, { over: true, dialog: 'defeat', selected: null, viewed: null });
    s.elbaUsed = true;
    s.dialog = 'elba';
    s.regions[CAPITAL] = { owner: 'R', troops: Math.max(B.elbaTroops, capital.troops) };
  }
  s.turn++;
  startTurn(s);
}

/* ---------- вход ---------- */

export function newGame(seed: number): GameState {
  const s: GameState = {
    seed,
    regions: startingRegions(),
    turn: 1,
    reserve: 0,
    mode: 'deploy',
    step: 1,
    share: 'all',
    selected: null,
    viewed: null,
    acted: [],
    elbaUsed: false,
    unions: [],
    coalitions: 0,
    wins: 0,
    over: false,
    log: [],
    nextLogId: 1,
    dialog: 'intro',
    notice: null,
  };
  startTurn(s, true);
  log(s, 'Роман коронован императором! Европа трепещет.', 'event');
  return s;
}

/** Чистая функция: старое состояние не меняется. */
export function reduce(state: GameState, action: Action): GameState {
  if (action.type === 'new') return newGame(action.seed);
  if (state.over && action.type !== 'closeDialog') return state;
  const s = structuredClone(state);
  switch (action.type) {
    case 'tap':
      tap(s, action.region);
      break;
    case 'mode':
      Object.assign(s, { mode: action.mode, selected: null, viewed: null });
      break;
    case 'cycleAmount':
      if (s.mode === 'deploy') s.step = s.step === 1 ? 5 : s.step === 5 ? 'all' : 1;
      else {
        s.share = s.share === 'all' ? 'half' : 'all';
        notify(s, s.share === 'all' ? 'В поход идёт вся армия (кроме 1)' : 'В поход идёт половина армии');
      }
      break;
    case 'endTurn':
      endTurn(s);
      break;
    case 'closeDialog':
      s.dialog = null;
      break;
  }
  return s;
}
