import Database from 'better-sqlite3';
import { PERCENTUAIS } from './rateio';
import { SCHEMA } from './schema';

export function openDb(file: string): Database.Database {
  const db = new Database(file);
  db.pragma('foreign_keys = ON');
  db.exec(SCHEMA);
  migrar(db);
  return db;
}

// Bancos criados antes do rateio não têm a coluna. O preenchimento roda só na criação dela,
// para não desfazer um "não entra" escolhido depois no Cadastros.
function migrar(db: Database.Database) {
  const colunas = db.pragma('table_info(ponto)') as { name: string }[];
  if (colunas.some((c) => c.name === 'predio_rateio')) return;
  db.transaction(() => {
    db.exec('ALTER TABLE ponto ADD COLUMN predio_rateio TEXT');
    const preencher = db.prepare("UPDATE ponto SET predio_rateio = nome WHERE tipo = 'energia' AND nome = ?");
    for (const predio of Object.keys(PERCENTUAIS.energia)) preencher.run(predio);
  })();
}
