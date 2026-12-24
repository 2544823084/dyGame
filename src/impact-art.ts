import type { Scene } from './render.js';

type Brush = CanvasRenderingContext2D;
const tau = 2 * Math.PI;
const ink = '#263355';
const ready = new WeakSet<Scene>();

function shape(c: Brush, points: number[], color: string, border = 0) {
  c.beginPath();
  c.moveTo(points[0], points[1]);
  for (let i = 2; i < points.length; i += 2) c.lineTo(points[i], points[i + 1]);
  c.closePath();
  if (border) {
    c.lineJoin = 'round';
    c.strokeStyle = ink;
    c.lineWidth = border;
    c.stroke();
  }
  c.fillStyle = color;
  c.fill();
}

// One small shared set for all heroes, directions and damage strengths.
export function prepareImpacts(r: Scene) {
  if (ready.has(r)) return;
  ready.add(r);
  r.paint('impact:star', 224, 192, c => {
    c.translate(112, 96);
    const rays = [
      -103, 9, -43, -14, -78, -59, -24, -37, -14, -88, 8, -39,
      55, -77, 39, -24, 97, -42, 46, -4, 105, 23, 41, 20,
      62, 78, 13, 44, -16, 90, -23, 38, -84, 68, -44, 18,
    ];
    shape(c, rays, '#ff6130', 9);
    c.scale(.85, .85);
    shape(c, rays, '#ffda30');
    c.rotate(.17);
    c.scale(.69, .69);
    shape(c, rays, '#fffce1');
  });
  r.paint('impact:cut', 288, 104, c => {
    shape(c, [4, 68, 120, 39, 284, 29, 172, 58], '#ffad24', 6);
    shape(c, [5, 65, 134, 39, 279, 30, 170, 51], '#fffef1');
    shape(c, [24, 34, 87, 15, 157, 7, 86, 28], '#fff685', 5);
    shape(c, [160, 98, 220, 74, 271, 71, 223, 84], '#ffdb35', 5);
  });
  r.paint('impact:step', 96, 68, c => {
    // Warm edges remain visible against both grass and the yellow paths.
    for (const [x, y, radius] of [[28, 35, 13], [46, 29, 21], [68, 38, 16], [10, 8, 5], [87, 23, 4]]) {
      for (const lift of [0, 5]) {
        c.beginPath();
        c.arc(x, y - lift, radius, 0, tau);
        c.fillStyle = lift ? '#fffbe0' : '#df9554';
        c.fill();
      }
    }
  });
  r.paint('impact:rush', 160, 72, c => {
    shape(c, [2, 23, 101, 9, 154, 19, 94, 21], '#ffffff');
    shape(c, [35, 51, 145, 55, 111, 64], '#fff9cc');
  });
  for (const own of [false, true]) {
    r.paint(own ? 'impact:home' : 'impact:rest', 160, 160, c => {
      c.translate(80, 80);
      c.beginPath();
      c.arc(0, 0, 65, 0, tau);
      c.fillStyle = own ? '#fff8acbb' : '#22446866';
      c.fill();
      c.lineWidth = 12;
      c.strokeStyle = ink;
      c.stroke();
      c.lineWidth = 6;
      c.strokeStyle = own ? '#ffcf24' : '#b5ecff';
      c.stroke();
      if (own) for (let i = 0; i < 4; i++) {
        shape(c, [0, -77, 10, -64, 0, -51, -10, -64], '#fff67e', 5);
        c.rotate(tau / 4);
      }
    });
  }
  r.paint('impact:recall', 48, 48, c => {
    shape(c, [9, 4, 39, 24, 9, 44, 17, 24], '#5effef', 7);
    shape(c, [9, 4, 39, 24, 17, 24], '#eafffc');
  });
  r.paint('impact:marker', 80, 60, c => {
    shape(c, [6, 8, 40, 18, 74, 8, 40, 54], '#ffb219', 10);
    shape(c, [6, 8, 40, 18, 74, 8, 40, 32], '#fff697');
  });
}
