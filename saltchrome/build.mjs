// Packs the whole game into one file you can open with a double-click: node saltchrome/build.mjs
// (Browsers won't load separate modules straight from disk, so the game, three.js, the models and the fonts all go inside the page.)
import { execFileSync } from 'node:child_process'; import { readFileSync, writeFileSync, statSync } from 'node:fs'; import { dirname, join } from 'node:path'; import { fileURLToPath } from 'node:url';
const here = dirname(fileURLToPath(import.meta.url)), at = f => join(here, f);
const data = ['people', 'car'].map(n => `${n}:"${readFileSync(at(`assets/${n}.bin`)).toString('base64')}"`).join(',');
const js = execFileSync('npx', ['--yes', 'esbuild@0.25.0', at('src/main.js'), '--bundle', '--format=esm', '--minify', '--charset=utf8', '--legal-comments=inline', '--alias:three=' + at('../vendor/three.module.min.js')], { maxBuffer: 1 << 28 }).toString().replace(/<\/script/gi, '<\\/script');
let html = readFileSync(at('index.html'), 'utf8');
html = html.replace(/url\((fonts\/[\w-]+\.woff2)\)/g, (_, f) => `url(data:font/woff2;base64,${readFileSync(at(f)).toString('base64')})`);
html = html.replace(/<script type="importmap">.*?<\/script>\n?/s, '').replace('<script type="module" src="src/main.js"></script>', () => `<script>globalThis.SALT_ASSETS={${data}}</script>\n<script type="module">${js}</script>`);
if (/src="src\/|url\(fonts/.test(html)) throw new Error('something was left outside the file');
writeFileSync(at('salt-and-chrome.html'), html); console.log('saltchrome/salt-and-chrome.html', (statSync(at('salt-and-chrome.html')).size / 1024 | 0) + ' KB');
