// Booth Donation Backend - zero dependencies (Node 18+)
const http = require('http');
const PORT = process.env.PORT || 3000;

const cache = new Map(); // userId -> {items, fetchedAt}
const CACHE_MS = 5 * 60 * 1000;

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function fetchJSON(url) {
  return fetch(url, { headers: { Accept: 'application/json' } }).then((res) => {
    if (!res.ok) throw new Error('HTTP ' + res.status + ' for ' + url);
    return res.json();
  });
}

// User ki public games ke gamepasses
async function getGamepasses(userId) {
  const gamesData = await fetchJSON(
    'https://games.roblox.com/v2/users/' + userId + '/games?accessFilter=public&limit=50&sortOrder=Asc'
  );
  const items = [];
  for (const game of gamesData.data || []) {
    try {
      const gpData = await fetchJSON(
        'https://games.roblox.com/v1/games/' + game.id + '/game-passes?limit=100'
      );
      for (const gp of gpData.data || []) {
        items.push({ id: gp.id, name: gp.name, type: 'gamepass', gameName: game.name });
      }
    } catch (e) {
      // is game ke passes skip karo
    }
    await sleep(500); // rate limit se bachne ke liye
  }
  return items;
}

// User ke banaye clothing items
async function getClothing(userId) {
  try {
    const data = await fetchJSON(
      'https://catalog.roblox.com/v1/search/items/details?Category=All&CreatorType=User&CreatorTargetId=' +
        userId +
        '&Limit=30'
    );
    return (data.data || []).map(function (item) {
      return { id: item.id, name: item.name, type: 'clothing' };
    });
  } catch (e) {
    return [];
  }
}

async function getItems(userId) {
  const cached = cache.get(userId);
  if (cached && Date.now() - cached.fetchedAt < CACHE_MS) return cached.items;
  let items = [];
  try { items = items.concat(await getGamepasses(userId)); } catch (e) {}
  try { items = items.concat(await getClothing(userId)); } catch (e) {}
  cache.set(userId, { items: items, fetchedAt: Date.now() });
  return items;
}

const server = http.createServer(async function (req, res) {
  const url = new URL(req.url, 'http://localhost');
  res.setHeader('Access-Control-Allow-Origin', '*');

  if (url.pathname === '/items') {
    const userId = parseInt(url.searchParams.get('userId'));
    if (!userId) {
      res.writeHead(400, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ error: 'userId required' }));
      return;
    }
    try {
      const items = await getItems(userId);
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify(items));
    } catch (e) {
      res.writeHead(500, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ error: String(e.message || e) }));
    }
    return;
  }

  res.writeHead(200, { 'Content-Type': 'text/plain' });
  res.end('Booth backend running!');
});

server.listen(PORT, function () {
  console.log('Listening on port ' + PORT);
});