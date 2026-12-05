const reply = (status, data = {}) => Response.json(data, {
  status, headers: { 'Cache-Control': 'no-store' }
});

export default {
  async fetch(request, env) {
    const { pathname } = new URL(request.url);
    if (pathname !== '/api/progress' && request.cf?.country === 'CN') {
      const url = new URL(request.url);
      return Response.redirect(`http://hk.wwszxc.tax:33932${pathname}${url.search}`, 302);
    }
    if (pathname !== '/api/progress') return env.ASSETS.fetch(request);
    const secret = /^Bearer ([0-9a-f]{48})$/.exec(request.headers.get('Authorization') || '')?.[1];
    if (!secret) return reply(401);
    const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(secret));
    const id = Array.from(new Uint8Array(digest), b => b.toString(16).padStart(2, '0')).join('');
    try {
      if (request.method === 'GET') {
        const row = await env.DB.prepare('SELECT revision,snapshot FROM progress WHERE id=?').bind(id).first();
        return row ? reply(200, { revision: row.revision, state: JSON.parse(row.snapshot) }) : reply(404);
      }
      if (request.method !== 'PUT') return reply(405);
      const length = request.headers.get('Content-Length');
      if (!length) return reply(411);
      if (Number(length) > 1_900_000) return reply(413);
      const body = await request.json().catch(() => null);
      if (!Number.isSafeInteger(body?.revision) || body.revision < 0 || !body.state?.latest || typeof body.state.latest !== 'object') return reply(400);
      const { revision, state } = body;
      const snapshot = JSON.stringify(state);
      const statement = revision === 0
        ? env.DB.prepare('INSERT OR IGNORE INTO progress VALUES (?,1,?)').bind(id,snapshot)
        : env.DB.prepare('UPDATE progress SET revision=revision+1,snapshot=? WHERE id=? AND revision=?').bind(snapshot,id,revision);
      const result = await statement.run();
      return result.meta.changes ? reply(200, {revision:revision+1}) : reply(409);
    } catch { return reply(503); }
  }
};
