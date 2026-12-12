'use strict';
// A sample game, used until the sheet links are filled in js/config.js.
// It builds the same rows the four published tabs would, so the whole site runs on it.
// The board and bounties come from sheet-template/board.csv and bounties.csv.
// Rolls made on the Dice Table last until the page is reloaded.

const DEMO_TEAMS = [
  ['The Varrock Syndicate', 'Aubury', 'Zaff, Horvik, Lowe, Thessalia, Baraek'],
  ['Draynor Debt Collectors', 'Count Draynor', 'Morgan, Ned, Aggie, Leela, Joe'],
  ['Falador Financiers', 'Sir Amik', 'Wayne, Flynn, Herquin, Cassie'],
  ['Ardougne Accountants', 'Ali Morrisane', 'Aemad, Kortan, Zenesha, Baraek Jr'],
];
const DEMO_PASSPHRASES = ['varrock dice', 'draynor dice', 'falador dice', 'ardougne dice'];
const LOG_HEADER = ['#', 'Time', 'Team', 'Dice', 'From', 'To', 'Space', 'What happened', 'Points', 'Other team', 'Other points', 'Bonus rolls', 'Jail', 'Cards', 'Pile'];

let demoGame = null;   // { board, tasks, claims, log } built once per page load

// Small seeded random numbers, so the sample game looks the same on every visit.
function seeded(seed) {
  return () => { seed = (seed * 1664525 + 1013904223) % 4294967296; return seed / 4294967296; };
}

async function demoSetup() {
  if (demoGame) return demoGame;
  const [boardRows, bountyRows] = await Promise.all(['sheet-template/board.csv', 'sheet-template/bounties.csv'].map(async file => {
    const response = await fetch(file, { cache: 'no-store' });
    if (!response.ok) throw Error('Couldn\'t load the sample ' + file + '.');
    return csvRows(await response.text()).filter(r => r.some(Boolean));
  }));
  const random = seeded(20261211);
  const names = DEMO_TEAMS.map(t => t[0]);
  const board = boardRows.slice(1).map((r, i) => ({
    index: i, name: r[1], group: r[2], type: r[3], value: +r[4] || 0, claim: r[5], upgrade: r[6], icon: r[7], owner: '', upgrades: 0,
  }));
  const tasks = bountyRows.slice(1);
  // Each team has claimed a few bounties.
  const claims = tasks.map(t => names.map(() => Math.floor(random() * (+t[4] + 1) * 0.7)));
  // Play 36 rolls: teams claim most unclaimed spaces they land on, and now and then upgrade one.
  const log = [];
  const start = Date.now() - 36 * 3.6e6;
  for (let n = 0; n < 36; n++) {
    const team = names[n % names.length];
    const dice = [1 + Math.floor(random() * 6), 1 + Math.floor(random() * 6)];
    const row = resolveRoll(board, names, log, team, dice, () => Math.floor(random() * SHARK_CARDS.length));
    row.number = log.length + 1;
    row.time = new Date(start + n * 3.6e6).toLocaleString([], { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });
    log.push(row);
    const space = board[row.to];
    if (space.type === 'property' && !space.owner && random() < 0.7) space.owner = team;
    if (random() < 0.25) {
      const mine = board.filter(s => s.owner === team && s.upgrades < MAX_UPGRADES);
      if (mine.length) mine[Math.floor(random() * mine.length)].upgrades++;
    }
  }
  demoGame = { board, tasks, claims, log, names };
  return demoGame;
}

async function demoRaw() {
  const g = await demoSetup();
  return {
    teams: [['Team', 'Captain', 'Crew'], ...DEMO_TEAMS],
    bounties: [['Task', 'Category', 'Details', 'Rolls', 'Limit', 'Icon', ...g.names],
      ...g.tasks.map((t, i) => [...t, ...g.claims[i].map(String)])],
    board: [['Space', 'Name', 'Group', 'Type', 'Value', 'Claim', 'Upgrade', 'Icon', 'Owner', 'Upgrades'],
      ...g.board.map(s => [String(s.index), s.name, s.group, s.type, String(s.value), s.claim, s.upgrade, s.icon, s.owner, String(s.upgrades)])],
    log: [LOG_HEADER, ...g.log.map(r => [r.number, r.time, r.team, r.dice, r.from, r.to, r.space, r.what, r.points, r.other, r.otherPoints, r.bonus, r.jail, r.cards, r.pile].map(v => String(v ?? '')))],
  };
}

// What the Apps Script would answer, worked out in the page for the sample game.
async function demoTable(request) {
  const g = await demoSetup();
  const i = DEMO_PASSPHRASES.indexOf(String(request.pass || '').trim().toLowerCase());
  if (i < 0) return { ok: false, error: 'That passphrase doesn\'t match any team.', signedOut: true };
  const team = g.names[i];
  const state = () => {
    const game = buildGame({ teams: [['Team', 'Captain', 'Crew'], ...DEMO_TEAMS],
      bounties: [['Task', 'Rolls', ...g.names], ...g.tasks.map((t, k) => [t[0], t[3], ...g.claims[k].map(String)])],
      board: [['Space', 'Name', 'Type', 'Group', 'Value', 'Owner', 'Upgrades'], ...g.board.map(s => [s.index, s.name, s.type, s.group, s.value, s.owner, s.upgrades].map(String))],
      log: [['Team', 'Dice', 'Points', 'To', 'Bonus rolls', 'Jail', 'Cards', 'Pile', 'Other team', 'Other points'],
        ...g.log.map(r => [r.team, r.dice, r.points, r.to, r.bonus, r.jail, r.cards, r.pile, r.other, r.otherPoints].map(v => String(v ?? '')))] });
    const t = game.teams[i];
    return { team, captain: DEMO_TEAMS[i][1], earned: t.earned, bonus: t.bonus, used: t.used, rollsLeft: t.rollsLeft,
      pos: t.pos, jail: t.jail, cards: t.cards, rolls: g.log.filter(r => r.team === team).slice(-10) };
  };
  if (request.action === 'login') return { ok: true, ...state() };
  if (request.action === 'roll') {
    if (state().rollsLeft <= 0) return { ok: false, error: 'No rolls left. Earn more on the Bounty Board.', ...state() };
    const dice = [1 + Math.floor(Math.random() * 6), 1 + Math.floor(Math.random() * 6)];
    const row = resolveRoll(g.board, g.names, g.log, team, dice, () => Math.floor(Math.random() * SHARK_CARDS.length));
    row.number = g.log.length + 1;
    row.time = new Date().toLocaleString([], { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });
    g.log.push(row);
    return { ok: true, roll: row, ...state() };
  }
  return { ok: false, error: 'Unknown action.' };
}
