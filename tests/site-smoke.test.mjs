import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile, readdir } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { join, relative, resolve } from 'node:path';

const root = process.cwd();
async function htmlFiles(dir = root) {
  const entries = await readdir(dir, { withFileTypes: true });
  const found = [];
  for (const entry of entries) {
    if (entry.name === '.git' || entry.name === 'node_modules') continue;
    const full = join(dir, entry.name);
    if (entry.isDirectory()) found.push(...await htmlFiles(full));
    else if (entry.isFile() && entry.name.endsWith('.html')) found.push(full);
  }
  return found;
}
const pages = await htmlFiles();

test('site contains its required public pages', () => {
  for (const path of ['index.html','about.html','services.html','contact.html','appointment.html','privacy.html','news.html','404.html','articles/index.html']) {
    assert.ok(existsSync(join(root, path)), `Missing page: ${path}`);
  }
});

test('all pages declare Persian RTL and load the shared stylesheet', async () => {
  for (const file of pages) {
    const html = await readFile(file, 'utf8');
    assert.match(html, /<html[^>]*lang="fa"[^>]*dir="rtl"/i, relative(root, file));
    assert.match(html, /\/assets\/site\.css/i, relative(root, file));
  }
});

test('local root-relative assets and pages resolve', async () => {
  const missing = [];
  for (const file of pages) {
    const html = await readFile(file, 'utf8');
    for (const match of html.matchAll(/(?:href|src)="(\/[^"#?]+)(?:\?[^"]*)?"/g)) {
      const target = decodeURIComponent(match[1]);
      if (target.startsWith('//')) continue;
      if (!existsSync(resolve(root, '.' + target))) missing.push(`${relative(root,file)} -> ${target}`);
    }
  }
  assert.deepEqual(missing, []);
});

test('contact and appointment pages use the official contact and email service', async () => {
  const [contact, appointment, worker] = await Promise.all([
    readFile(join(root,'contact.html'),'utf8'),
    readFile(join(root,'appointment.html'),'utf8'),
    readFile(join(root,'email-worker/src/index.js'),'utf8')
  ]);
  assert.match(contact, /mailto:info@karamigilan\.ir/);
  assert.match(appointment, /id="appointment-request"/);
  assert.match(appointment, /https:\/\/mail\.karamigilan\.ir\/send/);
  assert.match(worker, /env\.RESEND_API_KEY/);
  assert.match(worker, /api\.resend\.com\/emails/);
});


test('news page displays the live daily legal RSS section', async () => {
  const html = await readFile(join(root, 'news.html'), 'utf8');
  const api = await readFile(join(root, 'functions/api/news.js'), 'utf8');
  const client = await readFile(join(root, 'assets/news.js'), 'utf8');
  assert.match(html, /id="daily-news-list"/);
  assert.match(html, /۱۰ خبر حقوقی و قضایی روز/);
  assert.match(html, /\/assets\/news\.js/);
  assert.match(api, /https:\/\/www\.isna\.ir\/rss/);
  assert.match(api, /slice\(0, 10\)/);
  assert.match(api, /24 \* 60 \* 60 \* 1000/);
  assert.match(client, /fetch\("\/api\/news"/);
  assert.match(client, /noopener noreferrer/);
});


test('RSS parser extracts a Persian headline, summary, source and date', async () => {
  const { parseFeed } = await import('../functions/api/news.js');
  const xml = `<?xml version="1.0" encoding="UTF-8"?>
    <rss version="2.0"><channel><item>
      <title>بررسی تازه یک موضوع حقوقی در دادگاه</title>
      <link>https://example.com/legal-story</link>
      <description><![CDATA[<p>گزارش تازه درباره یک موضوع حقوقی و قضایی که جزئیات تصمیم و آثار آن را توضیح می‌دهد.</p>]]></description>
      <pubDate>Fri, 04 Dec 2026 06:00:00 GMT</pubDate>
    </item></channel></rss>`;
  const items = parseFeed(xml, { name: 'ایسنا' });
  assert.equal(items.length, 1);
  assert.equal(items[0].source, 'ایسنا');
  assert.equal(items[0].url, 'https://example.com/legal-story');
  assert.match(items[0].summary, /گزارش تازه/);
  assert.ok(items[0].publishedAt);
});


test('RSS aggregation suppresses near-duplicate headlines from different sources', async () => {
  const { isDuplicateStory } = await import('../functions/api/news.js');
  const first = {
    title: 'دستگیری دو جوان مهاجم به خوابگاه دخترانه فاطمیه کرمانشاه',
    summary: ''
  };
  const second = {
    title: 'دستگیری عوامل حمله به یک خوابگاه دانشجویی دخترانه در کرمانشاه',
    summary: ''
  };
  assert.equal(isDuplicateStory(second, [first]), true);
});
