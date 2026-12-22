# Aba Rateio de produção — Plano

**Spec:** `docs/superpowers/specs/2026-12-22-rateio-producao-design.md` (execução direta na sessão, sem commits)

**Review Focus:** banco já existente sem a coluna nova; reabrir o banco não pode sobrescrever "não entra"; prédio inválido para o tipo (Bento Leão 25 na água); ponto inativo com lançamento no ano; mês sem lançamento.

## Tarefa 1: backend

- `backend/src/rateio.ts`: `PERCENTUAIS: Record<Tipo, Record<string, number>>` (única fonte das porcentagens).
- `schema.ts` + `db.ts`: coluna `ponto.predio_rateio`; ao criá-la, preencher pontos de energia pelo nome. O importador faz o mesmo para pontos novos.
- `routes/pontos.ts`: `predioRateio` (string ou null) em GET/POST/PUT; 400 se não valer para o tipo.
- `services/rateio.ts` + `routes/rateio.ts`: `GET /api/rateio?ano=` devolve `{ ano, energia: Bloco, agua: Bloco }`, `Bloco = { linhas: { predio, percentual, meses, total }[], total, totalAno, fora: string[] }`.
- Testes: `backend/tests/rateio.test.ts` (antes da implementação).

## Tarefa 2: frontend

- `pages/Rateio.tsx` (+ `Rateio.test.tsx`), aba em `App.tsx`, tipos e `api.rateio(ano)`.
- `pages/Cadastros.tsx`: coluna e seleção "Prédio no rateio".
- Verificação: testes e build dos dois workspaces.
