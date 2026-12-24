// Joins src/ and the bundled three.js into one self-contained index.html.
import fs from 'node:fs'; import path from 'node:path'; import { fileURLToPath } from 'node:url';
const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..'), rd = f => fs.readFileSync(path.join(root, f), 'utf8');
const js = fs.readdirSync(path.join(root, 'src')).filter(f => f.endsWith('.js')).sort().map(f => rd('src/' + f)).join('\n');
const three = rd('vendor/three.min.js').replace(/^console\.warn\([^\n]*\),\n/, '0,\n');
const html = rd('src/page.html').replace('/*CSS*/', () => rd('src/style.css')).replace('/*THREE*/', () => three).replace('/*GAME*/', () => `(() => {\n'use strict';\n${js}\n})();`);
fs.writeFileSync(path.join(root, 'index.html'), html); console.log('index.html', (html.length / 1024).toFixed(0) + ' KB');
