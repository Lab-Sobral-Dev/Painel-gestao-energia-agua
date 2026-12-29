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
    converterPartes(db);
  })();
  return db;
}

// Até a versão 0, "parte" era a fatia do ponto entre os prédios e a porcentagem do prédio vinha
// por cima. Agora "parte" já é o resultado; a conversão mantém os valores que a tela mostrava.
function converterPartes(db: Database.Database) {
  if ((db.pragma('user_version', { simple: true }) as number) >= 1) return;
  const converter = db.prepare(
    `UPDATE ponto_rateio SET parte = ROUND(parte * ? / 100, 4)
     WHERE predio = ? AND ponto_id IN (SELECT id FROM ponto WHERE tipo = ?)`,
  );
  for (const [tipo, predios] of Object.entries(PERCENTUAIS)) {
    for (const [predio, percentual] of Object.entries(predios)) converter.run(percentual, predio, tipo);
  }
  db.pragma('user_version = 1');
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
