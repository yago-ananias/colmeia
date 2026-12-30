# Plan: Diário com mais palavras por turno

**Branch**: `claude/project-thread-vrkl04` | **Date**: 2026-12-30 | **Spec**: [spec.md](./spec.md)

## O que mexe
- `ferramentas/data.py`: faixas separadas, `DIARIO=(40,80)` e `SOLTO=(22,65)`.
- `ferramentas/diarios.txt` e `colmeia.html`: refeitos pela montagem. A lista de palavras não muda.
- `ferramentas/test.js`: seção "Dados" confere cada faixa.
- `REGRAS.md` e constituição (1.2.4, princípio V).

## Constitution Check

| Princípio | Status |
|-----------|--------|
| I. Regra do jogo: nada muda no núcleo | ✅ |
| II. Português de verdade: lista igual | ✅ |
| III. Um arquivo | ✅ |
| IV. Acessível em qualquer tela: conferido no celular com o maior desafio | ✅ |
| V. Testado: faixa nova na constituição e nos testes | ✅ |
