/* Switch every page, the sitemap and robots.txt to your own domain:  node scripts/set-domain.js https://yourdomain.com
   Also set BASE_URL to the same address in your hosting settings. */
const fs = require('fs'), path = require('path');
const to = String(process.argv[2] || '').replace(/\/+$/, ''), from = 'https://deboneverify.vercel.app';
if (!/^https:\/\/[a-z0-9.-]+\.[a-z]{2,}$/i.test(to)) { console.error('Usage: node scripts/set-domain.js https://yourdomain.com'); process.exit(1); }
const dir = path.join(__dirname, '..', 'public'); let n = 0;
for (const f of fs.readdirSync(dir).filter(f => /\.(html|xml|txt|webmanifest|json)$/.test(f))) {
  const p = path.join(dir, f), s = fs.readFileSync(p, 'utf8'); if (!s.includes(from)) continue;
  fs.writeFileSync(p, s.split(from).join(to)); n++;
}
console.log('Updated ' + n + ' file(s) to ' + to + '. Now run: npm run stamp');
