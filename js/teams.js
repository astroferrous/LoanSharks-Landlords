'use strict';
// Teams: who is on which team, with each team's Captain, crew and holdings.

VIEWS.teams = (() => {

function render(game, state) {
  status.update(state || {}, game);
  if (!game) { fill(main, status, h('p', { class: 'empty' }, 'Loading the teams…')); return; }
  fill(main,
    status,
    h('div', { class: 'articles' }, h('section', { class: 'panel wide' },
      h('h2', {}, img(wikiImage('Coins 10000')), 'The teams'),
      h('div', { class: 'crews' }, game.teams.map(team => h('section', { style: teamStyle(team) },
        h('h3', {}, team.name),
        h('p', { class: 'captain' }, img(wikiImage('Deed'), 'Captain', 'icon'), ' Captain ', h('b', {}, team.captain || 'TBD')),
        team.crew.length
          ? h('ol', { class: 'crew-list' }, team.crew.map(name => h('li', {}, name)))
          : h('p', {}, 'Crew to be announced.'),
        h('p', { class: 'crew-count' }, plural(team.crew.length + (team.captain ? 1 : 0), 'player') + ' · ' +
          plural(team.spaces, 'space') + ' · ' + team.worth + ' points')))))),
  );
}

return { title: 'Teams', render };
})();
