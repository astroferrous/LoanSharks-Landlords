'use strict';
// Ledger: every roll and host adjustment, newest first, with a team filter.

VIEWS.ledger = (() => {
let latest = null, latestState = {};
const filter = { team: '' };

function render() {
  const game = latest;
  status.update(latestState, game);
  if (!game) { fill(main, status, h('p', { class: 'empty' }, 'Loading the ledger…')); return; }
  const { teams, log } = game;
  const chosen = teams.find(t => t.name === filter.team);
  const shown = log.filter(r => !chosen || r.teamObj === chosen || r.otherObj === chosen || (r.other === 'All')).reverse();
  const chip = (label, pressed, onclick, team) =>
    h('button', { class: 'chip', type: 'button', 'aria-pressed': String(pressed), onclick, style: team ? teamStyle(team) : null }, label);
  fill(main,
    status,
    h('section', { class: 'panel' },
      h('div', { class: 'filters' },
        h('span', {}, 'Team:'),
        chip('All teams', !chosen, () => { filter.team = ''; render(); }),
        teams.map(t => chip(t.name, chosen === t, () => { filter.team = t.name; render(); }, t))),
      shown.length ? h('div', { class: 'log-wrap' }, h('table', { class: 'log' },
        h('thead', {}, h('tr', {}, ['#', 'Time', 'Team', 'Dice', 'Landed on', 'What happened', 'Points'].map(t => h('th', {}, t)))),
        h('tbody', {}, shown.map(row => h('tr', {},
          h('td', { class: 'num' }, row.number),
          h('td', {}, row.time),
          h('td', {}, teamName(row.teamObj)),
          h('td', { class: 'num' }, row.dice || h('span', { class: 'muted' }, 'Host')),
          h('td', {}, row.space),
          h('td', {}, row.what),
          h('td', { class: 'num' }, pointsCell(row)))))))
        : h('p', { class: 'empty' }, log.length ? 'Nothing matches this filter.' : 'No rolls yet.')),
  );
}

function pointsCell(row) {
  const parts = [];
  if (row.points) parts.push(h('span', { class: row.points > 0 ? 'gain' : 'loss' }, points(row.points)));
  if (row.otherObj && row.otherPoints) parts.push(h('small', {}, ' ', teamName(row.otherObj), ' ', points(row.otherPoints)));
  if (row.other === 'All' && row.otherPoints) parts.push(h('small', {}, ' every other team ' + points(row.otherPoints)));
  if (row.bonus) parts.push(h('small', { class: 'gain' }, ' +' + plural(row.bonus, 'roll')));
  return parts.length ? parts : '—';
}

return { title: 'Ledger', render: (game, state) => { if (game) latest = game; latestState = state || {}; render(); } };
})();
