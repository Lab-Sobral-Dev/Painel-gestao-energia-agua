import type Database from 'better-sqlite3';
import { arredondar, somar, type Celula } from '../calc';
import { PERCENTUAIS } from '../rateio';
import { montarTabela, type Tipo } from './tabela';

export interface BlocoRateio {
  linhas: { predio: string; percentual: number; meses: Celula[]; total: Celula }[];
  total: Celula[];
  totalAno: Celula;
  /** Pontos com lançamento de valor no ano que não entram no rateio. */
  fora: string[];
}

const porMes = (f: (i: number) => Celula): Celula[] => Array.from({ length: 12 }, (_, i) => f(i));

function montarBloco(db: Database.Database, ano: number, tipo: Tipo): BlocoRateio {
  const pontos = montarTabela(db, ano, tipo).linhas;
  const predios = new Map(
    (db.prepare('SELECT id, predio_rateio FROM ponto WHERE tipo = ?').all(tipo) as { id: number; predio_rateio: string | null }[]).map(
      (p) => [p.id, p.predio_rateio],
    ),
  );

  const linhas = Object.entries(PERCENTUAIS[tipo]).map(([predio, percentual]) => {
    const doPredio = pontos.filter((p) => predios.get(p.pontoId) === predio);
    const meses = porMes((i) => {
      const valor = somar(doPredio.map((p) => p.totalValor[i]));
      return valor === null ? null : arredondar((valor * percentual) / 100);
    });
    return { predio, percentual, meses, total: somar(meses) };
  });
  const total = porMes((i) => somar(linhas.map((l) => l.meses[i])));
  const fora = pontos.filter((p) => !predios.get(p.pontoId) && p.totalValor.some((v) => v !== null)).map((p) => p.nome);

  return { linhas, total, totalAno: somar(total), fora };
}

export const montarRateio = (db: Database.Database, ano: number) => ({
  ano,
  energia: montarBloco(db, ano, 'energia'),
  agua: montarBloco(db, ano, 'agua'),
});
