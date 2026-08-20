# Nexo Pessoas — PRD

## Problema original
Plataforma de RH (site + app) tipo LinkedIn/Catho: candidatos cadastram currículos, empresas publicam vagas, com análise de aderência por IA. Ecossistema completo de RH/DP com IA em cada etapa. Baseada no documento de marca "Nexo Pessoas".

## Decisões de negócio (usuário)
- Portal do candidato GRATUITO, simples e gamificado (jogos que avaliam perfil/personalidade/aderência).
- Venda B2B em pacotes Básico/Intermediário/Avançado (funcionalidades por nível).
- Pagamento: mensal / anual (12x) / bianual (24x). Métodos: cartão + boleto (+ Pix futuro p/ pagamento único).
- Auth: e-mail/senha + Google + LinkedIn.
- Ponto com reconhecimento facial + geolocalização.
- Construção em ETAPAS: login → painel empresas → documentos → API contábil.
- Visão ampla: admissão completa, medicina do trabalho/ASO, envio p/ contabilidade (folha/férias/impostos), cálculo de ponto/horas extras/folha/13º, conferência de cálculos, turnover, trilhas de carreira, universidade corporativa.

## Arquitetura
- Frontend React (CRA/craco) + Tailwind, identidade Nexo (Azul #173B67, Verde #20B486, Roxo #7257C7, fontes Manrope/Inter).
- Backend FastAPI + MongoDB (motor). Auth JWT via cookies httpOnly.
- Pagamentos: Stripe Emergent-managed claimable sandbox (país BR, BRL, modo DIY — Stripe Tax não suporta BR).
- IA: chave universal Emergent (a implementar nos módulos de currículo/vaga).

## Implementado (datas)
### 2026-06 — Documento
- /app/Nexo_Pessoas_Especificacao.md — prompt/especificação completa (5 seções + boas práticas, ferramentas, conformidade).

### 2026-06 — Pagamentos (Stripe)
- Página de planos /(Pricing) com toggle mensal/anual/bianual e parcelamento exibido.
- Checkout Stripe (cartão + boleto), status polling, webhook idempotente.
- Catálogo em setup_stripe.py (9 preços BRL). Success/Cancel pages.

### 2026-06 — Autenticação (Etapa 1)
- Backend: register/login/logout/me/refresh, roles (candidate|company|admin), bcrypt, brute force, seed admin, índices. /api/auth/providers (Google/LinkedIn "em breve").
- Frontend: AuthContext, Login, Register (seletor de perfil), Dashboard protegido por role.
- Verificado: register→dashboard, login admin, cookies, UI. Credenciais em /app/memory/test_credentials.md.

## Backlog priorizado
### P0 (próximas etapas)
- Painel de empresas: publicação de vagas (workflow + descrição por IA), busca/triagem de candidatos com aderência por IA.
- Portal do candidato: currículo (upload PDF/DOCX + extração IA), jogos avaliativos.
- Gating de funcionalidades por plano (assinatura ativa da empresa).
- Google login (Emergent-managed) + LinkedIn OAuth (aguardando credenciais do usuário).
- Pix para pagamentos à vista/único.

### P1
- Admissão digital: proposta, documentos, assinatura eletrônica, agendamento exame médico/ASO.
- Área de documentos empresa ↔ medicina do trabalho ↔ contabilidade (folha/férias/impostos).
- API própria (REST + API key) para sistemas contábeis + conector específico.
- Ponto: reconhecimento facial + geolocalização, horas extras, atestado por foto validado por IA.

### P2
- Cálculo de folha/13º/férias + conferência com contabilidade.
- Turnover, trilhas de carreira, universidade corporativa, People Analytics.
- App móvel (Flutter/React Native).

## Próximas tarefas
1. Painel de empresas + publicação de vagas com IA.
2. Currículo do candidato + análise de aderência por IA.
3. Wire de assinatura ativa → liberar recursos por plano.
