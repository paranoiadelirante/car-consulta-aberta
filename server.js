// Servidor local zero-dependências (produção usa api/ serverless na Vercel).
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('.', import.meta.url));
const tipos = { '.html':'text/html; charset=utf-8', '.css':'text/css', '.js':'text/javascript' };
const rotas = {};
for (const nome of ['health','imoveis','imovel','pergunta','resumo','export','agent','ao-vivo']) {
  rotas['/api/'+nome] = (await import(`./api/${nome}.js`)).default;
}
createServer(async (req, res) => {
  const url = new URL(req.url, 'http://localhost');
  const handler = rotas[url.pathname];
  if (handler) {
    req.query = Object.fromEntries(url.searchParams);
    res.status = (code) => { res.statusCode = code; return res; };
    res.json = (obj) => { res.setHeader('Content-Type','application/json; charset=utf-8'); res.end(JSON.stringify(obj)); };
    res.send = (txt) => res.end(txt);
    try { await handler(req, res); } catch (e) { res.statusCode = 500; res.end(JSON.stringify({erro:String(e)})); }
    return;
  }
  const arquivo = url.pathname === '/' ? 'index.html' : url.pathname.slice(1);
  try {
    const conteudo = await readFile(join(root, 'public', arquivo));
    res.setHeader('Content-Type', tipos[extname(arquivo)] || 'application/octet-stream');
    res.end(conteudo);
  } catch { res.statusCode = 404; res.end('Não encontrado'); }
}).listen(process.env.PORT || 3000, () => console.log('CAR Consulta Aberta em http://localhost:' + (process.env.PORT || 3000)));
