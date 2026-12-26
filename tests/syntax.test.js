// Every script must at least parse: a typing error in a browser file stops the whole page.
const test = require('node:test'), fs = require('fs'), path = require('path'), vm = require('vm');
test('all site scripts parse', () => { const root = path.join(__dirname, '..'); for (const d of ['', 'public']) for (const f of fs.readdirSync(path.join(root, d)).filter(f => f.endsWith('.js'))) new vm.Script('(function(){' + fs.readFileSync(path.join(root, d, f), 'utf8').replace(/^#!.*/, '') + '\n})', { filename: f }); });
