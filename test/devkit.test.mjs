import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Device, parseReply, quote } from '../lib/device.mjs';
import { junit, runSuite } from '../lib/suite.mjs';

const reply = (o) => `Broadcasting: Intent { act=x }\nBroadcast completed: result=-1, data="${JSON.stringify(o)}"\n`;

test('replies', () => {
  assert.equal(parseReply(reply({ state: 'IDLE', loaded: 'a "b"' })).loaded, 'a "b"');
  assert.throws(() => parseReply(reply({ error: 'automation is off' })), /automation is off/);
  assert.throws(() => parseReply('Broadcast completed: result=0'), /No answer/);
});

test('values cannot break out of the phone\'s shell', async () => {
  assert.equal(quote("a'; reboot; '"), `'a'\\''; reboot; '\\'''`);
  let sent;
  await new Device('S1', async (a) => { sent = a; return reply({}); }).loadPoints('1,2;3,4', '$(reboot)');
  assert.deepEqual(sent.slice(0, 3), ['-s', 'S1', 'shell']);
  assert.match(sent[3], /'1,2;3,4' '--es' 'name' '\$\(reboot\)'$/);
});

test('suite: a failed check, a refused scenario and a pass', async () => {
  let polls = 0, scenario, state = 'COMPLETED'; // left over from an earlier run
  const device = new Device(undefined, async (a) => {
    const line = a.join(' ');
    if (line.includes('OPTIONS')) { scenario = /'scenario' '(\w+)'/.exec(line)?.[1]; if (scenario === 'nope') return reply({ error: 'bad scenario' }); }
    if (line.includes('.STOP')) state = 'IDLE';
    if (line.includes('.START')) state = 'RUNNING';
    else if (state === 'RUNNING' && line.includes('.STATUS') && polls++) { state = 'COMPLETED'; }
    return reply({ state });
  });
  const r = await runSuite(device, { route: 'r.gpx', scenarios: ['none', 'delivery', 'nope'], check: '[ "$RSIM_SCENARIO" != delivery ]' });
  assert.deepEqual(r.map((x) => x.failure), [undefined, 'check exited with 1', 'bad scenario']);
  assert.match(junit(r), /tests="3" failures="2"/);
  assert.match(junit([{ name: 'a<b&"', seconds: 1 }]), /name="a&lt;b&amp;&quot;"/);
});
