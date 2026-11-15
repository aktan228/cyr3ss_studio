import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const sections = ['CYR3S — third-party software notices\n\nGenerated from installed production dependencies. Asset credits: /model-sources.html.\n'];
const missing = [];
let count = 0;
for (const scope of ['', 'server']) {
  const base = path.join(root, scope);
  const lockPath = path.join(base, 'package-lock.json');
  if (!fs.existsSync(lockPath)) continue;
  const lock = JSON.parse(fs.readFileSync(lockPath, 'utf8'));
  for (const [location, entry] of Object.entries(lock.packages ?? {}).sort(([a], [b]) => a.localeCompare(b))) {
    if (!location || entry.dev || entry.link) continue;
    const directory = path.join(base, location);
    const manifest = path.join(directory, 'package.json');
    if (!fs.existsSync(manifest)) throw new Error(`Install dependencies first: ${scope}/${location}`);
    const pkg = JSON.parse(fs.readFileSync(manifest, 'utf8'));
    const author = typeof pkg.author === 'string' ? pkg.author : pkg.author?.name;
    const repository = typeof pkg.repository === 'string' ? pkg.repository : pkg.repository?.url;
    const files = fs.readdirSync(directory).filter(name => /^(licen[sc]e|copying|copyright|notice)(\.|$|-)/i.test(name) && fs.statSync(path.join(directory, name)).isFile()).sort();
    const heading = `${pkg.name} ${pkg.version} (${scope || 'website'})`;
    sections.push(`\n${'='.repeat(72)}\n${heading}\nLicense metadata: ${JSON.stringify(pkg.license ?? pkg.licenses ?? 'not supplied')}\n${author ? `Author: ${author}\n` : ''}${repository ? `Source: ${repository}\n` : ''}`);
    if (!files.length) {
      const readme = fs.readdirSync(directory).find(name => /^readme(\.|$)/i.test(name));
      const content = readme ? fs.readFileSync(path.join(directory, readme), 'utf8') : '';
      const licenseSection = content.match(/^#{1,6}\s+License[^\n]*\n[\s\S]*/im)?.[0];
      if (licenseSection) sections.push(`\n--- ${readme}: license section ---\n${licenseSection}\n`);
      else missing.push(heading);
    }
    for (const file of files) sections.push(`\n--- ${file} ---\n${fs.readFileSync(path.join(directory, file), 'utf8')}\n`);
    count++;
  }
}
if (missing.length) sections.push(`\nPackages without a top-level license/notice file (metadata above is not a substitute for full terms):\n${missing.join('\n')}\n`);
fs.mkdirSync(path.join(root, 'public/licenses'), { recursive: true });
fs.writeFileSync(path.join(root, 'public/licenses/third-party-notices.txt'), sections.join(''), 'utf8');
console.log(`Generated notices for ${count} production packages; ${missing.length} without a top-level notice.`);
