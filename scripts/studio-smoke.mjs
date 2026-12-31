import { chromium } from 'playwright-core';
import { mkdtemp, mkdir, readFile, rm } from 'node:fs/promises';
import assert from 'node:assert/strict';
import { tmpdir } from 'node:os';
import { resolve, join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { parsePack } from '../src/pack.mjs';
import { startServer } from './serve.mjs';
import { once } from 'node:events';
import { createHash } from 'node:crypto';

const folder = await mkdtemp(join(tmpdir(), 'lens-studio-'));
const browser = await chromium.launch({ channel: 'chrome', headless: true });
const server = startServer(0);
try {
  await once(server, 'listening');
  const errors = [];
  for (const offline of [true, false]) {
    const context = await browser.newContext({ offline, viewport: { width: 1280, height: 1024 } });
    const page = await context.newPage();
    page.setDefaultTimeout(10000);
    page.on('pageerror', (e) => errors.push(e.message));
    page.on('console', (m) => {
      if (m.type() === 'error') errors.push(m.text());
    });
    page.on('request', (req) => {
      if (!req.url().startsWith(offline ? 'file:' : 'http://127.0.0.1:'))
        errors.push('Unexpected request');
    });
    const url = offline
      ? pathToFileURL(resolve('output/studio/Prompt-Lens-Studio.html')).href
      : 'http://127.0.0.1:' + server.address().port;
    console.log('Checking',offline?'offline HTML':'loopback preview');
    const response = await page.goto(url, {waitUntil:'load',timeout:30000});
    if(!offline) assert.equal(response?.status(),200);
    assert.equal(await page.title(),'Prompt Lens Studio', 'Studio did not load');
    assert.deepEqual(errors,[]);
    await page.waitForFunction(()=>document.querySelectorAll('#library .choice').length>0);
    await page.click('#sample');
    assert.match(await page.getAttribute('#team-link', 'href'), /docs\/TEAMS\.zh-CN\.md$/);
    await page.click('#optimize');
    const draft = await page.inputValue('#input');
    assert.ok((await page.textContent('#output')).endsWith(draft));
    await page.click('#pack-nav');
    await page.click('#engineering');
    await page.click('#check-sample');
    assert.equal(await page.textContent('#check-summary'), '通过 8 / 8');
    await page.click('#try');
    assert.ok((await page.textContent('#output')).includes('失败路径'));
    assert.equal(await page.textContent('#selection'), '缺陷分诊');
    if (offline) {
      await mkdir('output/playwright', { recursive: true });
      await page.locator('#input').blur();
      await page.screenshot({ path: 'output/playwright/zh-studio.png', fullPage: true });
    }
    await page.click('#lang');
    assert.match(await page.getAttribute('#team-link', 'href'), /docs\/TEAMS\.md$/);
    assert.equal(await page.textContent('#selection'), 'Bug triage');
    await page.fill(
      '#input',
      'Signing in redirects users back to the homepage. Investigate the cause before making changes.\nPreserve {{redirectUrl}}.',
    );
    await page.click('#optimize');
    await page.locator('#optimize').blur();
    if (offline) await page.screenshot({ path: 'output/playwright/en-preview.png', fullPage: true });
    await page.fill('#input', 'private-draft-123');
    assert.ok(await page.isHidden('#result'));
    await page.press('#input', 'Control+Enter');
    assert.ok((await page.textContent('#output')).includes('private-draft-123'));
    await page.click('#pack-nav');
    await page.fill('#instruction-en', 'Analyze {{field:project}} and report {{field:project}} risks.');
    assert.equal(await page.textContent('#check-summary'), '');
    await page.click('#check-sample');
    assert.equal(await page.textContent('#check-summary'), 'Passed 7 / 8');
    await page.setInputFiles('#case-file', {
      name: 'sample.json',
      mimeType: 'application/json',
      buffer: Buffer.from(
        JSON.stringify([
          {
            id: 'demo',
            language: 'en',
            template: 'triage',
            draft: 'private-input',
            fields: { project: 'demo-value' },
            includes: ['Analyze demo-value'],
          },
        ]),
      ),
    });
    await page.waitForFunction(
      () => document.getElementById('check-summary').textContent === 'Passed 1 / 1',
    );
    assert.doesNotMatch(await page.textContent('#check-list'), /demo-value|private-input/);
    await page.click('#export');
    assert.ok(await page.isVisible('#version-warning'));
    assert.ok(await page.isHidden('#download'));
    await page.click('#changes-label');
    await page.waitForSelector('#change-list pre');
    assert.match(await page.textContent('#change-list'), /report \{\{field:project\}\}/);
    await page.click('#bump');
    assert.equal(await page.inputValue('#version'), '1.0.1');
    await page.fill('#version', '1.1.0');
    await page.click('#changes-label');
    await page.click('#try');
    assert.ok(await page.isHidden('#result'));
    assert.equal(await page.locator('#variables input').count(), 1);
    await page.fill('#variables input', 'project-secret');
    await page.click('#optimize');
    assert.equal((await page.textContent('#output')).split('project-secret').length, 3);
    await page.click('#pack-nav');
    if (offline) await page.screenshot({ path: 'output/playwright/en-studio.png', fullPage: true });
    const download = page.waitForEvent('download');
    await page.click('#export');
    const path = join(folder, 'pack.json');
    await (await download).saveAs(path);
    const raw = await readFile(path, 'utf8');
    assert.ok(!raw.includes('private-draft-123'));
    assert.doesNotMatch(raw, /demo-value|private-input/);
    assert.ok(!raw.includes('project-secret') && raw.includes('{{field:project}}'));
    assert.equal(parsePack(raw).version, '1.1.0');
    const checksum = createHash('sha256').update(raw).digest('hex');
    await page.waitForFunction(
      (expected) => document.querySelector('#checksum').textContent.endsWith(expected),
      checksum,
    );
    await page.click('#new'); // Default dialog dismissal must not discard a pending export.
    assert.equal(await page.inputValue('#version'), '1.1.0');
    await page.click('#confirm-save');
    assert.ok(await page.isHidden('#dirty'));
    await page.click('#new');
    await page.setInputFiles('#file', path);
    await page.waitForFunction(() => document.getElementById('version').value === '1.1.0');
    await page.setInputFiles('#file', {
      name: 'invalid.json',
      mimeType: 'application/json',
      buffer: Buffer.from('{}'),
    });
    await page.waitForFunction(() =>
      document.getElementById('pack-status').textContent.includes('Invalid pack'),
    );
    assert.equal(await page.inputValue('#version'), '1.1.0');
    page.once('dialog', (dialog) => dialog.accept());
    await page.click('#remove');
    assert.equal(await page.locator('#pack-items button').count(), 3);
    await page.click('#undo-remove');
    assert.equal(await page.locator('#pack-items button').count(), 4);
    assert.match(await page.inputValue('#instruction-en'), /project/);
    await page.emulateMedia({ colorScheme: 'dark' });
    await page.setViewportSize({ width: 360, height: 780 });
    for (const id of ['#pack-nav', '#lab-nav']) {
      await page.click(id);
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), 360);
    }
    await page.fill('#search', 'Debugging');
    await page.locator('#library button').first().click();
    await page.click('#clear-search');
    assert.equal(await page.inputValue('#search'), '');
    page.once('dialog', (dialog) => dialog.accept());
    await page.click('#clear-draft');
    assert.equal(await page.inputValue('#input'), '');
    assert.equal(await page.textContent('#output'), '');
    if (offline) await page.screenshot({ path: 'output/playwright/mobile.png', fullPage: true });
    await context.close();
  }
  assert.deepEqual(errors, []);
  console.log(
    'Studio passed: offline file, HTTP, language, pack import/export, privacy, preview, mobile.',
  );
} finally {
  server.close();
  await browser.close();
  await rm(folder, { recursive: true, force: true });
}
