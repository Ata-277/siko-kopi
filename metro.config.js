const { getDefaultConfig } = require('expo/metro-config');

const config = getDefaultConfig(__dirname);

// Di Windows server Expo mati dengan "EMFILE: too many open files" saat banyak halaman dibangun ulang bersamaan,
// karena cache dibaca tanpa batas. Batasi yang terbuka sekaligus (batas Windows sekitar 8.000 per program).
const MAX_OPEN = 512;
let open = 0;
const waiting = [];
async function limited(task) {
  if (open >= MAX_OPEN) await new Promise((resolve) => waiting.push(resolve));
  else open++;
  try {
    return await task();
  } finally {
    const next = waiting.shift();
    if (next) next(); // tempatnya langsung dipakai antrean berikutnya
    else open--;
  }
}

for (const store of config.cacheStores) {
  const { get, set } = store;
  store.get = (key) => limited(() => get.call(store, key));
  store.set = (key, value) => limited(() => set.call(store, key, value));
}

module.exports = config;
