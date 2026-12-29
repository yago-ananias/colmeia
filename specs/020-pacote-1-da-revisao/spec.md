# Feature Specification: Pacote 1 da revisão de 29/12/2026

**Feature Branch**: `claude/project-thread-vrkl04`
**Created**: 2026-12-29
**Status**: Enviada ao site e ao Artifact em 29/12/2026 (PR 2), depois do "pode enviar" de YAGO
**Input**: YAGO (29/12/2026, chat do projeto): "Pode", em resposta à proposta de corrigir as três quebras principais da revisão (palavras comuns recusadas, Enviar abaixo da tela no iPhone, duas abas apagando progresso), tirar palavras que não deviam valer e abrir o jogo no desafio em que a pessoa parou.

Itens da revisão: Q1, Q2, Q3, Q4, Q11 e M1 (`/mnt/project-files/revisoes/revisao-colmeia-2026-12-29.md`).

## User Story 1 - Palavras comuns valem (P1)
Quem digita *outono, taça, coelho, tosse, chama* ou *seis* pontua. *Floor* e *Madagascar* deixam de valer.

**Acceptance**: as palavras novas de `listas/deve_valer.txt` valem como resposta do desafio; as novas de `listas/nao_deve_valer.txt` não valem nem como extra.

## User Story 2 - Enviar sempre à vista no celular (P1)
**Acceptance**: em 390×664, 375×667 e 360×640, no começo e no nível mais alto, o botão Enviar aparece inteiro sem rolar e não há rolagem lateral.

## User Story 3 - Duas abas não apagam nada (P1)
**Acceptance**: palavras achadas em duas abas do mesmo desafio ficam todas salvas; uma aba aberta há dias continua a sequência em vez de zerá-la e não apaga recorde, pangramas nem conquistas.

## User Story 4 - Abrir onde a pessoa parou (P2)
**Acceptance**: recarregar na Noite volta para a Noite; com a Manhã terminada, abre no próximo desafio do dia que falta; a janela "Colmeia completa!" oferece esse desafio; dia novo abre na Manhã.

## Requirements
- **FR-001**: `permitidas.txt` ganha substantivos e adjetivos comuns que a classificação automática recusava (também sobrenome ou lugar, também forma de verbo) e os numerais *seis, treze, vinte, oitenta, noventa*. A regra "verbos só no infinitivo" não muda: entram só palavras com uso próprio de substantivo ou adjetivo.
- **FR-002**: `blocklist.txt` ganha estrangeirismos, nomes, lugares, uma palavra vulgar e grafias de Portugal (*aluguer, facto, contacto*). *Roma* sai do bloqueio para *romã* valer.
- **FR-003**: As letras dos dias que já foram ao ar não mudam; o total de palavras deles pode mudar. Exceção para um dia que ninguém jogou: a Noite de 31/12/2026 troca de letras (`sacdgmr` por `eainorv`), porque o único pangrama dela era *Madagascar*.
- **FR-004**: Em telas de até 760×720 px, o topo e a colmeia ficam mais compactos. Os alvos de toque continuam com pelo menos 44 px de altura.
- **FR-005**: Antes de cada jogada, dica ou "Ver respostas", o jogo relê o que está salvo no mesmo desafio e junta com o que está na aba. As estatísticas são relidas antes de cada mudança. Quando outra aba grava ou a aba volta a aparecer, a tela se atualiza.
- **FR-006**: Se a gravação falhar, vale o que está na memória da aba.
- **FR-007**: `ultimo` (modo, dia, desafio) fica salvo no aparelho e passa pela validação da spec 012. O Livre só reabre se tiver palavra achada ou dica e não estiver terminado. O Relâmpago nunca reabre.

## Success Criteria
- **SC-001**: seção "Pacote da revisão de 29/12 (spec 020)" de `test.js` passa, junto com a suíte inteira.
- **SC-002**: a página continua abaixo de 1 MB.

## Assumptions
- *Óculos, costas, férias* e *calças* continuam recusadas como plural.
- Duas abas com desafios **diferentes** do Livre ainda disputam a mesma vaga salva (item Q7, pacote 2).
- O evento `partida` da medição passa a sair no desafio em que o jogo abre, então a contagem da Manhã deve cair.
