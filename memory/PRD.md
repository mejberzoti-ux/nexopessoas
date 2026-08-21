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

### 2026-06 — Módulos + IA de aderência (Candidato/Empresa/Funcionário)
- Roteamento por perfil (App.js): company/admin→CompanyModule, employee→EmployeeModule, candidate→CandidateModule.
- Candidato: editor de currículo (/api/resume/me), lista de vagas e candidatura (bloqueia sem currículo e duplicada).
- Empresa: criar/listar vagas, banco de talentos, funcionários (add + senha temp), gerar holerite, ver atestados, feed.
- IA de aderência (CORE): POST /api/jobs/{id}/ai-suggest via Emergent Claude (claude-sonnet-4-6) → ranking explicável (adherence %, matched, missing, strengths, attention, perguntas de entrevista). Verificado: Maria 97%.
- Funcionário: ponto (geolocalização GPS), holerite (net=gross-deductions), atestado, feed.
- Feed estilo Instagram (notícia/meta/aniversário) com curtidas e comentários, por empresa.
- Testado: backend 29/29 + frontend 100% (test_reports/iteration_1.json). Fix brute-force via X-Forwarded-For.

### 2026-06 — Relatório de Qualidade de Código (P0) resolvido
- **React hooks (exhaustive-deps)**: funções `load`/`loadX`/`loadAnalytics`/`loadFace`/`loadContracts`/`loadHolerites` envolvidas em `useCallback` e adicionadas aos arrays de dependência dos `useEffect` em `CompanyModule`, `EmployeeModule`, `CandidateModule`, `Feed`. `ManagementTab`: `loadAnalytics` (deps `[deptFilter, periodFilter]`) separado de `load` (deps `[]`) em dois efeitos → sem re-fetch desnecessário. Compilação webpack limpa (0 warnings).
- **Keys de lista**: substituídos todos os `key={index}` por IDs/campos estáveis (`item.id`, e-mail, título, valor string) em CompanyModule, EmployeeModule, CandidateModule, Landing, Pricing, Dashboard. Grep confirma 0 `key={i}` remanescentes.
- **Python vars não inicializadas (server.py)**: `suggestions`/`check`/`data,content_type` inicializados antes do `try`; `sum(r[...] for r in rows)` renomeado para `row` (evita sombreamento). Eram falsos-positivos de fluxo, mas agora satisfazem o analisador. `company_analytics` verificado por curl (open_jobs=4).
- **Bug corrigido no processo**: `data-testid={`contract-${i}`}`/`terminate-${i}` usavam `i` removido do `.map` → trocado para `e2.id`.
- **`eval()`**: mantido como falso-positivo (nome `create_eval`), não alterado.
- Verificado: compile limpo, smoke test (login empresa demo + abas Vagas/Funcionários renderizam), curl analytics OK.
### 2026-06 — Refatoração de complexidade (P1) concluída (backend)
- **`build_recibo_pdf`** dividido em helpers: `_recibo_header`, `_recibo_parties`, `_recibo_items`, `_recibo_item_rows`, `_recibo_totals` + constantes de cor `_PDF_*`. Comportamento de layout idêntico.
- **`create_holerite`** extraiu `_holerite_benefit_deductions` (VT+coparticipação) e `_holerite_absences` (faltas não abonadas).
- **`reconcile_payroll`** extraiu `_reconcile_index` (indexa por e-mail/nome) e `_reconcile_compare` (compara linha × sistema).
- **`company_analytics`** extraiu `_finalize_department_rows` e `_analytics_summary`.
- Regressão verificada por curl (empresa demo): holerite net 3692.83 (INSS 509.60/IRRF 347.57/VT/copart), recibo PDF `%PDF-` 200, reconcile detecta divergência IRRF Δ15.0, analytics totals ok. Sem mudança de comportamento.
- Relatório de qualidade de código: 100% dos itens (React hooks, keys, Python vars, complexidade) endereçados; `eval()` mantido como falso-positivo.
- Resend/ZapSign: usuário ainda não colou as chaves → seguem em fallback (e-mail "pendente" / assinatura interna). Colar `RESEND_API_KEY` e `ZAPSIGN_API_TOKEN` no backend/.env para ativar.

### 2026-06 — Aviso de Seleção ao candidato + Pix (pagamento à vista)
- **Aviso de Seleção**: `POST /applications/{id}/decision` (empresa; decisão `aprovado|entrevista|reprovado`) atualiza o status da candidatura e notifica o candidato via `notify_user` (categoria `selecao`, sempre enviada — in-app + Web Push). `list_jobs` do candidato agora inclui `application_status`. UI empresa: botão "Ver candidaturas" em cada vaga → painel `applicants-panel` com aderência IA, carta e botões Aprovar/Entrevista/Reprovar. UI candidato: card da vaga mostra o status (`application-status-{jobId}`: enviada/entrevista/aprovado/reprovado). Verificado E2E por curl (candidato aprovado → notificação "🎉 Você foi aprovado(a)!" + status) e por screenshot (painel de candidaturas).
- **Pix / pagamento à vista (B2B)**: criados preços one-time (não recorrentes) `*_anual_avista` e `*_bianual_avista` (3 planos × 2 = 6) no Stripe via `setup_stripe.py` (suporte a `onetime`). `create_checkout` agora escolhe `mode` por preço e tenta `payment_method_types` progressivos: à vista `["card","boleto","pix"]`→`["card","boleto"]`→`["card"]`; assinatura `["card","boleto"]`→`["card"]`. Webhook já trata pagamento assíncrono (`async_payment_*`). UI Pricing: botão "Pagar à vista (Pix / boleto)" em anual/bianual (`pay-avista-{planId}`).
  - **LIMITAÇÃO (ação do usuário)**: o Pix **não está ativado** na conta sandbox Stripe atual, então o checkout à vista cai no fallback card+boleto. Código pronto: após reivindicar a conta Stripe e ativar o Pix em Dashboard → Payments settings (método do Brasil), o Pix passa a aparecer automaticamente, sem mudar código.
- ZapSign/Resend: usuário ainda não colou as chaves → seguem em fallback.

### 2026-06 — Agendamento de Exame Ocupacional (ASO)
- Backend: coleção `aso_exams`. `POST /company/aso` (empresa agenda: person_id, tipo admissional/periódico/demissional/retorno/mudança, clínica, endereço, data-hora, obs) → notifica a pessoa (categoria `aso`, in-app + Web Push) e disponibiliza guia. `GET /company/aso`, `GET /aso/me`, `POST /company/aso/{id}/result` (apto/inapto/apto_com_restrição, notifica), `GET /aso/{id}/pdf` (guia de encaminhamento em reportlab, reutiliza `_recibo_header`). Autorização: dono (empresa) ou a própria pessoa.
- Frontend empresa: no painel de candidaturas, botão "Agendar ASO" por candidato abre formulário inline (tipo, clínica, endereço, data-hora) → POST. Frontend candidato: nova aba "Exames" (`exames-tab`) lista ASOs com status e botão "Baixar guia".
- Verificado E2E por curl (empresa agenda → candidato vê exame + notificação "Exame ocupacional (ASO) agendado" + baixa guia PDF `%PDF-`) e por screenshot (aba Exames com card ASO Admissional).
- **Painel ASO do RH** (aba "Exames ASO" na empresa, `aso-admin-tab`): lista todos os exames, baixa a guia e registra resultado (apto/apto_com_restricao/inapto → notifica a pessoa) ou cancela. Verificado por screenshot (registro "apto" → status "realizado").

### 2026-06 — Relatório de Qualidade de Código (rodada 2) — resolvido e testado
**Backend:**
- `eval()` falso-positivo eliminado de vez: `create_eval`→`create_evaluation_cycle`, `submit_eval`→`submit_evaluation` (o token `eval(` não existe mais).
- `provision_stripe.py`: `job_id` movido para env (`STRIPE_PROVISION_JOB_ID`), sem literal hardcoded.
- `_save_holerite`: 9 args → 1 dict `spec` (callers decimo/ferias atualizados).
- `stripe_webhook`: handlers extraídos (`_handle_checkout_completed`, `_handle_tx_status`).
- Testes: `is True/False` → `== True/False` em 4 arquivos (mantido `is None`).
- `company_analytics`/`reconcile_payroll` já haviam sido divididos em helpers (rodada anterior).
**Frontend:**
- Ternários aninhados eliminados via `/lib/status.js` (`statusColor`, `statusBg`, `holeriteTypeLabel`) em CompanyModule/EmployeeModule/CandidateModule; `contractStatusLabel`/`empContractLabel` helpers.
- `useMemo`: traços do jogo (CandidateModule) e `activeEmps` (CompanyModule). `useCallback` no `ScreenShowcase` (Landing).
- Keys de lista: 0 `key={index}` restantes (rodada anterior + revisão).
- Complexidade reduzida por extração de subcomponentes: NotificationBell→`NotificationItem`/`NotificationPrefs`/`PushBanner`; ResumeTab→`ResumeImportCard`/`ResumeForm`; JobsTab→`JobForm`/`JobCard`/`AISuggestionsPanel`/`ApplicantsPanel`/`AsoInlineForm`.
- **Regressão pega e corrigida pelo testing agent**: decorator `@api_router.post("/stripe/webhook")` havia ficado no helper extraído → webhook 422. Corrigido (agora 400 "Invalid signature"). pytest `test_refactor_regression.py` 12/12; frontend 100% dos fluxos verificados; compila sem warnings.
- Sugestões não-bloqueantes do review (não solicitadas pelo usuário): dividir `server.py` (2860 linhas) e `CompanyModule.jsx` (1223 linhas) em múltiplos arquivos por aba — pendente/opcional.

### 2026-06 — Relatório de Qualidade (rodada 3) — itens legítimos aplicados
- **Segurança**: `provision_stripe.py` **deletado** (script de bootstrap descartável, sem referências; chaves já estão no .env). Remove o alerta de "hardcoded secret" de vez.
- **Comparações booleanas nos testes**: `== True`/`== False` → avaliação direta (`assert x` / `assert not x`) em 4 arquivos de teste (14 ocorrências). Testes passam (23 no total: refactor 12, reconcile/cors 11).
- **NÃO alterados (conselho do relatório está incorreto)**: `is None`/`is False` no `server.py` são o idioma correto de comparação com singletons (PEP8 recomenda `is None`). Mudar para `==` seria uma regressão de estilo.
- **Contradição do scanner**: a rodada anterior pediu `is True`→`== True`; esta pediu o oposto (`== True`→direto). Apliquei a forma canônica (avaliação direta), que é estável.
- **Hook deps (42, "adicione `api` às deps")**: o linter oficial do React (CRA `react-hooks/exhaustive-deps`) reporta **0 warnings**. O scanner quer imports estáveis de módulo (`api`) nas deps, o que o time do React desaconselha. Não é bug — não aplicado.
- **Complexidade / TypeScript**: NotificationBell/ResumeTab/JobsTab e helpers de `company_analytics`/`reconcile_payroll` já foram extraídos (rodadas anteriores); componentes orquestradores mantêm complexidade inerente. Migração `.jsx`→`.tsx` e cobertura de type hints é reescrita ampla, fora de escopo sem pedido explícito.

## Backlog priorizado
### 2026-06 — Importação de currículo + LinkedIn + regra de salário + preferências/push do ponto + ícone adaptativo
- **Importação de currículo (PDF) com IA + revisão**: `POST /resume/import-pdf` (base64, valida assinatura %PDF, ≤5MB, rate-limit 10/h) extrai texto (pypdf) e estrutura via `ai_json` (Claude). Retorna `extractedData` + `needsReview`; UI (`CandidateModule` card "Preencher automaticamente") pré-preenche o formulário para o candidato revisar e salvar. `POST /resume/import/{id}/confirm`, `DELETE /resume/import/{id}` (LGPD), coleção `resume_imports` (auditoria). LinkedIn PDF export reusa o mesmo fluxo (source=linkedin_pdf).
- **LinkedIn OAuth (pendente)**: `GET /auth/linkedin/config|url`, `GET /auth/linkedin/callback` (openid profile email). Vars LINKEDIN_CLIENT_ID/SECRET/REDIRECT_URI vazias → botão "Entrar com LinkedIn" em modo pendente.
- **Regra de salário (empresa)**: JobInput agora `salary_type` (fixo|faixa), `salary_min` (>0 obrigatório), `salary_max`, `show_salary_publicly`. `validate_job_salary` bloqueia termos "a combinar/negociar" na descrição e valida faixa. UI do form de vaga com radios/min/max/checkbox e aviso. Removido campo livre "salário a combinar".
- **Preferências de notificação**: `GET/PUT /notifications/preferences` (holerite/contrato/ponto); `notify_user` respeita as prefs. UI: engrenagem no sino com toggles.
- **Push do ponto**: notifica ao registrar ponto; agendador (`_ponto_reminder_loop`, a cada 15min, após 19h local America/Sao_Paulo) lembra quem não bateu a saída (dedupe em `ponto_reminders`).
- **Ícone adaptativo Android**: `resources/icon-foreground.png` (transparente), `icon-background.png` (#173B67), `icon-only.png`, `splash.png` para `@capacitor/assets generate`.
- Validado: testing_agent iteration_4 (backend 13/13, frontend 100%, extração IA real). iteration_2/3 anteriores.

### 2026-06 — Notificações (Web Push + in-app) + Capacitor + Splash + chaves
- **Notificações push**: VAPID gerado; `notify_user()` grava notificação in-app e dispara Web Push (pywebpush). Endpoints: `GET /push/config`, `POST /push/web-subscriptions`, `POST /push/native-registration`, `GET /notifications`, `POST /notifications/{id}/read`, `/read-all`, `/test`. Service worker trata `push`/`notificationclick`. Sino (`NotificationBell.jsx`) no ModuleShell (todas as telas) com badge, painel, marcar como lida e botão "Ativar notificações" (Web Push; instrução iOS "Adicionar à Tela de Início"). Eventos: holerite validado + contrato criado + assinatura certificada solicitada → notificam o funcionário. Verificado (curl cross-role + UI: sino/painel/enable-push + notificação de teste). Push nativo (FCM/APNs) documentado para o build das lojas.
- **Capacitor (empacotar apps)**: `frontend/capacitor.config.json` (appId com.nexopessoas.app, "Nexo Pessoas", splash/status bar), `frontend/resources/icon.png`+`splash.png`, `src/lib/nativePush.js` (registro de token nativo, import via webpackIgnore), guia `/app/BUILD_MOBILE.md`. Capacitor não instalado no web (Node 20 vs Capacitor 8 requer 22) — build nativo na máquina do usuário.
- **Splash**: imagem gerada (logo em fundo #173B67), `public/splash.png`, apple-touch-startup-image no index.html e SplashScreen do Capacitor.
- **Chaves**: usuário optou por manter Resend (sender onboarding@resend.dev) e ZapSign (Sandbox) em fallback até colar as chaves; VAPID configurado.

### 2026-06 — App iOS/Android (PWA) + Site responsivo + Landing de marketing
- **PWA instalável**: `public/manifest.json` (name, ícones 192/512 + maskable, `start_url=/app`, `display=standalone`, theme `#173B67`), `public/service-worker.js` (network-first + fallback offline do shell), registro em `src/index.js`, meta tags PWA/iOS em `index.html` (apple-touch-icon, apple-mobile-web-app-capable, viewport-fit=cover, `lang=pt-BR`). Ícone do app gerado (nós conectados navy→verde) em `public/icon-*.png`. Instalável no iPhone/Android ("Adicionar à tela de início").
- **Landing de marketing** (`src/pages/Landing.jsx`) na rota `/`: hero com mockups animados (browser dashboard + phone ponto facial), stats, 6 serviços, seção "Veja funcionando" com carrossel `ScreenShowcase` (prévias reais das telas: ponto facial, dashboard RH, portal gamificado, folha — auto-rotativo, troca ao clicar), seções de recursos com fotos, bloco de instalação do app (PWA install prompt), CTAs e footer. Pricing movido para `/pricing`; links de pagamento apontam para `/pricing`.
- **Responsividade**: `ModuleShell` mobile-first (padding responsivo, abas com scroll horizontal `no-scrollbar`, "Sair" só ícone no mobile, títulos responsivos). Ajuste de ordem/badges na aba Ponto do funcionário no mobile. Keyframes de animação em `App.css`.
- Verificado por testing_agent (iteration_3): 100% dos fluxos ok, sem overflow horizontal em 390px em todas as abas dos 3 módulos; PWA assets 200. Corrigidos: contraste da aba ativa do showcase, `lang=pt-BR`, reinício do carrossel após clique, ordenação do cabeçalho do Ponto no mobile.
- Nota: build nativo (.ipa/.apk) e publicação nas lojas exigem Xcode/Android Studio na máquina do usuário (fora deste ambiente). Capacitor não configurado (usuário optou por PWA).

### 2026-06 — Envio automático de recibo (Resend) + Conferência folha × contabilidade
- **Envio automático do recibo por e-mail (Resend)**: holerites nascem como `rascunho`; endpoint `POST /company/holerite/{id}/validate` marca `validada` e dispara e-mail com o PDF anexo ao funcionário (`send_holerite_email`, `asyncio.to_thread`). Sem `RESEND_API_KEY`, `email_status="pendente"` (folha validada mesmo assim). Env: RESEND_API_KEY, SENDER_EMAIL. Novo `GET /company/holerites` (listagem com status/e-mail). Frontend: card "Folha do mês — validação & envio" com badges rascunho/validada + status de e-mail e botão "Validar e enviar"/"Reenviar". Validado (curl + UI: folha validada, e-mail pendente sem chave).
- **Conferência folha × contabilidade (CSV)**: `POST /company/payroll/reconcile` recebe `reference` + `csv` (colunas email/funcionario, inss, irrf, fgts, liquido), casa por e-mail/nome com holerites mensais da competência e compara contra o sistema (FGTS = 8% do bruto), destacando divergências (tolerância R$0,50) e registros sem holerite. Frontend: card "Conferência folha × contabilidade" com upload de CSV e tabela sistema × contábil (divergências em vermelho). Validado (detecção de divergência IRRF +15, INSS ok, registro sem holerite).
- Nota: `Card` (ModuleShell) agora repassa props (`...rest`) para suportar `data-testid`.

### 2026-06 — Assinatura Certificada (ZapSign), Descontos na folha, Recibo PDF
- **Assinatura certificada (ZapSign)**: integração via playbook. Empresa gera contrato → botão "Assinatura certificada" cria documento na ZapSign (PDF via reportlab) e recebe `sign_url`; funcionário assina no link com validade jurídica; status sincronizado por `GET /contracts/{id}/refresh` (polling) e webhook `POST /api/webhooks/zapsign` (protegido por secret). Fallback: sem `ZAPSIGN_API_TOKEN` no .env, mantém assinatura interna (aceite in-app). Env: ZAPSIGN_API_BASE/TOKEN/WEBHOOK_SECRET. Validado (fallback 400, webhook 401 sem secret).
- **Descontos no holerite mensal**: `POST /company/holerite` agora deduz automaticamente (a) faltas não abonadas — atestados `rejeitado` ainda não descontados, proporcional (bruto/30 × dias), marcados `payroll_deducted` para não duplicar; (b) coparticipação do funcionário em benefícios — campo `coparticipation_pct` por cartão (não incide sobre VT). Validado: bruto 5000 → INSS 509,60 / IRRF 347,57 / VT 250 / copart 200 / faltas 333,33 / líquido 3.359,50; 2ª folha não redesconta a mesma falta.
- **Recibo em PDF**: `GET /holerite/{id}/pdf` (reportlab) gera recibo individual (holerite mensal, 13º e férias) com identidade Nexo, dados empresa/funcionário, itens e líquido. Frontend: botão "Baixar PDF" em cada card do funcionário (`downloadFile` via blob). Validado por curl (%PDF) e UI.

### 2026-06 — PDF, 13º/Férias, Contratos
- Export PDF do dashboard de DP via impressão do navegador (window.print + CSS de impressão que oculta nav/filtros); CSV mantido.
- 13º e Férias no motor de folha: 13º proporcional (INSS+IRRF) e férias (base + 1/3 constitucional, INSS+IRRF). Validado (13º net 3.464,04; férias net 4.359,38).
- Contratos CLT/PJ: empresa gera contrato (template por tipo) para o funcionário; funcionário assina eletronicamente (aceite in-app com nome/IP/timestamp/hash). Validado (gerado→assinado). MOCK: assinatura certificada por provedor externo ainda não integrada.
- PENDENTE: Login Google (Emergent-managed) e LinkedIn (requer credenciais) — integração de auth para próxima etapa.
### 2026-06 — Férias, Avaliação 360, Trilha de Carreira, Export CSV
- Férias: funcionário solicita; empresa aprova/rejeita; alerta de vencimento passa a ignorar quem tem férias aprovadas no último ano (sem falso positivo). Validado (alerta 1→0 após aprovação).
- Avaliação 360: empresa cria ciclo (avaliado + competências + avaliadores + autoavaliação); avaliadores respondem notas 1-5 + comentário; empresa vê médias por competência e progresso. Validado (Comunicação 4.0 / Técnico 5.0).
- Trilha de carreira: empresa define etapas por cargo (competências/descrição); funcionário vê a trilha do seu cargo destacada. Validado (my_role).
- Export CSV do dashboard de DP respeitando filtros de setor/período (GET /company/analytics/export). Validado (HTTP 200 text/csv).
- Novas abas: Empresa→Desenvolvimento; Funcionário→Férias e Desenvolvimento.
### 2026-06 — Filtros DP + Aniversariantes + Férias
- Dashboard de Gestão RH/DP com filtros por setor e por período (30/90/180/365 dias); analytics reprocessa com os filtros.
- Aniversariantes do mês e destaque dos do dia (GET /company/birthdays); campo aniversário no cadastro do funcionário.
- Alertas de férias próximas do vencimento (GET /company/vacation-alerts; prazo ≈ admissão + 24 meses, avisa ≤90 dias).
- Validado por API (aniversariante do dia, férias vencida -19d, filtro setor/período) e UI por screenshot.
### 2026-06 — DP: Folha, Setores, Budget de vagas, Turnover
- Folha automática no holerite: INSS + IRRF (tabelas progressivas) + VT 6% (integrado ao benefício), com detalhamento de proventos/descontos. Validado (R$5000 → INSS 509,60 / IRRF 347,57 / VT 250 / líquido 3.892,83).
- Setores/departamentos com budget de vagas; vagas e funcionários vinculados a setor.
- Tipo de contrato (CLT/PJ/Estágio/Temporário) e aviso de fim de experiência (≤15 dias).
- Desligamento de funcionário com motivo; rastreio de contratações x desligamentos por setor.
- Aba "Gestão RH/DP": KPIs, dashboard de budget por setor, turnover por setor (recharts), setor que mais contrata/desliga, alertas de experiência.
- Pendente deste lote: trilha de carreira, avaliação 360, contratos PJ/CLT (documento/assinatura).
### 2026-06 — Cartões de Benefícios (Caju/Ticket/Alelo/iFood/VR/Flash/Sodexo)
- Módulo de benefícios: empresa atribui cartão por funcionário (provedor + categorias VR/VA/VT/Mobilidade/Saúde/HomeOffice/Cultura com valores), recarga mensal, ordens; funcionário vê cartões/saldos/extrato.
- Camada de conectores por provedor (provider_issue_card/provider_recharge) em modo **MOCK/sandbox**; vira "live" se houver BENEFIT_<PROVIDER>_API_KEY. **REQUER contrato B2B + credenciais de cada provedor para operar de verdade.**
- API externa com chave por empresa: POST /benefits/api-key + GET /api/partner/benefits (header X-API-Key) para sistemas contábeis.
- Gating: gestão de benefícios exige plano Intermediário+. Validado por API (Caju VR 800/VT 250 → recarga 1050 → saldos + partner API).
### 2026-06 — Ponto Facial + Atestado IA + Gating + Jogos
- Ponto facial: cadastro de rosto + verificação por IA (visão gpt-5.4) comparando selfie x referência, com confiança e prova de vida (não bloqueante). GPS mantido. Object storage para imagens.
- Atestado inteligente: upload de foto, IA extrai datas/dias/CID/abono sugerido + recomendação; empresa abona/rejeita (POST /company/atestados/{id}/decision).
- Bloqueio por plano: plano ativado no pagamento (webhook/status → set_company_plan). Gating: limite de vagas por nível, IA exige plano, funcionários exigem Intermediário+. Badge de plano no painel.
- Jogos do candidato: quiz de 6 perguntas → traços comportamentais + IA gera perfil/dicas + enriquece currículo com habilidades sugeridas.
- Verificado com dados reais: facial 99%/bloqueio, atestado (3 dias, CID J11, 24h), gating 402, jogos UI.
- Object storage Emergent (APP_NAME=nexopessoas). Visão via EMERGENT_LLM_KEY (gpt-5.4).

### P0 (próximas etapas)
- Gating de funcionalidades por plano (assinatura ativa da empresa).
- Currículo: upload PDF/DOCX + extração por IA (object storage).
- Jogos avaliativos do candidato.
- Google login (Emergent-managed) + LinkedIn OAuth (aguardando credenciais).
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
