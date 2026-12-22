# Aba Rateio de produção — Design

Data: 2026-12-22

## Objetivo

Aba nova no painel que mostra, mês a mês, a parte dos custos de energia e água que vai para a produção, calculada a partir dos valores já lançados.

## Regra

Valor no rateio = total do mês do prédio × porcentagem.

| Prédio | Energia | Água |
|---|---|---|
| Bento Leão 25 | 30% | não entra |
| Bento Leão 25A | 100% | 100% |
| Areolino de Abreu | 20% | 30% |

## Tela

Aba "Rateio de produção", com filtro de ano. Duas tabelas (energia e água): prédio, porcentagem, JAN a DEZ, total do ano e linha TOTAL.

- Mês sem lançamento fica vazio (diferente de zero).
- Cada valor é arredondado a centavos; o TOTAL soma os valores arredondados.
- Abaixo de cada tabela, aviso com os pontos que têm lançamento no ano e não entram no rateio.

## Cadastros

Cada ponto marca em quais prédios entra ("Prédios no rateio"), podendo ser mais de um. Com mais de um, o usuário informa a parte do valor que cabe a cada prédio, somando 100% (a tela sugere partes iguais). Nenhum marcado: não entra. Energia: Bento Leão 25, Bento Leão 25A, Areolino de Abreu. Água: Bento Leão 25A, Areolino de Abreu.

Os três pontos de energia já existentes são preenchidos automaticamente pelo nome. Os setores de água começam sem prédio.

## Abordagens consideradas

1. Prédio escolhido no Cadastros (escolhida): muda sem alterar código.
2. Ligação fixa no sistema: mais rápida, mas depende de código para mudar.
3. Lançar água por prédio: igual à folha, mas perde o detalhe por setor e exige relançar 2026.

## Técnico

- Tabela `ponto_rateio` (ponto, prédio, parte). Bancos com a coluna antiga `ponto.predio_rateio` têm as escolhas levadas para a tabela (parte 100%) e a coluna removida.
- No mês, o valor do prédio é a soma de (valor do ponto × parte); sobre ela se aplica a porcentagem do prédio.
- Porcentagens em um único lugar no backend. Não são editáveis pela tela.
- Rota `GET /api/rateio?ano=`, reaproveitando o cálculo da tabela anual.
- Testes no backend para o cálculo, os meses vazios e a atualização do banco.

## Fora do escopo

Divisão 90%/10% anotada à mão, porcentagens editáveis ou diferentes por mês, exportação e impressão.
