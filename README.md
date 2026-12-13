# CAR Consulta Aberta

Consulta pontual, em linguagem simples e com trilha auditável, sobre os dados
**públicos** do Cadastro Ambiental Rural (CAR/SICAR) — sem baixar a base inteira
e sem sobrecarregar o sistema oficial.

MVP para o **InovaCAR (MGI/Enap), Desafio 3 — ampliar e simplificar o acesso aos
dados do CAR**. Código aberto (MIT).

## Para avaliadores: a versão de 30 segundos

- **Problema:** responder uma pergunta pontual sobre um imóvel do CAR hoje exige
  baixar bases estaduais de vários gigabytes ou enfrentar consultas instáveis.
- **Solução:** busca com filtros antes da extração, ficha do imóvel traduzida
  para linguagem simples, sinais de consistência por regras públicas, agente de
  perguntas em português e **jornal auditável** (cada resposta cita a consulta
  executada, a fonte e o hash da base). O que não consta, o sistema declara.
- **Seguro por desenho:** somente dados públicos do SICAR; nenhum dado pessoal
  de proprietário é coletado ou exibido; somente leitura.
- **Para outros sistemas/agentes:** API pública documentada em `/api/agent`.

## Estado atual dos dados (leia isto)

O recorte carregado neste MVP é um **dataset de demonstração com registros
fictícios, rotulado como tal na interface e na API**. Motivo honesto: a fonte
oficial é pública (GeoServer/WFS do SICAR), mas estava inacessível a partir do
ambiente de construção em 13/12/2026, e preferimos rotular a limitação a fingir
dado real.

Dois caminhos reais já estão no código:

1. **Consulta ao vivo** — `GET /api/ao-vivo?cod=UF-IBGE-HASH` consulta em tempo
   real a camada pública oficial `consulta_publica:iru` do GeoServer do SICAR,
   filtrando pelo código do imóvel, e descarta qualquer campo com cara de dado
   pessoal antes de responder.
2. **Ingestão reproduzível** — `npm run ingerir -- --uf=ac --limite=500` baixa um
   recorte real da camada pública `sicar:sicar_imoveis_<uf>` e grava JSON com
   fonte, data e hash. Uma requisição por execução, limite baixo, User-Agent
   identificado: gentileza com o servidor público.

Na aceleração, o recorte de demonstração é substituído pela ingestão real
(município/UF a definir com FBDS/MGI), incluindo as camadas temáticas
(APP, Reserva Legal, vegetação nativa, área consolidada) do mesmo WFS.

## Como rodar

Requer Node ≥ 18. Zero dependências.

```bash
npm start          # http://localhost:3000
npm test           # 14 testes (busca, ficha, regras, agente, exportação, privacidade, linguagem simples)
npm run ingerir -- --uf=ac --limite=500 --saida=data/recorte-ac.json
```

Deploy: Vercel (Hobby, gratuito) — `api/` vira funções serverless e `public/`
é servido como estático. Nenhuma variável de ambiente ou chave é necessária.

## API

| Endpoint | O que faz |
|---|---|
| `GET /api/imoveis?q=&status=AT\|PE\|SU\|CA&minArea=&maxArea=` | Busca com filtros antes da extração |
| `GET /api/imovel?cod=` | Ficha em linguagem simples + sinais de consistência |
| `GET /api/pergunta?q=&cod=` | Agente determinístico em PT; resposta com consulta, fonte e hash |
| `GET /api/resumo` | Resumo do recorte |
| `GET /api/export?format=csv\|geojson&q=&status=` | Exporta só o recorte filtrado |
| `GET /api/ao-vivo?cod=` | Consulta em tempo real ao WFS público oficial do SICAR |
| `GET /api/agent` | Cartão de capacidades legível por máquinas (outros agentes) |
| `GET /api/health` | Saúde do serviço + hash da base |

Exemplo:

```bash
curl "https://SEU-DEPLOY/api/pergunta?q=quantos%20est%C3%A3o%20aguardando%20an%C3%A1lise"
```

## Regras de consistência (públicas e determinísticas)

Indicativos de triagem — **não são julgamento de regularidade ambiental**:

1. Soma de APP + Reserva Legal + área consolidada maior que a área total.
2. Hidrografia declarada com APP igual a zero.
3. Reserva Legal abaixo de 20% da área (com aviso das exceções legais).
4. Área a recompor declarada maior que zero.
5. Campos essenciais ausentes ("não consta").
6. Situação pendente, suspensa ou cancelada, traduzida.

## Decisões de usabilidade (para quem nunca viu o CAR)

Revisão de 13/12/2026 a partir de crítica do próprio autor: a primeira versão
ainda falava "tecniquês". O que mudou:

- **Nome de gente primeiro, termo técnico depois:** "Área de preservação das
  margens (Área de Preservação Permanente — APP)", sempre com explicação em
  português claro. Teste automatizado garante que nenhuma sigla aparece sem
  explicação e que jargão (WFS, GeoJSON, hash, dataset, recorte, triagem)
  não volta para a tela principal.
- **Ficha como conversa:** "Este imóvel tem 42,5 hectares (cerca de 60 campos
  de futebol). Desse total, … são de preservação declarada."
- **Semáforo explicado:** situação do cadastro com cor + frase humana
  ("aguardando análise — isso é comum e não é punição").
- **Barra visual de proporção** das áreas com legenda em linguagem simples
  (e aviso quando as partes somam mais que o todo por sobreposição).
- **Fluxo guiado em 3 passos**, o que a ferramenta faz/não faz, exemplos
  clicáveis, busca tolerante a formatação do código e mensagens de erro
  humanas com próximo passo.
- **Detalhe técnico recolhido:** jornal auditável, exportações e API ficam em
  áreas "Para técnicos" (`<details>`), sem poluir a leitura do leigo.
- **Acessibilidade:** fonte base 19px, contraste reforçado, foco visível,
  `aria-live` nas respostas, `role="img"` com descrição na barra,
  `prefers-reduced-motion`, alvos de toque grandes e layout de uma coluna
  no celular. Zero dependências e sem assets pesados: carrega em conexão ruim.

## Arquitetura

```
public/   interface editorial, acessível, leve (HTML/CSS/JS puro)
api/      endpoints serverless (Vercel) — mesma lógica do servidor local
lib/      núcleo: busca, ficha, regras, agente, exportação
data/     recorte carregado (demonstração rotulada) + metadados da fonte
scripts/  ingestão reproduzível do WFS oficial
test/     testes do núcleo (node:test)
```

Ingestão em lote e periódica; consulta leve com filtros. Escalar é ingerir
novos recortes, não reescrever o sistema.

## Fontes de dados

- SICAR dados públicos — GeoServer oficial:
  `https://geoserver.car.gov.br/geoserver/sicar/wfs` (camadas por UF) e
  `https://geoserver.car.gov.br/geoserver/consulta_publica/ows` (consulta pontual).
  Dados pessoais de proprietários não são publicados nesses serviços.
- Contexto do desafio: Plataforma Desafios (Enap), InovaCAR Desafio 3.

## Limitações honestas

- Recorte atual é demonstração fictícia rotulada (ver acima); números da tela
  não descrevem nenhum município real.
- Geometria dos imóveis ainda não é exibida; o GeoJSON exportado traz
  propriedades sem geometria neste recorte.
- O agente responde apenas perguntas que os dados sustentam (contagens,
  somas, situação, área a recompor); fora disso, declara a limitação.
- A situação oficial de cada cadastro é a do órgão estadual no SICAR; esta
  ferramenta não substitui análise oficial.
