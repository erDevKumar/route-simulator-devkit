#!/usr/bin/env node
import { writeFile } from 'node:fs/promises';
import { parseArgs } from 'node:util';
import { Device, SCENARIOS } from '../lib/device.mjs';
import { junit, runSuite } from '../lib/suite.mjs';

const HELP = `rsim [-s serial] <command>

  load <file>                 GPX, KML, GeoJSON, encoded polyline or "lat,lng" lines
  load-points "lat,lng;..."   a route without a file
  options [key=value ...]     scenario=${SCENARIOS.join('|')}  repeat=once|loop|back_and_forth laps=3 pause=10
                              signal=open_sky|city|tunnel|custom accuracy=40 drift=20 loss_every=60 loss=15 seed=7
                              replay=true rate=2   (each call sets all of them; what is left out goes back to normal)
  speed <km/h>                profile <walk|cycle|drive|flight>
  start | pause | resume | stop | seek <0..1 or 500m> | status
  hold <lat,lng>              stay at one place
  steer <bearing> <km/h>      leave the route; rejoin goes back to it
  log [csv|json]              every position sent in the last run
  test <file> [--scenario name ...] [--speed km/h] [--open package] [--check "command"] [--junit report.xml]
                              one run per scenario ("none" = plain route); exit code 1 if any fails

-s or RSIM_SERIAL picks the device when several are connected.
First, on the phone: Route Simulator > Settings > Developer tools > Control from a computer.`;

const { values: v, positionals: [cmd, ...args] } = parseArgs({
  allowPositionals: true, allowNegative: false, args: process.argv.slice(2).map((a) => (/^-\d/.test(a) ? ` ${a}` : a)), // a negative coordinate is not a flag
  options: { serial: { type: 'string', short: 's' }, scenario: { type: 'string', multiple: true }, speed: { type: 'string' }, open: { type: 'string' }, check: { type: 'string' }, junit: { type: 'string' }, help: { type: 'boolean', short: 'h' } },
});
const d = new Device(v.serial);
const arg = (i, what) => { if (args[i] === undefined) throw new Error(`${cmd} needs ${what}`); return args[i].trim(); };
const pairs = () => Object.fromEntries(args.map((a) => { const i = a.indexOf('='); if (i < 1) throw new Error(`expected key=value, got ${a}`); return [a.slice(0, i), a.slice(i + 1)]; }));

const commands = {
  load: () => d.load(arg(0, 'a file')),
  'load-points': () => d.loadPoints(arg(0, 'points')),
  options: () => d.options(pairs()),
  speed: () => d.speed(arg(0, 'km/h')),
  profile: () => d.profile(arg(0, 'walk, cycle, drive or flight')),
  start: () => d.start(), pause: () => d.pause(), resume: () => d.resume(), stop: () => d.stop(), status: () => d.status(), rejoin: () => d.rejoin(),
  seek: () => d.seek(arg(0, 'a share or metres')),
  hold: () => d.hold(arg(0, 'lat,lng')),
  steer: () => d.steer(arg(0, 'a bearing'), arg(1, 'km/h')),
  log: () => d.log(args[0]),
  test: async () => {
    const results = await runSuite(d, {
      route: arg(0, 'a route file'), scenarios: v.scenario ?? ['none'], speed: v.speed, open: v.open, check: v.check,
      onResult: (r) => console.log(`${r.failure ? 'FAIL' : 'PASS'} ${r.name} (${r.seconds} s)${r.failure ? `: ${r.failure}` : ''}`),
    });
    if (v.junit) await writeFile(v.junit, junit(results));
    if (results.some((r) => r.failure)) process.exitCode = 1;
  },
};

if (v.help || !cmd) console.log(HELP);
else try {
  if (!Object.hasOwn(commands, cmd)) throw new Error(`unknown command ${cmd}; see rsim --help`);
  const out = await commands[cmd]();
  if (out !== undefined) console.log(typeof out === 'string' ? out : JSON.stringify(out, null, 2));
} catch (e) { console.error(e.message); process.exitCode = 1; }
