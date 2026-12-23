// Exercise the standalone inspector with all networking disabled.
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { chromium } from 'playwright-core';
import { loadImage, createCanvas } from '@napi-rs/canvas';

const b = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || '/usr/bin/chromium' });
try {
  const page = await b.newPage({
    viewport: { width: 1200, height: 800 },
    offline: true,
    acceptDownloads: true,
  });
  page.setDefaultTimeout(8000);
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('request', (req) => {
    if (!req.url().startsWith('data:')) errors.push(req.url().slice(0, 90));
  });
  await page.setContent(await readFile('dist/动作查看器.html', 'utf8'));
  await page.locator('#toggle').click();
  const stamp = () => page.locator('#stamp').innerText();
  const image = () => page.locator('#canvas').evaluate((c) => c.toDataURL().slice(-8000));
  const ptr = () => page.locator('#coords').innerText();
  const results = await page.evaluate(() => {
    const canvas = document.querySelector('#canvas');
    const poses = [];
    for (const hero of document.querySelectorAll('#heroes button')) {
      hero.click();
      for (const action of document.querySelectorAll('#moves button')) {
        action.click();
        const t = document.querySelector('#time');
        t.value = '.4';
        t.dispatchEvent(new Event('input'));
        const caption = document.querySelector('#caption').textContent;
        const spot = document.querySelector('#coords').textContent;
        const data = canvas.getContext('2d').getImageData(0, 0, canvas.width, canvas.height).data;
        let coverage = 0;
        for (let i = 3; i < data.length; i += 4) if (data[i] > 127) coverage++;
        if (spot.includes('NaN') || coverage < 80000) throw Error(caption + ' 未正确绘制');
        poses.push(caption);
      }
    }
    return poses;
  });
  assert.equal(new Set(results).size, 40);
  await page.locator('#heroes button').first().click();
  await page.getByRole('button', { name: '蓄力' }).click();
  const at0 = await stamp(),
    p0 = await ptr();
  await page.locator('#next').click();
  assert.notEqual(await stamp(), at0);
  assert.notEqual(await ptr(), p0);
  await page.locator('#back').click();
  assert.equal(await stamp(), at0);
  const before = await image();
  await page.locator('#mirror').click();
  assert.notEqual(await image(), before);
  assert.notEqual(await ptr(), p0);
  for (const id of ['bones', 'gear']) {
    const first = await image();
    await page.locator('#' + id).click();
    assert.notEqual(await image(), first);
  }
  await page.selectOption('#speed', '.25');
  const [download] = await Promise.all([page.waitForEvent('download'), page.locator('#save').click()]);
  assert.match(download.suggestedFilename(), /^孙悟空-蓄力-0ms\.png$/);
  const output = await loadImage(await download.path());
  assert.deepEqual([output.width, output.height], [1080, 850]);
  const ctx = createCanvas(1080, 850).getContext('2d');
  ctx.drawImage(output, 0, 0);
  assert.equal(ctx.getImageData(0, 0, 1, 1).data[3], 0);
  assert.ok(ctx.getImageData(540, 425, 1, 1).data[3] > 0);
  await page.setViewportSize({ width: 375, height: 812 });
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  await page.locator('#toggle').click();
  await page.waitForFunction((old) => document.querySelector('#stamp').textContent !== old, at0);
  assert.deepEqual(errors, []);
  console.log('离线动作查看器通过，40 组动作、步进、镜像、图层、透明 PNG 导出和窄屏布局');
} finally {
  await b.close();
}
