import { BALANCE as B, CAPITAL, FACTIONS, REGIONS, SCENARIO_NEIGHBORS, SCENARIOS, SEASONS, startingRegions, UNION_IDS, UNIONS } from './data';
import { EGYPT_EVENTS, EVENTS, STORY, VICTORY_QUOTES } from './texts';
import type { Action, GameState, LogKind, RegionId, ScenarioId, UnionId } from './types';

/* ---------- чтение состояния ---------- */

export const scenario = (s: GameState) => SCENARIOS[s.scenario];
export const lands = (s: GameState) => scenario(s).lands;
export const season = (s: GameState) => SEASONS[(s.turn - 1) % 4];
export const isWinter = (s: GameState) => (s.turn - 1) % 4 === 3;
export const ownedBy = (s: GameState, owner: string) => lands(s).filter((id) => s.regions[id].owner === owner);
/** В Египетском походе флот сожжён у Абукира — дороги домой нет. */
export const fleetLost = (s: GameState) => s.flags.includes('aboukir');

/** Соседи земли в текущем сценарии. */
export function neighbors(s: GameState, id: RegionId): RegionId[] {
  const all = SCENARIO_NEIGHBORS[s.scenario][id];
  // флот сожжён: из Франции в Египет больше не доплыть (Красное море тут ни при чём)
  if (fleetLost(s) && id === 'fra') return all.filter((n) => n !== 'egy');
  if (fleetLost(s) && id === 'egy') return all.filter((n) => n !== 'fra');
  return all;
}
/** Морские пути, которые сейчас открыты. */
export const seaRoutes = (s: GameState) => scenario(s).sea.filter(([a, b]) => neighbors(s, a).includes(b));

export function income(s: GameState) {
  const mine = ownedBy(s, 'R');
  if (s.scenario === 'egypt') {
    // рекруты — с захваченных земель Востока и, пока цел флот, из Франции
    const east = mine.filter((id) => id !== 'fra').reduce((sum, id) => sum + REGIONS[id].income, 0);
    return B.egyptBase + east + (fleetLost(s) ? 0 : B.egyptConvoy);
  }
  return (
    mine.reduce((sum, id) => sum + REGIONS[id].income, B.baseIncome) + s.unions.reduce((sum, id) => sum + UNIONS[id].bonus, 0)
  );
}
/** Союз, в который входит земля. */
export const unionOf = (id: RegionId): UnionId | undefined => UNION_IDS.find((u) => UNIONS[u].parts.includes(id));
export const canMarch = (s: GameState, id: RegionId) =>
  s.regions[id].owner === 'R' && s.regions[id].troops > 1 && !s.acted.includes(id);
export const marchSize = (s: GameState, id: RegionId) => {
  const { troops } = s.regions[id];
  return s.share === 'half' ? Math.max(1, Math.floor(troops / 2)) : troops - 1;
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
  Object.assign(s, { reserve: s.reserve + recruits, acted: [], selected: null, viewed: null, mode: 'deploy' });
  log(s, `Ход ${s.turn} · ${season(s)} · рекруты +${recruits}`, 'turn');
  if (!first && random(s) < B.eventChance) {
    const event = pick(s, s.scenario === 'egypt' ? EGYPT_EVENTS : EVENTS);
    s.reserve = Math.max(0, s.reserve + (event.reserve ?? 0));
    s.regions[CAPITAL].troops += event.capital ?? 0;
    log(s, event.text, 'event');
  }
  if (s.scenario === 'egypt') egyptTurnStory(s);
  else if (isWinter(s)) log(s, 'Зима! Поход в Россию сейчас — плохая идея…', 'bad');
  const left = turnsLeft(s);
  if (left !== null && left <= 3 && left > 0) log(s, `⏳ До отплытия во Францию ходов: ${left}.`, 'bad');
}

/* ---------- бой ---------- */

function battle(s: GameState, attackers: number, defenders: number, byRoman: boolean, fortress = 1) {
  const attack = attackers * luck(s) * (byRoman ? B.attackBonus : 1);
  const defense = defenders * luck(s) * B.defenderEdge * (byRoman ? 1 : B.defenseBonus) * fortress;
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
function fortress(s: GameState, id: RegionId, byRoman: boolean) {
  if (!byRoman && id === CAPITAL) return B.capitalBonus;
  if (byRoman && s.scenario === 'egypt' && id === 'syr') return B.acreBonus;
  return 1;
}

function attack(s: GameState, from: RegionId, to: RegionId) {
  const source = s.regions[from];
  const target = s.regions[to];
  const { name } = REGIONS[to];
  let army = marchSize(s, from);
  source.troops -= army;
  s.acted.push(from);

  if (s.scenario === 'egypt' && from === 'egy' && to === 'pal') {
    const lost = Math.ceil(army * B.sinaiLoss);
    army -= lost;
    log(s, `🏜️ Синайская пустыня: жара и жажда. Потери по дороге: ${lost}.`, 'bad');
  }
  if (to === 'rus' && isWinter(s)) {
    const lost = Math.ceil(army * B.winterLoss);
    army -= lost;
    log(s, `❄️ Русская зима! Потери армии Романа по дороге: ${lost}.`, 'bad');
    if (army < 1) return log(s, 'До Москвы никто не дошёл…', 'bad');
  }

  const result = battle(s, army, target.troops, true, fortress(s, to, true));
  if (!result.won) {
    target.troops = result.left;
    source.troops += result.retreat;
    log(s, `💥 Поражение у «${name}». Вернулось солдат: ${result.retreat}. Роман хмурится.`, 'bad');
    if (s.scenario === 'egypt' && to === 'syr') scene(s, 'acre');
    return notify(s, `💥 Отступаем от «${name}»`);
  }
  const victim = target.owner;
  s.regions[to] = { owner: 'R', troops: result.left };
  s.acted.push(to);
  s.wins++;
  log(s, `⚔️ Победа! «${name}» под властью Романа (осталось ${result.left}). ${pick(s, VICTORY_QUOTES)}`, 'good');
  notify(s, `⚔️ «${name}» под властью Романа!`, [20, 40, 20]);
  if (victim !== 'NEU' && !ownedBy(s, victim).length) log(s, `🏳️ ${FACTIONS[victim].name}: капитуляция перед Романом!`, 'good');
  if (s.scenario === 'egypt') egyptConquest(s, to);
}

/* ---------- Египетский поход: сюжет ---------- */

function egyptConquest(s: GameState, id: RegionId) {
  if (id === 'egy' && scene(s, 'pyramids')) s.regions.egy.troops += B.pyramidsTroops;
  if (id === 'pal' && !s.flags.includes('jaffa')) {
    const lost = Math.min(s.regions.pal.troops - 1, Math.ceil(s.regions.pal.troops * B.jaffaPlague));
    s.regions.pal.troops -= lost;
    scene(s, 'jaffa', `\n\nЧума унесла солдат: ${lost}.`);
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
      scene(s, 'landing', `\n\nДесант сброшен в море. В Египте осталось солдат: ${egy.troops}.`);
    }
  }
}

/* ---------- ход игрока ---------- */

function tap(s: GameState, id: RegionId) {
  if (!lands(s).includes(id)) return;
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
    s.acted.push(from, id);
    return log(s, `Переброска войск (${n}): ${REGIONS[from].name} → ${REGIONS[id].name}.`);
  }
  attack(s, from, id);
  updateUnions(s);
  checkVictory(s);
}

function checkVictory(s: GameState) {
  if (s.over || goalsTaken(s) < scenario(s).goals.length) return;
  Object.assign(s, { over: true, dialog: 'victory', stories: [] });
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
      log(s, `🦅 Провозглашено «${name}»! Каждый ход +${bonus} рекрутов, пока все его земли у Романа.`, 'good');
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

  for (const faction of scenario(s).ai) {
    const mine = ownedBy(s, faction);
    if (!mine.length) continue;
    const border = mine.filter((id) => neighbors(s, id).some((n) => at(n).owner === 'R'));
    const pool = border.length ? border : [...mine];
    if (coalition) for (const id of pool) at(id).troops += B.coalitionTroops;

    let recruits = Math.ceil(mine.reduce((sum, id) => sum + REGIONS[id].income, 0) * B.aiIncome) + (faction === 'GBR' ? 1 : 0);
    while (recruits-- > 0) {
      pool.sort((a, b) => at(a).troops - at(b).troops);
      at(pool[0]).troops++;
    }

    for (const id of mine) {
      const army = at(id);
      if (army.troops < 4) continue;
      const targetId = neighbors(s, id)
        .filter((n) => at(n).owner === 'R')
        .sort((a, b) => at(a).troops - at(b).troops)[0];
      if (!targetId) continue;
      const target = at(targetId);
      const ratio = targetId === CAPITAL ? B.aiCapitalRatio : B.aiAttackRatio;
      const chance = s.scenario === 'egypt' ? B.egyptAiAttackChance : B.aiAttackChance;
      if (army.troops <= target.troops * ratio + 2 || random(s) >= chance) continue;

      const n = army.troops - 1;
      army.troops = 1;
      const result = battle(s, n, target.troops, false, fortress(s, targetId, false));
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

  for (const id of lands(s)) {
    const land = at(id);
    if (land.owner === 'NEU' && s.turn % 2 === 0) land.troops++;
    // слишком большие вражеские армии голодают
    if (land.owner !== 'R' && land.troops > B.supplyLimit) land.troops -= Math.ceil((land.troops - B.supplyLimit) * B.starvation);
  }
}

function endTurn(s: GameState) {
  if (s.reserve > 0) {
    // рекруты остаются там, где армия: во Франции или, после Абукира, в первой земле Востока
    const camp = s.scenario === 'egypt' && fleetLost(s) ? scenario(s).goals.find((id) => s.regions[id].owner === 'R') : CAPITAL;
    if (camp) {
      s.regions[camp].troops += s.reserve;
      log(s, `Нераспределённые рекруты (${s.reserve}) ушли в «${REGIONS[camp].name}».`);
    }
    s.reserve = 0;
  }
  enemiesTurn(s);
  updateUnions(s);
  const capital = s.regions[CAPITAL];
  if (capital.owner !== 'R') {
    if (s.elbaUsed) return void Object.assign(s, { over: true, dialog: 'defeat', ending: 'waterloo', selected: null, viewed: null });
    s.elbaUsed = true;
    s.dialog = 'elba';
    s.regions[CAPITAL] = { owner: 'R', troops: Math.max(B.elbaTroops, capital.troops) };
  }
  if (s.scenario === 'egypt') {
    // армия Востока погибла: после Абукира подкреплений нет
    if (fleetLost(s) && goalsTaken(s) === 0)
      return void Object.assign(s, { over: true, dialog: 'defeat', ending: 'desert', selected: null, viewed: null });
    if (turnsLeft(s) === 1) return void Object.assign(s, { over: true, dialog: 'defeat', ending: 'brumaire', selected: null, viewed: null });
  }
  s.turn++;
  startTurn(s);
}

/* ---------- вход ---------- */

export function newGame(seed: number, id: ScenarioId = 'europe'): GameState {
  const regions = startingRegions();
  Object.assign(regions, structuredClone(SCENARIOS[id].start ?? {}));
  const s: GameState = {
    scenario: id,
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
  log(s, id === 'egypt' ? 'Тулон, 1798. Роман смотрит на карту и шепчет: «Египет…»' : 'Роман коронован императором! Европа трепещет.', 'event');
  return s;
}

/** Чистая функция: старое состояние не меняется. */
export function reduce(state: GameState, action: Action): GameState {
  if (action.type === 'new') return newGame(action.seed, action.scenario);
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
      // следующая сюжетная сцена, если их несколько
      if (s.dialog === 'story') s.stories.shift();
      s.dialog = s.stories.length && !s.over ? 'story' : null;
      break;
  }
  return s;
}
