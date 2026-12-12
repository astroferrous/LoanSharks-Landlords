'use strict';
// One page, several tabs: House Rules, Teams, Bounty Board, The Board, Dice Table and Ledger.
// Switching tabs only swaps the view, so the loaded game carries on.

const nav = masthead();
const main = $('main');
let refresh, latest = null;
const status = statusLine(() => refresh());

function currentTab() {
  const id = location.hash.slice(1);
  return TABS.find(tab => tab[0] === id) || TABS.find(tab => tab[0] === HOME_TAB);
}
function show() {
  const [id, view] = currentTab();
  for (const link of nav.querySelectorAll('a')) {
    if (link.dataset.tab === id) link.setAttribute('aria-current', 'page');
    else link.removeAttribute('aria-current');
  }
  document.title = VIEWS[view].title + ' · ' + EVENT.name;
  if (latest) VIEWS[view].render(...latest);
  else fill(main, status, h('p', { class: 'empty' }, 'Loading the game…'));
}

show();
refresh = watchGame((game, state) => { latest = [game, state]; show(); });
addEventListener('hashchange', () => { show(); scrollTo(0, 0); });
