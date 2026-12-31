/**
 * Yerel deneme sunucusu: Supabase'in kullandığımız uçlarını taklit eder, veritabanı göçünü olduğu gibi çalıştırır.
 *   node tests/mock-supabase.ts            kayıt hemen açılır
 *   CONFIRM=1 node tests/mock-supabase.ts  e-posta kodu ister (kod hep 123456)
 * Yalnızca geliştirme içindir; şifreler açık durur.
 */
import { randomUUID } from 'node:crypto';
import { createServer } from 'node:http';
import { startServer } from './server.ts';

const CONFIRM = !!process.env.CONFIRM;
const CODE = '123456';
const { addUser, rpc } = await startServer();
interface User { id: string; email: string; password: string; meta: object; confirmed: boolean }
const users = new Map<string, User>();
const tokens = new Map<string, string>();
const b64 = (o: unknown) => Buffer.from(JSON.stringify(o)).toString('base64url');

class Refused extends Error {
  status: number;
  code: string;
  constructor(status: number, code: string, message: string) {
    super(message);
    this.status = status;
    this.code = code;
  }
}
const view = (u: User) => ({ id: u.id, aud: 'authenticated', role: 'authenticated', email: u.email, user_metadata: u.meta, app_metadata: {}, identities: [{ id: u.id }], created_at: new Date().toISOString() });
const session = (u: User) => {
  const exp = Math.floor(Date.now() / 1000) + 3600;
  const access = `${b64({ alg: 'none' })}.${b64({ sub: u.id, exp, jti: randomUUID() })}.x`;
  const refresh = randomUUID();
  tokens.set(access, u.id);
  tokens.set(refresh, u.id);
  return { access_token: access, refresh_token: refresh, token_type: 'bearer', expires_in: 3600, expires_at: exp, user: view(u) };
};
const byId = (id: string | undefined) => [...users.values()].find((u) => u.id === id);

async function handle(method: string, path: string, query: URLSearchParams, body: Record<string, never>, bearer: string): Promise<unknown> {
  const me = tokens.get(bearer);
  const user = users.get(body.email);
  switch (`${method} ${path}`) {
    case 'POST /auth/v1/signup': {
      if (user) throw new Refused(422, 'user_already_exists', 'User already registered');
      const u: User = { id: await addUser(body.email), email: body.email, password: body.password, meta: body.data ?? {}, confirmed: !CONFIRM };
      users.set(u.email, u);
      return CONFIRM ? view(u) : session(u);
    }
    case 'POST /auth/v1/token': {
      if (query.get('grant_type') === 'refresh_token') {
        const u = byId(tokens.get(body.refresh_token));
        if (!u) throw new Refused(400, 'refresh_token_not_found', 'Invalid Refresh Token');
        return session(u);
      }
      if (!user || user.password !== body.password) throw new Refused(400, 'invalid_credentials', 'Invalid login credentials');
      if (!user.confirmed) throw new Refused(400, 'email_not_confirmed', 'Email not confirmed');
      return session(user);
    }
    case 'POST /auth/v1/verify':
      if (!user || body.token !== CODE) throw new Refused(403, 'otp_expired', 'Token has expired or is invalid');
      user.confirmed = true;
      return session(user);
    case 'POST /auth/v1/recover':
    case 'POST /auth/v1/resend':
    case 'POST /auth/v1/logout':
      return {};
    case 'GET /auth/v1/user':
    case 'PUT /auth/v1/user': {
      const u = byId(me);
      if (!u) throw new Refused(401, 'bad_jwt', 'invalid JWT');
      if (body.password) u.password = body.password;
      return view(u);
    }
  }
  if (path.startsWith('/rest/v1/rpc/wedora_')) {
    const result = await rpc(me ?? null, path.slice('/rest/v1/rpc/'.length), body);
    if (path.endsWith('delete_account')) users.delete(byId(me)?.email ?? '');
    return result;
  }
  throw new Refused(404, 'not_found', path);
}

createServer((req, res) => {
  const url = new URL(req.url ?? '/', 'http://x');
  const cors = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*, authorization, apikey, content-type, x-client-info, x-supabase-api-version, content-profile, accept-profile', 'access-control-allow-methods': '*', 'access-control-expose-headers': '*' };
  if (req.method === 'OPTIONS') return void res.writeHead(204, cors).end();
  let raw = '';
  req.on('data', (c: Buffer) => { raw += c.toString(); }).on('end', () => {
    void handle(req.method ?? 'GET', url.pathname, url.searchParams, raw ? JSON.parse(raw) : {}, (req.headers.authorization ?? '').replace('Bearer ', ''))
      .then((out) => res.writeHead(200, { ...cors, 'content-type': 'application/json' }).end(JSON.stringify(out ?? null)))
      .catch((e: Refused & { code?: string }) => res.writeHead(e.status ?? 400, { ...cors, 'content-type': 'application/json', 'x-supabase-api-version': '2024-01-01' }).end(JSON.stringify({ code: e.code, message: e.message, msg: e.message })));
  });
}).listen(+(process.env.PORT ?? 54321), () => console.log('hazır'));
