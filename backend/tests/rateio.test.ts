import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import Database from 'better-sqlite3';
import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { openDb } from '../src/db';
import { criarFornecedor, criarPonto, novoAmbiente } from './helpers';

type Db = ReturnType<typeof novoAmbiente>['db'];

const noPredio = (db: Db, id: number, predio: string) => db.prepare('UPDATE ponto SET predio_rateio = ? WHERE id = ?').run(predio, id);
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

  it('rejeita ano inválido', async () => {
    const { app } = novoAmbiente();
    expect((await request(app).get('/api/rateio')).status).toBe(400);
  });
});

describe('prédio no rateio em /api/pontos', () => {
  it('grava, limpa e rejeita prédio que não vale para o tipo', async () => {
    const { app } = novoAmbiente();
    const r = await request(app).post('/api/pontos').send({ nome: 'ADM', tipo: 'agua', predioRateio: 'BENTO LEÃO 25A' });
    expect(r.body.predioRateio).toBe('BENTO LEÃO 25A');
    const url = `/api/pontos/${r.body.id}`;
    expect((await request(app).put(url).send({ predioRateio: 'BENTO LEÃO 25' })).status).toBe(400);
    expect((await request(app).put(url).send({ predioRateio: '' })).body.predioRateio).toBeNull();
    const ruim = await request(app).post('/api/pontos').send({ nome: 'Z', tipo: 'energia', predioRateio: 'OUTRO' });
    expect(ruim.status).toBe(400);
  });
});

describe('banco antigo', () => {
  it('ganha a coluna, preenche a energia pelo nome uma única vez e não perde dados', () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'rateio-'));
    const arquivo = path.join(dir, 'antigo.sqlite');
    const antigo = new Database(arquivo);
    antigo.exec(`CREATE TABLE ponto (id INTEGER PRIMARY KEY AUTOINCREMENT, nome TEXT NOT NULL, tipo TEXT NOT NULL,
      matricula TEXT, hidrometro TEXT, localizacao TEXT, ativo INTEGER NOT NULL DEFAULT 1, UNIQUE (nome, tipo));
      INSERT INTO ponto (nome, tipo) VALUES ('AREOLINO DE ABREU', 'energia'), ('AREOLINO DE ABREU', 'agua');`);
    antigo.close();

    const ler = (db: Database.Database) => db.prepare('SELECT predio_rateio AS p FROM ponto ORDER BY id').all();
    let db = openDb(arquivo);
    expect(ler(db)).toEqual([{ p: 'AREOLINO DE ABREU' }, { p: null }]);
    db.prepare('UPDATE ponto SET predio_rateio = NULL').run();
    db.close();
    db = openDb(arquivo);
    expect(ler(db)).toEqual([{ p: null }, { p: null }]);
    db.close();
    fs.rmSync(dir, { recursive: true, force: true });
  });
});
