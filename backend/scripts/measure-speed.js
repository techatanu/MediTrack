// Measures the API with one account of 1,000 records, against a temporary in-memory MongoDB.
//   node scripts/measure-speed.js
// Shows what the code and queries cost. It leaves out the network, and a hosted server is
// slower than a laptop, so measure the live site as well.
import { MongoMemoryServer } from 'mongodb-memory-server';

const RECORDS = 1000;
const REQUESTS = 200;
const AT_ONCE = 10;

const mongod = await MongoMemoryServer.create({ instance: { args: ['--nounixsocket'] } });
Object.assign(process.env, {
  NODE_ENV: 'test', DATA_MODEL: 'v2', MONGO_URI: mongod.getUri(), JWT_SECRET: 'm'.repeat(40),
  CLOUDINARY_CLOUD_NAME: 'x', CLOUDINARY_API_KEY: 'x', CLOUDINARY_API_SECRET: 'x',
});
const { default: mongoose } = await import('mongoose');
const { default: app } = await import('../src/app.js');
const { default: File } = await import('../src/models/File.js');
const { default: PageText } = await import('../src/models/PageText.js');
const { default: Record } = await import('../src/models/Record.js');
const { default: User } = await import('../src/models/User.js');
const { ensureSelfProfile } = await import('../src/repositories/profiles.js');
const { startSession } = await import('../src/services/sessions.js');
const { signToken } = await import('../src/utils/token.js');

await mongoose.connect(process.env.MONGO_URI);
await mongoose.connection.syncIndexes();
const user = await User.create({ firstName: 'T', email: 't@example.com', password: 'long-password' });
const profile = await ensureSelfProfile(user._id);
const filler = 'Sample collected in the morning. Values should be read along with clinical findings. '.repeat(24); // 2 KB
const ids = Array.from({ length: RECORDS }, () => new mongoose.Types.ObjectId());
await Record.insertMany(ids.map((_id, i) => ({
  _id, user: user._id, profile: profile._id, title: `Report ${i}`, category: i % 2 ? 'Lab' : 'Prescription',
  reportDate: new Date(Date.UTC(2015, 0, i * 3)), description: i % 50 ? 'Fasting' : 'Thyroid follow-up', tags: ['yearly'],
})));
const files = await File.insertMany(ids.map((record) => ({ user: user._id, record, legacyUrl: 'https://example.com/a.pdf' })));
await PageText.insertMany(files.map((f, i) => ({ user: user._id, record: f.record, file: f._id, page: 1, text: `${filler}${i % 100 ? '' : 'Haemoglobin'}` })));

const server = app.listen(0);
const base = `http://localhost:${server.address().port}/api`;
console.log(`${RECORDS} records, ${REQUESTS} requests each, ${AT_ONCE} at a time. Node ${process.version}\n`);
console.log('| Request | Median | p95 |\n| --- | --- | --- |');
for (const [name, path] of [
  ['First page of records', '/reports?sort=-reportDate&limit=20'],
  ['Filter by type and dates', '/reports?category=Lab&from=2018-01-01&to=2020-01-01'],
  ['Search titles, notes, tags and inside PDFs', '/reports?search=haemoglobin'],
  ['One record', `/reports/${ids[5]}`],
]) {
  // A session each, or they would share one user's rate limit.
  const { session } = await startSession(user);
  const headers = { Authorization: `Bearer ${signToken(user, session)}` };
  const times = [];
  for (let i = 0; i < REQUESTS / AT_ONCE; i += 1) {
    await Promise.all(Array.from({ length: AT_ONCE }, async () => {
      const started = performance.now();
      const res = await fetch(base + path, { headers });
      await res.arrayBuffer();
      if (!res.ok) throw new Error(`${name}: ${res.status}`);
      times.push(performance.now() - started);
    }));
  }
  times.sort((a, b) => a - b);
  console.log(`| ${name} | ${times[REQUESTS / 2].toFixed(0)} ms | ${times[Math.floor(REQUESTS * 0.95)].toFixed(0)} ms |`);
}
server.close();
await mongoose.disconnect();
await mongod.stop();
