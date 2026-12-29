import { useEffect, useState } from 'react';
import { api } from '../api';
import { Aviso, Campo, Cartao } from '../components/ui';
import { MESES_ABREV, formatNumero } from '../format';
import type { BlocoRateio, Rateio as Dados } from '../types';

export function Rateio() {
  const [ano, setAno] = useState(new Date().getFullYear());
  const [dados, setDados] = useState<Dados | null>(null);
  const [erro, setErro] = useState<string | null>(null);

  useEffect(() => {
    let ativo = true;
    setDados(null);
    api
      .rateio(ano)
      .then((d) => ativo && (setDados(d), setErro(null)))
      .catch((e) => ativo && setErro(e instanceof Error ? e.message : 'Erro ao carregar'));
    return () => {
      ativo = false;
    };
  }, [ano]);

  return (
    <div className="space-y-6">
      <label className="flex items-center gap-2 text-sm text-slate-600">
        Ano
        <Campo type="number" value={ano} min={2000} max={2100} onChange={(e) => setAno(Number(e.target.value))} className="w-24" />
      </label>

      {erro && <Aviso tom="erro">{erro}</Aviso>}

      {dados && (
        <>
          <Tabela titulo="Rateio de energia elétrica (R$)" bloco={dados.energia} />
          <Tabela titulo="Rateio de água (R$)" bloco={dados.agua} />
        </>
      )}
    </div>
  );
}

const numero = 'whitespace-nowrap px-1.5 py-1.5 text-right tabular-nums';

function Tabela({ titulo, bloco }: { titulo: string; bloco: BlocoRateio }) {
  return (
    <Cartao className="space-y-4">
      <h2 className="text-base font-semibold text-slate-900">{titulo}</h2>
      <div className="overflow-x-auto rounded-lg border border-slate-200">
        <table className="min-w-full text-sm">
          <thead className="border-b border-slate-200 bg-slate-50">
            <tr>
              <th className="px-1.5 py-2 text-left font-medium text-slate-600">Prédio</th>
              <th className="px-1.5 py-2 text-right font-medium text-slate-600">%</th>
              {MESES_ABREV.map((m) => (
                <th key={m} className="px-1.5 py-2 text-right font-medium text-slate-600">
                  {m}
                </th>
              ))}
              <th className="px-1.5 py-2 text-right font-medium text-slate-600">Total</th>
            </tr>
          </thead>
          <tbody>
            {bloco.linhas.map((l) => (
              <tr key={l.predio} className="border-t border-slate-100">
                <th scope="row" className="whitespace-nowrap px-1.5 py-1.5 text-left font-medium text-slate-800">
                  {l.predio}
                </th>
                <td className={`${numero} text-slate-500`}>{l.percentual === null ? 'varia' : `${l.percentual.toLocaleString('pt-BR')}%`}</td>
                {l.meses.map((v, i) => (
                  <td key={i} className={`${numero} text-slate-700`}>
                    {formatNumero(v)}
                  </td>
                ))}
                <td className={`${numero} font-semibold text-slate-900`}>{formatNumero(l.total)}</td>
              </tr>
            ))}
          </tbody>
          <tfoot className="border-t border-slate-200 bg-orange-50 font-semibold text-slate-900">
            <tr>
              <th scope="row" colSpan={2} className="px-1.5 py-2 text-left">
                TOTAL
              </th>
              {bloco.total.map((v, i) => (
                <td key={i} className={numero}>
                  {formatNumero(v)}
                </td>
              ))}
              <td className={numero}>{formatNumero(bloco.totalAno)}</td>
            </tr>
          </tfoot>
        </table>
      </div>
      {bloco.fora.length > 0 && (
        <Aviso tom="alerta">Fora do rateio: {bloco.fora.join(', ')}. Para incluir, escolha os prédios na aba Cadastros.</Aviso>
      )}
    </Cartao>
  );
}
