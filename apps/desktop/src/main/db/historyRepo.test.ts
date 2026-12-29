import { createRequire } from 'node:module';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { openDatabase, type Db } from './database';
import { HistoryRepo } from './historyRepo';
import { migrate } from './migrations';

const NOW = 1_800_000_000_000;
const DAY = 86_400_000;

const sqliteAvailable = ((): boolean => {
  try {
    const load = createRequire(import.meta.url);
    const Database = load('better-sqlite3') as new (file: string) => { close(): void };
    new Database(':memory:').close();
    return true;
  } catch {
    return false;
  }
})();

describe.skipIf(!sqliteAvailable)('history saved before the rename', () => {
  it('has its cached icons moved to the new internal scheme', () => {
    const db = openDatabase(':memory:').db;
    try {
      migrate(db);
      const add = db.prepare(
        'INSERT INTO history (url, title, favicon, last_visit, visit_count) VALUES (?, ?, ?, ?, 1)',
      );
      add.run('https://a.example/', 'A', 'vela://favicon/a.example?v=1', NOW);
      add.run('https://b.example/', 'B', 'https://b.example/vela://icon.png', NOW);
      add.run('https://c.example/', 'C', null, NOW);
      db.pragma('user_version = 5');
      migrate(db);
      const rows = db.prepare('SELECT favicon FROM history ORDER BY url').pluck().all();
      expect(rows).toEqual(['velair://favicon/a.example?v=1', 'https://b.example/vela://icon.png', null]);
    } finally {
      db.close();
    }
  });
});

describe.skipIf(!sqliteAvailable)('picks learned from the old default', () => {
  it('are dropped when the words do not point at the page, and kept otherwise', () => {
    const db = openDatabase(':memory:').db;
    try {
      migrate(db);
      const page = db.prepare(
        'INSERT INTO history (url, title, last_visit, visit_count) VALUES (?, ?, ?, 1)',
      );
      page.run('https://docs.example/sheet', 'Meetwashing - NL liste - Google Sheets', NOW);
      page.run('https://meet.google.com/home', 'Google\u00a0Meet', NOW);
      page.run('https://github.com/', 'GitHub', NOW);
      const pick = db.prepare(
        'INSERT INTO input_history (input, url, space_id, use_count, last_used) VALUES (?, ?, ?, 2, ?)',
      );
      pick.run('google meet', 'https://docs.example/sheet', 's1', NOW);
      pick.run('google meet', 'https://meet.google.com/home', 's1', NOW);
      pick.run('gh', 'https://github.com/', 's1', NOW);
      pick.run('dl', 'cmd:downloads', 's1', NOW);
      db.pragma('user_version = 6');
      migrate(db);
      expect(db.prepare('SELECT input, url FROM input_history ORDER BY input, url').all()).toEqual([
        { input: 'dl', url: 'cmd:downloads' },
        { input: 'gh', url: 'https://github.com/' },
        { input: 'google meet', url: 'https://meet.google.com/home' },
      ]);
    } finally {
      db.close();
    }
  });
});

describe.skipIf(!sqliteAvailable)('HistoryRepo command bar', () => {
  let db: Db;
  let repo: HistoryRepo;

  beforeEach(() => {
    db = openDatabase(':memory:').db;
    migrate(db);
    repo = new HistoryRepo(db);
  });
  afterEach(() => db.close());

  const visit = (url: string, title: string, times: number, space = 's1', at = NOW - DAY): void => {
    for (let i = 0; i < times; i++) repo.recordVisit(url, title, space, at);
  };

  it('returns full-text matches and the most frecent pages of the Space only', () => {
    visit('https://github.com/', 'GitHub', 30);
    visit('https://news.ycombinator.com/', 'Hacker News', 5);
    visit('https://secret.example/', 'Other space', 9, 's2');
    const rows = repo.omniCandidates('hack', 's1', NOW);
    expect(rows.map((r) => r.url).sort()).toEqual(['https://github.com/', 'https://news.ycombinator.com/']);
    expect(rows.find((r) => r.url === 'https://github.com/')?.visitCount).toBe(30);
    expect(repo.omniCandidates('other', 's1', NOW + 10_000).map((r) => r.url)).not.toContain(
      'https://secret.example/',
    );
  });

  it('adds pages picked before even when the text does not match them', () => {
    for (let i = 0; i < 200; i++) visit(`https://site${i}.example/`, `Site ${i}`, 3);
    visit('https://rare.example/', 'Rare', 1, 's1', NOW - 300 * DAY);
    const plain = repo.omniCandidates('gh', 's1', NOW).map((r) => r.url);
    expect(plain).not.toContain('https://rare.example/');
    expect(repo.omniCandidates('gh', 's1', NOW, ['https://rare.example/']).map((r) => r.url)).toContain(
      'https://rare.example/',
    );
  });

  it('survives a malformed full-text query', () => {
    visit('https://a.example/', 'A', 1);
    expect(() => repo.omniCandidates('"* AND (', 's1', NOW)).not.toThrow();
  });

  it('learns picks per Space and returns those whose input starts with the prefix', () => {
    repo.learnInput('gh', 'https://github.com/', 's1', NOW);
    repo.learnInput('gh', 'https://github.com/', 's1', NOW);
    repo.learnInput('github', 'https://github.com/', 's1', NOW);
    repo.learnInput('gmail', 'https://mail.google.com/', 's2', NOW);
    repo.learnInput('', 'https://x/', 's1', NOW);
    expect(repo.inputs('g', 's1')).toEqual([
      { input: 'gh', url: 'https://github.com/', uses: 2, lastUsed: NOW },
      { input: 'github', url: 'https://github.com/', uses: 1, lastUsed: NOW },
    ]);
    expect(repo.inputs('gm', 's1')).toEqual([]);
    expect(repo.inputs('', 's1')).toEqual([]);
  });

  it('halves what was learned for the same words when another page is picked', () => {
    repo.learnInput('google meet', 'https://docs.example/sheet', 's1', NOW);
    repo.learnInput('google meet', 'https://docs.example/sheet', 's1', NOW);
    repo.learnInput('google meeting', 'https://docs.example/sheet', 's1', NOW);
    repo.learnInput('google meet', 'https://meet.google.com/', 's1', NOW);
    const uses = Object.fromEntries(
      repo.inputs('google meet', 's1').map((i) => [`${i.input}|${i.url}`, i.uses]),
    );
    expect(uses).toEqual({
      'google meet|https://docs.example/sheet': 1,
      'google meet|https://meet.google.com/': 1,
      'google meeting|https://docs.example/sheet': 1,
    });
  });

  it('forgets learned picks with the history they came from', () => {
    visit('https://github.com/', 'GitHub', 1);
    visit('https://gitlab.com/', 'GitLab', 1);
    repo.learnInput('gh', 'https://github.com/', 's1', NOW);
    repo.learnInput('gl', 'https://gitlab.com/', 's1', NOW);
    repo.learnInput('dl', 'cmd:downloads', 's1', NOW);
    repo.delete({ url: 'https://github.com/' });
    expect(repo.inputs('gh', 's1')).toEqual([]);
    const id = repo.search('gitlab', 10, 0, 's1')[0]?.id;
    repo.delete({ ids: [id ?? -1] });
    expect(repo.inputs('gl', 's1')).toEqual([]);
    expect(repo.inputs('dl', 's1')).toHaveLength(1);
    repo.delete({ all: true });
    expect(repo.inputs('dl', 's1')).toEqual([]);
  });

  it('drops picks unused for a year', () => {
    repo.learnInput('old', 'https://old.example/', 's1', NOW - 400 * DAY);
    repo.learnInput('new', 'https://new.example/', 's1', NOW);
    expect(repo.inputs('old', 's1')).toEqual([]);
  });
});
