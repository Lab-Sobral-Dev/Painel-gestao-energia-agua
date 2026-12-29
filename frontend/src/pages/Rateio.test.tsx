import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { BlocoRateio } from '../types';

vi.mock('../api', () => ({ api: { rateio: vi.fn() } }));
import { api } from '../api';
import { Rateio } from './Rateio';

afterEach(cleanup);

const doze = (janeiro: number | null) => [janeiro, ...Array(11).fill(null)];
const bloco = (janeiro: number | null, fora: string[]): BlocoRateio => ({
  linhas: [{ predio: 'AREOLINO DE ABREU', percentual: 20, meses: doze(janeiro), total: janeiro }],
  total: doze(janeiro),
  totalAno: janeiro,
  fora,
});

describe('Rateio', () => {
  it('mostra porcentagem, valores, meses vazios e os pontos de fora', async () => {
    vi.mocked(api.rateio).mockResolvedValue({ ano: 2026, energia: bloco(3148.11, []), agua: bloco(null, ['MANUTENÇÃO']) });
    render(<Rateio />);
    expect(await screen.findAllByText('20%')).toHaveLength(2);
    expect(screen.getAllByText('3.148,11').length).toBeGreaterThan(0);
    expect(screen.getAllByText('—').length).toBeGreaterThan(0);
    expect(screen.getByText(/Fora do rateio: MANUTENÇÃO/)).toBeTruthy();
  });

  it('avisa quando a porcentagem varia entre os setores do prédio', async () => {
    const misto = bloco(100, []);
    misto.linhas[0].percentual = null;
    vi.mocked(api.rateio).mockResolvedValue({ ano: 2026, energia: misto, agua: bloco(null, []) });
    render(<Rateio />);
    expect(await screen.findByText('varia')).toBeTruthy();
  });
});
