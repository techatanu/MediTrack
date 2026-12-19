import { clearStorage, removeStorage } from './helpers/storageDir.js';
import { readdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import request from 'supertest';
import { connectTestDb, clearTestDb, closeTestDb } from './helpers/db.js';
import { sentEmails } from './helpers/mailbox.js';
import { makePdf } from './helpers/pdf.js';
import { bearer, createUser } from './helpers/users.js';

const { default: app } = await import('../src/app.js');
const { default: File } = await import('../src/models/File.js');
const { default: PageText } = await import('../src/models/PageText.js');
const { default: Record } = await import('../src/models/Record.js');
const { default: User } = await import('../src/models/User.js');
const { giveUpOnFile, readFile, unreadFiles } = await import('../src/jobs/readFile.js');
const { sendReminders } = await import('../src/jobs/reminders.js');

beforeAll(connectTestDb);
beforeEach(() => { sentEmails().length = 0; });
afterEach(async () => {
  await clearTestDb();
  clearStorage();
});
afterAll(async () => {
  await closeTestDb();
  removeStorage();
});

const setup = async (overrides) => {
  const { user, token } = await createUser({ emailVerified: true, ...overrides });
  const as = (method, url) => request(app)[method](`/api${url}`).set(bearer(token));
  const add = async (buffer, fields) =>
    (
      await as('post', '/reports')
        .field({ title: 'Scan', category: 'Lab', reportDate: '2024-03-01', ...fields })
        .attach('image', buffer, { filename: 'r.pdf', contentType: 'application/pdf' })
    ).body.data;
  return { user, as, add };
};

describe('reading PDFs', () => {
  test('makes the words inside a document searchable, and counts its pages', async () => {
    const { as, add } = await setup();
    const record = await add(makePdf('Haemoglobin 13.5', 'Platelets normal'));
    expect(record.files[0].status).toBe('processing');
    expect(await unreadFiles()).toEqual([record.files[0].id]);

    await readFile(record.files[0].id);

    const { files } = (await as('get', `/reports/${record._id}`)).body.data;
    expect(files[0]).toMatchObject({ status: 'ready', pageCount: 2 });
    expect((await PageText.find().sort({ page: 1 })).map((p) => p.text)).toEqual(['Haemoglobin 13.5', 'Platelets normal']);
    expect((await as('get', '/reports?search=platelets')).body.data.map((r) => r._id)).toEqual([record._id]);
    expect((await as('get', '/reports?search=kidney')).body.data).toEqual([]);
    expect(await unreadFiles()).toEqual([]);
  });

  test('another user’s search never matches it', async () => {
    const { add } = await setup();
    await readFile((await add(makePdf('Haemoglobin'))).files[0].id);
    const other = await setup();
    expect((await other.as('get', '/reports?search=haemoglobin')).body.data).toEqual([]);
  });

  test('running the job twice does not store the text twice', async () => {
    const { add } = await setup();
    const id = (await add(makePdf('One', 'Two'))).files[0].id;
    await Promise.all([readFile(id), readFile(id)]);
    await readFile(id);
    expect(await PageText.countDocuments()).toBe(2);
  });

  test('a damaged PDF is marked, and the owner can try again', async () => {
    const { as, add } = await setup();
    const record = await add(Buffer.from('%PDF-1.7 this is not really a pdf'));
    const { id } = record.files[0];
    await readFile(id);
    const { files } = (await as('get', `/reports/${record._id}`)).body.data;
    expect(files[0]).toMatchObject({ status: 'failed', problem: 'damaged' });

    expect((await as('post', `/reports/${record._id}/files/${id}/retry`)).status).toBe(202);
    expect((await File.findById(id)).status).toBe('processing');
    expect(await unreadFiles()).toEqual([id]);
  });

  test('a storage problem throws, so the queue tries again; giving up is shown', async () => {
    const { as, add } = await setup();
    const record = await add(makePdf('x'));
    const { id } = record.files[0];
    clearStorage();
    await expect(readFile(id)).rejects.toThrow();
    expect((await File.findById(id)).status).toBe('processing');
    await giveUpOnFile(id);
    expect((await as('get', `/reports/${record._id}`)).body.data.files[0]).toMatchObject({ status: 'failed', problem: 'unavailable' });
  });

  test('deleting a record deletes its text', async () => {
    const { as, add } = await setup();
    const record = await add(makePdf('Secret result'));
    await readFile(record.files[0].id);
    await as('delete', `/reports/${record._id}`);
    expect(await PageText.countDocuments()).toBe(0);
    await readFile(record.files[0].id); // a job that was still waiting
    expect(await PageText.countDocuments()).toBe(0);
  });

  test('photos have no text to read, and old PDFs are picked up', async () => {
    const { user } = await setup();
    const stored = { publicId: 'old', resourceType: 'image', deliveryType: 'local', format: 'pdf', mimeType: 'application/pdf' };
    const pdf = await File.create({ user: user._id, record: user._id, stored });
    await File.create({ user: user._id, record: user._id, stored: { ...stored, mimeType: 'image/png' } });
    expect(await unreadFiles()).toEqual([String(pdf._id)]);
    expect(readdirSync(process.env.STORAGE_DIR)).toEqual([]);
    writeFileSync(path.join(process.env.STORAGE_DIR, 'old'), makePdf('Old report'));
    await readFile(String(pdf._id));
    expect((await PageText.findOne()).text).toBe('Old report');
  });
});

describe('follow-up reminders', () => {
  // 20 March is the follow-up date. India is 5½ hours ahead of UTC.
  const due = new Date('2030-03-20');
  const dayBefore = new Date('2030-03-19T04:00:00Z'); // 9:30 in the morning in India
  const withFollowUp = async (overrides) => {
    const me = await setup({ email: 'asha@example.com', ...overrides });
    const { body } = await me.as('post', '/reports').send({
      title: 'HIV clinic', category: 'Lab', reportDate: '2024-03-01', followUpDate: '2030-03-20',
    });
    return { ...me, id: body.data._id };
  };

  test('sends one email the day before, without saying what it is about', async () => {
    const { id } = await withFollowUp();
    await sendReminders(dayBefore);
    await sendReminders(new Date(+dayBefore + 3600_000));
    expect(sentEmails()).toHaveLength(1);
    const [email] = sentEmails();
    expect(email.to).toEqual([{ email: 'asha@example.com' }]);
    expect(email.textContent).toContain('20 March 2030');
    expect(email.textContent).toContain(`/reports/${id}`);
    expect(JSON.stringify(email)).not.toMatch(/HIV/);
  });

  test.each([
    ['two days before', '2030-03-18T12:00:00Z'],
    ['before 9 in the morning', '2030-03-19T03:00:00Z'],
    ['after the day', '2030-03-21T04:00:00Z'],
  ])('sends nothing %s', async (_, now) => {
    await withFollowUp();
    await sendReminders(new Date(now));
    expect(sentEmails()).toHaveLength(0);
  });

  test('can be turned off', async () => {
    const { as } = await withFollowUp();
    expect((await as('put', '/users/reminders').send({ enabled: false })).body.data.remindersEnabled).toBe(false);
    await sendReminders(dayBefore);
    expect(sentEmails()).toHaveLength(0);
  });

  test('is only sent to a confirmed address', async () => {
    await withFollowUp({ emailVerified: false });
    await sendReminders(dayBefore);
    expect(sentEmails()).toHaveLength(0);
  });

  test('a changed date gets its own reminder', async () => {
    const { as, id } = await withFollowUp();
    await sendReminders(dayBefore);
    await as('put', `/reports/${id}`).send({ followUpDate: '2030-04-20' });
    await sendReminders(new Date('2030-04-19T04:00:00Z'));
    expect(sentEmails()).toHaveLength(2);
  });

  test('a failed email is tried again, and doesn’t stop the others', async () => {
    await withFollowUp();
    const other = await createUser({ email: 'ravi@example.com', emailVerified: true });
    await request(app).post('/api/reports').set(bearer(other.token))
      .send({ title: 'T', category: 'Lab', reportDate: '2024-03-01', followUpDate: '2030-03-20' });
    const realFetch = globalThis.fetch;
    globalThis.fetch = async (url, options) =>
      options.body.includes('asha@') ? new Response('', { status: 500 }) : realFetch(url, options);
    try {
      await expect(sendReminders(dayBefore)).rejects.toThrow(/1 reminder/);
    } finally {
      globalThis.fetch = realFetch;
    }
    expect(sentEmails().map((e) => e.to[0].email)).toEqual(['ravi@example.com']);
    await sendReminders(dayBefore);
    expect(sentEmails().map((e) => e.to[0].email)).toEqual(['ravi@example.com', 'asha@example.com']);
    expect(await Record.countDocuments({ reminderSentFor: due })).toBe(2);
    expect(await User.countDocuments()).toBe(2);
  });
});
