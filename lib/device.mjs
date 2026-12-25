import { execFile } from 'node:child_process';
import { basename } from 'node:path';
import { promisify } from 'node:util';
import { setTimeout as sleep } from 'node:timers/promises';

const run = promisify(execFile);
const APP = process.env.RSIM_APP_ID ?? 'com.routesimulator.app';
const FILES = `/sdcard/Android/data/${APP}/files`;

export const SCENARIOS = ['delivery', 'ride', 'signal_loss'];

/** adb joins its arguments into one line for the phone's shell, so every value is quoted for that shell. */
export const quote = (v) => `'${String(v).replaceAll("'", `'\\''`)}'`;

/** The reply is the JSON in `Broadcast completed: result=-1, data="..."`. */
export function parseReply(out) {
  const data = /Broadcast completed: result=-?\d+(?:, data="([\s\S]*)")?\s*$/.exec(out)?.[1];
  if (!data) throw new Error('No answer from Route Simulator. Is version 1.0.0 or later installed on the device?');
  const reply = JSON.parse(data);
  if (reply.error) throw new Error(reply.error);
  return reply;
}

export class Device {
  /** @param {string} [serial] as shown by `adb devices`; not needed with a single device */
  constructor(serial = process.env.RSIM_SERIAL, exec = async (args) => (await run('adb', args, { maxBuffer: 256 * 1024 * 1024 })).stdout) {
    this.adb = (...args) => exec(serial ? ['-s', serial, ...args] : args);
  }

  shell(...words) { return this.adb('shell', words.map(quote).join(' ')); }

  async send(action, extras = {}) {
    const words = ['am', 'broadcast', '--include-stopped-packages', '-n', `${APP}/com.routesimulator.app.automation.AutomationReceiver`, '-a', `${APP}.automation.${action}`];
    for (const [k, v] of Object.entries(extras)) if (v !== undefined) words.push('--es', k, String(v));
    return parseReply(await this.shell(...words));
  }

  status() { return this.send('STATUS'); }

  /** GPX, KML, GeoJSON, an encoded polyline, or lines of "lat,lng". */
  async load(file) {
    const name = basename(file).replace(/[^A-Za-z0-9._-]/g, '_');
    await this.send('STATUS'); // makes the app's own folder
    await this.adb('push', file, `${FILES}/${name}`);
    return this.send('LOAD', { file: name });
  }

  loadPoints(points, name) { return this.send('LOAD_ROUTE', { points, name }); }
  options(o = {}) { return this.send('OPTIONS', o); }
  speed(kmh) { return this.send('SET_SPEED', { kmh }); }
  profile(profile, realistic) { return this.send('SET_PROFILE', { profile, realistic }); }
  pause() { return this.send('PAUSE'); }
  stop() { return this.send('STOP'); }
  seek(to) { return this.send('SEEK', String(to).endsWith('m') ? { meters: String(to).slice(0, -1) } : { fraction: to }); }
  steer(bearing, kmh) { return this.send('STEER', { bearing, kmh }); }
  rejoin() { return this.send('REJOIN'); }

  /** Android lets a run start only while the app is on screen, so it is opened first. */
  async #front() {
    await this.shell('cmd', 'deviceidle', 'tempwhitelist', '-d', '30000', APP);
    await this.shell('am', 'start', '-n', `${APP}/.MainActivity`);
    await sleep(1000);
  }
  async start() { await this.#front(); return this.send('START'); }
  async resume() { await this.#front(); return this.send('RESUME'); }
  async hold(point) { await this.#front(); return this.send('HOLD', { point }); }

  open(pkg) { return this.shell('monkey', '-p', pkg, '-c', 'android.intent.category.LAUNCHER', '1'); }

  /** Every position sent in the last run. */
  async log(format = 'csv') { await this.send('LOG', { format }); return this.shell('cat', `${FILES}/last_run.${format}`); }

  /** Starts from the beginning whatever ran before, and resolves once the new run is going. */
  async startFresh() {
    await this.stop();
    await this.#until((s) => s.state === 'IDLE', 'the last run did not stop');
    await this.start();
    return this.#until((s) => s.state !== 'IDLE', 'the run did not start');
  }

  async #until(ok, failure) {
    for (let i = 0; i < 40; i++) {
      const s = await this.status();
      if (ok(s)) return s;
      await sleep(250);
    }
    throw new Error(failure);
  }

  /** Resolves with the last status once the run is no longer going. */
  async finished(everyMs = 1000) {
    for (;;) {
      const s = await this.status();
      if (s.state !== 'RUNNING' && s.state !== 'PAUSED') return s;
      await sleep(everyMs);
    }
  }
}
