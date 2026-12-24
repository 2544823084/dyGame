import { build, context } from 'esbuild';
import { copyFile, mkdir, readFile, readdir, rm, writeFile } from 'node:fs/promises';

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
// All visuals are drawn locally. Only ship sound effects as external files.
const assets = (await readdir('assets/sfx'))
  .filter((name) => name.endsWith('.mp3'))
  .map((name) => 'assets/sfx/' + name);

async function copyAssets(dest) {
  await mkdir(dest + '/assets/sfx', { recursive: true });
  // An incremental build over a previous 3D release must also drop its
  // generated texture pages, especially in the size-limited mini hosts.
  for (const file of ['heroes.png', 'legends.png', 'weapons.png', 'lagoon.jpg', 'beach.jpg']) {
    await rm(dest + '/assets/' + file, { force: true });
  }
  for (const path of assets) {
    await copyFile(path, dest + '/' + path);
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
  for (const path of assets) {
    embedded[path] = 'data:audio/mpeg;base64,' + await readFile(path, 'base64');
  }
  const script = 'globalThis.__embeddedGameAssets=' + JSON.stringify(embedded) + ';\n' +
    await readFile(options.outfile, 'utf8');
  const notice = await readFile('NOTICE.txt', 'utf8');
  const html = (await readFile('index.html', 'utf8'))
    .replace('<script src="game.js"></script>', () =>
      '<script>' + script.replace(/<\/script/gi, '<\\/script') + '</script>\n<!--\n' + notice + '-->');
  await writeFile('dist/一掷封神.html', html);
  console.log('已生成 dist/web、dist/wechat、dist/douyin 和 dist/一掷封神.html');
}
