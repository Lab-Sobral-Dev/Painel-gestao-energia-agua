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
  it('marca dois prédios, só salva quando soma 100% e envia as partes', async () => {
    vi.mocked(api.pontos.listar).mockResolvedValue([producao]);
    vi.mocked(api.fornecedores.listar).mockResolvedValue([]);
    render(<Cadastros />);

    await userEvent.click(await screen.findByRole('button', { name: /AREOLINO DE ABREU 100%/ }));
    await userEvent.click(screen.getByRole('checkbox', { name: 'BENTO LEÃO 25A' }));
    const parteA = screen.getByRole('spinbutton', { name: 'Parte de BENTO LEÃO 25A' }) as HTMLInputElement;
    const parteB = screen.getByRole('spinbutton', { name: 'Parte de AREOLINO DE ABREU' }) as HTMLInputElement;
    expect([parteA.value, parteB.value]).toEqual(['50', '50']);

    const salvar = screen.getByRole('button', { name: 'Salvar rateio' }) as HTMLButtonElement;
    await userEvent.clear(parteA);
    await userEvent.type(parteA, '80');
    expect(salvar.disabled).toBe(true);
    await userEvent.clear(parteB);
    await userEvent.type(parteB, '20');
    await userEvent.click(salvar);

    expect(api.pontos.atualizar).toHaveBeenCalledWith(4, {
      rateio: [
        { predio: 'BENTO LEÃO 25A', parte: 80 },
        { predio: 'AREOLINO DE ABREU', parte: 20 },
      ],
    });
  });
});
