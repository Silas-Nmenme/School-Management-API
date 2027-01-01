// Writes every collection to a compressed file. Keep the folder private: it holds personal data.
// Back up:  node scripts/backup.js
// Restore into an EMPTY database:  RESTORE_URI=... node scripts/backup.js restore backups/<file>
require('dotenv').config();
const fs = require('node:fs');
const zlib = require('node:zlib');
const mongoose = require('mongoose');
const { EJSON } = mongoose.mongo.BSON;

const run = async () => {
  const restore = process.argv[2] === 'restore';
  const uri = restore ? process.env.RESTORE_URI : process.env.MONGODB_URI;
  if (!uri) throw new Error(restore ? 'Set RESTORE_URI' : 'Set MONGODB_URI');
  await mongoose.connect(uri);
  const db = mongoose.connection.db;
  if (restore) {
    if ((await db.listCollections().toArray()).length) throw new Error('The target database is not empty');
    const data = EJSON.parse(zlib.gunzipSync(fs.readFileSync(process.argv[3])).toString(), { relaxed: false });
    for (const [name, documents] of Object.entries(data)) if (documents.length) await db.collection(name).insertMany(documents);
    console.log(`Restored ${Object.keys(data).length} collections. Start the app once so indexes are rebuilt.`);
  } else {
    const data = {};
    for (const { name } of await db.listCollections({ type: 'collection' }).toArray()) data[name] = await db.collection(name).find().toArray();
    fs.mkdirSync('backups', { recursive: true });
    const file = `backups/backup-${new Date().toISOString().replace(/[:.]/g, '-')}.json.gz`;
    fs.writeFileSync(file, zlib.gzipSync(EJSON.stringify(data, { relaxed: false })), { mode: 0o600 });
    console.log(`Saved ${file}`);
  }
  await mongoose.disconnect();
};
run().catch((error) => { console.error(error.message); process.exit(1); });
