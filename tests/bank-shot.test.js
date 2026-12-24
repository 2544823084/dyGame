import { test } from 'node:test';
import assert from 'node:assert/strict';
import { bankShot } from '../src/bank-shot.js';

const map = (...structures) => ({ width: 100, height: 80, structures });
const vertical = { x: 5, y: -4, w: 1, h: 12 };
const horizontal = { x: -4, y: 5, w: 12, h: 1 };
const origin = { x: 0, y: 0 };
const accept = () => true;
const unexpected = () => assert.fail('不可行的反射路径不应进入实战验证');
function close(a, b) {
  assert.ok(typeof a === 'number' && Math.abs(a - b) < 1e-9, `${a} ≠ ${b}`);
}

test('竖墙左右两面以武器中心为准，验证收到两段总长和出手角', () => {
  for (const x of [0, 11]) {
    const dx = x === 0 ? 9.6 : -9.6;
    const angle = bankShot(map(vertical), { x, y: 0 }, { x, y: 6 }, .2, 15, (a, distance) => {
      close(a, Math.atan2(6, dx));
      close(distance, Math.hypot(dx, 6));
      return true;
    });
    close(angle, Math.atan2(6, dx));
  }
});

test('横墙上下两面支持不等长的入射和出射段', () => {
  for (const y of [0, 11]) {
    const sign = y === 0 ? 1 : -1;
    const to = { x: 6, y: y + sign * 2 };
    const angle = bankShot(map(horizontal), { x: 0, y }, to, .2, 15, accept);
    close(angle, Math.atan2(sign * 7.6, 6));
    // 武器中心在距墙 .2 米处调转法向，切向不变。
    const hitX = sign * 4.8 / Math.tan(angle);
    close(hitX + sign * 2.8 / Math.tan(angle), to.x);
  }
});

test('跨越两条接缝，先映射同一张地图上的墙、交点和目标再求反射', () => {
  const gate = { x: -46, y: -40, w: 1, h: 8 };
  const from = { x: 48, y: 38 }, to = { x: -49, y: -38 };
  close(bankShot(map(gate), from, to, .2, 12, accept), Math.atan2(4, 8.6));
  const other = { x: -50, y: -36, w: 8, h: 1 };
  close(bankShot(map(other), from, to, .2, 12, accept), Math.atan2(7.6, 3));
});

test('短边、端头、出手点在墙上、分处墙两侧和超出射程均被提前排除', () => {
  const short = { x: 0, y: 5, w: 8, h: 1 };
  for (const [wall, from, to] of [
    [short, { x: -4, y: 0 }, { x: 4, y: 0 }],
    [short, { x: -4, y: 0 }, { x: 4.2, y: 0 }],
    [short, { x: -5, y: 0 }, { x: -1, y: 6 }],
    [vertical, { x: 5.5, y: 1 }, origin],
    [vertical, origin, { x: 6.4, y: 1 }],
    [horizontal, origin, { x: 4, y: 5.2 }],
  ]) {
    assert.equal(bankShot(map(wall), from, to, .2, 20, unexpected), null);
  }
  const to = { x: 1, y: 0 };
  assert.equal(bankShot(map(vertical), origin, to, .2, 8.59, unexpected), null);
  assert.equal(bankShot(map(vertical), origin, to, .2, 8.6, accept), 0);
});

test('仅考虑固定墙，真实弹道验证失败则试其它墙，优先选择更短的可用路线', () => {
  const near = { ...vertical, x: 3 };
  const to = { x: 0, y: 6 };
  const board = map(near, vertical);
  board.movers = [{ ...vertical, x: 2 }];
  const long = Math.atan2(6, 9.6), short = Math.atan2(6, 5.6);
  close(bankShot(board, origin, to, .2, 15, accept), short);
  close(bankShot(map(vertical, near), origin, to, .2, 15, accept), short);
  close(bankShot(board, origin, to, .2, 15, (_, length) => length > 10), long);
  assert.equal(bankShot(board, origin, to, .2, 15, () => false), null);
});
