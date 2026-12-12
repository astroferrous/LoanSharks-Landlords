'use strict';
// Reads the four published tabs (Teams, Bounties, Board, Roll Log) and builds the game.
// With no sheet links in js/config.js, it uses the sample game from js/demo.js instead.

const LIVE = Object.values(EVENT.sheets).every(Boolean);
const CACHE_KEY = 'landlords-v1:' + Object.values(EVENT.sheets).join('|');
const norm = value => String(value ?? '').toLowerCase().replace(/[^a-z0-9]/g, '');
const num = text => { const n = parseFloat(String(text ?? '').replace(/,/g, '')); return Number.isFinite(n) ? n : 0; };

// ---------------------------------------------------------------- fetching
// Every tab is read as CSV. A "Web page" (pubhtml) link from js/config.js is turned into
// the same tab's CSV link (/pub?gid=...&single=true&output=csv), which Google serves to any site.
function tabURL(link) {
  const url = new URL(link);
  if (url.pathname.endsWith('/pubhtml')) url.pathname = url.pathname.replace(/\/pubhtml$/, '/pub');
  if (url.pathname.endsWith('/pub')) {
    url.searchParams.set('single', 'true');
    url.searchParams.set('output', 'csv');
    url.searchParams.delete('headers');
  }
  url.searchParams.set('_refresh', Date.now().toString());
  return url;
}
// Splits CSV text into rows of trimmed cells. Quoted cells may hold commas, quotes ("") and line breaks.
function csvRows(text) {
  const rows = [];
  let row = [], cell = '', quoted = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (quoted) {
      if (ch === '"' && text[i + 1] === '"') { cell += '"'; i++; }
      else if (ch === '"') quoted = false;
      else cell += ch;
    } else if (ch === '"') quoted = true;
    else if (ch === ',') { row.push(cell.trim()); cell = ''; }
    else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && text[i + 1] === '\n') i++;
      row.push(cell.trim()); rows.push(row); row = []; cell = '';
    } else cell += ch;
  }
  if (cell || row.length) { row.push(cell.trim()); rows.push(row); }
  return rows;
}
async function fetchCSV(url) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 20000);
  try {
    const response = await fetch(url, { credentials: 'omit', cache: 'no-store', signal: controller.signal });
    if (!response.ok) throw Error('Google returned HTTP ' + response.status + '.');
    const text = await response.text();
    if (/^\s*</.test(text)) throw Error('Google sent a web page instead of the tab\'s data. Check the tab is published.');
    return csvRows(text);
  } finally {
    clearTimeout(timer);
  }
}

// ---------------------------------------------------------------- parsing
function findHeader(rows, needed, tab) {
  const index = rows.findIndex(row => needed.every(name => row.some(cell => norm(cell) === name)));
  if (index < 0) throw Error('The published ' + tab + ' tab is missing its header row.');
  const headers = rows[index].map(norm);
  const col = name => headers.indexOf(name);
  return { index, col, get: (row, name) => (col(name) < 0 ? '' : String(row[col(name)] ?? '').trim()) };
}
function parseTeams(rows) {
  const h = findHeader(rows, ['team', 'captain'], 'Teams');
  const teams = [];
  for (const row of rows.slice(h.index + 1)) {
    const name = h.get(row, 'team');
    if (!name) continue;
    teams.push({ name, captain: h.get(row, 'captain'), crew: h.get(row, 'crew').split(/[,;\n]/).map(s => s.trim()).filter(Boolean) });
  }
  if (teams.length < 2) throw Error('The Teams tab needs at least two teams.');
  return teams;
}
function parseBounties(rows, teams) {
  const h = findHeader(rows, ['task', 'rolls'], 'Bounties');
  const tasks = [];
  for (const row of rows.slice(h.index + 1)) {
    const name = h.get(row, 'task');
    if (!name) continue;
    tasks.push({
      name,
      category: h.get(row, 'category') || 'Bounties',
      details: h.get(row, 'details'),
      rolls: num(h.get(row, 'rolls')),
      limit: num(h.get(row, 'limit')) || 1,
      icon: h.get(row, 'icon'),
      claims: teams.map(t => num(h.get(row, norm(t.name)))),
    });
  }
  return tasks;
}
function parseBoard(rows) {
  const h = findHeader(rows, ['space', 'name', 'type'], 'Board');
  const board = [];
  for (const row of rows.slice(h.index + 1)) {
    const name = h.get(row, 'name');
    if (!name || h.get(row, 'space') === '') continue;
    board.push({
      index: board.length, name,
      group: h.get(row, 'group'),
      type: h.get(row, 'type').toLowerCase(),
      value: num(h.get(row, 'value')),
      claim: h.get(row, 'claim'),
      upgrade: h.get(row, 'upgrade'),
      icon: h.get(row, 'icon'),
      owner: h.get(row, 'owner'),
      upgrades: Math.min(MAX_UPGRADES, Math.max(0, Math.floor(num(h.get(row, 'upgrades'))))),
    });
  }
  if (board.length < 12) throw Error('The Board tab needs its spaces.');
  if (board.filter(s => s.type === 'jail').length !== 1) throw Error('The Board tab needs exactly one jail space.');
  return board;
}
function parseLog(rows) {
  const h = findHeader(rows, ['team', 'dice', 'points'], 'Roll Log');
  const log = [];
  for (const row of rows.slice(h.index + 1)) {
    const team = h.get(row, 'team');
    if (!team) continue;
    log.push({
      number: num(h.get(row, '')) || log.length + 1,
      time: h.get(row, 'time'), team,
      dice: h.get(row, 'dice'),
      from: h.get(row, 'from'), to: h.get(row, 'to'),
      space: h.get(row, 'space'), what: h.get(row, 'whathappened'),
      points: num(h.get(row, 'points')),
      other: h.get(row, 'otherteam'), otherPoints: num(h.get(row, 'otherpoints')),
      bonus: num(h.get(row, 'bonusrolls')),
      jail: h.get(row, 'jail'), cards: h.get(row, 'cards'), pile: h.get(row, 'pile'),
    });
  }
  return log;
}

// ---------------------------------------------------------------- the game
function buildGame(raw) {
  const teams = parseTeams(raw.teams);
  const tasks = parseBounties(raw.bounties, teams);
  const board = parseBoard(raw.board);
  const log = parseLog(raw.log);
  const byName = new Map(teams.map((t, i) => [norm(t.name), i]));
  // Keep only owners and log rows that name a real team, spelled the way the Teams tab spells it.
  for (const space of board) space.owner = space.owner && byName.has(norm(space.owner)) ? teams[byName.get(norm(space.owner))].name : '';
  const rows = log.filter(r => byName.has(norm(r.team)));
  for (const row of rows) {
    row.team = teams[byName.get(norm(row.team))].name;
    if (row.other && row.other !== 'All') row.other = byName.has(norm(row.other)) ? teams[byName.get(norm(row.other))].name : '';
  }
  const names = teams.map(t => t.name);
  const totals = teamTotals(board, names, rows);
  teams.forEach((team, i) => Object.assign(team, totals[i], {
    index: i,
    colour: EVENT.colours[i % EVENT.colours.length],
    earned: tasks.reduce((sum, t) => sum + t.rolls * t.claims[i], 0),
  }));
  for (const team of teams) team.rollsLeft = team.earned + team.bonus - team.used;
  for (const space of board) {
    space.worth = spaceWorth(board, space);
    space.ownerTeam = space.owner ? teams[byName.get(norm(space.owner))] : null;
    space.set = space.owner ? groupComplete(board, space.group, space.owner) : false;
  }
  for (const row of rows) {
    row.teamObj = teams[byName.get(norm(row.team))];
    row.otherObj = row.other && row.other !== 'All' ? teams[byName.get(norm(row.other))] : null;
  }
  const standings = rankTotals(teams).map(t => teams[t.index]);
  standings.forEach((team, i) => { team.place = i + 1; });
  return {
    teams, tasks, board, log: rows, standings,
    pile: currentPile(rows),
    rollsOnOffer: tasks.reduce((sum, t) => sum + t.rolls * t.limit, 0),
  };
}

// ---------------------------------------------------------------- loading with a saved copy
function savedRaw() {
  try {
    const saved = JSON.parse(localStorage.getItem(CACHE_KEY));
    if (saved?.raw) { buildGame(saved.raw); return saved; }
  } catch {}
  return null;
}
async function loadRaw() {
  if (!LIVE) return { raw: await demoRaw(), at: null, demo: true };
  const links = [EVENT.sheets.teams, EVENT.sheets.bounties, EVENT.sheets.board, EVENT.sheets.log];
  const [teams, bounties, board, log] = await Promise.all(links.map(link => fetchCSV(tabURL(link))));
  const raw = { teams, bounties, board, log };
  buildGame(raw);   // throws if a tab is unreadable, so a bad read never replaces a good one
  const snapshot = { raw, at: new Date().toISOString() };
  try { localStorage.setItem(CACHE_KEY, JSON.stringify(snapshot)); } catch {}
  return snapshot;
}

// Calls render(game, status) now, then again on every refresh.
function watchGame(render) {
  let busy = false;
  const saved = LIVE ? savedRaw() : null;
  if (saved) render(buildGame(saved.raw), { at: saved.at, stale: true });
  async function refresh() {
    if (busy) return;
    busy = true;
    try {
      const snap = await loadRaw();
      render(buildGame(snap.raw), { at: snap.at, demo: snap.demo });
    } catch (error) {
      const fallback = savedRaw();
      render(fallback ? buildGame(fallback.raw) : null, { at: fallback?.at, error: error.message || String(error) });
    } finally {
      busy = false;
    }
  }
  refresh();
  if (LIVE) {
    setInterval(() => { if (!document.hidden) refresh(); }, EVENT.refreshSeconds * 1000);
    document.addEventListener('visibilitychange', () => { if (!document.hidden) refresh(); });
  }
  return refresh;
}
