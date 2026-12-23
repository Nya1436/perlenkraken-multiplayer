// Perlenkraken – gemeinsamer Spielserver
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const os = require('node:os');
const clients = new Map();
const game = path.join(__dirname, 'Perlenkraken_Expanded.html');
const port = Number(process.env.PORT || 8080);
let scheduled = false;
function publish() {
  if (scheduled) return;
  scheduled = true;
  setTimeout(() => {
    scheduled = false;
    const peers = [...clients].map(([peer, c]) => ({
      peer, kind: 'viewer', presence: c.state, updatedAt: c.updatedAt
    }));
    const msg = 'event: peers\ndata: ' + JSON.stringify(peers) + '\n\n';
    for (const c of clients.values()) c.res.write(msg);
  }, 120);
}
const server = http.createServer((req, res) => {
  const url = new URL(req.url, 'http://localhost');
  if (req.method === 'GET' && url.pathname === '/robots.txt') {
    res.writeHead(200, {'Content-Type':'text/plain; charset=utf-8'});
    return res.end('User-agent: *\nAllow: /\nSitemap: https://perlenkraken-multiplayer.onrender.com/sitemap.xml\n');
  }
  if (req.method === 'GET' && url.pathname === '/sitemap.xml') {
    res.writeHead(200, {'Content-Type':'application/xml; charset=utf-8'});
    return res.end('<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"><url><loc>https://perlenkraken-multiplayer.onrender.com/</loc></url></urlset>');
  }
  if (req.method === 'GET' && url.pathname === '/health') {
    res.writeHead(200, {'Content-Type':'application/json'});
    const addresses=Object.values(os.networkInterfaces()).flat().filter(a=>a&&a.family==='IPv4'&&!a.internal).map(a=>'http://'+a.address+':'+port);
    return res.end(JSON.stringify({game:'Perlenkraken', multiplayer:true, addresses}));
  }
  if (req.method === 'GET' && url.pathname === '/') {
    const html = fs.readFileSync(game, 'utf8').replace('</head>', '<script>window.PK_SERVER=true</script></head>');
    res.writeHead(200, {'Content-Type':'text/html; charset=utf-8'});
    return res.end(html);
  }
  if (req.method === 'GET' && url.pathname === '/events') {
    const id = crypto.randomUUID();
    res.writeHead(200, {'Content-Type':'text/event-stream','Cache-Control':'no-cache','Connection':'keep-alive'});
    res.write('event: hello\ndata: '+JSON.stringify({id})+'\n\n');
    clients.set(id, {res, state:{}, updatedAt:Date.now()});
    const heartbeat = setInterval(() => res.write(': heartbeat\n\n'), 15000);
    res.on('close', () => {clearInterval(heartbeat);clients.delete(id);publish()});
    publish();return;
  }
  if (req.method === 'POST' && url.pathname === '/presence') {
    const client = clients.get(url.searchParams.get('id'));
    if (!client) {res.writeHead(410);return res.end();}
    let body = '';
    req.setEncoding('utf8');
    req.on('data', chunk => {body += chunk;if(body.length > 100000)req.destroy()});
    req.on('end', () => {
      try {
        const s=JSON.parse(body);
        client.state={n:typeof s.n==='string'?s.n.slice(0,14):null,c:s.c|0,
          p:Array.isArray(s.p)&&s.p.length===5&&s.p.every(Number.isFinite)?s.p:null,
          g:Array.isArray(s.g)?s.g.slice(0,1465):[],k:Array.isArray(s.k)?s.k:null,i:Array.isArray(s.i)?s.i:null};
        client.updatedAt=Date.now();res.writeHead(204);res.end();publish();
      } catch {res.writeHead(400);res.end();}
    });return;
  }
  res.writeHead(404);res.end('Nicht gefunden');
});
server.listen(port, '0.0.0.0', () => {
  console.log('Perlenkraken läuft auf http://localhost:'+port);
  console.log('Mitspieler im selben Netzwerk können die lokale IP dieses Rechners und Port '+port+' verwenden.');
});
