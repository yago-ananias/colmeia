<!--
Sync Impact Report
Version: 1.2.3 → 1.2.4 (2026-12-30, spec 021): PATCH. Princípio V: os dias futuros do Diário passam a ter de 40 a 80 palavras; o Livre continua com 22 a 65.
Version: 1.2.2 → 1.2.3 (2026-10-12, spec 019): PATCH. Princípio II: as extras também contam para a conclusão do desafio (palavras do desafio + extras = total); ficam fora só de "Ver respostas", das dicas e da sequência de dias.
Version: 1.2.1 → 1.2.2 (2026-10-12, spec 018): PATCH. Princípio II: as extras entram no contador de palavras; ficam fora só da conclusão do desafio e de "Ver respostas".
Version: 1.2.0 → 1.2.1 (2026-10-04, spec 016, correção da auditoria): PATCH. Princípio V registra a exceção dos dias já publicados (spec 008, FR-007).
Version: 1.1.0 → 1.2.0 (2026-10-04, auditoria Spec Kit, decisão de YAGO "emendar"): MINOR.
  - Princípios I e II: ganham a camada das palavras extras (spec 011), que pontuam mas ficam fora do que conta como resposta do desafio.
  - Princípio III: a exceção cobre também o envio de erros sem dado pessoal (specs 010 e 012), além da medição de uso (spec 009).
  - Não alterados nesta versão (ficam para outra decisão): tamanho dos desafios já publicados (V), spec 002, demais achados da auditoria.
  Templates: plan-template.md ✅ (Constitution Check já usa estes princípios; nada a mudar) · spec-template.md ✅ · tasks-template.md ✅
  Specs: 011 ✅ (agora amparada pelos princípios I e II) · 009, 010 e 012 ✅ (amparadas pela exceção do III)
Version: 1.0.0 → 1.1.0 (2026-10-03, spec 009): princípio III ganha a exceção da medição de uso opcional no site.
Version: 0.0.0 (template) → 1.0.0
Principles added: I–V (all new)
Sections added: Restrições Técnicas, Fluxo de Desenvolvimento, Governança
Templates: plan-template.md ✅ (Constitution Check uses the gates below) · spec-template.md ✅ · tasks-template.md ✅
Follow-up TODOs: none
-->
# Colmeia (Projeto Soletra) Constitution

## Core Principles

### I. Regra do jogo é sagrada
O núcleo do jogo segue o Soletra: 7 letras, uma letra central obrigatória, palavras com 4 letras
ou mais, letras podem se repetir, acentos e cedilha são ignorados na digitação. Toda novidade
(modos, combos, dicas) é camada por cima desse núcleo e nunca muda o que conta como resposta de um
desafio. A única camada que aceita mais palavras são as palavras extras (princípio II): elas pontuam,
mas não são resposta do desafio, não contam para completar a colmeia e não aparecem em "Ver respostas".
O jogo é original: não usa código, imagens, nome ou marca do g1.

### II. Português de verdade
Todo texto da interface é em português do Brasil, claro e curto. A lista principal (as respostas
dos desafios) contém apenas palavras comuns do português, sem nomes próprios e sem palavrões. Uma
palavra só entra nela se existir em dicionário e estiver entre as mais usadas na língua.
Palavras extras: termos técnicos e palavras menos comuns que o dicionário conhece valem como
"palavra extra" (spec 011). Elas passam pelas mesmas regras do jogo (sem plural, verbo conjugado,
nome próprio, estrangeirismo, pronome ou palavrão), somam pontos e não entram na lista principal,
em "Ver respostas". Palavras estranhas reportadas, da lista principal
ou das extras, são removidas.

### III. Um arquivo, zero servidor
O jogo publicado é uma única página HTML autocontida (lista de palavras embutida), que roda offline
depois de aberta e não depende de servidor nem de conta. O progresso fica no navegador do jogador e o
jogo funciona normalmente quando o armazenamento local não está disponível.
Exceção: a versão do site pode carregar um script de medição de uso sem cookies e sem dados pessoais
(hoje o Umami), e por ele enviar também eventos de erro (erros de script, progresso salvo com defeito;
specs 009, 010 e 012). Ele é opcional: o jogo funciona igual se ele não carregar, nenhuma palavra
digitada nem texto do jogador é enviado, os erros vão só com o tipo do erro, o local no código, a fase e o modo do jogo, em
quantidade limitada por carregamento e por dia, e o arquivo `colmeia.html` e o Artifact não fazem
chamadas de medição nem de erro.

### IV. Dinâmico e acessível em qualquer tela
Cada ação tem resposta imediata (animação, mensagem ou som opcional). O jogo funciona no celular
(a partir de 360 px de largura, sem rolagem lateral) e no computador, por toque, mouse e teclado,
nos temas claro e escuro. Animações respeitam "reduzir movimento" e o foco do teclado é visível.

### V. Testado antes de publicar
Toda mudança na lógica (validação de palavras, pontuação, sorteio dos desafios, persistência) passa
pelo teste automatizado em `ferramentas/test.js` antes de publicar. Todo desafio tem pelo menos
um pangrama; os do Livre têm entre 22 e 65 palavras e os dos dias futuros, entre 40 e 80 (spec 021). Dias que já foram ao ar ficam fixos mesmo
que a lista mude (spec 008) e só precisam de pangrama e 15 palavras ou mais; o teste informa quantos saíram
da faixa 40 a 80.

## Restrições Técnicas

- HTML, CSS e JavaScript puros, sem framework. Fontes do Google Fonts com fallback do sistema.
- Página final abaixo de 1 MB.
- O código-fonte editável é `template.html`; a página publicada `colmeia.html` é gerada por script.
- Dados de palavras e desafios são gerados por `ferramentas/build.py` e `ferramentas/data.py`.

## Fluxo de Desenvolvimento

Spec Kit: constituição → `specs/NNN-*/spec.md` → `plan.md` → `tasks.md` → implementação.
Cada funcionalidade nova ganha uma pasta em `specs/`. Antes de publicar: rodar o teste, abrir o jogo
em largura de celular e de computador nos dois temas, e republicar no mesmo link.

## Governança

Esta constituição vale acima de qualquer outra prática do projeto. Mudanças exigem atualizar este
arquivo, subir a versão (MAJOR para remover ou redefinir princípio, MINOR para adicionar, PATCH para
ajuste de texto) e conferir se specs e planos abertos continuam de acordo.

**Version**: 1.2.4 | **Ratified**: 2026-10-02 | **Last Amended**: 2026-12-30
