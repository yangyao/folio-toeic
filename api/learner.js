// All entry points use the same D1-backed Worker.
export default async function learner(req,res) {
  const url=new URL('/api/learner','https://toeic.phpman.top');
  url.search=new URL(req.url,'http://localhost').search;
  if(!['GET','PUT'].includes(req.method)){res.writeHead(405).end();return;}
  try {
    const result=await fetch(url,{method:req.method,headers:{'Content-Type':'application/json'},
      body:req.method==='PUT'?JSON.stringify(req.body):undefined,signal:AbortSignal.timeout(15000)});
    res.writeHead(result.status,{'Content-Type':'application/json','Cache-Control':'no-store'}).end(await result.text());
  } catch {res.writeHead(503).end();}
}
