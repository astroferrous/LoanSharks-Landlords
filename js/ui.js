'use strict';
// Shared page pieces: the masthead, tabs, status line and small helpers.

const $ = selector => document.querySelector(selector);
// The tabs. Each js/<view>.js file fills in VIEWS[view] with its title and render function.
const VIEWS = {};
// The Dice Table (rolling from the site) shows once rollUrl is set, and always on the sample game.
const TABS = [
  ['rules', 'rules', 'House Rules', wikiImage('Deed')],
  ['teams', 'teams', 'Teams', wikiImage('Coins 10000')],
  ['bounties', 'bounties', 'Bounty Board', wikiImage('Clue scroll (master)')],
  ['board', 'board', 'The Board', wikiImage('Grand Exchange icon')],
  (EVENT.rollUrl || !LIVE) && ['dice', 'dice', 'Dice Table', wikiImage('Dice (6)')],
  ['ledger', 'ledger', 'Ledger', wikiImage('Gold bar')],
].filter(Boolean);
// The page a visitor lands on with no #tab in the address.
const HOME_TAB = 'board';

function h(tag, attrs = {}, ...children) {
  const node = document.createElement(tag);
  for (const [key, value] of Object.entries(attrs)) {
    if (value === false || value == null) continue;
    if (key === 'class') node.className = value;
    else if (key === 'style' && typeof value === 'object') Object.entries(value).forEach(([k, v]) => node.style.setProperty(k, v));
    else if (key.startsWith('on')) node.addEventListener(key.slice(2), value);
    else node.setAttribute(key, value === true ? '' : value);
  }
  for (const child of children.flat(Infinity)) if (child != null && child !== false) node.append(child.nodeType ? child : String(child));
  return node;
}
// Replace a node's contents with any mix of nodes, text and (nested) lists; '' and null are skipped.
function fill(node, ...children) {
  node.replaceChildren(...children.flat(Infinity).filter(c => c != null && c !== false && c !== ''));
}
const img = (src, alt = '', cls) => h('img', { src, alt, class: cls, loading: 'lazy' });
// OSRS Wiki image: either a full URL or a wiki file name without .png.
function wikiImage(name) {
  if (!name) return wikiImage('Coins 10000');
  if (/^(https?:)?\/\//.test(name) || name.includes('/')) return name;
  return 'https://oldschool.runescape.wiki/images/' + encodeURIComponent(name.replace(/ /g, '_')).replace(/%2C/g, ',') + '.png';
}
const teamStyle = team => ({ '--team': team.colour });
const teamName = team => h('span', { class: 'team-name', style: teamStyle(team) }, team.name);
const groupColour = group => EVENT.groups[group] || '#8a7350';
const points = n => (n > 0 ? '+' : '') + n;
const plural = (n, word) => n + ' ' + word + (n === 1 ? '' : 's');
const heldCards = cards => cards.map(c => HELD_CARDS[c]).filter(Boolean);
function jailText(team) {
  if (team.jail === null || team.jail === undefined) return '';
  return 'In jail (' + team.jail + ' of ' + (JAIL_TRIES - 1) + ' tries used)';
}

// Builds the header, tabs and footer once. The tabs switch views in place.
function masthead() {
  const header = h('header', { class: 'masthead' },
    img(wikiImage('Coins 10000'), '', 'art left'),
    h('div', { class: 'brand' },
      h('h1', {}, EVENT.name),
      h('div', { class: 'tagline' }, EVENT.tagline)),
    img(wikiImage('Deed'), '', 'art'));
  const nav = h('nav', { class: 'event-tabs', 'aria-label': EVENT.name },
    TABS.map(([id, , label, icon]) => h('a', { href: '#' + id, 'data-tab': id }, img(icon), label)));
  nav.style.setProperty('--tabs', TABS.length);
  document.body.prepend(header, nav);
  document.body.append(h('footer', {},
    'Game art by Jagex, images from the ', h('a', { href: 'https://oldschool.runescape.wiki/' }, 'Old School RuneScape Wiki'), '.'));
  return nav;
}

// "Sheet checked at …" line with a Refresh button. Returns the element to place.
function statusLine(refresh) {
  const text = h('span');
  const button = h('button', { type: 'button', onclick: () => refresh() }, 'Refresh');
  const line = h('div', { class: 'status' }, text, button);
  line.update = status => {
    text.replaceChildren();
    if (status.demo) {
      text.append(h('span', { class: 'demo-flag' }, 'Sample game'), ' The sheet isn\'t connected yet, so this is made-up data.');
      button.hidden = true;
      return;
    }
    button.hidden = false;
    if (status.error) {
      text.append(h('span', { class: 'error' }, 'Couldn\'t load the latest game: ' + status.error + ' '),
        status.at ? 'Showing the copy from ' + new Date(status.at).toLocaleString() + '.' : '');
    } else if (status.at) {
      text.append('Sheet checked at ' + new Date(status.at).toLocaleString([], { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }) +
        ' · Refreshes every ' + (EVENT.refreshSeconds === 60 ? 'minute' : EVENT.refreshSeconds + ' seconds') + (status.stale ? ' · Updating…' : ''));
    }
  };
  return line;
}
