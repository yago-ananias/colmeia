# Feature Specification: Diário com mais palavras por turno

**Feature Branch**: `claude/project-thread-vrkl04`
**Created**: 2026-12-30
**Status**: Pronta e testada; vai ao site quando o pull request desta spec for unido, com o "pode enviar" de YAGO
**Input**: YAGO (30/12/2026): "No diario pensando em aumentar o numero de palavras por turno". Entre as opções mostradas (40 a 80, 50 a 100, crescente no dia, manter 22 a 65), escolheu "40 a 80 por turno".

## User Story 1 - Nenhum turno curto (P1)
Quem abre Manhã, Tarde ou Noite encontra sempre um desafio com 40 palavras ou mais. Antes, metade dos turnos tinha menos de 40 e alguns tinham 22.

**Acceptance**: todo turno a partir de 02/01/2027 tem de 40 a 80 palavras e pelo menos um pangrama.

## Requirements
- **FR-001**: Os dias futuros do Diário têm entre 40 e 80 palavras do desafio. Palavras extras não entram nessa conta.
- **FR-002**: Livre e Relâmpago continuam entre 22 e 65.
- **FR-003**: Dias já fixos (até depois de amanhã, em UTC) não mudam: 31/12/2026 e 01/01/2027 ficam como estavam.
- **FR-004**: Diário e Livre continuam sem conjunto de letras em comum, e o mesmo conjunto só volta ao Diário depois de 90 dias. Como já acontecia, as duas últimas semanas da programação (fevereiro de 2030) têm intervalos menores, porque sobram poucas letras.
- **FR-005**: Pontuação e níveis não mudam de regra: são proporcionais ao total de pontos do desafio.

## Success Criteria
- **SC-001**: a suíte de `test.js` confere a faixa de cada desafio dos dias futuros e do Livre.
- **SC-002**: a programação cobre pelo menos 3 anos.

## Assumptions
- A proporção por tamanho de palavra quase não muda: 4 e 5 letras eram 59% das palavras e passam a cerca de 56%.
