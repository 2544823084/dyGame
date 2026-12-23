import { build, context } from 'esbuild';
import { copyFile, mkdir, readFile, readdir, writeFile } from 'node:fs/promises';
import { dirname, extname } from 'node:path';

// render.ts loads @pixi/unsafe-eval, which installs the CSP-safe uniform sync.
// Exclude Pixi 7's unused code generators from packages scanned by mini hosts.
const staticShaders = {
  name: 'static-shaders',
  setup(builder) {
    builder.onLoad(
      { filter: /[\\/]@pixi[\\/]core[\\/]lib[\\/]shader[\\/]utils[\\/].+\.mjs$/ },
      async ({ path }) => {
        const source = await readFile(path, 'utf8');
        if (!source.includes('new Function(')) return;
        const guard = 'function noCodegen(){ throw Error("Dynamic shader generation disabled"); }';
        return { contents: guard + source.replaceAll('new Function(', 'noCodegen(') };
      },
    );
  },
};

const options = {
  entryPoints: ['src/main.ts'],
  bundle: true,
  target: 'es2018',
  minify: true,
  outfile: 'dist/web/game.js',
  plugins: [staticShaders],
};
const types = { '.jpg': 'image/jpeg', '.png': 'image/png', '.mp3': 'audio/mpeg' };
const assets = new Map([['assets/heroes.png', 'rig/heroes.png']]);
for (const entry of await readdir('assets', { recursive: true, withFileTypes: true })) {
  if (!entry.isFile() || !types[extname(entry.name)]) continue;
  // The separate fighter previews are not used by the skeletal renderer.
  if (/^fighter[1-3]\.png$/.test(entry.name)) continue;
  const path = entry.parentPath.replaceAll('\\', '/') + '/' + entry.name;
  assets.set(path, path);
}

async function copyAssets(dest) {
  for (const [path, source] of assets) {
    await mkdir(dirname(dest + '/' + path), { recursive: true });
    await copyFile(source, dest + '/' + path);
  }
  await copyFile('NOTICE.txt', dest + '/NOTICE.txt');
}

await copyAssets('dist/web');
await copyFile('index.html', 'dist/web/index.html');
if (process.argv.includes('--serve')) {
  const ctx = await context(options);
  const server = await ctx.serve({ servedir: 'dist/web', host: '127.0.0.1', port: 3000 });
  console.log('开发服务器 http://127.0.0.1:' + server.port);
} else {
  await build(options);
  for (const [name, appid] of [['wechat', process.env.WX_APPID], ['douyin', process.env.TT_APPID]]) {
    const dest = 'dist/' + name;
    await copyAssets(dest);
    await copyFile(options.outfile, dest + '/game.js');
    await copyFile('platforms/' + name + '/game.json', dest + '/game.json');
    const config = JSON.parse(await readFile('platforms/' + name + '/project.config.json', 'utf8'));
    if (appid) config.appid = appid;
    await writeFile(dest + '/project.config.json', JSON.stringify(config, null, 2) + '\n');
  }

  const embedded = {};
  for (const [path, source] of assets) {
    embedded[path] = 'data:' + types[extname(path)] + ';base64,' + await readFile(source, 'base64');
  }
  const script = 'globalThis.__embeddedGameAssets=' + JSON.stringify(embedded) + ';\n' +
    await readFile(options.outfile, 'utf8');
  const notice = await readFile('NOTICE.txt', 'utf8');
  const html = (await readFile('index.html', 'utf8'))
    .replace('assets/fighter0.png', embedded['assets/fighter0.png'])
    .replace('<script src="game.js"></script>', () =>
      '<script>' + script.replace(/<\/script/gi, '<\\/script') + '</script>\n<!--\n' + notice + '-->');
  await writeFile('dist/一掷封神.html', html);
  console.log('已生成 dist/web、dist/wechat、dist/douyin 和 dist/一掷封神.html');
}
