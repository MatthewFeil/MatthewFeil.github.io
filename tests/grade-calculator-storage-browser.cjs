const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const http = require('node:http');
const { chromium } = require(process.env.PLAYWRIGHT_MODULE_PATH || 'playwright');

// Exercise the calculator source independently of Jekyll and external site services.
const source = fs.readFileSync(path.join(__dirname, '..', 'gradecalculatorv2.html'), 'utf8')
  .replace(/^---[\s\S]*?---\s*/, '');
const server = http.createServer((request, response) => {
  response.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
  response.end(source);
});
const key = 'finals-grade-calculator-v1';

(async () => {
  let browser;
  try {
    await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
    const url = `http://127.0.0.1:${server.address().port}/`;
    browser = await chromium.launch({ headless: true, executablePath: process.env.PLAYWRIGHT_EXECUTABLE_PATH });
    const context = await browser.newContext({ reducedMotion: 'reduce' });
    let page = await context.newPage();
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    const saved = () => page.evaluate(key => JSON.parse(localStorage.getItem(key)), key);
    const showSettings = async () => {
      if (!(await page.locator('#mobile-settings-panel').isVisible())) {
        await page.locator('#mobile-settings-open').click();
      }
    };
    const tryScore = () => page.locator('#trial-toggle').click();
    const open = id => page.locator(`[data-open-dialog="${id}-dialog"]`).click();
    await page.goto(url);
    assert.match(await page.locator('#settings-summary').innerText(), /Final exam counts for 20%/);
    await page.locator('#current-grade').fill('92.5');
    await tryScore();
    await page.locator('#example-final-grade').fill('86');
    await showSettings();
    await page.locator('#rounding-toggle').click();
    await open('rounding');
    await page.locator('#rounding-window').fill('1.25');
    await page.locator('#rounding-window').press('Enter');
    await open('weight');
    await page.locator('#final-weight').fill('35');
    await page.locator('#final-weight').press('Enter');
    await open('scale');
    await page.locator('#scale-1').fill('94');
    await page.locator('#scale-1').press('Enter');
    const expected = await saved();
    assert.equal(expected.scale[1].low, 94);
    assert.equal(expected.finalWeight, 35);
    assert.equal(expected.roundingWindow, 1.25);
    assert.equal(expected.roundingEnabled, false);
    assert.equal(expected.currentGrade, 92.5);
    assert.equal(expected.finalScore, 86);

    // A new page on the same origin must restore inputs and calculated results.
    await page.close();
    page = await context.newPage();
    page.on('pageerror', error => errors.push(error.message));
    await page.goto(url);
    assert.equal(await page.locator('#current-grade').inputValue(), '92.5');
    assert.equal(await page.locator('#example-final-grade').inputValue(), '86');
    await tryScore();
    assert.match(await page.locator('#example-output').innerText(), /90.22%/);
    await showSettings();
    assert.match(await page.locator('#settings-summary').innerText(), /Final exam counts for 35%.*Rounding is off/);
    await open('scale');
    assert.equal(await page.locator('#scale-1').inputValue(), '94');
    await page.locator('#scale-0').fill('10');
    await page.locator('#save-scale').click();
    assert.equal(await page.evaluate(() => document.activeElement.id), 'scale-0');
    assert.equal(await page.locator('#scale-0').getAttribute('aria-invalid'), 'true');
    assert.equal(await page.locator('#scale-0').getAttribute('aria-describedby'), 'scale-message');
    assert.match(await page.locator('#scale-message').textContent(), /A\+ cutoff must be at or above the A cutoff/);
    assert.deepEqual(await saved(), expected);
    await page.locator('#scale-dialog [data-close-dialog]').first().click();
    await open('weight');
    await page.locator('#final-weight').fill('101');
    await page.locator('#final-weight').press('Enter');
    assert.equal(await page.getByRole('dialog', { name: 'Final weight' }).isVisible(), true);
    assert.deepEqual(await saved(), expected);
    await page.locator('#final-weight').fill('50');
    await page.locator('#weight-dialog [data-close-dialog]').first().click();
    await page.locator('#current-grade').fill('151');
    await page.locator('#example-final-grade').fill('101');
    assert.deepEqual(await saved(), expected);
    await page.reload();
    assert.equal(await page.locator('#current-grade').inputValue(), '92.5');
    await tryScore();
    await page.locator('#example-final-grade').fill('');
    await page.locator('#current-grade').fill('');
    await page.reload();
    assert.equal(await page.locator('#current-grade').inputValue(), '');
    assert.equal(await page.locator('#example-final-grade').inputValue(), '');
    assert.equal(await page.locator('#results-panel').isVisible(), false);

    await showSettings();
    for (const [setting, selector, previous, fallback] of [
      ['rounding', '#rounding-window', '1.25', '0.5'],
      ['scale', '#scale-1', '94', '93'],
      ['weight', '#final-weight', '35', '20']
    ]) {
      const committed = await saved();
      await open(setting);
      await page.locator(`#reset-${setting}`).click();
      assert.equal(await page.locator(selector).inputValue(), fallback);
      assert.deepEqual(await saved(), committed);
      await page.locator(`#${setting}-dialog [data-close-dialog]`).first().click();
      await open(setting);
      assert.equal(await page.locator(selector).inputValue(), previous);
      await page.locator(`#reset-${setting}`).click();
      await page.locator(`#save-${setting}`).click();
    }
    await page.reload();
    const reset = await saved();
    assert.equal(reset.roundingWindow, 0.5);
    assert.equal(reset.finalWeight, 20);
    assert.equal(reset.scale[1].low, 93);

    // Reject malformed, unsupported, and out-of-range stored data safely.
    for (const value of ['{broken', JSON.stringify({ version: 2, finalWeight: 50 }),
      JSON.stringify({ version: 1, finalWeight: 101, currentGrade: '99', roundingWindow: -1,
        roundingEnabled: 'false', scale: expected.scale.map(grade => ({ ...grade, name: '<img>' })) })]) {
      await page.evaluate(({ key, value }) => localStorage.setItem(key, value), { key, value });
      await page.reload();
      assert.match(await page.locator('#settings-summary').innerText(), /Final exam counts for 20%.*within 0.5%/);
      assert.equal(await page.locator('#current-grade').inputValue(), '');
    }

    // A displayed cutoff should earn the advertised grade at the shown precision.
    await page.locator('#current-grade').fill('92,012%');
    await page.locator('#current-grade').press('Enter');
    assert.equal(await page.locator('#current-grade').inputValue(), '92,012');
    const targetA = page.locator('#target-results tr').filter({ has: page.getByRole('rowheader', { name: 'A', exact: true }) });
    assert.match(await targetA.innerText(), /94\.46%/);
    const tableStatus = page.locator('#grade-table-status');
    assert.equal(await tableStatus.textContent(), 'Final score targets updated for 92.012% before the final. Guaranteed grade: C.');
    await page.locator('#current-grade').fill('90');
    await page.locator('#current-grade').press('Enter');
    assert.equal(await tableStatus.textContent(), 'Final score targets updated for 90% before the final. Guaranteed grade: C-.');
    const gradeRows = page.locator('#target-results tr:visible');
    assert.equal(await gradeRows.count(), 9);
    assert.match(await gradeRows.last().innerText(), /C-\s+Guaranteed/);
    await page.locator('#current-grade').fill('96');
    await page.locator('#current-grade').press('Enter');
    assert.equal(await gradeRows.count(), 7);
    assert.match(await gradeRows.last().innerText(), /C\+\s+Guaranteed/);
    await page.locator('#current-grade').fill('0');
    await page.locator('#current-grade').press('Enter');
    assert.equal(await gradeRows.count(), 13);
    assert.match(await gradeRows.last().innerText(), /F\s+Guaranteed/);
    await page.locator('#current-grade').fill('92.012');
    await page.locator('#current-grade').press('Enter');
    await tryScore();
    await page.locator('#example-final-grade').fill('94,45%');
    await page.locator('#example-final-grade').press('Enter');
    assert.equal(await page.locator('#example-final-grade').inputValue(), '94,45');
    assert.equal(await page.locator('#projected-percent').innerText(), '92.4996%');
    assert.equal(await page.locator('#projected-letter').innerText(), 'A-');
    await page.locator('#example-final-grade').fill('94.46');
    await page.locator('#example-final-grade').blur();
    assert.equal(await page.locator('#projected-percent').innerText(), '92.5%');
    assert.equal(await page.locator('#projected-letter').innerText(), 'A');

    await page.locator('#current-grade').fill('151%');
    await page.locator('#current-grade').press('Enter');
    assert.equal(await page.locator('#projected-percent').innerText(), '—');
    await tryScore();
    assert.equal(await page.locator('#results-panel').isVisible(), false);
    await page.locator('#current-grade').fill('92.012');
    await page.locator('#current-grade').press('Enter');
    assert.equal(await page.locator('#results-panel').isVisible(), true);

    // Legacy editable F cutoffs become the fixed fallback without discarding other settings.
    await page.evaluate(key => {
      const data = JSON.parse(localStorage.getItem(key));
      data.scale.at(-1).low = 50;
      data.scale[1].low = 94;
      localStorage.setItem(key, JSON.stringify(data));
    }, key);
    await page.reload();
    await showSettings();
    await open('scale');
    assert.equal(await page.locator('#scale-1').inputValue(), '94');
    assert.equal(await page.locator('#scale-12').inputValue(), '0');
    assert.equal(await page.locator('#scale-12').isEditable(), false);
    await page.locator('#save-scale').click();
    assert.equal((await saved()).scale.at(-1).low, 0);

    for (const [width, delay] of [[1280, 200], [390, 300]]) {
      const typingPage = await browser.newPage({ viewport: { width, height: 844 }, reducedMotion: 'reduce' });
      typingPage.on('pageerror', error => errors.push(error.message));
      const time = new Date('2026-01-01T00:00:00Z');
      await typingPage.clock.install({ time });
      await typingPage.clock.pauseAt(new Date(time.getTime() + 1000));
      await typingPage.goto(url);
      const current = typingPage.locator('#current-grade');
      const table = typingPage.locator('#results-panel');
      await current.fill('9');
      await typingPage.clock.runFor(100);
      await current.fill('92.5');
      await typingPage.clock.runFor(delay - 1);
      assert.equal(await table.isVisible(), false);
      await typingPage.clock.runFor(1);
      assert.equal(await table.isVisible(), true);

      await typingPage.locator('#trial-toggle').dispatchEvent('click');
      const exam = typingPage.locator('#example-final-grade');
      const projected = typingPage.locator('#projected-percent');
      await exam.fill('8');
      await typingPage.clock.runFor(100);
      await exam.fill('86');
      await typingPage.clock.runFor(delay - 1);
      assert.equal(await projected.textContent(), '—');
      await typingPage.clock.runFor(1);
      assert.equal(await projected.textContent(), '91.2%');
      await exam.fill('93');
      assert.equal(await projected.textContent(), '91.2%');
      await exam.press('Enter');
      assert.equal(await projected.textContent(), '92.6%');
      await typingPage.close();
    }

    const blocked = await browser.newContext();
    await blocked.addInitScript(() => {
      Storage.prototype.getItem = Storage.prototype.setItem = () => { throw new Error('Storage blocked'); };
    });
    const blockedPage = await blocked.newPage();
    blockedPage.on('pageerror', error => errors.push(error.message));
    await blockedPage.goto(url);
    await blockedPage.locator('#current-grade').fill('90');
    await blockedPage.locator('#trial-toggle').click();
    await blockedPage.locator('#example-final-grade').fill('80');
    await blockedPage.locator('#example-final-grade').blur();
    assert.match(await blockedPage.locator('#example-output').innerText(), /88%/);
    assert.deepEqual(errors, []);
    console.log('Passed: reopening, calculations, saved settings, clearing, resets, invalid edits/data, and blocked storage.');
  } finally {
    if (browser) await browser.close();
    server.close();
  }
})().catch(error => { console.error(error); process.exitCode = 1; });
