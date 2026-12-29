import type Database from 'better-sqlite3';
import { arredondar, somar, type Celula } from '../calc';
import { PERCENTUAIS } from '../rateio';
import { lerRateios } from './pontoRateio';
import { montarTabela, type Tipo } from './tabela';

export interface BlocoRateio {
  /** percentual é null quando os pontos do prédio usam porcentagens diferentes. */
  linhas: { predio: string; percentual: number | null; meses: Celula[]; total: Celula }[];
  total: Celula[];
  totalAno: Celula;
  /** Pontos com lançamento de valor no ano que não entram no rateio. */
  fora: string[];
}

const porMes = (f: (i: number) => Celula): Celula[] => Array.from({ length: 12 }, (_, i) => f(i));

function montarBloco(db: Database.Database, ano: number, tipo: Tipo): BlocoRateio {
  const pontos = montarTabela(db, ano, tipo).linhas;
  const rateios = lerRateios(db);

  const linhas = Object.entries(PERCENTUAIS[tipo]).map(([predio, padrao]) => {
    const doPredio = pontos.flatMap((p) => {
      const parte = rateios.get(p.pontoId)?.find((r) => r.predio === predio)?.parte;
      return parte === undefined ? [] : [{ valores: p.totalValor, parte }];
    });
    const meses = porMes((i) => {
      const valor = somar(doPredio.map(({ valores, parte }) => (valores[i] === null ? null : (valores[i] * parte) / 100)));
      return valor === null ? null : arredondar(valor);
    });
    const usados = new Set(doPredio.map((p) => p.parte));
    const percentual = usados.size > 1 ? null : ([...usados][0] ?? padrao);
    return { predio, percentual, meses, total: somar(meses) };
  });
  const total = porMes((i) => somar(linhas.map((l) => l.meses[i])));
  const fora = pontos.filter((p) => !rateios.has(p.pontoId) && p.totalValor.some((v) => v !== null)).map((p) => p.nome);

  return { linhas, total, totalAno: somar(total), fora };
}

export const montarRateio = (db: Database.Database, ano: number) => ({
  ano,
  energia: montarBloco(db, ano, 'energia'),
  agua: montarBloco(db, ano, 'agua'),
});
