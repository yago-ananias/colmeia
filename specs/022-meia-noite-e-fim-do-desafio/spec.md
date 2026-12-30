# Feature Specification: Meia-noite e fim do desafio

**Feature Branch**: `claude/project-thread-vrkl04`
**Created**: 2026-12-30
**Status**: Pronta e testada; vai ao site quando o pull request desta spec for unido, com o "pode enviar" de YAGO
**Input**: YAGO (30/12/2026): "5, 6 e 7", itens do pacote 2 da revisão de 29/12/2026 (Q8, Q9 e M5). Os itens 1 a 4 (Relâmpago e Livre) ficam de fora.

## User Story 1 - Terminar o desafio depois da meia-noite (P1)
Quem está jogando a Noite às 23:59 continua no mesmo desafio à 0:00, com a palavra digitada, e vê um botão para os desafios de hoje.

**Acceptance**: a tela não troca no meio da partida; o topo mostra "Noite de ontem" e "Ir para hoje"; confirmar "Ver respostas" nunca desiste do desafio novo.

## User Story 2 - Desafio completo sem pontas soltas (P1)
Quem completa com palavras extras vê o que faltou, sem gastar dica e sem parecer que desistiu.

**Acceptance**: com 47 de 47, a dica e "Ver respostas" ficam desligadas, a lista mostra primeiro as palavras que faltaram e a linha do nível diz "Desafio completo".

## User Story 3 - Compartilhar na hora de comemorar (P2)
A janela "Colmeia completa!" tem o botão Compartilhar.

**Acceptance**: quando o resultado é copiado, a janela continua aberta, com o botão do próximo desafio.

## Requirements
- **FR-001**: Na virada do dia, o desafio do Diário continua aberto se tiver algo feito (palavra, extra, dica, respostas vistas ou letra digitada) e se foi aberto ou jogado nos últimos 30 minutos. Senão, abre a Manhã de hoje.
- **FR-002**: Com uma janela aberta, nada troca. A conferência acontece quando ela fecha.
- **FR-003**: O progresso, a sequência de dias e a data do resultado compartilhado são do dia do desafio.
- **FR-004**: Vindo do Livre ou do Relâmpago em outro dia, o Diário abre na Manhã.
- **FR-005**: No Diário e no Livre, com o desafio completo, dica e "Ver respostas" ficam desligadas e as palavras que faltaram aparecem primeiro na lista, com legenda. `gaveUp` continua falso, e o resultado não diz "respostas vistas".
- **FR-006**: A linha do nível diz "Desafio completo" ou, acima do máximo sem completar, "Você passou dos N pts do desafio".
- **FR-007**: "Colmeia completa!" tem Compartilhar no Diário e no Livre. No Relâmpago não, porque a partida ainda não termina ali (Q10, fora desta spec).

## Success Criteria
- **SC-001**: `test.js` passa pela meia-noite com relógio simulado, em cada caso da FR-001 e da FR-002.
- **SC-002**: Enviar continua visível em 360×640 com o aviso do dia.

## Assumptions
- 30 minutos separam quem ainda joga de quem deixou o jogo aberto. Quem volta de manhã na mesma aba encontra os desafios de hoje.
- Recarregar a página depois da meia-noite abre os desafios de hoje, como antes.
