# Plan: Meia-noite e fim do desafio

**Branch**: `claude/project-thread-vrkl04` | **Date**: 2026-12-30 | **Spec**: [spec.md](./spec.md)

## O que mexe
- `template.html`: `checkNewDay`, `start`, `renderDailies` (virada do dia); `mostraFaltas`, `renderWords`, `renderHints`, `renderRank` (desafio completo); `seguinte`, `share`, `shareText` (compartilhar na janela).
- `colmeia.html`: remontado. A lista de palavras e a programação não mudam.
- `ferramentas/test.js`: seção "Meia-noite e fim do desafio", com relógio simulado. O teste de erro ao compartilhar aceita `dataDe`, a função que agora escreve a data.
- `REGRAS.md`.

## Constitution Check

| Princípio | Status |
|-----------|--------|
| I. Regra do jogo: nada muda em palavras e pontos | ✅ |
| II. Português de verdade: lista igual | ✅ |
| III. Um arquivo, sem dados novos salvos nem eventos novos | ✅ |
| IV. Acessível em qualquer tela: aviso lido em voz alta, legenda em texto, conferido no celular | ✅ |
| V. Testado | ✅ |
