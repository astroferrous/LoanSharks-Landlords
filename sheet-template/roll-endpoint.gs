/**
 * LoanSharks Landlords: the Dice Table endpoint.
 *
 * Lets each team's Captain roll from the website with their team's passphrase.
 * It runs inside your event sheet: it rolls the dice, works out the move with the game rules
 * (js/engine.js, copied in at the bottom of this file) and writes the result to the Roll Log.
 *
 * Setup (see the Read me tab for the full steps):
 *   1. In the event sheet: Extensions > Apps Script. Replace everything in Code.gs with this file. Save.
 *   2. Deploy > New deployment > Select type: Web app.
 *      Execute as: Me.   Who has access: Anyone.   Deploy, and allow access when Google asks.
 *   3. Copy the Web app URL (it ends in /exec) into rollUrl in js/config.js.
 * After changing this code, use Deploy > Manage deployments > Edit > Version: New version,
 * so the same URL keeps working.
 *
 * Don't edit this file directly: it is built from roll-endpoint.src.gs and js/engine.js
 * by running  python sheet-template/build_endpoint.py
 */

const SHEET_TABS = { teams: 'Teams', board: 'Board', log: 'Roll Log', captains: 'Captains' };
const LOG_COLUMNS = 15;   // #, Time, Team, Dice, From, To, Space, What happened, Points, Other team, Other points, Bonus rolls, Jail, Cards, Pile

function doGet() {
  return reply({ ok: true, service: 'landlords' });
}

function doPost(e) {
  let request;
  try {
    request = JSON.parse(e.postData.contents);
  } catch (err) {
    return reply({ ok: false, error: 'That request could not be read.' });
  }
  try {
    return reply(handle(request));
  } catch (err) {
    return reply({ ok: false, error: String((err && err.message) || err) });
  }
}

function reply(body) {
  return ContentService.createTextOutput(JSON.stringify(body)).setMimeType(ContentService.MimeType.JSON);
}

function handle(request) {
  if (request.bot && typeof botRequest === 'function') return botRequest(SpreadsheetApp.getActive(), request);   // the Discord submissions bot
  const book = SpreadsheetApp.getActive();
  const team = teamFor(book, request.pass);
  if (!team) {
    Utilities.sleep(1500);   // slows down anyone guessing passphrases
    return { ok: false, error: 'That passphrase doesn\'t match any team.', signedOut: true };
  }
  if (request.action === 'login') return Object.assign({ ok: true }, state(read(book), team));
  if (request.action === 'roll') return roll(book, team);
  return { ok: false, error: 'Unknown action.' };
}

// Passphrases ignore case and extra spaces. Returns the team name, or null.
function teamFor(book, pass) {
  const clean = value => String(value || '').trim().toLowerCase().replace(/\s+/g, ' ');
  const wanted = clean(pass);
  if (wanted.length < 6) return null;
  const sheet = book.getSheetByName(SHEET_TABS.captains);
  if (!sheet) throw Error('The sheet has no Captains tab.');
  const rows = sheet.getRange(2, 1, Math.max(1, sheet.getLastRow() - 1), 2).getDisplayValues();
  const matches = rows.filter(row => row[0] && clean(row[1]) === wanted);
  if (matches.length > 1) throw Error('Two teams share this passphrase. Ask the host to fix the Captains tab.');
  return matches.length ? String(matches[0][0]).trim() : null;
}

// Reads the teams, the board and the Roll Log, with owners spelled the way the Teams tab spells them.
function read(book) {
  const teamRows = book.getSheetByName(SHEET_TABS.teams).getRange('A2:D9').getValues()
    .filter(r => String(r[0]).trim() !== '');
  const teams = teamRows.map(r => ({ name: String(r[0]).trim(), captain: String(r[1]).trim(), earned: toNumber(r[3]) }));
  const canonical = name => { const t = teams.find(t => sameName(t.name, name)); return t ? t.name : ''; };

  const boardSheet = book.getSheetByName(SHEET_TABS.board);
  const board = boardSheet.getRange(2, 1, Math.max(1, boardSheet.getLastRow() - 1), 10).getValues()
    .filter(r => String(r[1]).trim() !== '' && String(r[0]).trim() !== '')
    .map((r, i) => ({
      index: i, name: String(r[1]).trim(), group: String(r[2]).trim(), type: String(r[3]).trim().toLowerCase(),
      value: toNumber(r[4]), owner: canonical(r[8]), upgrades: Math.min(MAX_UPGRADES, Math.max(0, Math.floor(toNumber(r[9])))),
    }));

  const logSheet = book.getSheetByName(SHEET_TABS.log);
  const last = logSheet.getLastRow();
  const log = last < 2 ? [] : logSheet.getRange(2, 1, last - 1, LOG_COLUMNS).getValues()
    .filter(r => String(r[2]).trim() !== '')
    .map(r => ({
      team: canonical(r[2]), dice: String(r[3]).trim(), from: r[4], to: r[5], space: String(r[6]), what: String(r[7]),
      points: toNumber(r[8]), other: String(r[9]).trim() === 'All' ? 'All' : canonical(r[9]), otherPoints: toNumber(r[10]),
      bonus: toNumber(r[11]), jail: r[12], cards: String(r[13]), pile: r[14],
    }))
    .filter(r => r.team);
  return { teams, board, log, last };
}

function roll(book, team) {
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(20000)) return { ok: false, error: 'The dice are busy. Try again in a moment.' };
  try {
    const game = read(book);
    const before = state(game, team);
    if (before.rollsLeft <= 0) return Object.assign({ ok: false, error: 'No rolls left. Earn more on the Bounty Board.' }, before);
    if (game.board.length !== 40) return Object.assign({ ok: false, error: 'The Board tab needs exactly 40 spaces.' }, before);

    const die = () => 1 + Math.floor(Math.random() * 6);
    const row = resolveRoll(game.board, game.teams.map(t => t.name), game.log, team, [die(), die()],
      () => Math.floor(Math.random() * SHARK_CARDS.length));

    const sheet = book.getSheetByName(SHEET_TABS.log);
    const at = Math.max(2, game.last + 1);
    if (at > sheet.getMaxRows()) sheet.insertRowsAfter(sheet.getMaxRows(), 100);
    sheet.getRange(at, 4).setNumberFormat('@');   // keep "3+4" as text, not a sum
    sheet.getRange(at, 1, 1, LOG_COLUMNS).setValues([[
      at - 1, new Date(), team, row.dice, row.from, row.to, row.space, row.what,
      row.points, row.other, row.otherPoints || '', row.bonus || '', row.jail, row.cards, row.pile,
    ]]);
    SpreadsheetApp.flush();
    game.log.push(row);
    return Object.assign({ ok: true, roll: row }, state(game, team));
  } finally {
    lock.releaseLock();
  }
}

// What a Captain may see: their team's rolls, position, held cards and latest rolls.
function state(game, team) {
  const info = game.teams.find(t => sameName(t.name, team));
  if (!info) throw Error('Team ' + team + ' is not on the Teams tab.');
  const totals = teamTotals(game.board, [info.name], game.log)[0];
  return {
    team: info.name,
    captain: info.captain,
    earned: info.earned,
    bonus: totals.bonus,
    used: totals.used,
    rollsLeft: info.earned + totals.bonus - totals.used,
    pos: totals.pos,
    jail: totals.jail,
    cards: totals.cards,
    rolls: game.log.filter(r => sameName(r.team, info.name) && r.dice).slice(-10)
      .map(r => ({ dice: r.dice, space: r.space, what: r.what })),
  };
}

// ---------------------------------------------------------------- the game rules (js/engine.js)
// LoanSharks Landlords: the game rules. The website and the sheet's Apps Script both run this file,
// so a roll works out the same way everywhere. It has no page or sheet code in it.
//
// The board is a list of spaces: { index, name, group, type, value, owner, upgrades }.
// type is one of: go, property, card, tax, jail, ge, gotojail.
// The Roll Log is a list of rows: { team, dice, from, to, points, other, otherPoints, bonus, jail, cards, pile }.
// A row with no dice is a host adjustment: only its team and points count.

const JAIL_TRIES = 3;     // a jailed team leaves on doubles, or on its third roll in jail
const MAX_UPGRADES = 2;

const SHARK_CARDS = [
  { id: 'go', text: 'Advance to Go.' },
  { id: 'jail', text: 'Caught by the guards. Go straight to Port Sarim Jail.' },
  { id: 'back3', text: 'Chased by a guard. Move back 3 spaces.' },
  { id: 'minigame', text: 'Advance to the nearest Minigame.' },
  { id: 'ge', text: 'Advance to the Grand Exchange.' },
  { id: 'roll', text: 'Lucky break: collect 1 bonus roll.' },
  { id: 'collect', text: 'Loan repaid: collect 2 points from every other team.' },
  { id: 'interest', text: 'Interest due: pay 3 points into the Grand Exchange pile.' },
  { id: 'pass', text: 'Get out of jail free. Kept until you need it.' },
  { id: 'shield', text: 'Rent shield: your next rent is waived. Kept until you need it.' },
  { id: 'drop', text: 'Big drop: collect 5 points.' },
  { id: 'repairs', text: 'Repairs: pay 1 point into the Grand Exchange pile for every upgrade you own.' },
];
const HELD_CARDS = { pass: 'Get out of jail free', shield: 'Rent shield' };

const sameName = (a, b) => String(a || '').trim().toLowerCase() === String(b || '').trim().toLowerCase();
const toNumber = value => { const n = parseFloat(String(value == null ? '' : value).replace(/,/g, '')); return isFinite(n) ? n : 0; };

// True when one team owns every space in a group.
function groupComplete(board, group, owner) {
  if (!group || !owner) return false;
  const spaces = board.filter(s => s.group === group);
  return spaces.length > 0 && spaces.every(s => sameName(s.owner, owner));
}

// What an owned space is worth, which is also its rent. Each upgrade adds half its value,
// and owning the whole group adds half its value again.
function spaceWorth(board, space) {
  if (space.type !== 'property' || !space.owner) return 0;
  const upgrades = Math.max(0, Math.min(MAX_UPGRADES, Math.floor(toNumber(space.upgrades))));
  const set = groupComplete(board, space.group, space.owner) ? 1 : 0;
  return space.value * (2 + upgrades + set) / 2;
}

// Where a team stands, from its latest roll: position, jail tries (null when free) and held cards.
function teamState(log, team) {
  for (let i = log.length - 1; i >= 0; i--) {
    const row = log[i];
    if (!sameName(row.team, team) || row.dice === '' || row.dice == null) continue;
    const tries = String(row.jail).trim();
    return {
      pos: toNumber(row.to),
      jail: tries === '' ? null : toNumber(tries),
      cards: String(row.cards || '').split(/[;,]/).map(s => s.trim()).filter(c => HELD_CARDS[c]),
    };
  }
  return { pos: 0, jail: null, cards: [] };
}

// Points in the Grand Exchange pile: the latest pile written to the log.
function currentPile(log) {
  for (let i = log.length - 1; i >= 0; i--) {
    if (String(log[i].pile).trim() !== '') return toNumber(log[i].pile);
  }
  return 0;
}

// Works out one roll. dice is [d1, d2]; drawCard() returns an index into SHARK_CARDS.
// Returns the Roll Log row to write.
function resolveRoll(board, teams, log, team, dice, drawCard) {
  const size = board.length;
  const start = teamState(log, team);
  let pos = start.pos, jail = start.jail, pile = currentPile(log);
  const cards = start.cards.slice();
  const row = { team, dice: dice[0] + '+' + dice[1], from: pos, points: 0, other: '', otherPoints: 0, bonus: 0 };
  const notes = [];
  const total = dice[0] + dice[1];
  const take = id => { const i = cards.indexOf(id); if (i < 0) return false; cards.splice(i, 1); return true; };
  const find = type => board.findIndex(s => s.type === type);

  function moveBy(steps) {
    if (steps > 0 && pos + steps >= size) { row.bonus++; notes.push('Passed Go: +1 bonus roll.'); }
    pos = ((pos + steps) % size + size) % size;
  }
  function moveTo(target) {   // always forward, collecting Go on the way
    if (target < 0) return;
    moveBy((target - pos + size) % size);
  }
  function goToJail() {
    pos = find('jail');
    jail = 0;
    notes.push('Sent to Port Sarim Jail.');
  }
  function land(viaCard) {
    const space = board[pos];
    if (space.type === 'property') {
      if (!space.owner) notes.push('Unclaimed: complete its claim task while you stand here to claim it.');
      else if (sameName(space.owner, team)) notes.push('Your own space.');
      else {
        const rent = spaceWorth(board, space);
        if (take('shield')) notes.push('Rent shield used: no rent paid to ' + space.owner + '.');
        else {
          row.points -= rent;
          row.other = space.owner;
          row.otherPoints += rent;
          notes.push('Paid ' + rent + ' rent to ' + space.owner + '.');
        }
      }
    } else if (space.type === 'card') {
      if (viaCard) { notes.push('No second Shark Card.'); return; }
      const card = SHARK_CARDS[drawCard() % SHARK_CARDS.length];
      notes.push('Shark Card: ' + card.text);
      playCard(card.id);
    } else if (space.type === 'tax') {
      row.points -= space.value;
      pile += space.value;
      notes.push('Paid ' + space.value + ' into the Grand Exchange pile.');
    } else if (space.type === 'ge') {
      if (pile > 0) { row.points += pile; notes.push('Collected ' + pile + (pile === 1 ? ' point' : ' points') + ' from the Grand Exchange pile.'); pile = 0; }
      else notes.push('The Grand Exchange pile is empty.');
    } else if (space.type === 'gotojail') goToJail();
    else if (space.type === 'jail') notes.push('Just visiting: only teams sent here are locked up.');
  }
  function playCard(id) {
    if (id === 'go') moveTo(find('go'));   // passing Go pays the bonus roll
    else if (id === 'jail') goToJail();
    else if (id === 'back3') { moveBy(-3); land(true); }
    else if (id === 'minigame') {
      for (let step = 1; step <= size; step++) {
        const i = (pos + step) % size;
        if (board[i].group === 'Minigames') { moveTo(i); land(true); break; }
      }
    } else if (id === 'ge') { moveTo(find('ge')); land(true); }
    else if (id === 'roll') row.bonus++;
    else if (id === 'collect') {
      const others = teams.filter(t => !sameName(t, team)).length;
      row.points += 2 * others;
      row.other = 'All';
      row.otherPoints = -2;
    } else if (id === 'interest') { row.points -= 3; pile += 3; }
    else if (id === 'pass' || id === 'shield') { if (cards.indexOf(id) < 0) cards.push(id); }
    else if (id === 'drop') row.points += 5;
    else if (id === 'repairs') {
      const upgrades = board.filter(s => sameName(s.owner, team)).reduce((n, s) => n + Math.min(MAX_UPGRADES, toNumber(s.upgrades)), 0);
      row.points -= upgrades;
      pile += upgrades;
    }
  }

  if (jail !== null) {
    if (take('pass')) { notes.push('Used Get out of jail free.'); jail = null; }
    else if (dice[0] === dice[1]) { notes.push('Rolled doubles and broke out of jail.'); jail = null; }
    else if (jail + 1 >= JAIL_TRIES) { notes.push('Served the time and left jail.'); jail = null; }
    else {
      jail++;
      notes.push('No doubles: still in jail (' + jail + ' of ' + (JAIL_TRIES - 1) + ' tries used).');
    }
  }
  if (jail === null) { moveBy(total); land(false); }

  row.to = pos;
  row.space = board[pos].name;
  row.what = notes.join(' ');
  row.jail = jail === null ? '' : jail;
  row.cards = cards.join(';');
  row.pile = pile;
  return row;
}

// Every team's totals: spaces, upgrades, holdings, points from the log, net worth and rolls used.
function teamTotals(board, teams, log) {
  return teams.map(team => {
    const owned = board.filter(s => s.type === 'property' && sameName(s.owner, team));
    const holdings = owned.reduce((sum, s) => sum + spaceWorth(board, s), 0);
    let points = 0, bonus = 0, used = 0, rentIn = 0, rentOut = 0;
    for (const row of log) {
      const mine = sameName(row.team, team);
      if (mine) {
        points += toNumber(row.points);
        bonus += toNumber(row.bonus);
        if (row.dice !== '' && row.dice != null) used++;
        if (row.other && row.other !== 'All' && toNumber(row.otherPoints) > 0) rentOut += toNumber(row.otherPoints);
      }
      if (row.other === 'All' && !mine) points += toNumber(row.otherPoints);
      else if (sameName(row.other, team)) { points += toNumber(row.otherPoints); rentIn += Math.max(0, toNumber(row.otherPoints)); }
    }
    const state = teamState(log, team);
    return {
      team, spaces: owned.length, upgrades: owned.reduce((n, s) => n + Math.min(MAX_UPGRADES, toNumber(s.upgrades)), 0),
      holdings, points, worth: holdings + points, bonus, used, rentIn, rentOut,
      pos: state.pos, jail: state.jail, cards: state.cards,
    };
  });
}

// Final order: net worth, then spaces owned, then upgrades.
function rankTotals(totals) {
  return totals.slice().sort((a, b) => b.worth - a.worth || b.spaces - a.spaces || b.upgrades - a.upgrades);
}
