
import http from 'node:http';
import fs from 'node:fs';
import {Client} from '/Users/kamal/.npm/_npx/4cb21e91b1a1d68d/node_modules/@modelcontextprotocol/sdk/dist/esm/client/index.js';
import {StreamableHTTPClientTransport} from '/Users/kamal/.npm/_npx/4cb21e91b1a1d68d/node_modules/@modelcontextprotocol/sdk/dist/esm/client/streamableHttp.js';
import {UnauthorizedError} from '/Users/kamal/.npm/_npx/4cb21e91b1a1d68d/node_modules/@modelcontextprotocol/sdk/dist/esm/client/auth.js';

const URL_ = 'https://mcp.atlassian.com/forge/3202e656-3a89-4243-ba8d-8c61536e5427';
const PORT = 47613, REDIRECT = 'http://127.0.0.1:' + PORT + '/callback';
const EV = '/Users/kamal/codegeist-stilltrue/evidence';
const exchanges = [];
let tokens, clientInfo, verifier;
const provider = {
  get redirectUrl() { return REDIRECT; },
  get clientMetadata() { return { client_name: 'stilltrue-evidence-client', redirect_uris: [REDIRECT], grant_types: ['authorization_code','refresh_token'], response_types: ['code'], token_endpoint_auth_method: 'none' }; },
  clientInformation: () => clientInfo,
  saveClientInformation: (i) => { clientInfo = i; },
  tokens: () => tokens,
  saveTokens: (t) => { tokens = t; },
  redirectToAuthorization: (u) => { fs.writeFileSync('/tmp/stmcp/authurl.txt', u.toString()); console.log('AUTHURL_WRITTEN'); },
  saveCodeVerifier: (v) => { verifier = v; },
  codeVerifier: () => verifier,
};
const loggingFetch = async (url, init) => {
  const res = await fetch(url, init);
  if (String(url).startsWith(URL_) && init && init.method === 'POST' && typeof init.body === 'string') {
    const ex = { request: JSON.parse(init.body), status: res.status };
    exchanges.push(ex);
    res.clone().text().then(t => {
      const lines = t.split('\n').filter(l => l.startsWith('data:')).map(l => l.slice(5).trim());
      ex.response = lines.length ? lines.map(l => { try { return JSON.parse(l); } catch { return l; } }) : (t ? (()=>{ try { return JSON.parse(t); } catch { return t; } })() : null);
    }).catch(e => { ex.responseError = String(e); });
  }
  return res;
};
const mk = () => new StreamableHTTPClientTransport(new URL(URL_), { authProvider: provider, fetch: loggingFetch });

const codeP = new Promise((resolve) => {
  const srv = http.createServer((req, res) => {
    const u = new URL(req.url, 'http://127.0.0.1:' + PORT);
    if (u.pathname === '/callback') {
      res.end('Still True evidence client: code received. You can close this tab.');
      resolve({ code: u.searchParams.get('code'), error: u.searchParams.get('error'), desc: u.searchParams.get('error_description') });
    } else res.end('ok');
  }).listen(PORT, '127.0.0.1', () => console.log('LISTENING'));
});

let client = new Client({ name: 'stilltrue-evidence-client', version: '1.0.0' }, { capabilities: {} });
let transport = mk();
const started = new Date().toISOString();
try { await client.connect(transport); }
catch (e) {
  if (!(e instanceof UnauthorizedError)) throw e;
  console.log('WAITING_FOR_CODE');
  const r = await Promise.race([codeP, new Promise(r => setTimeout(() => r({error:'timeout'}), 25*60*1000))]);
  if (!r.code) { console.log('OAUTH_FAILED', r.error, r.desc); process.exit(2); }
  await transport.finishAuth(r.code);
  console.log('AUTH_DONE');
  client = new Client({ name: 'stilltrue-evidence-client', version: '1.0.0' }, { capabilities: {} });
  transport = mk();
  await client.connect(transport);
}
const out = { started, endpoint: URL_, serverInfo: client.getServerVersion(), serverCapabilities: client.getServerCapabilities() };
out.toolsList = await client.listTools();
console.log('TOOLS', out.toolsList.tools.map(t => t.name).join(','));
const call = async (name, args) => { try { return await client.callTool({ name, arguments: args }); } catch (e) { return { thrown: String(e && e.message || e) }; } };
const checkName = out.toolsList.tools.map(t=>t.name).find(n => /check-runbook/.test(n)) || 'check-runbook';
const listName = out.toolsList.tools.map(t=>t.name).find(n => /list-stale-runbooks/.test(n)) || 'list-stale-runbooks';
out.checkName = checkName; out.listName = listName;
out.checkRunbook = await call(checkName, { title: 'Payments DB failover' });
out.listStale = await call(listName, { spaceKey: 'SRE' });
out.finished = new Date().toISOString();
await new Promise(r => setTimeout(r, 1500));
out.exchanges = exchanges;
fs.writeFileSync('/tmp/stmcp/result.json', JSON.stringify(out, null, 2));
console.log('DONE');
await client.close();
process.exit(0);
