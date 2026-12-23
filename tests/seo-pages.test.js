// Public pages for search engines: every page has a title, description, canonical, valid structured data, is in the sitemap, has a route, and its internal links work.
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('fs'), path = require('path');
const pub = path.join(__dirname, '..', 'public'), SITE = (fs => fs.readFileSync(path.join(__dirname, '..', 'public', 'index.html'), 'utf8').match(/<link rel="canonical" href="(https:\/\/[^"\/]+)/)[1])(require('fs')); // the site address, read from the home page so a domain change needs no test edit
const NEW = ['nin-modification', 'nin-attestation', 'nin-date-of-birth-correction', 'nin-delinking-and-self-service-modification', 'ipe-modification-clearance', 'how-to-change-details-on-nin', 'nin-enrollment-booking', 'home-service-nin-enrollment', 'nin-enrollment-office-appointment', 'nin-enrollment-requirements', 'bulk-nin-validation-excel-upload'];
const sitemap = fs.readFileSync(path.join(pub, 'sitemap.xml'), 'utf8'), vercel = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'vercel.json'), 'utf8'));
const routes = new Set(vercel.rewrites.map(r => r.source));
for (const slug of NEW) test('SEO page /' + slug + ' is complete', () => {
  const s = fs.readFileSync(path.join(pub, slug + '.html'), 'utf8');
  const title = /<title>(.*?)<\/title>/.exec(s)[1], desc = /<meta name="description" content="(.*?)">/.exec(s)[1];
  assert.ok(title.length >= 30 && title.length <= 100, 'title length ' + title.length); assert.ok(desc.length >= 80 && desc.length <= 175, 'description length ' + desc.length);
  assert.ok(s.includes('<link rel="canonical" href="' + SITE + '/' + slug + '">')); assert.equal((s.match(/<h1>/g) || []).length, 1);
  const ld = [...s.matchAll(/<script type="application\/ld\+json">(.*?)<\/script>/gs)].map(m => JSON.parse(m[1])); assert.equal(ld.length, 1);
  const types = ld[0]['@graph'].map(x => x['@type']); assert.ok(types.includes('FAQPage') && types.includes('BreadcrumbList') && (types.includes('Service') || types.includes('Article')));
  const faq = ld[0]['@graph'].find(x => x['@type'] === 'FAQPage').mainEntity; assert.ok(faq.length >= 5); for (const q of faq) assert.ok(s.includes('<summary>' + q.name.replace(/&/g, '&amp;') + '</summary>') || s.includes(q.name.replace(/’/g, '’')), 'FAQ text matches page: ' + q.name);
  assert.ok(sitemap.includes('<loc>' + SITE + '/' + slug + '</loc>'), 'in sitemap'); assert.ok(routes.has('/' + slug), 'has a route');
  assert.ok(!/NIMC (partner|approved|official)/i.test(s), 'makes no false NIMC claim'); assert.ok(/not part of NIMC/.test(s) || slug === 'ipe-modification-clearance', 'says we are not NIMC');
  for (const m of s.matchAll(/href="(\/[a-z0-9\-]*)(#[a-z0-9\-]*)?"/g)) { const p = m[1]; if (['/', '/login', '/register'].includes(p)) continue; assert.ok(routes.has(p) || fs.existsSync(path.join(pub, p.slice(1))), 'broken link ' + p); }
});
test('the home page, guides and every footer link the new pages', () => {
  const idx = fs.readFileSync(path.join(pub, 'index.html'), 'utf8'), g = fs.readFileSync(path.join(pub, 'guides.html'), 'utf8');
  for (const slug of NEW.slice(0, 4)) assert.ok(idx.includes('href="/' + slug + '"'), slug + ' on the home page');
  assert.ok(g.includes('/how-to-change-details-on-nin')); for (const m of idx.matchAll(/<script type="application\/ld\+json">(.*?)<\/script>/gs)) JSON.parse(m[1]);
  for (const f of fs.readdirSync(pub).filter(f => /\.html$/.test(f) && !/^google|^app\.html/.test(f))) { const s = fs.readFileSync(path.join(pub, f), 'utf8'); if (s.includes('<footer class="foot">')) assert.ok(s.includes('href="/nin-modification"') && s.includes('href="/how-to-change-details-on-nin"'), f + ' footer'); }
});
test('every page in the sitemap exists', () => { for (const m of sitemap.matchAll(/<loc>(.*?)<\/loc>/g)) { const p = m[1].replace(SITE, '') || '/'; assert.ok(p === '/' || routes.has(p) || fs.existsSync(path.join(pub, p.slice(1) + '.html')), p); } });
