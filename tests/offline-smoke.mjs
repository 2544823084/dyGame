// Load the delivered inline document with networking disabled, without a game server.
import { chromium } from 'playwright-core';
import { readFile } from 'node:fs/promises';
import assert from 'node:assert/strict';
const html = await readFile('dist/一掷封神.html', 'utf8');
const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM_PATH || '/usr/bin/chromium',
  args: ['--enable-unsafe-swiftshader'],
});
try {
  for (const mode of ['webgl', 'canvas']) {
    const page = await browser.newPage({ viewport: { width: 852, height: 420 }, offline: true });
    const errors = [];
    page.on('pageerror', (error) => errors.push(error.stack));
    page.on('request', (req) => {
      if (!req.url().startsWith('data:')) errors.push(req.url());
    });
    if (mode === 'canvas')
      await page.evaluate(() => {
        const native = HTMLCanvasElement.prototype.getContext;
        HTMLCanvasElement.prototype.getContext = function (type, options) {
          if (type.includes('webgl')) return null;
          return native.call(this, type, options);
        };
      });
    await page.setContent(html);
    await page.waitForFunction(() => !!window.__fengshen);
    assert.equal(await page.evaluate(() => window.__fengshen.renderer), mode);
    await page.keyboard.press('ArrowLeft');
    assert.equal(await page.evaluate(() => window.__fengshen.snapshot().selected), 7);
    await page.keyboard.press('Enter');
    const state = await page.evaluate(() => {
      const g = window.__fengshen;
      g.step(4.5);
      return g.snapshot().state;
    });
    assert.equal(state, 'playing');
    const rig = await page.evaluate(() => window.__fengshen.rig());
    assert.equal(rig.regions, 44);
    assert.equal(rig.players[0].bones, 12);
    const { x, y, time } = rig.players[0];
    assert.ok([x, y, time].every(Number.isFinite));
    if (mode === 'canvas')
      assert.deepEqual(await page.evaluate(() => window.__fengshen.shaders()), {
        title: 0,
        aura: 0,
        bolt: 0,
      });
    await page.keyboard.press('Escape');
    await page.waitForFunction(() => window.__fengshen.buttons().some((b) => b.id === 'resume'));
    const paused = await page.evaluate(() => {
      const game = window.__fengshen;
      const before = game.rig().players[0];
      game.step(1.25);
      return { state: game.snapshot().state, before, after: game.rig().players[0] };
    });
    assert.equal(paused.state, 'paused');
    assert.deepEqual(paused.after, paused.before, '暂停期间角色动作时间和挂点应保持不变');
    assert.deepEqual(errors, []);
    await page.close();
    console.log('单文件离线加载、骨骼绘制、开战和暂停冻结通过', mode);
  }
} finally {
  await browser.close();
}
