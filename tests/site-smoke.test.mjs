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

test('contact and appointment forms use the email worker', async () => {
  const [contact, appointment, worker] = await Promise.all([
    readFile(join(root,'contact.html'),'utf8'),
    readFile(join(root,'appointment.html'),'utf8'),
    readFile(join(root,'email-worker/src/index.js'),'utf8')
  ]);
  assert.match(contact, /href="tel:\+989120834322"/);
  assert.match(contact, /mailto:info@karamigilan\.ir/);
  assert.match(appointment, /id="appointment-request"/);
  assert.match(appointment, /https:\/\/mail\.karamigilan\.ir\/send/);
  assert.match(worker, /env\.RESEND_API_KEY/);
  assert.match(worker, /api\.resend\.com\/emails/);
});


test('legal news page renders the latest ten relevant items through the mail worker', async () => {
  const [news, worker] = await Promise.all([
    readFile(join(root,'news.html'),'utf8'),
    readFile(join(root,'email-worker/src/index.js'),'utf8')
  ]);
  assert.match(news, /https:\/\/mail\.karamigilan\.ir\/news/);
  assert.match(news, /legalTitle\.test\(title\)/);
  assert.match(news, /\.slice\(0,10\)/);
  assert.match(news, /item\.source/);
  assert.match(news, /item\.publishedAt/);
  assert.match(worker, /url\.pathname === "\/news"/);
  assert.match(worker, /https:\/\/mokhtari\.ir\/api\/media\/news/);
  assert.match(worker, /trustedHosts/);
  assert.match(worker, /GET, POST, OPTIONS/);
});

test('English legal news uses a translated feed and never renders Persian text', async () => {
  const [page, worker] = await Promise.all([
    readFile(join(root,'en/news.html'),'utf8'),
    readFile(join(root,'email-worker/src/index.js'),'utf8')
  ]);
  assert.match(page, /Array\.isArray\(data\.newsEn\)/);
  assert.match(page, /English translations are temporarily unavailable/);
  assert.match(page, /Read original/);
  assert.match(page, /direction:ltr/);
  assert.match(worker, /async function translatePersianToEnglish/);
  assert.match(worker, /async function buildEnglishNews/);
  assert.match(worker, /newsEn/);
  assert.match(worker, /JSON\.stringify\(\{ ok: true, news, newsEn \}\)/);
});
