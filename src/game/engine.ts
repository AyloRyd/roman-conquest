import { men } from './men';
import { BALANCE as B, CAPITAL, CAPITALS, FACTIONS, REGION_IDS, REGIONS, SCENARIO_NEIGHBORS, STATES, SCENARIOS, SEASONS, startingRegions, UNION_IDS, UNIONS, WINTER_LANDS } from './data';
import { EGYPT_EVENTS, EVENTS, STORY, VICTORY_QUOTES } from './texts';
import type { Action, FactionId, GameState, LogKind, RegionId, RegionState, ScenarioId, UnionId } from './types';

/* ---------- чтение состояния ---------- */

export const scenario = (s: GameState) => SCENARIOS[s.scenario];
export const lands = (s: GameState) => scenario(s).lands;
export const season = (s: GameState) => SEASONS[(s.turn - 1) % 4];
/** Год на календаре: ход — это сезон, Европа начинается в 1803-м, Египетский поход — в 1798-м. */
export const year = (s: GameState) => (s.scenario === 'egypt' ? 1798 : 1803) + Math.floor((s.turn - 1) / 4);
export const isWinter = (s: GameState) => (s.turn - 1) % 4 === 3;
/** Земля, где сейчас русская зима. */
export const frozen = (s: GameState, id: RegionId) => isWinter(s) && WINTER_LANDS.includes(id);
export const ownedBy = (s: GameState, owner: string) => lands(s).filter((id) => s.regions[id].owner === owner);
/** Держава, которая сейчас ходит. */
export const me = (s: GameState): FactionId => s.players[s.current];
/** Играет ли за державу человек, который ещё в игре. */
/** Столица Романа в этом сценарии. */
export const home = (s: GameState) => CAPITAL[s.scenario];
export const isHuman = (s: GameState, f: FactionId) => s.players.includes(f) && !s.out.includes(f);
export const multiplayer = (s: GameState) => s.players.length > 1;
/** В Египетском походе флот сожжён у Абукира — дороги домой нет. */
export const fleetLost = (s: GameState) => s.flags.includes('aboukir');

/** Соседи земли в текущем сценарии. */
export function neighbors(s: GameState, id: RegionId): RegionId[] {
  const all = SCENARIO_NEIGHBORS[s.scenario][id];
  // флот сожжён: из Тулона в Египет больше не доплыть (Красное море тут ни при чём)
  if (fleetLost(s) && id === home(s)) return all.filter((n) => n !== 'egy');
  if (fleetLost(s) && id === 'egy') return all.filter((n) => n !== home(s));
  return all;
}
/** Морские пути, которые сейчас открыты. */
export const seaRoutes = (s: GameState) => scenario(s).sea.filter(([a, b]) => neighbors(s, a).includes(b));

export function income(s: GameState, f: FactionId = me(s)) {
  const mine = ownedBy(s, f);
  // другие державы людей: обычный набор с земель, без союзов Романа
  if (f !== 'R') return mine.reduce((sum, id) => sum + REGIONS[id].income, s.scenario === 'egypt' ? B.egyptBase : B.baseIncome);
  if (s.scenario === 'egypt') {
    // рекруты — с захваченных земель Востока и, пока цел флот, из Франции
    const east = mine.filter((id) => id !== home(s)).reduce((sum, id) => sum + REGIONS[id].income, 0);
    return B.egyptBase + east + (fleetLost(s) ? 0 : B.egyptConvoy);
  }
  return (
    mine.reduce((sum, id) => sum + REGIONS[id].income, B.baseIncome) +
    s.unions.reduce((sum, id) => sum + UNIONS[id].bonus, 0) +
    conquered(s, f).reduce((sum, state) => sum + STATES[state].parts.length * B.stateBonus, 0)
  );
}
/** Союз, в который входит земля. */
/** Чужие государства, которые держава взяла целиком: за каждое — бонус к рекрутам. */
export const conquered = (s: GameState, f: FactionId) =>
  Object.keys(STATES).filter((state) => STATES[state].home !== f && STATES[state].parts.every((id) => s.regions[id].owner === f));
export const unionOf = (id: RegionId): UnionId | undefined => UNION_IDS.find((u) => UNIONS[u].parts.includes(id));
/** Сколько войск земли ещё может пойти в этом ходу: если сюда пришли войска — никто; отступившие отдыхают; один отряд всегда остаётся. */
export const ready = (s: GameState, id: RegionId) =>
  s.arrived.includes(id) ? 0 : Math.max(0, Math.min(s.regions[id].troops - (s.tired[id] ?? 0), s.regions[id].troops - 1));
export const canMarch = (s: GameState, id: RegionId) =>
  s.regions[id].owner === me(s) && ready(s, id) > 0;
export const marchSize = (s: GameState, id: RegionId) => {
  const free = ready(s, id);
  // половина — от всех, кто ещё не ходил, вместе с тем отрядом, что останется
  return s.share === 'half' ? Math.min(free, Math.max(1, Math.floor((s.regions[id].troops - (s.tired[id] ?? 0)) / 2))) : free;
};
/** Сколько ходов осталось в кампании с пределом. */
export const turnsLeft = (s: GameState) => {
  const limit = scenario(s).turns;
  return limit === undefined ? null : limit - s.turn + 1;
};
export const goalsTaken = (s: GameState) => scenario(s).goals.filter((id) => s.regions[id].owner === 'R').length;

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
/** Сюжетная сцена: один раз за партию, с окном и записью в летописи. */
function scene(s: GameState, flag: keyof typeof STORY, extra = '') {
  if (s.flags.includes(flag)) return false;
  s.flags.push(flag);
  const { title, text, button } = STORY[flag];
  s.stories.push({ title, text: text + extra, button });
  if (!s.dialog) s.dialog = 'story';
  log(s, `📖 ${title}${extra ? `. ${extra.trim()}` : ''}`, 'event');
  return true;
}

function startTurn(s: GameState, first = false) {
  const recruits = income(s);
  // сюжет и события — раз за ход, у первого оставшегося игрока
  const round = s.current === s.players.findIndex((p) => !s.out.includes(p));
  Object.assign(s, { reserve: s.reserve + recruits, arrived: [], tired: {}, selected: null, viewed: null, mode: 'deploy' });
  const whose = multiplayer(s) ? ` · ${FACTIONS[me(s)].name}` : '';
  log(s, `Ход ${s.turn} · ${season(s)}${whose} · рекруты +${men(recruits)}`, 'turn');
  if (!round) return;
  if (!first && me(s) === 'R' && random(s) < B.eventChance) {
    const event = pick(s, s.scenario === 'egypt' ? EGYPT_EVENTS : EVENTS);
    s.reserve = Math.max(0, s.reserve + (event.reserve ?? 0));
    s.regions[home(s)].troops += event.capital ?? 0;
    log(s, event.text, 'event');
  }
  if (s.scenario === 'egypt') egyptTurnStory(s);
  else if (isWinter(s)) log(s, 'Зима! Поход в Россию сейчас — плохая идея…', 'bad');
  const left = turnsLeft(s);
  if (left !== null && left <= 3 && left > 0) log(s, `⏳ До отплытия во Францию ходов: ${left}.`, 'bad');
}

/* ---------- бой ---------- */

/** byHuman: атакует человек (Роман или другая держава игрока), иначе компьютер нападает на человека. */
function battle(s: GameState, attackers: number, defenders: number, byHuman: boolean, fortress = 1) {
  const attack = attackers * luck(s) * (byHuman ? B.attackBonus : 1);
  const defense = defenders * luck(s) * B.defenderEdge * (byHuman ? 1 : B.defenseBonus) * fortress;
  if (attack > defense) {
    return { won: true as const, left: Math.max(1, attackers - Math.round(attackers * (defense / attack) * B.casualties)) };
  }
  return {
    won: false as const,
    left: Math.max(1, defenders - Math.round(defenders * (attack / defense) * B.casualties)),
    retreat: Math.floor(attackers * B.retreatShare),
  };
}
/** Крепости: Париж у Романа, Акра в Египетском походе. */
function fortress(s: GameState, id: RegionId, attacker: FactionId) {
  if (attacker !== 'R' && id === home(s)) return B.capitalBonus;
  if (attacker === 'R' && s.scenario === 'egypt' && id === 'syr') return B.acreBonus;
  return 1;
}

function attack(s: GameState, from: RegionId, to: RegionId) {
  const f = me(s);
  const roman = f === 'R';
  const source = s.regions[from];
  const target = s.regions[to];
  const { name } = REGIONS[to];
  let army = marchSize(s, from);
  source.troops -= army;

  if (s.scenario === 'egypt' && from === 'egy' && to === 'pal') {
    const lost = Math.ceil(army * B.sinaiLoss);
    army -= lost;
    log(s, `🏜️ Синайская пустыня: жара и жажда. Потери по дороге: ${men(lost)}.`, 'bad');
  }
  if (frozen(s, to)) {
    const lost = Math.ceil(army * B.winterLoss);
    army -= lost;
    log(s, `❄️ Русская зима! Потери ${roman ? 'армии Романа' : `армии: ${FACTIONS[f].name}`} по дороге: ${men(lost)}.`, 'bad');
    if (army < 1) return log(s, 'До Москвы никто не дошёл…', 'bad');
  }

  const result = battle(s, army, target.troops, true, fortress(s, to, f));
  if (!result.won) {
    target.troops = result.left;
    source.troops += result.retreat;
    s.tired[from] = (s.tired[from] ?? 0) + result.retreat;
    log(s, `💥 Поражение у «${name}». Вернулось солдат: ${men(result.retreat)}. ${roman ? 'Роман хмурится.' : FACTIONS[f].name + ' отступает.'}`, 'bad');
    if (roman && s.scenario === 'egypt' && to === 'syr') scene(s, 'acre');
    return notify(s, `💥 Отступаем от «${name}»`);
  }
  const victim = target.owner;
  s.regions[to] = { owner: f, troops: result.left };
  s.arrived.push(to);
  if (roman) s.wins++;
  if (roman) {
    log(s, `⚔️ Победа! «${name}» под властью Романа (осталось ${men(result.left)}). ${pick(s, VICTORY_QUOTES)}`, 'good');
    notify(s, `⚔️ «${name}» под властью Романа!`, [20, 40, 20]);
  } else {
    log(s, `⚔️ ${FACTIONS[f].name} берёт «${name}» (осталось ${men(result.left)}).`, 'good');
    notify(s, `⚔️ ${FACTIONS[f].name} берёт «${name}»!`, [20, 40, 20]);
  }
  if (victim !== 'NEU' && !ownedBy(s, victim).length)
    log(s, `🏳️ ${FACTIONS[victim].name}: капитуляция перед ${roman ? 'Романом' : `державой «${FACTIONS[f].name}»`}!`, 'good');
  if (roman && s.scenario === 'egypt') egyptConquest(s, to);
}

/* ---------- Египетский поход: сюжет ---------- */

function egyptConquest(s: GameState, id: RegionId) {
  if (id === 'egy' && scene(s, 'pyramids')) s.regions.egy.troops += B.pyramidsTroops;
  if (id === 'pal' && !s.flags.includes('jaffa')) {
    const lost = Math.min(s.regions.pal.troops - 1, Math.ceil(s.regions.pal.troops * B.jaffaPlague));
    s.regions.pal.troops -= lost;
    scene(s, 'jaffa', `\n\nЧума унесла солдат: ${men(lost)}.`);
  }
}

function egyptTurnStory(s: GameState) {
  // Абукир: на следующий ход после Пирамид британцы сжигают флот
  if (s.flags.includes('pyramids')) scene(s, 'aboukir');
  if (s.turn >= 4 && s.regions.egy.owner === 'R' && scene(s, 'rosetta')) s.reserve += 2;
  // турецкий десант у Абукира
  if (s.turn === B.landingTurn && !s.flags.includes('landing')) {
    const egy = s.regions.egy;
    if (egy.owner !== 'R') return;
    const result = battle(s, B.landingTroops, egy.troops, false);
    egy.troops = result.left;
    if (result.won) {
      egy.owner = 'OTT';
      scene(s, 'landing', '\n\nДесант взял Египет. Отбей его!');
    } else {
      scene(s, 'landing', `\n\nДесант сброшен в море. В Египте осталось солдат: ${men(egy.troops)}.`);
    }
  }
}

/* ---------- ход игрока ---------- */

function tap(s: GameState, id: RegionId) {
  if (!lands(s).includes(id)) return;
  const region = s.regions[id];
  const own = region.owner === me(s);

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
      notify(s, '⚔️ Рекруты на местах — в поход!', [10]);
    }
    return;
  }

  if (!s.selected) {
    if (canMarch(s, id)) return void Object.assign(s, { selected: id, viewed: null });
    if (own) notify(s, s.regions[id].troops < 2 ? 'Нужно больше 1 солдата' : s.arrived.includes(id) ? 'Сюда только что пришли войска, дальше — на следующем ходу' : 'Эти войска уже ходили в этом ходу');
    return void (s.viewed = id);
  }
  if (id === s.selected) return void (s.selected = null);
  if (!neighbors(s, s.selected).includes(id)) {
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
    s.arrived.push(id);
    return log(s, `Переброска войск (${men(n)}): ${REGIONS[from].name} → ${REGIONS[id].name}.`);
  }
  attack(s, from, id);
  updateUnions(s);
  checkVictory(s);
}

function win(s: GameState, f: FactionId) {
  Object.assign(s, { over: true, winner: f, dialog: 'victory', stories: [], selected: null, viewed: null });
  if (multiplayer(s)) log(s, `🏆 Победа: ${FACTIONS[f].name}!`, 'good');
}

function checkVictory(s: GameState) {
  if (s.over) return;
  const f = me(s);
  // Роман берёт цели сценария; в Европе любая держава игрока может взять все земли
  const goals = f === 'R' || s.scenario === 'europe' ? scenario(s).goals : [];
  if (goals.length && goals.every((id) => s.regions[id].owner === f)) return win(s, f);
  checkOut(s);
}

/** Игра на нескольких: державы без земель выбывают, последняя оставшаяся побеждает. */
function checkOut(s: GameState) {
  if (!multiplayer(s) || s.over) return;
  for (const f of s.players) {
    if (s.out.includes(f) || ownedBy(s, f).length) continue;
    s.out.push(f);
    log(s, `☠️ ${FACTIONS[f].name} выбывает из игры.`, 'bad');
  }
  const left = s.players.filter((f) => !s.out.includes(f));
  if (left.length === 1) win(s, left[0]);
  else if (!left.length) Object.assign(s, { over: true, dialog: 'defeat', ending: 'waterloo' });
}

/** Провозглашает союзы, чьи земли все у Романа, и распускает те, что развалились. */
function updateUnions(s: GameState) {
  if (s.scenario !== 'europe') return;
  for (const id of UNION_IDS) {
    const { name, parts, bonus } = UNIONS[id];
    const whole = parts.every((p) => s.regions[p].owner === 'R');
    const formed = s.unions.includes(id);
    if (whole && !formed) {
      s.unions.push(id);
      log(s, `🦅 Провозглашено «${name}»! Каждый ход +${men(bonus)} рекрутов, пока все его земли у Романа.`, 'good');
      notify(s, `🦅 ${name}!`, [30, 60, 30, 60, 30]);
    } else if (!whole && formed) {
      s.unions = s.unions.filter((u) => u !== id);
      log(s, `💔 «${name}» распалось: часть его земель потеряна.`, 'bad');
    }
  }
}

/* ---------- ход противников ---------- */

function enemiesTurn(s: GameState) {
  const at = (id: RegionId) => s.regions[id];
  const coalition = s.scenario === 'europe' && s.turn % B.coalitionEvery === 0;
  if (coalition) {
    s.coalitions++;
    log(s, `📜 Образована ${s.coalitions}-я коалиция против Романа! Враги получают подкрепления.`, 'bad');
  }

  const human = (id: RegionId) => isHuman(s, at(id).owner);
  for (const faction of scenario(s).ai) {
    if (s.players.includes(faction)) continue;
    const mine = ownedBy(s, faction);
    if (!mine.length) continue;
    const border = mine.filter((id) => neighbors(s, id).some(human));
    const pool = border.length ? border : [...mine];
    // коалиция: подкрепления на три самые слабые приграничные земли (земель стало больше — не на каждую)
    if (coalition) for (const id of [...pool].sort((x, y) => at(x).troops - at(y).troops).slice(0, 3)) at(id).troops += B.coalitionTroops;

    let recruits = Math.ceil(mine.reduce((sum, id) => sum + REGIONS[id].income, 0) * (s.scenario === 'egypt' ? B.egyptAiIncome : B.aiIncome)) + (faction === 'GBR' ? 1 : 0);
    while (recruits-- > 0) {
      pool.sort((a, b) => at(a).troops - at(b).troops);
      at(pool[0]).troops++;
    }

    for (const id of mine) {
      const army = at(id);
      if (army.troops < 4) continue;
      const targetId = neighbors(s, id)
        .filter(human)
        .sort((a, b) => at(a).troops - at(b).troops)[0];
      if (!targetId) continue;
      const target = at(targetId);
      const ratio = targetId === home(s) ? B.aiCapitalRatio : B.aiAttackRatio;
      const chance = s.scenario === 'egypt' ? B.egyptAiAttackChance : B.aiAttackChance;
      if (army.troops <= target.troops * ratio + 2 || random(s) >= chance) continue;

      const n = army.troops - 1;
      army.troops = 1;
      const defender = target.owner;
      const held = target.troops;
      const result = battle(s, n, target.troops, false, fortress(s, targetId, faction));
      target.troops = result.left;
      const whom = defender === 'R' ? 'Романа' : `державы «${FACTIONS[defender].name}»`;
      if (result.won) {
        target.owner = faction;
        log(s, `🔥 ${FACTIONS[faction].name}: «${REGIONS[targetId].name}» отбита у ${whom}!`, 'bad');
      } else {
        army.troops += result.retreat;
        log(s, `🛡️ ${FACTIONS[faction].name}: атака на «${REGIONS[targetId].name}» отбита, ${defender === 'R' ? 'Роман' : FACTIONS[defender].name} выстоял, но потерял солдат: ${men(held - result.left)}.`, 'good');
      }
      break; // не больше одной атаки за ход
    }
  }

  for (const id of lands(s)) {
    const land = at(id);
    if (land.owner === 'NEU' && s.turn % B.neutralEvery === 0) land.troops++;
    // слишком большие вражеские армии голодают
    if (!isHuman(s, land.owner) && land.troops > B.supplyLimit) land.troops -= Math.ceil((land.troops - B.supplyLimit) * B.starvation);
  }
}

/** Где копятся нераспределённые рекруты державы. */
function camp(s: GameState, f: FactionId): RegionId | undefined {
  // Роман: во Франции или, после Абукира, в первой земле Востока
  if (f === 'R' && s.scenario === 'egypt' && fleetLost(s)) return scenario(s).goals.find((id) => s.regions[id].owner === 'R');
  const capital = f === 'R' ? home(s) : CAPITALS[f];
  if (capital && s.regions[capital].owner === f) return capital;
  return f === 'R' ? home(s) : ownedBy(s, f)[0];
}

/** Конец партии для Романа: в одиночной игре — поражение, на нескольких — Роман выбывает. */
function romanFalls(s: GameState, ending: string) {
  const done = { over: true, dialog: 'defeat' as const, ending, selected: null, viewed: null };
  if (!multiplayer(s)) return void Object.assign(s, done);
  // в Египте выживший султан побеждает, если за него играет человек
  if (s.scenario === 'egypt' && isHuman(s, 'OTT')) return void (Object.assign(s, done), win(s, 'OTT'));
  if (ending === 'brumaire') return void Object.assign(s, done);
  for (const id of ownedBy(s, 'R')) s.regions[id].owner = 'NEU';
  log(s, `☠️ Империя Романа пала.`, 'bad');
  checkOut(s);
}

function endTurn(s: GameState) {
  const f = me(s);
  if (s.reserve > 0) {
    const where = camp(s, f);
    if (where) {
      s.regions[where].troops += s.reserve;
      log(s, `Нераспределённые рекруты (${men(s.reserve)}) ушли в «${REGIONS[where].name}».`);
    }
    s.reserve = 0;
  }
  // следующий игрок в этом же ходу
  const next = s.players.findIndex((p, i) => i > s.current && !s.out.includes(p));
  if (next !== -1) {
    s.current = next;
    return startTurn(s);
  }
  enemiesTurn(s);
  updateUnions(s);
  checkOut(s);
  if (s.over) return;
  const capital = s.regions[home(s)];
  if (isHuman(s, 'R') && capital.owner !== 'R') {
    if (s.elbaUsed) romanFalls(s, 'waterloo');
    else {
      s.elbaUsed = true;
      s.dialog = 'elba';
      s.regions[home(s)] = { owner: 'R', troops: Math.max(B.elbaTroops, capital.troops) };
    }
    if (s.over) return;
  }
  if (s.scenario === 'egypt') {
    // армия Востока погибла: после Абукира подкреплений нет
    if (isHuman(s, 'R') && fleetLost(s) && goalsTaken(s) === 0) romanFalls(s, 'desert');
    else if (turnsLeft(s) === 1) romanFalls(s, 'brumaire');
    if (s.over) return;
  }
  s.turn++;
  s.current = s.players.findIndex((p) => !s.out.includes(p));
  startTurn(s);
}

/* ---------- вход ---------- */

export function newGame(seed: number, id: ScenarioId = 'europe', players: FactionId[] = ['R']): GameState {
  const regions = startingRegions();
  Object.assign(regions, structuredClone(SCENARIOS[id].start ?? {}));
  const s: GameState = {
    scenario: id,
    players,
    current: 0,
    out: [],
    winner: null,
    flags: [],
    stories: [],
    ending: null,
    seed,
    regions,
    turn: 1,
    reserve: 0,
    mode: 'deploy',
    step: 1,
    share: 'all',
    selected: null,
    viewed: null,
    arrived: [],
    tired: {},
    rev: REV,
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
  log(s, id === 'egypt' ? 'Тулон, 1798. Роман смотрит на карту и шепчет: «Египет…»' : 'Весна 1803 года. Роман коронован императором, Европа на пороге войны.', 'event');
  return s;
}

/** Чистая функция: старое состояние не меняется. */
export function reduce(state: GameState, action: Action): GameState {
  if (action.type === 'new') return newGame(action.seed, action.scenario, action.players);
  if (state.over && action.type !== 'closeDialog') return state;
  const s = structuredClone(state);
  switch (action.type) {
    case 'tap':
      tap(s, action.region);
      break;
    case 'deselect':
      Object.assign(s, { selected: null, viewed: null });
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
      // следующая сюжетная сцена, если их несколько
      if (s.dialog === 'story') s.stories.shift();
      s.dialog = s.stories.length && !s.over ? 'story' : null;
      break;
  }
  return s;
}

/** Из какой старой земли выросла новая провинция (до раздела на 60 земель). */
const PARENT: Record<string, string> = {
  orl: 'fra', pic: 'fra', loi: 'fra', lan: 'fra', prv: 'fra', lyo: 'fra', nmd: 'fra', bre: 'fra', gui: 'fra', blg: 'fra', rhl: 'fra', als: 'fra', bur: 'fra', pie: 'fra',
  wsx: 'gbr', mid: 'gbr', nen: 'gbr', wls: 'gbr', sco: 'gbr', irl: 'gbr', uls: 'irl', mun: 'irl',
  sar: 'pie', ven: 'ita', flo: 'ita', rom: 'ita',
  opo: 'por', ale: 'por', mor: 'boh', svk: 'hun', tra: 'hun', ega: 'apl', boh: 'aut', hun: 'aut', ill: 'aut', buk: 'apl',
  bul: 'bal', gre: 'bal', ser: 'bal', bos: 'bal', alb: 'bal', wal: 'bal', mol: 'bal',
  mes: 'ott', ana: 'ott', arm: 'ott', and: 'spa', cat: 'spa', ara: 'spa', gal: 'spa', ocs: 'spa', ext: 'spa', val: 'ara',
  nor: 'den', ber: 'nor', tro: 'nor', ice: 'den', got: 'swe', sve: 'swe', nrl: 'swe', fin: 'swe', sav: 'fin', oul: 'fin',
  apu: 'nap', cal: 'nap', sic: 'nap',
  pom: 'pru', sil: 'pru', wpr: 'pru', epr: 'pru', spb: 'rus', arh: 'spb', vol: 'rus', don: 'rus', ura: 'rus', lev: 'ukr', slo: 'ukr', nov: 'ukr', vit: 'bel',
  wes: 'rhe', thu: 'rhe', bad: 'rhe', wur: 'rhe', mec: 'han', frk: 'bav',
};

/** Старые партии (сохранение или комната на сервере) на новой карте: новые провинции достаются хозяину старой земли. */
const REV = 1;
/** Португалия раньше была записана за Британией, Швеция — за нейтралами: в старых партиях возвращаем им свои земли. */
function freeNewPowers(s: GameState): GameState {
  const was: [keyof typeof STATES, FactionId, FactionId][] = [['POR', 'GBR', 'POR'], ['SWE', 'NEU', 'SWE']];
  const regions = { ...s.regions };
  if (s.scenario === 'europe')
    for (const [state, from, to] of was)
      for (const id of STATES[state].parts) if (regions[id].owner === from && !s.players.includes(from)) regions[id] = { ...regions[id], owner: to };
  return { ...s, regions, rev: REV };
}
export function migrate(old: GameState): GameState {
  const s = withNewLands(old);
  return (s.rev ?? 0) < REV ? freeNewPowers(s) : s;
}
function withNewLands(s: GameState): GameState {
  // раньше тут было число пришедших войск по землям или ничего
  if (!Array.isArray(s.arrived)) s = { ...s, arrived: Object.keys(s.arrived ?? {}) as RegionId[], tired: {} };
  if (REGION_IDS.every((id) => s.regions[id])) return s;
  const old = s.regions as Record<string, RegionState>;
  const start = startingRegions();
  const regions = {} as Record<RegionId, RegionState>;
  for (const id of REGION_IDS) {
    // предок может и сам появиться после раздела: Моравия — из Богемии, а та — из Австрии
    let from: string | undefined = id;
    while (from && !old[from]) from = PARENT[from];
    const parent = from ? old[from] : undefined;
    // войска старой земли остаются на ней; у исчезнувших земель (Балканы, Германия) их забирает первая наследница
    const heir = !old[id] && (id === 'bul' || id === 'wes');
    regions[id] = parent ? { owner: parent.owner, troops: old[id] || heir ? parent.troops : start[id].troops } : start[id];
  }
  // Египетский поход раньше начинался во «Франции», теперь — в Провансе: армия переходит туда
  if (s.scenario === 'egypt' && !old.prv && old.fra) regions.prv = { ...old.fra };
  return { ...s, regions, selected: null, viewed: null };
}
