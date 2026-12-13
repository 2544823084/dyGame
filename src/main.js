/* 启动 */
var XY = (globalThis.XY = globalThis.XY || {});

XY.main = function () {
  XY.engine.init();
  XY.engine.start();
  XY.platform.onResize(function () {
    if (XY.draw.canvas) XY.draw.resize(XY.platform.info.windowWidth, XY.platform.info.windowHeight);
  });
};
