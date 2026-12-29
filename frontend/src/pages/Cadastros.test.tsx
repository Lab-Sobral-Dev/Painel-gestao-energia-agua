import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { Ponto } from '../types';

vi.mock('../api', () => ({ api: { pontos: { listar: vi.fn(), atualizar: vi.fn() }, fornecedores: { listar: vi.fn() } } }));
import { api } from '../api';
import { Cadastros } from './Cadastros';

afterEach(cleanup);

const producao: Ponto = {
  id: 4,
  nome: 'PRODUÇÃO/STA',
  tipo: 'agua',
  matricula: null,
  hidrometro: null,
  localizacao: null,
  ativo: true,
  rateio: [{ predio: 'AREOLINO DE ABREU', parte: 100 }],
};

describe('Cadastros: prédios no rateio', () => {
  it('sugere a porcentagem do prédio e aceita soma acima de 100%', async () => {
    vi.mocked(api.pontos.listar).mockResolvedValue([producao]);
    vi.mocked(api.fornecedores.listar).mockResolvedValue([]);
    render(<Cadastros />);

    await userEvent.click(await screen.findByRole('button', { name: /AREOLINO DE ABREU 100%/ }));
    await userEvent.click(screen.getByRole('checkbox', { name: 'BENTO LEÃO 25A' }));
    const parteA = screen.getByRole('spinbutton', { name: 'Parte de BENTO LEÃO 25A' }) as HTMLInputElement;
    const parteB = screen.getByRole('spinbutton', { name: 'Parte de AREOLINO DE ABREU' }) as HTMLInputElement;
    expect([parteA.value, parteB.value]).toEqual(['100', '100']);

    const salvar = screen.getByRole('button', { name: 'Salvar rateio' }) as HTMLButtonElement;
    await userEvent.clear(parteB);
    await userEvent.type(parteB, '101');
    expect(salvar.disabled).toBe(true);
    await userEvent.clear(parteB);
    await userEvent.type(parteB, '30');
    await userEvent.click(salvar);

    expect(api.pontos.atualizar).toHaveBeenCalledWith(4, {
      rateio: [
        { predio: 'BENTO LEÃO 25A', parte: 100 },
        { predio: 'AREOLINO DE ABREU', parte: 30 },
      ],
    });
  });
});
