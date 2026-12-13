/* 供 Node 端做逻辑冒烟测试/数值模拟：不加载渲染层 */
require('../src/platform.js');
require('../src/core/util.js');
require('../src/data/keywords.js');
require('../src/data/cards.js');
require('../src/data/characters.js');
require('../src/data/relics.js');
require('../src/data/enemies.js');
require('../src/data/events.js');
require('../src/battle.js');
require('../src/run.js');
require('../src/growth.js');

module.exports = globalThis.XY;
