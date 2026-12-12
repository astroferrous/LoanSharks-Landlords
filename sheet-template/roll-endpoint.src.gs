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
