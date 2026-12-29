# Plan: Pacote 1 da revisão de 29/12/2026

**Branch**: `claude/project-thread-vrkl04` | **Date**: 2026-12-29 | **Spec**: [spec.md](./spec.md)

## O que mexe
- `ferramentas/permitidas.txt`, `blocklist.txt`, `listas/deve_valer.txt`, `listas/nao_deve_valer.txt`: listas revisadas; `build.py` não muda.
- `ferramentas/diarios.txt` e `.cache/words.json`, `rejected.json`: refeitos pela montagem; os dias até 31/12/2026 ficam iguais, menos a Noite de 31/12 (FR-003).
- `template.html`: `juntaSalvo()`, `relerStats()` e `sincroniza()` (duas abas); `abrir()`, `proximoDiario()` e `seguinte()` (onde parou); regra de CSS para celular baixo.
- `ferramentas/test.js`: seção nova. `REGRAS.md`: palavras, abertura e progresso.

## Constitution Check

| Princípio | Status |
|-----------|--------|
| I. Regra do jogo: nada muda no núcleo | ✅ |
| II. Português de verdade: entram palavras comuns de dicionário, saem nomes e estrangeirismos | ✅ |
| III. Um arquivo: progresso só no navegador, nada novo é enviado | ✅ |
| IV. Acessível em qualquer tela: 360 px sem rolagem lateral, alvos de 44 px | ✅ |
| V. Testado: suíte inteira e verificação do site montado | ✅ |
