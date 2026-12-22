import Database from 'better-sqlite3';
import { PERCENTUAIS } from './rateio';
import { SCHEMA } from './schema';

export function openDb(file: string): Database.Database {
  const db = new Database(file);
  db.pragma('foreign_keys = ON');
  const jaTinhaRateio = db.prepare("SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = 'ponto_rateio'").get() !== undefined;
  db.transaction(() => {
    db.exec(SCHEMA);
    if (!jaTinhaRateio) preencherRateio(db);
  })();
  return db;
}

// Roda só quando a tabela é criada, para não desfazer o que for escolhido depois no Cadastros.
function preencherRateio(db: Database.Database) {
  const colunas = db.pragma('table_info(ponto)') as { name: string }[];
  // banco da versão com um único prédio por ponto
  if (colunas.some((c) => c.name === 'predio_rateio')) {
    db.exec(`INSERT INTO ponto_rateio (ponto_id, predio, parte)
      SELECT id, predio_rateio, 100 FROM ponto WHERE predio_rateio IS NOT NULL;
      ALTER TABLE ponto DROP COLUMN predio_rateio;`);
    return;
  }
  const inserir = db.prepare(
    "INSERT INTO ponto_rateio (ponto_id, predio, parte) SELECT id, nome, 100 FROM ponto WHERE tipo = 'energia' AND nome = ?",
  );
  for (const predio of Object.keys(PERCENTUAIS.energia)) inserir.run(predio);
}
