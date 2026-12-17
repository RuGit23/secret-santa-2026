import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import request from 'supertest';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { LocalJsonStorageAdapter } from '../storage/storageAdapter.js';
import { DbService } from '../services/dbService.js';
import { createApp } from '../app.js';
import { generateDerangement } from '../utils/crypto.js';

describe('Secret Santa 2026 Full-Stack Backend Suite', () => {
  let tmpDir: string;
  let db: DbService;
  let app: ReturnType<typeof createApp>;

  beforeEach(async () => {
    tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), 'ss-test-'));
    const storage = new LocalJsonStorageAdapter(tmpDir);
    db = new DbService(storage);
    await db.init();
    app = createApp(db);
  });

  afterEach(async () => {
    await fs.rm(tmpDir, { recursive: true, force: true });
  });

  async function loginAsAdmin() {
    const agent = request.agent(app);
    const res = await agent
      .post('/api/admin/login')
      .send({ identifier: 'admin', password: 'ChangeMe@2026!' });
    expect(res.status).toBe(200);
    return agent;
  }

  it('rejects unauthorized admin access and allows valid admin login', async () => {
    const unauth = await request(app).get('/api/admin/dashboard');
    expect(unauth.status).toBe(401);

    const badLogin = await request(app)
      .post('/api/admin/login')
      .send({ identifier: 'admin', password: 'wrong' });
    expect(badLogin.status).toBe(401);

    const agent = await loginAsAdmin();
    const dash = await agent.get('/api/admin/dashboard');
    expect(dash.status).toBe(200);
    expect(dash.body.success).toBe(true);
  });

  it('manages participants, prevents duplicates, and handles PINs securely', async () => {
    const agent = await loginAsAdmin();

    const p1 = await agent
      .post('/api/admin/participants')
      .send({ name: 'Rahul Sharma', mobile: '+919876543210' });
    expect(p1.status).toBe(201);
    expect(p1.body.participant.pinHash).toBeUndefined();
    expect(p1.body.participant.pinEncrypted).toBeUndefined();

    const dup = await agent
      .post('/api/admin/participants')
      .send({ name: '  rahul   sharma ', mobile: '+919999999999' });
    expect(dup.status).toBe(409);

    const inv1 = await agent.post(
      `/api/admin/participants/${p1.body.participant.id}/get-invitation`
    );
    expect(inv1.status).toBe(200);
    expect(inv1.body.pin).toMatch(/^\d{6}$/);
    expect(inv1.body.whatsappUrl).toContain('https://wa.me/919876543210?text=');

    const reset = await agent.post(
      `/api/admin/participants/${p1.body.participant.id}/reset-pin`
    );
    expect(reset.status).toBe(200);
    expect(reset.body.pin).toMatch(/^\d{6}$/);
  });

  it('generates valid cryptographically secure derangements with no self-assignment', () => {
    const ids = ['a', 'b', 'c', 'd', 'e'];
    for (let i = 0; i < 20; i++) {
      const pairs = generateDerangement(ids);
      expect(pairs).toHaveLength(ids.length);
      const receivers = new Set(pairs.map((p) => p.receiverId));
      expect(receivers.size).toBe(ids.length);
      for (const pair of pairs) {
        expect(pair.giverId).not.toBe(pair.receiverId);
      }
    }
  });

  it('runs complete public flow: search, PIN verify, one-time scratch, gift submit, and resets', async () => {
    const admin = await loginAsAdmin();

    const names = [
      { name: 'Rahul Sharma', mobile: '+919800000001' },
      { name: 'Priya Nair', mobile: '+919800000002' },
      { name: 'Amit Verma', mobile: '+919800000003' },
    ];
    const created: Array<{ id: string; name: string; pin: string }> = [];
    for (const n of names) {
      const res = await admin.post('/api/admin/participants').send(n);
      const inv = await admin.post(
        `/api/admin/participants/${res.body.participant.id}/get-invitation`
      );
      created.push({
        id: res.body.participant.id,
        name: n.name,
        pin: inv.body.pin,
      });
    }

    const gen = await admin.post('/api/admin/assignments/generate');
    expect(gen.status).toBe(201);

    // Public search & fuzzy suggestion
    const searchOk = await request(app)
      .get('/api/public/events/christmas2026/participants/search')
      .query({ q: 'rahul' });
    expect(searchOk.status).toBe(200);
    expect(searchOk.body.found).toBe(true);
    expect(searchOk.body.matches[0].pin).toBeUndefined();

    const searchFuzzy = await request(app)
      .get('/api/public/events/christmas2026/participants/search')
      .query({ q: 'Rahull' });
    expect(searchFuzzy.body.found).toBe(false);
    expect(searchFuzzy.body.suggestions.length).toBeGreaterThan(0);

    // Invalid PIN
    const p0 = created[0];
    const badPin = await request(app)
      .post('/api/public/events/christmas2026/verify')
      .send({ participantId: p0.id, pin: '000000' });
    expect(badPin.status).toBe(401);

    // Valid PIN
    const pAgent = request.agent(app);
    const verifyOk = await pAgent
      .post('/api/public/events/christmas2026/verify')
      .send({ participantId: p0.id, pin: p0.pin });
    expect(verifyOk.status).toBe(200);

    // Reveal once
    const reveal1 = await pAgent.post('/api/public/my-assignment/reveal');
    expect(reveal1.status).toBe(200);
    expect(reveal1.body.alreadyRevealed).toBe(false);
    const assignedName = reveal1.body.assignedToName;
    expect(assignedName).not.toBe(p0.name);

    // Repeated reveal returns same assignment
    const reveal2 = await pAgent.post('/api/public/my-assignment/reveal');
    expect(reveal2.body.alreadyRevealed).toBe(true);
    expect(reveal2.body.assignedToName).toBe(assignedName);

    // Gift submission & duplicate prevention
    const gift1 = await pAgent.post('/api/public/my-gift/submit');
    expect(gift1.status).toBe(200);
    const gift2 = await pAgent.post('/api/public/my-gift/submit');
    expect(gift2.status).toBe(409);

    // Reset all scratch preserves assignment & gift status
    await admin.post('/api/admin/scratch/reset-all');
    const afterReset = await pAgent.get('/api/public/my-assignment');
    expect(afterReset.body.participant.scratchStatus).toBe('pending');
    expect(afterReset.body.participant.giftStatus).toBe('submitted');

    const revealAfterReset = await pAgent.post('/api/public/my-assignment/reveal');
    expect(revealAfterReset.body.assignedToName).toBe(assignedName);

    // Regenerate assignments resets scratch & gift status
    await admin.post('/api/admin/assignments/regenerate');
    const afterRegen = await pAgent.get('/api/public/my-assignment');
    expect(afterRegen.body.participant.scratchStatus).toBe('pending');
    expect(afterRegen.body.participant.giftStatus).toBe('pending');
  });

  it('handles concurrent JSON writes safely without corruption', async () => {
    const storage = new LocalJsonStorageAdapter(tmpDir);
    await Promise.all(
      Array.from({ length: 15 }, (_, i) =>
        storage.write('audit-logs', { logs: [{ id: String(i) }] })
      )
    );
    const final = await storage.read<{ logs: Array<{ id: string }> }>('audit-logs', {
      logs: [],
    });
    expect(final.logs).toHaveLength(1);
  });
});
