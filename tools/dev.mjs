import {createServer} from 'node:http';
import {createReadStream} from 'node:fs';
import {stat} from 'node:fs/promises';
import {resolve,extname,sep} from 'node:path';
import learner from '../api/learner.js';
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
    if(!file.startsWith(root+sep) || !(await stat(file)).isFile())throw Error();
    res.setHeader('Content-Type',types[extname(file)]||'application/octet-stream');
    createReadStream(file).pipe(res);
  } catch {res.writeHead(404).end();}
}).listen(Number(process.env.PORT||8765),(process.env.HOST||'0.0.0.0'),()=>console.log('Folio local server ready'));
