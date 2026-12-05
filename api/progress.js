import { createHash } from 'node:crypto';
import { createClient } from '@libsql/client';

let ready;
async function connect() {
  const url = process.env.TURSO_DATABASE_URL || (!process.env.VERCEL && 'file:folio.db');
  if (!url) throw new Error('Database not configured');
  const db = createClient({url, authToken: process.env.TURSO_AUTH_TOKEN});
  await db.execute('CREATE TABLE IF NOT EXISTS progress (id TEXT PRIMARY KEY, revision INTEGER NOT NULL, snapshot TEXT NOT NULL)');
  return db;
}

export default async function progress(req, res) {
  const reply = (status, value) => { res.statusCode=status; res.end(JSON.stringify(value)); };
  res.setHeader('Cache-Control','no-store');
  res.setHeader('Content-Type','application/json');
  const secret = /^Bearer ([0-9a-f]{48})$/.exec(req.headers.authorization || '')?.[1];
  if (!secret) return reply(401,{});
  const id = createHash('sha256').update(secret).digest('hex');
  try {
    ready ||= connect().catch(error => { ready=null; throw error; });
    const db = await ready;
    if (req.method === 'GET') {
      const {rows} = await db.execute({sql:'SELECT revision,snapshot FROM progress WHERE id=?',args:[id]});
      if (!rows.length) return reply(404,{});
      return reply(200,{revision:rows[0].revision,state:JSON.parse(rows[0].snapshot)});
    }
    if (req.method !== 'PUT') return reply(405,{});
    const {revision,state} = req.body || {};
    if (!Number.isSafeInteger(revision) || revision<0 || !state?.latest || typeof state.latest !== 'object') return reply(400,{});
    const snapshot=JSON.stringify(state);
    if(Buffer.byteLength(snapshot)>2_000_000) return reply(413,{});
    const result = revision===0
      ? await db.execute({sql:'INSERT OR IGNORE INTO progress VALUES (?,1,?)',args:[id,snapshot]})
      : await db.execute({sql:'UPDATE progress SET revision=revision+1,snapshot=? WHERE id=? AND revision=?',args:[snapshot,id,revision]});
    return result.rowsAffected ? reply(200,{revision:revision+1}) : reply(409,{});
  } catch { return reply(503,{}); }
}
