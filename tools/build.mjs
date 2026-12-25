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
  // Older packages shipped illustrations and texture pages here.
  for (const file of await readdir(dest + '/assets', { withFileTypes: true })) {
    if (file.isFile() && /\.(png|jpe?g)$/i.test(file.name)) {
      await rm(dest + '/assets/' + file.name);
    }
  }
  for (const path of assets) {
    await copyFile(path, dest + '/' + path);
  }
  await copyFile('NOTICE.txt', dest + '/NOTICE.txt');
}

async function buildMini(name, appid, code) {
  const dest = 'dist/' + name;
  const template = 'platforms/' + name;
  const configPath = dest + '/project.config.json';
  const config = JSON.parse(await readFile(template + '/project.config.json', 'utf8'));
  if (appid) config.appid = appid;
  // Keep the AppID entered in the IDE when the shared template has no ID.
  if (name === 'douyin' && !config.appid) {
    try {
      const local = JSON.parse(await readFile(configPath, 'utf8'));
      if (typeof local.appid === 'string') config.appid = local.appid;
    } catch (error) {
      if (error.code !== 'ENOENT') throw error;
    }
  }
  await copyAssets(dest);
  await copyFile(template + '/game.json', dest + '/game.json');
  await writeFile(configPath, JSON.stringify(config, null, 2) + '\n');
  // Pixi reads globalThis at module load. Some mini-game VMs only expose GameGlobal.
  if (name === 'douyin') {
    code = '(function(globalThis){\n' + code +
      '\n})(typeof globalThis === "undefined" ? GameGlobal : globalThis);\n';
  }
  await writeFile(dest + '/game.js', code);
}

async function buildOffline(code) {
  const embedded = {};
  for (const path of assets) {
    embedded[path] = 'data:audio/mpeg;base64,' + await readFile(path, 'base64');
  }
  const script = 'globalThis.__embeddedGameAssets=' + JSON.stringify(embedded) + ';\n' + code;
  const notice = await readFile('NOTICE.txt', 'utf8');
  const html = (await readFile('index.html', 'utf8'))
    .replace('<script src="game.js"></script>', () =>
      '<script>' + script.replace(/<\/script/gi, '<\\/script') + '</script>\n<!--\n' + notice + '-->');
  await writeFile('dist/一掷封神.html', html);
}

const douyinOnly = process.argv.includes('--douyin');
if (!douyinOnly) {
  await copyAssets('dist/web');
  await copyFile('index.html', 'dist/web/index.html');
}
if (process.argv.includes('--serve')) {
  const ctx = await context(options);
  const server = await ctx.serve({ servedir: 'dist/web', host: '127.0.0.1', port: 3000 });
  console.log('开发服务器 http://127.0.0.1:' + server.port);
} else {
  const { outputFiles } = await build({ ...options, write: false });
  const code = outputFiles[0].text;
  await buildMini('douyin', process.env.TT_APPID, code);
  if (douyinOnly) {
    console.log('请在抖音开发者工具中选择「小游戏」，导入 dist/douyin');
  } else {
    await writeFile(options.outfile, code);
    await buildMini('wechat', process.env.WX_APPID, code);
    await buildOffline(code);
    console.log('已生成 dist/web、dist/wechat、dist/douyin 和 dist/一掷封神.html');
  }
}
