require('dotenv').config({ path: require('path').join(__dirname, '..', '..', '.env') });
const { createStore } = require('./store');
const { createApp } = require('./app');

async function main() {
  const store = createStore();
  await store.init();
  const app = createApp(store);
  const port = Number(process.env.PORT || 4000);
  app.listen(port, () => {
    console.log(`Word search API listening on http://localhost:${port} (store: ${store.kind})`);
    if (store.kind !== 'mongodb') {
      console.log('MONGO_URI is not set, using the local JSON store. See .env.example.');
    }
  });
}

main().catch((err) => {
  console.error('Failed to start:', err.message);
  process.exit(1);
});
