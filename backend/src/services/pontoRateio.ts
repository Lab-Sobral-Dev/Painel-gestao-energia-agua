import type Database from 'better-sqlite3';
import { z } from 'zod';
import { AppError } from '../errors';
import { PERCENTUAIS } from '../rateio';
import type { Tipo } from './tabela';

export const rateioSchema = z.array(z.object({ predio: z.string(), parte: z.number().positive().max(100) }));
export type PartesRateio = z.infer<typeof rateioSchema>;

/** Lista vazia significa que o ponto não entra no rateio. */
export function validarRateio(tipo: Tipo, partes: PartesRateio) {
  if (partes.some((p) => !Object.hasOwn(PERCENTUAIS[tipo], p.predio))) {
    throw new AppError(400, 'Prédio do rateio inválido para este tipo de ponto');
  }
  if (new Set(partes.map((p) => p.predio)).size !== partes.length) throw new AppError(400, 'Prédio do rateio repetido');
  if (partes.length && Math.abs(partes.reduce((s, p) => s + p.parte, 0) - 100) > 0.001) {
    throw new AppError(400, 'As partes dos prédios precisam somar 100%');
  }
}

export function gravarRateio(db: Database.Database, pontoId: number, partes: PartesRateio) {
  db.prepare('DELETE FROM ponto_rateio WHERE ponto_id = ?').run(pontoId);
  const inserir = db.prepare('INSERT INTO ponto_rateio (ponto_id, predio, parte) VALUES (?, ?, ?)');
  for (const p of partes) inserir.run(pontoId, p.predio, p.parte);
}

export function lerRateios(db: Database.Database): Map<number, PartesRateio> {
  const linhas = db.prepare('SELECT ponto_id, predio, parte FROM ponto_rateio ORDER BY rowid').all() as {
    ponto_id: number;
    predio: string;
    parte: number;
  }[];
  const porPonto = new Map<number, PartesRateio>();
  for (const { ponto_id, predio, parte } of linhas) porPonto.set(ponto_id, [...(porPonto.get(ponto_id) ?? []), { predio, parte }]);
  return porPonto;
}
