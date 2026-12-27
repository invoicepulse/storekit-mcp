#!/usr/bin/env node
// CPU time per route on a deployed store, against the free plan's 10 ms per request.
//
//   node scripts/measure-cpu.mjs <worker-name> <requests.json> [rounds=12]
//
// requests.json: { "origin": "https://…", "headers": { "cookie": "…" }, "requests": [
//   { "name": "Catalog", "path": "/", "method": "GET", "body": "…", "headers": {} } ] }
// Keep that file outside the repository: an admin_session cookie is a working login.
//
// Reads the numbers Cloudflare itself records: `wrangler tail` reports cpuTime for each
// request. Every request carries a tag in its query string, so other traffic on the
// Worker is ignored. Requests go out one at a time, because the tail drops events when
// they arrive together. Prints a Markdown table; nothing is written to the store unless
// a request in the file does so.
import { spawn } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { setTimeout as sleep } from 'node:timers/promises';

const FREE_CPU_MS = 10;
const [worker, file, roundsArg = '12'] = process.argv.slice(2);
if (!worker || !file) {
  console.error('usage: node scripts/measure-cpu.mjs <worker-name> <requests.json> [rounds]');
  process.exit(1);
}
const { origin, headers = {}, requests } = JSON.parse(readFileSync(file, 'utf8'));
const run = crypto.randomUUID().slice(0, 8);
const samples = new Map(requests.map((r) => [r.name, []]));

const tail = spawn('npx', ['wrangler', 'tail', worker, '--format', 'json'], {
  stdio: ['ignore', 'pipe', 'inherit'],
  detached: true, // so the whole npx → wrangler tree can be stopped together
});
let buffer = '';
tail.stdout.setEncoding('utf8').on('data', (chunk) => {
  buffer += chunk;
  // Pretty-printed objects back to back: an event ends at a closing brace in column 0.
  for (let end; (end = buffer.search(/^\}$/m)) !== -1; buffer = buffer.slice(end + 1)) {
    let event;
    try {
      event = JSON.parse(buffer.slice(0, end + 1));
    } catch {
      continue;
    }
    const url = event.event?.request?.url;
    // A Durable Object has its own, much larger, CPU limit.
    if (!url || event.executionModel === 'durableObject') continue;
    const [tag, index] = (new URL(url).searchParams.get('cpu') ?? '').split('-');
    if (tag !== run) continue;
    samples.get(requests[Number(index)].name).push({ cpu: event.cpuTime, outcome: event.outcome });
  }
});

const send = async (index) => {
  const { path, method = 'GET', body, headers: own } = requests[index];
  const url = new URL(path, origin);
  url.searchParams.set('cpu', `${run}-${index}`);
  const response = await fetch(url, {
    method,
    body,
    headers: { ...headers, ...own },
    redirect: 'manual',
  });
  await response.arrayBuffer();
  return response.status;
};

const statuses = new Map();
try {
  // The tail needs a moment to connect, and says nothing when it has.
  for (let tries = 0; samples.get(requests[0].name).length === 0; tries++) {
    if (tries === 30) throw new Error('wrangler tail delivered nothing in 30 seconds');
    await send(0);
    await sleep(1000);
  }
  samples.get(requests[0].name).length = 0;

  const wanted = Number(roundsArg);
  for (let round = 0; round < wanted; round++) {
    for (const [i, { name }] of requests.entries()) statuses.set(name, await send(i));
  }
  for (let waited = 0; waited < 10; waited++) {
    if ([...samples.values()].every((s) => s.length >= wanted)) break;
    await sleep(1000);
  }
} finally {
  // Not SIGINT: a job started in the background ignores it, and a tail left running
  // takes events away from the next run.
  process.kill(-tail.pid, 'SIGTERM');
}

const at = (sorted, q) => sorted[Math.min(sorted.length - 1, Math.floor(q * sorted.length))];
console.log(`| Request | Status | Requests | Median CPU | Highest CPU | Over ${FREE_CPU_MS} ms | Killed |`);
console.log('| --- | --- | --- | --- | --- | --- | --- |');
for (const { name } of requests) {
  const seen = samples.get(name);
  const cpu = seen.map((s) => s.cpu).sort((a, b) => a - b);
  const over = cpu.filter((ms) => ms > FREE_CPU_MS).length;
  const killed = seen.filter((s) => s.outcome === 'exceededCpu').length;
  console.log(
    cpu.length === 0
      ? `| ${name} | ${statuses.get(name)} | 0 | no data | | | |`
      : `| ${name} | ${statuses.get(name)} | ${cpu.length} | ${at(cpu, 0.5)} ms | ${cpu.at(-1)} ms | ${over} of ${cpu.length} | ${killed} |`,
  );
}
