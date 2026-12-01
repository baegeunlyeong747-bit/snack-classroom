import {createServer} from 'node:http';
import {readFileSync} from 'node:fs';
import {DatabaseSync} from 'node:sqlite';
import worker from './worker.mjs';

const html = readFileSync(new URL('./index.html', import.meta.url));
const db = new DatabaseSync(process.env.SNACK_DB_PATH || 'snack-records.sqlite');
db.exec(`
  PRAGMA journal_mode = WAL;
  CREATE TABLE IF NOT EXISTS records (
    room TEXT NOT NULL,
    id TEXT NOT NULL,
    data TEXT NOT NULL,
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (room, id)
  );
`);
const DB = {
  prepare(sql) {
    const statement = db.prepare(sql);
    return {bind(...args) {
      return {all: () => ({results: statement.all(...args)}), run: () => statement.run(...args)};
    }};
  }
};
const allowedOrigin = process.env.SNACK_SITE_ORIGIN;
const apiPath = '/api/records';
const port = Number(process.env.PORT || 3000);
createServer(async (incoming, outgoing) => {
  try {
    const url = new URL(incoming.url, 'http://localhost');
    if (incoming.method === 'GET' && ['/', '/index.html'].includes(url.pathname)) {
      outgoing.writeHead(200, {'content-type':'text/html; charset=utf-8', 'referrer-policy':'no-referrer'}).end(html);
      return;
    }
    if (url.pathname !== apiPath) {
      outgoing.writeHead(404).end();
      return;
    }
    if (allowedOrigin && incoming.headers.origin === allowedOrigin) {
      outgoing.setHeader('Access-Control-Allow-Origin', allowedOrigin);
      outgoing.setHeader('Vary', 'Origin');
    }
    if (incoming.method === 'OPTIONS') {
      outgoing.writeHead(204, {
        'Access-Control-Allow-Methods':'GET, POST, OPTIONS',
        'Access-Control-Allow-Headers':'Content-Type, X-Classroom'
      }).end();
      return;
    }
    let body;
    if (incoming.method === 'POST') {
      const chunks = [];
      let size = 0;
      for await (const chunk of incoming) {
        size += chunk.length;
        if (size > 16000) {
          outgoing.writeHead(413, {'content-type':'application/json'}).end(JSON.stringify({error:'입력 내용이 너무 길어요.'}));
          return;
        }
        chunks.push(chunk);
      }
      body = Buffer.concat(chunks);
    }
    const response = await worker.fetch(new Request(url, {method:incoming.method, headers:incoming.headers, body}), {DB});
    outgoing.writeHead(response.status, Object.fromEntries(response.headers)).end(await response.text());
  } catch {
    outgoing.writeHead(500, {'content-type':'application/json'}).end(JSON.stringify({error:'기록 서버에 연결하지 못했어요.'}));
  }
}).listen(port, () => console.log('Snack classroom listening on port ' + port));
