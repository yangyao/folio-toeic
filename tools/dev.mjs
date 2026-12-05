import {createServer} from 'node:http';
import {createGzip} from 'node:zlib';
import {pipeline} from 'node:stream/promises';
import {createReadStream} from 'node:fs';
import {stat} from 'node:fs/promises';
import {resolve,extname,sep} from 'node:path';
import learner from './learner-proxy.js';
const root=resolve('site');
const types={'.html':'text/html','.css':'text/css','.js':'text/javascript','.json':'application/json','.ogg':'audio/ogg','.webp':'image/webp','.png':'image/png','.webmanifest':'application/manifest+json'};
createServer(async(req,res)=>{
  try {
    const path=decodeURIComponent(new URL(req.url,'http://localhost').pathname);
    if(path==='/api/learner') {
      let data='';
      for await(const chunk of req){data+=chunk;if(data.length>2000000){res.writeHead(413).end();return;}}
      try {req.body=data?JSON.parse(data):null;} catch {res.writeHead(400).end();return;}
      await learner(req,res);return;
    }
    const file=resolve(root,'.'+(path==='/'?'/index.html':path));
    if(!file.startsWith(root+sep))throw Error();
    const info=await stat(file);
    if(!info.isFile())throw Error();
    if(path.startsWith('/data/audio/') || path.startsWith('/data/images/')){
      const etag='"'+info.size.toString(16)+'-'+Math.trunc(info.mtimeMs).toString(16)+'"';
      res.setHeader('Cache-Control','public, max-age=86400');
      res.setHeader('ETag',etag);
      if(req.headers['if-none-match']===etag){res.writeHead(304).end();return;}
    }
    res.setHeader('Content-Type',types[extname(file)]||'application/octet-stream');
    if (path.startsWith('/data/') && path.endsWith('.json')) {
      res.setHeader('Vary','Accept-Encoding');
      if (/(?:^|,)\s*gzip\s*(?:,|$)/i.test(req.headers['accept-encoding'] || '')) {
        res.setHeader('Content-Encoding','gzip');
        await pipeline(createReadStream(file),createGzip(),res);
        return;
      }
    }
    await pipeline(createReadStream(file),res);
  } catch {if (!res.headersSent && !res.destroyed) res.writeHead(404).end();}
}).listen(Number(process.env.PORT||8765),(process.env.HOST||'0.0.0.0'),()=>console.log('Folio local server ready'));
