# Nexo Pessoas — Prompt e Especificação Completa da Plataforma
### Ecossistema integrado de talentos, RH e evolução da jornada do colaborador
**Slogan:** *Conexões que geram evolução.*

> **Como usar este documento:** ele funciona como um *prompt mestre* e, ao mesmo tempo, como especificação de produto. Pode ser entregue a uma equipe multidisciplinar (produto, design, engenharia, IA, dados, segurança e jurídico) ou usado como briefing para desenvolvimento assistido por IA. Ele consolida o material de marca "Nexo Pessoas" e as decisões de negócio definidas: **portal do candidato gratuito e gamificado**, **venda B2B em pacotes**, **pagamentos parcelados** e **ponto com reconhecimento facial + geolocalização**.

---

## Prompt Mestre (para a equipe / IA)

> Você é uma equipe multidisciplinar especializada em **produtos digitais de Recursos Humanos, marketplaces de talentos, inteligência artificial aplicada a recrutamento, gamificação avaliativa, pagamentos SaaS, segurança da informação e conformidade jurídica brasileira (LGPD)**.
>
> Desenvolva a especificação e a implementação de uma plataforma integrada de RH chamada **Nexo Pessoas**, disponível em **site responsivo** e **aplicativo móvel (Android e iOS)**, com conceito semelhante a **LinkedIn** e **Catho**, mas com identidade, arquitetura, funcionalidades e experiência próprias.
>
> A plataforma conecta **candidatos, empresas, recrutadores, consultorias de RH, gestores contratantes, instituições de ensino e prestadores de serviços de gestão de pessoas**.
>
> **Modelo de negócio:** o **portal do candidato é 100% gratuito**, simples e divertido, com **jogos interativos** cujo propósito real é **avaliar perfil, personalidade e aderência às vagas**. A **monetização vem das empresas (B2B)**, através de **pacotes Básico, Intermediário e Avançado**, com funcionalidades liberadas por nível e **pagamento mensal, anual (parcelado em até 12x) ou bianual (parcelado em até 24x)**. Inclua também **controle de ponto com reconhecimento facial e geolocalização**.
>
> A IA deve ser **explicável, auditável e responsável**, funcionando como apoio à decisão (nunca como autoridade única de contratação), e **jamais** usar atributos protegidos (raça, gênero, religião, orientação sexual, deficiência etc.) como critério de classificação.
>
> Não copie identidade visual, textos, marcas ou telas de terceiros (Sankhya RH, LinkedIn, Catho são apenas inspiração funcional).

---

# 1. Objetivo e Contexto

## 1.1 Situação atual do mercado de trabalho
O mercado brasileiro de recrutamento vive uma tensão estrutural: **excesso de candidatos por vaga** convivendo com **escassez de profissionais realmente aderentes**. Os principais sintomas são:

- Alto volume de candidaturas com baixa taxa de compatibilidade real.
- Currículos desatualizados, incompletos ou incompatíveis com as vagas.
- Processos seletivos lentos, manuais e sem padronização de triagem.
- Comunicação fragmentada entre candidatos, recrutadores e gestores (e-mail, planilhas, WhatsApp e múltiplos sistemas desintegrados).
- Dificuldade de medir eficiência do recrutamento (tempo, custo, qualidade, retenção).
- Perda de bons candidatos por lentidão e pelo "ghosting".
- Adoção crescente de IA no recrutamento, com **risco de vieses e discriminação** e necessidade de conformidade com a **LGPD**.
- Desconexão entre recrutamento, admissão, treinamento, desempenho e retenção.

## 1.2 Problema a ser resolvido
**Para candidatos:** dificuldade de achar vagas compatíveis, repetição de preenchimento de dados, ausência de retorno, baixa visibilidade, falta de orientação para melhorar o currículo e candidatura longa/pouco intuitiva.

**Para empresas:** dificuldade de divulgar nos canais certos, excesso de currículos sem aderência, triagem manual, ausência de critérios objetivos, dados de baixa qualidade, comparação difícil entre candidatos, falta de indicadores confiáveis e risco de erros, vieses e descumprimento da LGPD.

## 1.3 Objetivo principal
Criar um **ecossistema integrado de talentos** que conecte recrutamento, seleção, admissão, desenvolvimento, desempenho e retenção — priorizando, no início, **uma experiência excelente para candidatos encontrarem oportunidades** e para **empresas identificarem profissionais aderentes com rapidez, qualidade, transparência e segurança**.

A plataforma deve permitir: cadastrar e manter currículos; criar perfis pesquisáveis; encontrar vagas relevantes; publicar e promover vagas; gerenciar processos seletivos; automatizar a triagem inicial; **avaliar aderência candidato–vaga**; aplicar testes e **jogos avaliativos**; facilitar entrevistas e comunicação; gerar relatórios; integrar recrutamento, admissão e desenvolvimento; e oferecer experiência segura, acessível, transparente e conforme a legislação brasileira.

## 1.4 Indicadores estratégicos esperados (KPIs)
| Categoria | Indicador | Meta de referência |
|---|---|---|
| Velocidade | Tempo médio para publicar uma vaga | < 10 min |
| Velocidade | Tempo médio para preencher a vaga (*time-to-fill*) | reduzir 30% vs. baseline |
| Qualidade | % de candidatos aderentes por vaga | > 40% no topo do ranking |
| Conversão | Visualização → candidatura | > 15% |
| Cadastro | Taxa de conclusão do cadastro do candidato | > 70% |
| Engajamento | Comparecimento a entrevistas | > 75% |
| Experiência | Tempo médio de resposta ao candidato | < 72h |
| Eficiência | Custo por contratação (*cost-per-hire*) | reduzir vs. baseline |
| Retenção | Retenção após 90 e 180 dias | monitorar e melhorar |
| Satisfação | NPS de candidatos e empresas | > 50 |
| IA | Precisão/utilidade das recomendações | monitorar continuamente |
| Confiança | Taxa de denúncias e incidentes | minimizar |
| Diversidade | Vagas inclusivas e diversidade do funil | ampliar |
| Negócio (B2B) | MRR, churn, LTV/CAC, conversão trial→pago | metas por trimestre |

---

# 2. Requisitos e Restrições

## 2.1 Perfis de usuários e permissões
- **Candidato (gratuito):** conta por e-mail/telefone/Google/Apple/LinkedIn; criar e editar currículo; importar PDF/DOCX; dados profissionais completos; jogar os **jogos avaliativos**; candidatar-se; acompanhar status; receber recomendações; realizar testes; participar de entrevistas; conversar com recrutadores; receber alertas; avaliar o processo; **controlar visibilidade e solicitar correção/exportação/exclusão dos dados (LGPD)**.
- **Empresa (pagante):** perfil empresarial com **validação de CNPJ**; página de carreiras; filiais/departamentos; cadastrar recrutadores/gestores com permissões; requisições e aprovação de vagas por workflow; publicar vagas e escolher canais; receber e triar candidaturas; buscar currículos com filtros; etapas personalizadas; testes e jogos; roteiros de entrevista; mensagens em massa; comparar candidatos; *shortlist*; feedbacks; carta-proposta; admissão digital; indicadores; exportação; integrações.
- **Recrutador/Consultoria:** gerenciar clientes e processos; banco de talentos; busca de candidatos; *tags* e grupos; compartilhamento com gestores; prazos; automações; entrevistas/avaliações; produtividade.
- **Gestor contratante:** aprovar requisições; ver candidatos autorizados; avaliar; entrevistar; registrar feedback; aprovar/reprovar; acompanhar vagas.
- **Administrador da plataforma:** gerenciar usuários/empresas/permissões; moderar conteúdo; administrar planos e contratos; monitorar segurança; auditar acessos; **configurar regras da IA**; gerenciar denúncias; métricas globais; integrações; incidentes e conformidade.

## 2.2 Módulo de cadastro de candidatos (progressivo, mobile-first)
- **Dados básicos:** nome, foto (opcional), cidade/estado, contato, links, disponibilidade, tipo de trabalho desejado, faixa salarial, disponibilidade para mudança, preferências de jornada.
- **Dados profissionais:** cargo atual, objetivo, resumo, experiências e resultados, empresas anteriores, formação, cursos, certificações, idiomas, competências técnicas e comportamentais, projetos, portfólio, publicações, voluntariado, pretensão salarial.
- **Recursos inteligentes:** importação automática de currículo, extração via OCR + NLP, sugestão de melhorias, detecção de campos ausentes, padronização de cargos/habilidades, sugestão de palavras-chave, identificação de inconsistências, geração de versões do currículo, avaliação de compatibilidade com vagas, recomendações de cursos/competências.
> **Regra:** a IA **não inventa** experiências, formações, resultados ou certificações. Toda sugestão é revisada e aprovada pelo candidato.

## 2.3 Portal do candidato: gratuito, simples e divertido (gamificação avaliativa)
O portal do candidato é **gratuito** e deve ter uma experiência leve e envolvente. Os **jogos interativos** têm objetivo declarado de **avaliar perfil, personalidade e aderência às vagas** — sempre com transparência e consentimento.

**Tipos de jogos/avaliações gamificadas:**
- **Perfil comportamental** (base científica, ex.: Big Five / DISC adaptado) apresentado como mini-jogos de decisão.
- **Raciocínio adaptativo** (lógica, numérico, verbal) com dificuldade dinâmica.
- **Habilidades sociais e situacionais** (SJT — *Situational Judgment Tests*) via cenários interativos.
- **Motivação e interesses profissionais** (mapeamento de âncoras de carreira).
- **Fit cultural** por empresa/vaga (quiz de valores).
- **Desafios técnicos** por área (opcional, configurável pela empresa).

**Mecânicas de gamificação:** barra de progresso do perfil, conquistas/*badges*, "nível de prontidão" do candidato, feedback imediato construtivo, ranking pessoal de evolução (nunca ranking público entre pessoas), recompensas simbólicas (selo "Perfil Completo", "Pronto para vagas X").

> **Ética e responsabilidade:** os resultados são apresentados de forma responsável, **sem rotular pessoas de forma definitiva** e **sem diagnóstico psicológico** sem respaldo profissional. O candidato sempre pode saber **como** o resultado influencia a aderência e **contestar/refazer**. Nenhum atributo protegido é usado como critério.

## 2.4 Módulo de empresas
Página institucional com logo, descrição, segmento, localizações, nº de colaboradores, benefícios, cultura e valores, fotos/vídeos, avaliações (quando aplicável), vagas abertas, informações de diversidade e inclusão, política de privacidade e canal de contato. **Verificação de CNPJ e domínio** para reduzir perfis falsos e fraudes.

## 2.5 Publicação de vagas (workflow com aprovação)
Fluxo: requisição → cargo → área/departamento → gestor responsável → nº de posições → motivo → faixa salarial → regime → jornada → localização → modalidade → benefícios → requisitos obrigatórios/desejáveis → responsabilidades → competências → etapas do processo → prazo → critérios de prioridade → **aprovação interna** → publicação.

**Assistência por IA:** geração assistida da descrição, **revisão de linguagem inclusiva**, **identificação de requisitos potencialmente discriminatórios**, sugestão de competências, de perguntas de triagem e de testes. **Divulgação:** página própria, link, portais autorizados, redes sociais, candidatura por app e (quando implementado) **por WhatsApp** via provedor oficial.

## 2.6 Workflow de recrutamento e seleção
Etapas personalizáveis: inscrição recebida → triagem automática → triagem humana → teste técnico → avaliação comportamental (jogos) → entrevista RH → entrevista gestor → dinâmica/estudo de caso → verificação de referências → carta-proposta → admissão → banco de talentos → reprovado → desistência.

Cada etapa possui: responsável, prazo, critérios de aprovação, comunicação automática, histórico, registro de decisão, permissões, indicadores de conversão e alertas de atraso.

## 2.7 Análise de currículos com IA (explicável)
A IA compara candidatos e vagas analisando: experiências, similaridade de cargos, competências técnicas, formação, certificações, idiomas, localização, disponibilidade, pretensão salarial, senioridade, setor, resultados, requisitos obrigatórios/desejáveis e compatibilidade de modalidade.

**Saídas da IA:** percentual/nível de aderência; resumo objetivo; requisitos atendidos e não identificados; pontos fortes; pontos de atenção; competências transferíveis; **perguntas recomendadas para entrevista**; comparação entre candidatos; sugestão de ranking; **explicação dos fatores**; e **grau de confiança**.

> **Atributos proibidos como critério:** raça, cor, religião, gênero, orientação sexual, estado civil, idade (salvo exigência legal legítima), deficiência, endereço como proxy socioeconômico, foto, nome e instituição de ensino como fator único. A IA é **apoio**, não autoridade única.

## 2.8 Comunicação
Mensagens internas, e-mail, push, SMS (quando necessário), WhatsApp via provedor oficial, *templates*, mensagens personalizadas, envio em massa com limites antifraude, confirmação/lembrete de entrevistas, comunicação de aprovação/reprovação, solicitação de documentos e **histórico completo**. Prioridade: comunicação respeitosa, transparente e não discriminatória — **evitar o "ghosting"**.

## 2.9 Admissão digital
Carta-proposta → aceite digital → coleta de dados admissionais → upload e validação de documentos (OCR) → **assinatura eletrônica com validade jurídica** → dependentes → benefícios → qualificação cadastral → integração com folha e **eSocial** (quando aplicável) → status → armazenamento seguro → controle de pendências → **trilhas de onboarding**.

## 2.10 Controle de ponto com reconhecimento facial e geolocalização
Módulo dedicado (liberado nos pacotes pagos, ver §2.12):
- **Registro de ponto por reconhecimento facial** (liveness/anti-spoofing) com verificação 1:1 do colaborador.
- **Geolocalização (GPS)** com validação de **cerca virtual (geofencing)** por unidade/obra/home office autorizado.
- Registro de entrada, saída, intervalos; espelho de ponto; banco de horas; tratamento de atrasos/faltas/extras.
- Marcação offline com sincronização posterior; carimbo de tempo confiável.
- Conformidade trabalhista (registro fiel, não adulterável, trilha de auditoria) e **conformidade LGPD para biometria** (dado sensível: consentimento específico, finalidade, retenção limitada, criptografia e acesso restrito).
- Relatórios para gestores/DP e exportação para folha.

## 2.11 Módulos futuros de RH (arquitetura preparada)
Folha de pagamento; ponto e frequência; férias; benefícios flexíveis; saúde ocupacional; segurança do trabalho; riscos psicossociais; educação corporativa/LMS; trilhas; gestão de desempenho; metas/OKRs; avaliações 90/180/360; PDI; feedbacks; pesquisas de clima; e-NPS/l-NPS; engajamento; People Analytics; alertas preditivos de turnover; organograma; People Hub; central de arquivos; comunicação interna.

## 2.12 Modelo comercial B2B: pacotes e limites de funcionalidades
O **candidato nunca paga**. A **empresa** contrata um dos planos abaixo (nomes e limites são referência inicial, ajustáveis pelo negócio):

| Funcionalidade | **Básico** | **Intermediário** | **Avançado** |
|---|:---:|:---:|:---:|
| Vagas ativas simultâneas | até 3 | até 15 | ilimitadas |
| Usuários (recrutadores/gestores) | 2 | 10 | ilimitados |
| Busca em banco de currículos | básica | avançada (filtros + tags) | avançada + recomendações IA |
| Análise de aderência por IA | limitada (n/mês) | completa | completa + comparação e ranking |
| Jogos/testes avaliativos | 1 tipo | vários tipos | todos + testes técnicos customizados |
| Workflow de seleção | padrão | personalizável | personalizável + automações |
| Descrição de vaga assistida por IA | ✔ | ✔ | ✔ + linguagem inclusiva avançada |
| Admissão digital + assinatura eletrônica | — | ✔ | ✔ |
| **Ponto (facial + geolocalização)** | — | opcional (add-on) | ✔ incluso |
| Dashboards e relatórios | básicos | avançados | People Analytics |
| Integrações/API/SSO | — | limitadas | completas |
| Marca na página de carreiras | básica | personalizada | white-label parcial |
| Suporte | e-mail | prioritário | dedicado/SLA |

**Ciclos de cobrança e parcelamento (via provedor de pagamento):**
- **Mensal** (sem fidelidade).
- **Anual** — com desconto, **parcelável em até 12x**.
- **Bianual** — maior desconto, **parcelável em até 24x**.
- Suporte a **trial**, upgrade/downgrade proativo, cobrança recorrente, faturas/NF, cupons e add-ons (ex.: módulo de ponto no plano Intermediário).

## 2.13 Aplicativo móvel
- **Candidato:** cadastro, edição de currículo, busca/filtros, candidatura, upload de documentos, **jogos avaliativos**, conversas, testes, entrevistas, notificações, acompanhamento, privacidade, **e registro de ponto (quando colaborador contratado)**.
- **Empresa/recrutador:** publicar vagas, ver candidatos, triagem, mensagens, aprovar etapas, feedbacks, agenda, alertas, indicadores resumidos, ações urgentes.
- Requisitos: acessível, rápido, seguro e funcional em conexões instáveis quando possível.

## 2.14 Requisitos não funcionais
Desempenho, escalabilidade (crescimento simultâneo de vagas/currículos/documentos/IA), disponibilidade, segurança desde a concepção, **acessibilidade WCAG 2.1 AA**, observabilidade, backup e recuperação de desastres, internacionalização (pt-BR inicial), e residência de dados no Brasil quando exigido.

---

# 3. Roadmap de Implementação

| Fase | Duração estimada | Entregas principais | Marco |
|---|---|---|---|
| **0 — Descoberta e planejamento** | 2–4 semanas | Entrevistas, personas, jornadas, análise de concorrentes, modelo de negócio, priorização, requisitos jurídicos, arquitetura inicial, KPIs | Escopo do MVP aprovado |
| **1 — UX/UI e arquitetura** | 4–6 semanas | Arquitetura da informação, fluxos web/app, wireframes, protótipo navegável, design system, identidade visual, modelo de dados, arquitetura de APIs, estratégia de auth, plano de segurança, testes de usabilidade | Protótipo aprovado |
| **2 — MVP principal** | 10–14 semanas | Cadastro/login (e-mail + Google + LinkedIn), perfil e currículo do candidato, perfil empresarial, publicação de vagas, busca/filtros, candidatura, painel da empresa, workflow básico, mensagens, notificações, admin, auditoria básica, site responsivo, app inicial | 1ª versão funcional em testes |
| **3 — IA, jogos e avaliações** | 6–10 semanas | Importação de currículos, extração/normalização, **match candidato–vaga explicável**, geração de perguntas, descrição de vaga assistida, **jogos avaliativos** (perfil/personalidade/aderência), monitoramento de vieses, painel de auditoria da IA | Modelo validado com dados anonimizados |
| **4 — Admissão, pagamentos e integrações** | 6–10 semanas | Carta-proposta, coleta de documentos, **assinatura eletrônica**, **integração de pagamentos (planos mensais/anual 12x/bianual 24x)**, faturamento recorrente, integrações RH, SSO, APIs, import/export | Admissão digital + billing homologados |
| **5 — Ponto, Analytics e módulos avançados** | 8–12 semanas | **Ponto com facial + geolocalização**, dashboards, relatórios, People Analytics, banco de talentos, página de carreiras, educação corporativa, desempenho, clima, engajamento, alertas de turnover, onboarding | Jornada integrada do colaborador |
| **6 — Escala, segurança e otimização** | Contínua | Testes de carga, monitoramento, acessibilidade, auditorias de segurança, reavaliação de IA, pesquisa de satisfação, otimização de conversão, evolução dos apps, revisão de políticas | Operação contínua |

---

# 4. Processo Passo a Passo

## 4.1 Jornada do candidato (gratuita e gamificada)
1. **Cadastro:** acessa site/app, cria conta (e-mail/telefone/Google/Apple/LinkedIn), confirma identidade, aceita termos e define privacidade.
2. **Currículo:** preenche manualmente **ou** importa PDF/DOCX; a IA extrai dados; o candidato confere/corrige; a IA sugere melhorias (clareza, estrutura, palavras-chave); aprova a versão final.
3. **Perfil + jogos:** informa habilidades, experiências, formação e preferências; **joga os desafios avaliativos** (perfil, personalidade, raciocínio, fit) para enriquecer o perfil e a aderência; escolhe a visibilidade.
4. **Descoberta de vagas:** busca por cargo/palavra-chave/empresa/local; usa filtros (salário, modalidade, senioridade, contrato); vê **recomendações personalizadas**; lê detalhes e etapas.
5. **Candidatura:** escolhe o currículo, responde perguntas eliminatórias, anexa documentos/portfólio, aceita termos e envia; recebe confirmação.
6. **Avaliação:** a plataforma calcula a aderência; o candidato pode ser convidado a testes/jogos; realiza avaliações e entrevistas; acompanha status.
7. **Comunicação e resultado:** recebe mensagens, alertas e mudanças de status; se aprovado, recebe proposta e inicia a admissão; se reprovado, recebe **retorno adequado** (sem ghosting).

## 4.2 Jornada da empresa (B2B pago)
1. **Cadastro e validação:** cria conta, informa CNPJ, passa por validação, **escolhe o plano e forma de pagamento (mensal / anual 12x / bianual 24x)**, configura usuários/permissões e personaliza a página de carreiras.
2. **Criação da vaga:** requisitante abre solicitação; define cargo, requisitos obrigatórios/desejáveis, salário, local e modalidade; **IA auxilia na redação e checa linguagem inclusiva**; gestor aprova; vaga é publicada.
3. **Divulgação:** escolhe canais, compartilha link, ativa campanhas (quando disponível), acompanha visualizações/candidaturas e recebe recomendações da base.
4. **Triagem:** candidaturas centralizadas; **IA organiza por aderência com justificativa**; recrutador aplica filtros, cria grupos/tags e seleciona para a próxima etapa.
5. **Avaliação e entrevista:** configura testes/jogos e perguntas; plataforma envia convites; resultados armazenados; gestor recebe aprovados; entrevistas agendadas; avaliações padronizadas; feedbacks consolidados.
6. **Decisão:** compara candidatos, revisa critérios, registra decisão, envia proposta ao aprovado, comunica os demais e envia bons perfis ao **banco de talentos**.
7. **Admissão e onboarding:** candidato aceita, preenche dados, envia e **assina documentos**; exames quando aplicável; dados integrados aos sistemas; início da trilha de onboarding. Se contratado, é habilitado no **módulo de ponto (facial + geolocalização)**.

---

# 5. Desafios Esperados e Soluções

| # | Desafio | Soluções |
|---|---|---|
| 5.1 | **Baixa qualidade dos currículos** | Cadastro guiado; importação automática; sugestões de IA; alertas de campos ausentes; validação; lembretes; modelos por área |
| 5.2 | **Vieses no algoritmo** | Remoção de atributos sensíveis; avaliação periódica de impacto; métricas de equidade; auditoria independente; revisão humana; explicabilidade; canal de contestação; dados representativos |
| 5.3 | **Fraudes e vagas falsas** | Verificação de CNPJ e domínio; moderação automática + humana; denúncia fácil; bloqueio de cobranças suspeitas; alertas educativos; **selo "Empresa verificada"** |
| 5.4 | **Baixo engajamento dos candidatos** | Cadastro em etapas; progresso visível; **gamificação moderada (jogos avaliativos)**; recomendações; notificações úteis; feedback de candidatura; app simples |
| 5.5 | **Resistência das empresas** | Implantação gradual; demonstração de ganhos; explicações claras; controle manual preservado; integração com sistemas; treinamento; métricas antes/depois; workflows configuráveis |
| 5.6 | **Integrações complexas** | APIs documentadas; webhooks; conectores prontos; importação por arquivos; filas; monitoramento de falhas; retentativas; homologação; versionamento |
| 5.7 | **Escalabilidade** | Processamento assíncrono; filas; cache; busca indexada; storage separado; autoscaling; limites por operação; observabilidade; testes de carga |
| 5.8 | **Proteção de documentos e biometria** | Links temporários; criptografia; permissões por função; marca d'água; logs de download; retenção configurável; **tratamento especial de biometria facial (dado sensível)**; exclusão segura |
| 5.9 | **Pagamentos e inadimplência (B2B)** | Cobrança recorrente confiável; retry de falhas; período de carência; downgrade automático; comunicação de vencimento; conciliação; suporte a parcelamento 12x/24x |

---

# 6. Arquitetura e Ferramentas Recomendadas

## 6.1 Arquitetura
Arquitetura **modular, escalável e orientada a APIs**: front-end web, app móvel, API Gateway, e serviços de autenticação, usuários, currículos, vagas, candidaturas, comunicação, avaliações/jogos, **IA**, notificações, documentos, **pagamentos/assinaturas**, **ponto (biometria + geo)**, relatórios, painel administrativo, camada de auditoria e data warehouse/lakehouse para analytics.

> **Recomendação para o MVP:** começar com um **monólito modular** (limites de domínio bem definidos) para reduzir complexidade e acelerar entrega, evoluindo para microsserviços conforme a escala exigir.

## 6.2 Tecnologias sugeridas (avaliar conforme equipe)
- **Web:** React / Next.js.
- **App:** Flutter ou React Native.
- **Back-end:** Node.js, Python, Java ou .NET.
- **Banco transacional:** PostgreSQL.
- **Busca:** OpenSearch/Elasticsearch. **Cache:** Redis. **Filas:** RabbitMQ/Kafka.
- **Storage de objetos:** compatível com S3. **Analytics:** BigQuery/Snowflake/Redshift.
- **Observabilidade:** OpenTelemetry + Grafana. **CI/CD:** GitHub Actions/GitLab CI.
- **Infra:** AWS/Azure/GCP ou nuvem nacional (residência de dados no Brasil quando exigido).
- **Auth:** OAuth 2.0 / OpenID Connect + **MFA**; login social Google, Apple e **LinkedIn**.
- **Assinatura eletrônica:** provedor com validade jurídica.
- **OCR/NLP e IA generativa:** serviços/modelos avaliados pela equipe.
- **Reconhecimento facial:** SDK com **liveness/anti-spoofing** e verificação 1:1.
- **Pagamentos:** provedor com recorrência, parcelamento e faturamento (mensal/anual/bianual).
- **Mensageria:** provedor oficial de WhatsApp, e-mail e SMS.

> **Nota de implementação no ambiente Emergent:** o MVP será construído com **React (front-end)**, **FastAPI (back-end)** e **MongoDB**, usando a **chave universal Emergent** para a IA (análise de aderência e assistência de currículo/descrição de vaga). Pagamentos poderão usar **Stripe** (chave de teste já disponível no ambiente). As tecnologias acima permanecem como referência de arquitetura-alvo em escala.

---

# 7. Melhores Práticas do Setor
Mobile first; design responsivo; cadastro progressivo; formulários curtos; busca com filtros intuitivos; comunicação clara de cada etapa; feedback ao candidato; **acessibilidade (WCAG)**; linguagem inclusiva; processos padronizados; separação entre requisitos obrigatórios e desejáveis; entrevistas estruturadas; registro de justificativas; controle de permissões; auditoria de alterações; monitoramento de conversão; testes A/B com cautela; uso de dados anonimizados; **validação humana das recomendações de IA**; monitoramento de vieses; transparência sobre automações; mecanismos de contestação; prevenção a golpes; **segurança desde a concepção**; e backup + plano de recuperação de desastres.

---

# 8. Conformidade e Segurança

## 8.1 LGPD
Bases legais definidas; consentimento quando necessário; transparência; finalidade e necessidade; **minimização**; controle de acesso; registro de operações; retenção limitada; eliminação/anonimização; portabilidade; canal para titulares; gestão de incidentes; contratos com operadores; políticas de privacidade e cookies; e **avaliação de impacto (DPIA)** para tratamentos de maior risco.
> **Dados sensíveis** (deficiência, saúde, **biometria facial**, diversidade) exigem tratamento específico, acesso restrito e finalidade justificada.

## 8.2 Inteligência artificial responsável
Informar quando a IA é usada; explicar os principais fatores da recomendação; permitir revisão humana; evitar decisões exclusivamente automatizadas de alto impacto; monitorar falsos positivos/negativos; testes de equidade; documentar dados, versões e critérios; **impedir uso de atributos protegidos**; permitir contestação; manter logs; reavaliar periodicamente a qualidade.

## 8.3 Segurança técnica
Criptografia em trânsito e repouso; MFA; **RBAC e menor privilégio**; gestão segura de senhas; proteção contra ataques comuns; WAF; rate limiting; antifraude; detecção de comportamento suspeito; pentests; varredura de vulnerabilidades; gestão de segredos; logs imutáveis; backup criptografado; plano de resposta a incidentes; recuperação de desastre; monitoramento de disponibilidade; segregação de ambientes. Referências: **ISO 27001, OWASP, CIS Controls**.

## 8.4 Relações trabalhistas
A plataforma **não promete** contratação, salário ou resultado. Deixa claro que: a IA é **apoio à triagem**; a decisão final é da empresa; critérios devem ser relacionados à função; testes/avaliações precisam de finalidade legítima; a empresa é responsável pela legalidade de seus anúncios e decisões; e há canais para denúncias e correções.

---

# 9. Critérios de Aceite do MVP
O MVP estará pronto quando o candidato puder **criar conta** e **cadastrar/importar currículo**; a empresa puder **criar e validar perfil** e **publicar vaga**; candidatos puderem **buscar e se candidatar**; a empresa puder **ver e organizar candidaturas**; o sistema puder **enviar notificações**; o recrutador puder **mover candidatos entre etapas**; a **IA analisar currículos com explicação básica**; o candidato **controlar a visibilidade** dos dados; o admin **moderar usuários e vagas**; houver **logs de segurança e auditoria**; a plataforma for **responsiva** e o app tiver os fluxos essenciais; a **política de privacidade e o atendimento a titulares** estiverem implementados; e existirem **testes funcionais, de segurança, acessibilidade e desempenho**. *(Para este produto, incluir também: pelo menos 1 jogo avaliativo funcional e o fluxo de contratação/pagamento de plano pela empresa.)*

---

# 10. Entregáveis Esperados da Equipe
Documento de visão do produto; pesquisa de mercado; personas; jornadas; requisitos funcionais e não funcionais; backlog priorizado; roadmap; protótipos UX/UI; design system; arquitetura técnica; modelo de dados; documentação de APIs; **política de IA responsável**; matriz de permissões; plano de segurança; **plano de conformidade LGPD**; estratégia de testes; plano de implantação; plano de monitoramento; manual de operação; plano de suporte; métricas de produto; critérios de aceite; e plano de evolução pós-MVP.

Ao concluir, apresentar: arquitetura recomendada; escopo do MVP e das fases futuras; cronograma estimado; equipe necessária; dependências; principais riscos; decisões de negócio pendentes; estimativa relativa de complexidade por módulo; plano de testes; plano de lançamento gradual; e recomendações para segurança, acessibilidade, escalabilidade e conformidade.

---

# 11. Diretriz Final
Construir a **Nexo Pessoas** como um **ecossistema integrado de talentos** que conecta recrutamento, seleção, admissão, desenvolvimento, desempenho e retenção. A prioridade inicial é oferecer uma **experiência gratuita, simples e divertida para os candidatos** (com jogos que avaliam perfil e aderência) e uma **ferramenta poderosa e monetizável para as empresas** (planos escaláveis, IA explicável, admissão digital, pagamentos parcelados e ponto com biometria + geolocalização) — com **rapidez, qualidade, transparência, segurança e conformidade com a LGPD**.

---

## Anexo A — Identidade de Marca (do documento Nexo Pessoas)
- **Conceito:** "Conexões que geram evolução" — símbolo abstrato de conexão/rede/elo com núcleo central (a pessoa no centro do ecossistema).
- **Paleta principal:** Azul Nexo `#173B67` · Azul Conexão `#2C75B9` · Verde Evolução `#20B486` · Roxo Inteligência `#7257C7` · Grafite `#263238` · Cinza Neutro `#667085` · Fundo Claro `#F5F8FB`.
- **Paleta alternativa (mais humana):** `#1E3A5F`, `#6EA8D7`, `#73B89C`, `#F2EDE4`, `#E9826E`, `#2D3748`.
- **Tipografia:** **Manrope** (títulos/institucional) + **Inter** (interfaces, dados, dashboards).
- **Uso de cor:** Azul Nexo como base; Verde para ações positivas/conclusão; Roxo para recursos de IA/recomendações; azul claro para links/navegação; garantir contraste (acessibilidade).
- **Arquitetura de marca (módulos):** Nexo Talentos, Nexo IA, Nexo Admissão, Nexo Jornada, Nexo Ponto, Nexo Benefícios, Nexo Aprende, Nexo Performance, Nexo Clima, Nexo Analytics, Nexo Hub.
