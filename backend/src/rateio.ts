import type { Tipo } from './services/tabela';

// Porcentagem padrão de cada prédio que vai para a produção; cada ponto pode usar outra (Cadastros).
// A ordem é a das linhas na tela.
export const PERCENTUAIS: Record<Tipo, Record<string, number>> = {
  energia: { 'BENTO LEÃO 25': 30, 'BENTO LEÃO 25A': 100, 'AREOLINO DE ABREU': 20 },
  agua: { 'BENTO LEÃO 25A': 100, 'AREOLINO DE ABREU': 30 },
};
