import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import Database from 'better-sqlite3';
import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { openDb } from '../src/db';
import { criarFornecedor, criarPonto, novoAmbiente } from './helpers';

type Db = ReturnType<typeof novoAmbiente>['db'];

const noPredio = (db: Db, id: number, predio: string, parte = 100) =>
  db.prepare('INSERT INTO ponto_rateio (ponto_id, predio, parte) VALUES (?, ?, ?)').run(id, predio, parte);
const lancar = (db: Db, pontoId: number, mes: number, valor: number, fornecedorId: number | null = null) =>
  db
    .prepare('INSERT INTO lancamento_valor (ponto_id, ano, mes, fornecedor_id, valor_rs) VALUES (?, 2026, ?, ?, ?)')
    .run(pontoId, mes, fornecedorId, valor);

describe('GET /api/rateio', () => {
  it('aplica a porcentagem do prédio sobre a soma dos fornecedores', async () => {
    const { app, db } = novoAmbiente();
    const id = criarPonto(db, 'BENTO LEÃO 25', 'energia');
    noPredio(db, id, 'BENTO LEÃO 25');
    lancar(db, id, 1, 1000, criarFornecedor(db, 'A'));
    lancar(db, id, 1, 500.55, criarFornecedor(db, 'B'));
    const { body } = await request(app).get('/api/rateio?ano=2026');
    const l = body.energia.linhas[0];
    expect(l).toMatchObject({ predio: 'BENTO LEÃO 25', percentual: 30, total: 450.17 });
    expect(l.meses[0]).toBe(450.17);
    expect(l.meses[1]).toBeNull();
    expect(body.energia.total[0]).toBe(450.17);
    expect(body.energia.totalAno).toBe(450.17);
  });

  it('soma os setores de água do mesmo prédio, inclusive inativos, e lista os de fora', async () => {
    const { app, db } = novoAmbiente();
    const a = criarPonto(db, 'PRODUÇÃO', 'agua');
    const b = criarPonto(db, 'ADM', 'agua');
    const c = criarPonto(db, 'MANUTENÇÃO', 'agua');
    noPredio(db, a, 'AREOLINO DE ABREU');
    noPredio(db, b, 'AREOLINO DE ABREU');
    db.prepare('UPDATE ponto SET ativo = 0 WHERE id = ?').run(b);
    lancar(db, a, 2, 100);
    lancar(db, b, 2, 200);
    lancar(db, c, 2, 999);
    const { body } = await request(app).get('/api/rateio?ano=2026');
    expect(body.agua.linhas.map((l: { predio: string }) => l.predio)).toEqual(['BENTO LEÃO 25A', 'AREOLINO DE ABREU']);
    expect(body.agua.linhas[1].meses[1]).toBe(90);
    expect(body.agua.linhas[0].total).toBeNull();
    expect(body.agua.total[1]).toBe(90);
    expect(body.agua.fora).toEqual(['MANUTENÇÃO']);
  });

  it('divide um setor entre dois prédios pela parte informada', async () => {
    const { app, db } = novoAmbiente();
    const id = criarPonto(db, 'PRODUÇÃO', 'agua');
    noPredio(db, id, 'BENTO LEÃO 25A', 80);
    noPredio(db, id, 'AREOLINO DE ABREU', 20);
    lancar(db, id, 1, 5885.3);
    const { body } = await request(app).get('/api/rateio?ano=2026');
    expect(body.agua.linhas.map((l: { total: number }) => l.total)).toEqual([4708.24, 353.12]);
    expect(body.agua.total[0]).toBe(5061.36);
    expect(body.agua.fora).toEqual([]);
  });

  it('rejeita ano inválido', async () => {
    const { app } = novoAmbiente();
    expect((await request(app).get('/api/rateio')).status).toBe(400);
  });
});

describe('prédios do rateio em /api/pontos', () => {
  const metade = [
    { predio: 'BENTO LEÃO 25A', parte: 50 },
    { predio: 'AREOLINO DE ABREU', parte: 50 },
  ];

  it('grava vários prédios, lista, mantém ao editar outro campo e limpa', async () => {
    const { app } = novoAmbiente();
    const r = await request(app).post('/api/pontos').send({ nome: 'ADM', tipo: 'agua', rateio: metade });
    expect(r.status).toBe(201);
    expect(r.body.rateio).toEqual(metade);
    const url = `/api/pontos/${r.body.id}`;
    expect((await request(app).put(url).send({ nome: 'ADM/CQ' })).body.rateio).toEqual(metade);
    expect((await request(app).get('/api/pontos')).body[0].rateio).toEqual(metade);
    expect((await request(app).put(url).send({ rateio: [] })).body.rateio).toEqual([]);
  });

  it.each([
    ['soma diferente de 100', [{ predio: 'BENTO LEÃO 25A', parte: 80 }]],
    ['prédio repetido', [metade[0], metade[0]]],
    ['prédio que não vale para o tipo', [{ predio: 'BENTO LEÃO 25', parte: 100 }]],
    ['parte zerada', [{ predio: 'BENTO LEÃO 25A', parte: 100 }, { predio: 'AREOLINO DE ABREU', parte: 0 }]],
  ])('rejeita %s sem alterar o que estava gravado', async (_caso, rateio) => {
    const { app } = novoAmbiente();
    const { body } = await request(app).post('/api/pontos').send({ nome: 'ADM', tipo: 'agua', rateio: metade });
    expect((await request(app).put(`/api/pontos/${body.id}`).send({ rateio })).status).toBe(400);
    expect((await request(app).get('/api/pontos')).body[0].rateio).toEqual(metade);
  });

  it('exclui ponto sem lançamentos mesmo com prédios marcados', async () => {
    const { app } = novoAmbiente();
    const { body } = await request(app).post('/api/pontos').send({ nome: 'ADM', tipo: 'agua', rateio: metade });
    expect((await request(app).delete(`/api/pontos/${body.id}`)).status).toBe(204);
  });
});

describe('banco antigo', () => {
  const BASE = `CREATE TABLE ponto (id INTEGER PRIMARY KEY AUTOINCREMENT, nome TEXT NOT NULL, tipo TEXT NOT NULL,
    matricula TEXT, hidrometro TEXT, localizacao TEXT, ativo INTEGER NOT NULL DEFAULT 1, UNIQUE (nome, tipo));`;
  const ler = (db: Database.Database) => db.prepare('SELECT ponto_id, predio, parte FROM ponto_rateio ORDER BY ponto_id').all();

  function comBancoAntigo(sql: string, verificar: (arquivo: string) => void) {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'rateio-'));
    const arquivo = path.join(dir, 'antigo.sqlite');
    const antigo = new Database(arquivo);
    antigo.exec(sql);
    antigo.close();
    try {
      verificar(arquivo);
    } finally {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  }

  it('sem rateio: preenche a energia pelo nome uma única vez', () => {
    const sql = `${BASE} INSERT INTO ponto (nome, tipo) VALUES ('AREOLINO DE ABREU', 'energia'), ('AREOLINO DE ABREU', 'agua');`;
    comBancoAntigo(sql, (arquivo) => {
      let db = openDb(arquivo);
      expect(ler(db)).toEqual([{ ponto_id: 1, predio: 'AREOLINO DE ABREU', parte: 100 }]);
      db.prepare('DELETE FROM ponto_rateio').run();
      db.close();
      db = openDb(arquivo);
      expect(ler(db)).toEqual([]);
      db.close();
    });
  });

  it('com um prédio por ponto: leva as escolhas para a tabela nova e remove a coluna', () => {
    const sql = `${BASE} ALTER TABLE ponto ADD COLUMN predio_rateio TEXT;
      INSERT INTO ponto (nome, tipo, predio_rateio) VALUES ('PRODUÇÃO', 'agua', 'AREOLINO DE ABREU'), ('BENTO LEÃO 25', 'energia', NULL);`;
    comBancoAntigo(sql, (arquivo) => {
      const db = openDb(arquivo);
      expect(ler(db)).toEqual([{ ponto_id: 1, predio: 'AREOLINO DE ABREU', parte: 100 }]);
      const colunas = (db.pragma('table_info(ponto)') as { name: string }[]).map((c) => c.name);
      expect(colunas).not.toContain('predio_rateio');
      db.close();
    });
  });
});
