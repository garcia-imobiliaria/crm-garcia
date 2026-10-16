# Pré-revisão do painel (M1-10), 2026-10-15

Passada feita por um agente com Playwright antes da revisão do produto com o Hermano. Ambiente: `bun run test:ambiente` (painel compilado, dados de exemplo), Chromium 1280×800 e 390×844, os cinco perfis. O objetivo é chegar à revisão com os defeitos visíveis já listados, para que o tempo com o Hermano vá para perguntas de produto.

## O que foi verificado

- Todas as rotas do painel, com cada perfil (administrador, gerente, corretor, marketing, financeiro): ficha, edição e mídia de imóvel, arquivo, contatos, contratos, solicitações, administração, Grupo OLX.
- Em todas: status HTTP, redirecionamentos, erros e avisos no console, requisições com falha.

**Resultado geral:** nenhum erro de console, nenhuma requisição com falha, nenhuma tela quebrada. Rotas sem permissão voltam à listagem com o aviso "Você não tem permissão para acessar aquela página." Cada tela abre em 0,6–1,1 s no ambiente local (build de produção). O menu lateral fica fixo ao rolar; o celular não tem rolagem horizontal.

## Achados

Classificação: **corrigir antes** (atrapalha o uso no primeiro dia), **M2** (incômodo, pode esperar o uso real), **perguntar** (decisão de produto).

| #   | Tela | Perfil | O que acontece | Classe |
| --- | ---- | ------ | -------------- | ------ |
| 1 | Contatos | todos com acesso | Ao clicar num contato mais abaixo na lista, a ficha abre no painel da direita, no topo da página, fora da área visível. Parece que nada aconteceu. A lista ocupa duas colunas estreitas e o painel vazio ("Nenhum contato selecionado") ocupa a maior parte da tela. | corrigir antes |
| 2 | Editar imóvel | todos que editam | O primeiro campo é um seletor desabilitado "Tipo de cadastro" que mostra **"Novo imóvel"** na edição de um imóvel existente (`ImovelForm.tsx`, opção `nao`). Lê-se como se fosse criar outro imóvel. | corrigir antes |
| 3 | Ficha do imóvel | administrador, gerente | O cartão "Excluir imóvel" tem uma linha horizontal solta acima do botão (`ExcluirImovel.tsx` usa `border-t` dentro de um cartão próprio). | M2 |
| 4 | Ficha do imóvel | todos | O preço de venda quebra no meio: "R$ 1.065.000," numa linha e "00" na outra. | corrigir antes |
| 5 | Listagem e ficha | todos | Terrenos e galpões mostram "0 quartos · 0 suítes"; a ficha mostra "Permuta: não informada" logo abaixo do título. São valores vazios ocupando espaço nobre. | M2 |
| 6 | Listagem (celular) | todos | No celular, o quadro "Seu acervo no mapa" (sem chave do Google Maps) ocupa a primeira tela inteira antes do primeiro imóvel. | corrigir antes |
| 7 | Listagem | todos | A listagem abre filtrada por "Disponível" (23 de 40 imóveis), mas o filtro não aparece na barra de busca; só dentro de "Filtros avançados". | perguntar |
| 8 | Todas | todos | O título da aba do navegador é sempre "CRM Imobiliário"; com várias abas abertas não dá para distinguir as telas, e a marca no menu é "Garcia". | M2 |
| 9 | Menu lateral | todos | Rodapé "Abrir site público ↗ ● Ambiente local" quebra em duas linhas de forma desalinhada. | M2 |
| 10 | Mídia do imóvel | financeiro, marketing | A tela de fotos se chama "Editar mídia" mesmo quando o perfil só pode ver (financeiro não tem nenhum botão). | M2 |
| 11 | Menu | financeiro | O perfil financeiro só vê **Imóveis**: sem contratos, contatos ou arquivo. | perguntar |
| 12 | Menu | marketing | O marketing só vê **Imóveis** e as fotos; não vê contatos nem contratos. Esperado? | perguntar |

## Não coberto nesta passada

- Fluxos com escrita (cadastrar, aprovar pedidos, gerar contrato): já cobertos pelos testes e2e; aqui só se olhou as telas.
- Aparência do PDF de contrato contra os modelos originais do Hermano (pendência do M1-09).
- Visualização do PDF de documento de contato dentro do navegador (pendência do port).
- Mapa com chave real do Google Maps.
