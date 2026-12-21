// Places for the real sky: node tools/gen-places.js <folder that has node_modules/all-the-cities> [zoneinfo folder]
// content/js/places.js  cities to search in Settings (GeoNames, CC BY 4.0, by way of the all-the-cities package)
// content/js/zones.js   where each time zone's main city is (IANA tz database, public domain)
const fs = require('fs'), path = require('path');
const from = path.resolve(process.argv[2] || '.'), zi = process.argv[3] || '/usr/share/zoneinfo';
const cities = require(require.resolve('all-the-cities', { paths: [from] }));
const CA = { '01': 'AB', '02': 'BC', '03': 'MB', '04': 'NB', '05': 'NL', '07': 'NS', '08': 'ON', '09': 'PE', 10: 'QC', 11: 'SK', 12: 'YT', 13: 'NT', 14: 'NU' };
const keep = cities.filter((c) => (c.country === 'CA' ? c.population >= 1000 : c.country === 'US' ? c.population >= 15000 : c.population >= 60000))
  .sort((a, b) => b.population - a.population);
const line = (c) => [c.name.replace(/\|/g, ' '), c.country === 'CA' ? CA[c.adminCode] || '' : c.country === 'US' ? c.adminCode : '', c.country, c.loc.coordinates[1].toFixed(2), c.loc.coordinates[0].toFixed(2)].join('|');
const out = path.join(__dirname, '..', 'content', 'js');
fs.writeFileSync(path.join(out, 'places.js'), '/* Cities for "Sky over" in Settings, biggest first: name|region|country|lat|lon. Data: GeoNames.org, CC BY 4.0. */\nwindow.PLACES=' + JSON.stringify(keep.map(line).join('\n')) + ';\n');
const deg = (s) => { const g = s.slice(0, 1) === '-' ? -1 : 1, d = s.slice(1), n = d.length > 5 ? [d.slice(0, -4), d.slice(-4, -2), d.slice(-2)] : [d.slice(0, -2), d.slice(-2), 0]; return +(g * (+n[0] + n[1] / 60 + n[2] / 3600)).toFixed(2); };
const Z = {};
for (const l of fs.readFileSync(path.join(zi, 'zone.tab'), 'utf8').split('\n')) {
  if (!l || l[0] === '#') continue;
  const [, co, name] = l.split('\t'), m = co.match(/^([+-]\d+)([+-]\d+)$/);
  Z[name] = [deg(m[1]), deg(m[2])];
}
for (const l of fs.readFileSync(path.join(zi, 'tzdata.zi'), 'utf8').split('\n')) { const p = l.split(' '); if (p[0] === 'L' && Z[p[1]] && !Z[p[2]] && p[2].includes('/')) Z[p[2]] = Z[p[1]]; }
fs.writeFileSync(path.join(out, 'zones.js'), '/* The main city of every time zone: [lat, lon]. From the IANA tz database (public domain). */\nwindow.ZONES=' + JSON.stringify(Z) + ';\n');
console.log(keep.length, 'cities,', Object.keys(Z).length, 'zones');
