const reply = (status, data = {}) => Response.json(data, {
  status, headers: { 'Cache-Control': 'no-store' }
});

export default {
  async fetch(request, env) {
    const { pathname } = new URL(request.url);
    const navigation = request.headers.get('Sec-Fetch-Mode') === 'navigate' ||
      (!request.headers.has('Sec-Fetch-Mode') && (pathname === '/' || pathname.endsWith('.html')));
    if (env.CN_LEARNER_ORIGIN && request.method === 'GET' && navigation &&
        !pathname.startsWith('/api/') && request.cf?.country === 'CN') {
      const url = new URL(request.url);
      const mirror = new URL(env.CN_LEARNER_ORIGIN);
      mirror.pathname = pathname;
      mirror.search = url.search;
      if (mirror.protocol === 'https:' || mirror.origin === 'http://hk.wwszxc.tax:33932') {
        return new Response(null, {status:302, headers:{Location:mirror.href,'Cache-Control':'private, no-store'}});
      }
    }
    if (!pathname.startsWith('/api/')) return env.ASSETS.fetch(request);
    if (pathname !== '/api/learner') return reply(404);
    const params = new URL(request.url).searchParams;
    if (request.method === 'GET' && params.has('list')) {
      const after = params.get('after') || '';
      if (after.length > 48) return reply(400);
      try {
        const {results} = await env.DB.prepare(
          "SELECT id FROM progress WHERE id > ? AND id < 'name;' ORDER BY id LIMIT 101"
        ).bind('name:' + after).all();
        const names = results.slice(0,100).map(row=>row.id.slice(5));
        return reply(200,{names,next:results.length>names.length ? names.at(-1) : null});
      } catch { return reply(503); }
    }
    const name = (params.get('name') || '').normalize('NFKC').trim();
    if (!name || name.length > 48 || /[\u0000-\u001f\u007f]/.test(name)) return reply(400);
    const id = 'name:' + name;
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
      const existing = revision !== 0
        ? await env.DB.prepare('SELECT snapshot FROM progress WHERE id=? AND revision=?').bind(id,revision).first()
        : null;
      if (revision !== 0 && !existing) return reply(409);
      // Archive the previous snapshot so accidental overwrites can be rolled back.
      await env.DB.batch(revision === 0 ? [] : [
        env.DB.prepare('INSERT OR IGNORE INTO progress_history VALUES (?,?,?,datetime(\'now\'))').bind(id,revision,existing.snapshot),
        env.DB.prepare('DELETE FROM progress_history WHERE id=? AND revision NOT IN (SELECT revision FROM progress_history WHERE id=? ORDER BY revision DESC LIMIT 19)').bind(id,id),
      ]);
      const statement = revision === 0
        ? env.DB.prepare('INSERT OR IGNORE INTO progress VALUES (?,1,?)').bind(id,snapshot)
        : env.DB.prepare('UPDATE progress SET revision=revision+1,snapshot=? WHERE id=? AND revision=?').bind(snapshot,id,revision);
      const result = await statement.run();
      return result.meta.changes ? reply(200, {revision:revision+1}) : reply(409);
    } catch { return reply(503); }
  }
};
