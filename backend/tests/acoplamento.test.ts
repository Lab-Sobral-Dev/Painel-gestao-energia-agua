import crypto from 'node:crypto';
import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { createApp } from '../src/app';
import { PRODUTO, configDoAmbiente, verificarToken, type ConfigAcoplamento } from '../src/acoplamento';
import { openDb } from '../src/db';

const cfg: ConfigAcoplamento = {
  dockingSecret: 'segredo-de-teste',
  frameAncestors: "'self' http://gestao.labsobralnet.ind",
};

function jwt(corpo: Record<string, unknown>, segredo = cfg.dockingSecret!, alg = 'HS256') {
  const b64 = (o: unknown) => Buffer.from(JSON.stringify(o)).toString('base64url');
  const h = b64({ alg, typ: 'JWT' });
  const p = b64(corpo);
  const s = crypto.createHmac('sha256', segredo).update(`${h}.${p}`).digest('base64url');
  return `${h}.${p}.${s}`;
}

const exp = () => Math.floor(Date.now() / 1000) + 60;
const valido = () => jwt({ sub: 'hclaudio', produto: PRODUTO, exp: exp() });
const novoApp = (c: ConfigAcoplamento | undefined = cfg) => createApp(openDb(':memory:'), { acoplamento: c });

describe('verificarToken', () => {
  it('aceita token válido e devolve o login', () => {
    expect(verificarToken(valido(), cfg)).toBe('hclaudio');
  });
  it.each([
    ['assinatura de outro segredo', () => jwt({ sub: 'x', produto: PRODUTO, exp: exp() }, 'outro')],
    ['expirado', () => jwt({ sub: 'x', produto: PRODUTO, exp: Math.floor(Date.now() / 1000) - 1 })],
    ['produto errado', () => jwt({ sub: 'x', produto: 'sbr-kpis', exp: exp() })],
    ['sem sub', () => jwt({ produto: PRODUTO, exp: exp() })],
    ['alg diferente de HS256', () => jwt({ sub: 'x', produto: PRODUTO, exp: exp() }, cfg.dockingSecret, 'none')],
    ['lixo', () => 'a.b.c'],
  ])('rejeita %s', (_nome, fazer) => {
    expect(verificarToken(fazer(), cfg)).toBeNull();
  });
});

describe('GET /api/auth/sso', () => {
  it('sem token → 400', async () => {
    expect((await request(novoApp()).get('/api/auth/sso')).status).toBe(400);
  });
  it('token inválido → 401', async () => {
    expect((await request(novoApp()).get('/api/auth/sso?token=x.y.z')).status).toBe(401);
  });
  it('sem DOCKING_SECRET → 503', async () => {
    const res = await request(novoApp({ ...cfg, dockingSecret: undefined })).get('/api/auth/sso?token=x');
    expect(res.status).toBe(503);
  });
  it('token válido → 302 para / com cookie host-only HttpOnly SameSite=None Secure', async () => {
    const res = await request(novoApp()).get(`/api/auth/sso?token=${valido()}`);
    expect(res.status).toBe(302);
    expect(res.headers.location).toBe('/');
    const cookie = String(res.headers['set-cookie']);
    expect(cookie).toContain('HttpOnly');
    expect(cookie).toContain('SameSite=None');
    expect(cookie).toContain('Secure');
    expect(cookie).not.toContain('Domain=');
  });
  it('respeita next interno e ignora next externo', async () => {
    const app = novoApp();
    const a = await request(app).get(`/api/auth/sso?token=${valido()}&next=${encodeURIComponent('/lancamentos')}`);
    expect(a.headers.location).toBe('/lancamentos');
    for (const ruim of ['https://evil.com', '//evil.com', '/\\evil.com']) {
      const b = await request(app).get(`/api/auth/sso?token=${valido()}&next=${encodeURIComponent(ruim)}`);
      expect(b.headers.location).toBe('/');
    }
  });
});

describe('sessão nas rotas /api', () => {
  it('sem sessão → 401', async () => {
    expect((await request(novoApp()).get('/api/pontos')).status).toBe(401);
  });
  it('cookie forjado → 401', async () => {
    const forjado = `${Buffer.from(JSON.stringify({ sub: 'x', exp: 9999999999 })).toString('base64url')}.AAAA`;
    const res = await request(novoApp()).get('/api/pontos').set('Cookie', `painel_sessao=${forjado}`);
    expect(res.status).toBe(401);
  });
  it('depois do SSO, o cookie libera a API', async () => {
    const app = novoApp();
    const sso = await request(app).get(`/api/auth/sso?token=${valido()}`);
    const cookie = String(sso.headers['set-cookie']).split(';')[0];
    const res = await request(app).get('/api/pontos').set('Cookie', cookie);
    expect(res.status).toBe(200);
  });
  it('sem DOCKING_SECRET, a API segue aberta (uso local)', async () => {
    const res = await request(novoApp({ ...cfg, dockingSecret: undefined })).get('/api/pontos');
    expect(res.status).toBe(200);
  });
  it('sem acoplamento configurado, comportamento antigo (aberto)', async () => {
    expect((await request(createApp(openDb(':memory:'))).get('/api/pontos')).status).toBe(200);
  });
});

describe('CSP frame-ancestors', () => {
  it('é enviado nas respostas', async () => {
    const res = await request(novoApp()).get('/api/pontos');
    expect(res.headers['content-security-policy']).toBe("frame-ancestors 'self' http://gestao.labsobralnet.ind");
  });
});

describe('logins somente leitura (LOGINS_SOMENTE_LEITURA)', () => {
  const cfgLeitura: ConfigAcoplamento = { ...cfg, somenteLeitura: new Set(['smousinho']) };
  const cookieDe = async (app: ReturnType<typeof novoApp>, login: string) => {
    const t = jwt({ sub: login, produto: PRODUTO, exp: exp() });
    const sso = await request(app).get(`/api/auth/sso?token=${t}`);
    return String(sso.headers['set-cookie']).split(';')[0];
  };

  it('login da lista: leitura passa (GET 200)', async () => {
    const app = novoApp(cfgLeitura);
    const cookie = await cookieDe(app, 'smousinho');
    expect((await request(app).get('/api/pontos').set('Cookie', cookie)).status).toBe(200);
    expect((await request(app).get('/api/lancamentos?ano=2026&tipo=energia').set('Cookie', cookie)).status).toBe(200);
  });

  it.each([
    ['POST', '/api/pontos'],
    ['PUT', '/api/pontos/1'],
    ['DELETE', '/api/pontos/1'],
    ['POST', '/api/fornecedores'],
    ['PUT', '/api/fornecedores/1'],
    ['DELETE', '/api/fornecedores/1'],
    ['PUT', '/api/lancamentos/valor'],
    ['PUT', '/api/lancamentos/consumo'],
  ] as const)('login da lista: %s %s → 403 (nada é gravado)', async (metodo, rota) => {
    const app = novoApp(cfgLeitura);
    const cookie = await cookieDe(app, 'smousinho');
    const res = await request(app)[metodo.toLowerCase() as 'post'](rota).set('Cookie', cookie).send({});
    expect(res.status).toBe(403);
    expect(res.body.erro).toContain('somente leitura');
  });

  it('não diferencia maiúsculas no login do token', async () => {
    const app = novoApp(cfgLeitura);
    const cookie = await cookieDe(app, 'SMousinho');
    expect((await request(app).post('/api/pontos').set('Cookie', cookie).send({})).status).toBe(403);
  });

  it('quem não está na lista continua escrevendo (a validação do corpo responde 400, não 403)', async () => {
    const app = novoApp(cfgLeitura);
    const cookie = await cookieDe(app, 'hclaudio');
    const res = await request(app).post('/api/pontos').set('Cookie', cookie).send({});
    expect(res.status).not.toBe(403);
    expect(res.status).toBe(400);
  });

  it('sem lista configurada, ninguém é limitado', async () => {
    const app = novoApp(cfg);
    const cookie = await cookieDe(app, 'smousinho');
    expect((await request(app).post('/api/pontos').set('Cookie', cookie).send({})).status).toBe(400);
  });
});

describe('rateio atrás do acoplamento', () => {
  const cfgLeitura: ConfigAcoplamento = { ...cfg, somenteLeitura: new Set(['smousinho']) };
  const cookieDe = async (app: ReturnType<typeof novoApp>, login: string) => {
    const t = jwt({ sub: login, produto: PRODUTO, exp: exp() });
    const sso = await request(app).get(`/api/auth/sso?token=${t}`);
    return String(sso.headers['set-cookie']).split(';')[0];
  };

  it('GET /api/rateio sem sessão → 401', async () => {
    expect((await request(novoApp()).get('/api/rateio?ano=2026')).status).toBe(401);
  });

  it('login somente leitura consulta o rateio, mas não altera o rateio de um ponto', async () => {
    const app = novoApp(cfgLeitura);
    const editor = await cookieDe(app, 'hclaudio');
    const criado = await request(app)
      .post('/api/pontos')
      .set('Cookie', editor)
      .send({ nome: 'PONTO TESTE', tipo: 'energia', rateio: [{ predio: 'AREOLINO DE ABREU', parte: 100 }] });
    expect(criado.status).toBe(201);

    const leitor = await cookieDe(app, 'smousinho');
    expect((await request(app).get('/api/rateio?ano=2026').set('Cookie', leitor)).status).toBe(200);
    const res = await request(app).put(`/api/pontos/${criado.body.id}`).set('Cookie', leitor).send({ rateio: [] });
    expect(res.status).toBe(403);
    const depois = await request(app).get('/api/pontos').set('Cookie', leitor);
    expect(depois.body[0].rateio).toEqual([{ predio: 'AREOLINO DE ABREU', parte: 100 }]);
  });
});

describe('configDoAmbiente sem DOCKING_SECRET', () => {
  it('recusa subir em produção', () => {
    expect(() => configDoAmbiente({ NODE_ENV: 'production' })).toThrow(/DOCKING_SECRET/);
    expect(() => configDoAmbiente({ NODE_ENV: 'production', DOCKING_SECRET: '' })).toThrow(/DOCKING_SECRET/);
  });

  it('continua aberto fora de produção e sobe em produção com o segredo', () => {
    expect(configDoAmbiente({}).dockingSecret).toBeUndefined();
    expect(configDoAmbiente({ NODE_ENV: 'production', DOCKING_SECRET: 's' }).dockingSecret).toBe('s');
  });
});
