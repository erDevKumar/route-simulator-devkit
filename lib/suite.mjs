import { spawn } from 'node:child_process';

const xml = (s) => String(s).replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, '').replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;');

/** @param {{name: string, seconds: number, failure?: string}[]} cases */
export function junit(cases) {
  const body = cases.map((c) => `  <testcase classname="scenario" name="${xml(c.name)}" time="${c.seconds}">${c.failure ? `<failure message="${xml(c.failure)}"/>` : ''}</testcase>\n`).join('');
  return `<?xml version="1.0" encoding="UTF-8"?>\n<testsuite name="Route Simulator" tests="${cases.length}" failures="${cases.filter((c) => c.failure).length}">\n${body}</testsuite>\n`;
}

const command = (line, env) => new Promise((done) => {
  spawn(line, { shell: true, stdio: 'inherit', env: { ...process.env, ...env } }).on('close', done).on('error', () => done(-1));
});

/**
 * Drives [route] once per scenario. While each run goes, [check] is run with RSIM_SCENARIO set; a non-zero exit fails
 * that scenario. "none" is the plain route.
 */
export async function runSuite(device, { route, scenarios, speed, open, check, onResult = () => {} }) {
  await device.load(route);
  if (speed) await device.speed(speed);
  const results = [];
  for (const name of scenarios) {
    const began = Date.now();
    let failure;
    try {
      await device.options(name === 'none' ? {} : { scenario: name });
      await device.startFresh();
      if (open) await device.open(open);
      const code = check ? await command(check, { RSIM_SCENARIO: name }) : 0;
      const end = await device.finished();
      if (end.state !== 'COMPLETED') failure = `the run ended as ${end.state}${end.reason ? ` (${end.reason})` : ''}`;
      else if (code !== 0) failure = `check exited with ${code}`;
    } catch (e) { failure = e.message; await device.stop().catch(() => {}); }
    const result = { name, seconds: Math.round((Date.now() - began) / 1000), failure };
    results.push(result);
    onResult(result);
  }
  return results;
}
