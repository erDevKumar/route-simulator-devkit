#!/usr/bin/env node
// MCP connector: lets an AI assistant move the test phone's GPS. Runs on your computer and talks only to adb.
import { McpServer } from '@modelcontextprotocol/server';
import { StdioServerTransport } from '@modelcontextprotocol/server/stdio';
import * as z from 'zod/v4';
import { Device, SCENARIOS } from '../lib/device.mjs';

const d = new Device();
const server = new McpServer({ name: 'route-simulator', version: '1.0.0' });
const point = z.string().regex(/^-?\d+(\.\d+)?,\s*-?\d+(\.\d+)?$/).describe('latitude,longitude');

const tool = (name, description, shape, run) => server.registerTool(name, { description, inputSchema: z.object(shape) }, async (input) => {
  try {
    const out = await run(input);
    return { content: [{ type: 'text', text: typeof out === 'string' ? out : JSON.stringify(out) }] };
  } catch (e) { return { isError: true, content: [{ type: 'text', text: e.message }] }; }
});

tool('gps_status', 'What the simulated GPS on the Android device is doing: state, position, speed, progress.', {}, () => d.status());
tool('gps_load_route', 'Load a route from a file on this computer (GPX, KML, GeoJSON, encoded polyline) or from points. Does not start it.', {
  file: z.string().optional().describe('absolute path'), points: z.array(point).min(2).optional(),
}, ({ file, points }) => {
  if (!file === !points) throw new Error('give either file or points');
  return file ? d.load(file) : d.loadPoints(points.join(';').replaceAll(' ', ''));
});
tool('gps_start', 'Drive the loaded route. Options left out are normal: driven once, open sky.', {
  speedKmh: z.number().min(1).max(1000).optional(),
  scenario: z.enum(SCENARIOS).optional().describe('delivery: 4 stops of 2 min. ride: 1 min at the pickup. signal_loss: GPS weakens, disappears, returns.'),
  repeat: z.enum(['once', 'loop', 'back_and_forth']).optional(), laps: z.number().int().min(0).optional().describe('0 = until stopped'),
  signal: z.enum(['open_sky', 'city', 'tunnel']).optional(),
}, async ({ speedKmh, ...options }) => {
  await d.options(options);
  if (speedKmh) await d.speed(speedKmh);
  return d.startFresh();
});
tool('gps_control', 'Pause, resume or stop the run.', { action: z.enum(['pause', 'resume', 'stop']) }, ({ action }) => d[action]());
tool('gps_seek', 'Jump along the route.', { fraction: z.number().min(0).max(1).describe('0 = start, 1 = end') }, ({ fraction }) => d.seek(fraction));
tool('gps_hold', 'Keep the device at one place until stopped.', { point }, (i) => d.hold(i.point.replaceAll(' ', '')));
tool('gps_open_app', 'Open an installed app on the device, for example the one being tested.', { package: z.string().regex(/^[A-Za-z][\w]*(\.[A-Za-z][\w]*)+$/) }, (i) => d.open(i.package));
tool('gps_log', 'The last positions sent in the latest run, as CSV.', { rows: z.number().int().min(1).max(500).default(50) }, async ({ rows }) => {
  const [head, ...lines] = (await d.log('csv')).trim().split('\n');
  return [head, ...lines.slice(-rows)].join('\n');
});

await server.connect(new StdioServerTransport());
