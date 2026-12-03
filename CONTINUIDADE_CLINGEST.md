# CONTINUIDADE DO PROJETO CLINGEST
Cole este arquivo no início do próximo chat e peça: "Continue o projeto ClinGest a partir daqui". O novo chat não recebe a conversa anterior, só este resumo.

## Objetivo
Sistema interno de gestão de clínicas (TCC em Gestão de Clínicas). Orientador: o foco é o SISTEMA de gestão (agenda, RH, financeiro), não apresentar a clínica. A The Vitality Clinic é só uma clínica de exemplo (pasta `clinica/`).

## Estrutura
- `index.html`: entrada do sistema (boas-vindas + botões "Acessar sistema" → `sistema/` e "Área do médico" → `sistema/?acesso=medico`). Sem menu nem seções institucionais.
- `sistema/index.html` (login), `app.css`, `app.js` (todo o sistema), `config.js` (hash da conta admin inicial).
- `assets/logo-clingest.png` (logo recortada, fundo transparente).
- `clinica/`: site da clínica de exemplo (HTML/CSS/JS próprios, paleta #000080 + dourado).
- `LEIAME-SISTEMA.md`, `site-clinica.zip` (pacote para GitHub/Netlify).

## Tecnologia e design
HTML, CSS e JavaScript puros; sem backend. Fonte Inter. Paleta: azul-marinho #12365A, turquesa #3FA3B5, dourado #C4A35A, fundo #F4F6F9. Animações discretas.

## Implementado
- Login único (e-mail/usuário + senha, mostrar/ocultar, "Esqueci minha senha" orienta falar com o admin, voltar ao início, bloqueio 30 s após 5 erros). Senhas com PBKDF2 (hash + sal). Sessão com validade.
- Admin inicial `admin@clingest.local` com senha temporária (obrigatório trocar no primeiro acesso).
- Usuários (só admin): cadastrar, editar, desativar/reativar, redefinir senha; permissões Atendimento/RH/Financeiro independentes. Aplicadas no menu, na URL (hashchange) e nas gravações/exclusões; verificação feita a cada clique.
- Atendimento: calendário mês/semana/dia, lista de clientes (busca, filtros, ordenação), cadastro, ficha, conflito de horário.
- RH: pontos e horas extras, cargos e funções, consulta do dia, pagamentos (salário + % por profissional, sem % fixa no código).
- Financeiro: contas, equipamentos/produtos (estoque, compras, manutenção, alertas), impostos e salários, dashboard com gráfico e comparação mensal.
- Início com indicadores por permissão, alertas e atividades recentes.

## Pendências e limitações
- NÃO há backend: login e permissões são só no navegador (contornáveis). Próximo passo real: servidor + banco + autenticação/autorização no servidor.
- Editar uma compra não corrige o estoque; sem PDF; sem e-mail/recuperação automática de senha; sem notificações.
- Testes feitos por simulação (jsdom); falta teste manual em navegador e celular.
- Documento do TCC (requisitos, regras de negócio, diagramas) ainda não foi escrito.

## Atualização (rodada seguinte)
- Logo trocada pela versão com "G" turquesa/dourado (`assets/logo-clingest.png`).
- Site da clínica (`clinica/`): abas "Gestão" e "Área do médico" no menu; textos revisados (menos linguagem genérica, ortografia, alinhados ao PDF do TCC: foco em nutrição clínica e esportiva, presencial/domiciliar, São Paulo). Endereço, telefone, WhatsApp e e-mail continuam a definir.
- Gestão: novo vínculo usuário → profissional (campo "Profissional vinculado" em Usuários). Usuário vinculado ganha a aba "Minha agenda" (somente leitura, só as consultas dele). Login com `sistema/?acesso=medico` (exige vínculo). Botão de dados de exemplo só aparece para o administrador.
- Financeiro: meta mensal de faturamento (padrão R$ 15.000, editável pelo admin) comparada ao faturamento (consultas concluídas) e ao resultado do mês.
- TCC refeito como documento (Claude Docs) com capítulo do ClinGest e plano financeiro revisado: custos fixos R$ 13.400, variáveis 10%, ponto de equilíbrio ≈ R$ 14.889 (≈ R$ 15.000), ≈ 75 atendimentos a R$ 200. Premissas são hipóteses; validar com contador e cotações.
- Pendências: backend real; validar custos fixos; preencher dados de contato; testar em navegador e celular.

## Atualização (correção da área do médico)
- A "Área do médico" pertence à gestão (ClinGest), não ao site da clínica: o botão fica na página inicial do ClinGest (`index.html`).
- O site da The Vitality Clinic (`clinica/`) tem só a aba "Gestão" e o link "Acesso da equipe" no rodapé, ambos apontando para a página inicial do ClinGest (`../`), não direto para o login.

## Atualização (site profissional + agendamento online)
- Site da clínica refeito em páginas separadas (uma por especialidade, agendar, privacidade, 404), logo à esquerda, rodapé com responsáveis técnicos, CNPJ e registro no CRM, seção Equipe, seção Convênios e pagamento, perguntas sobre convênio e remarcação.
- Dados da clínica centralizados em `clinica/dados.js` (hoje demonstrativos, com aviso no rodapé).
- Imagens em WebP (de ~5 MB para ~0,6 MB), favicon, Open Graph, schema.org MedicalClinic, sitemap.xml, robots.txt; corrigida a rolagem lateral no celular; carrossel com teclado; contraste dos textos dourados.
- Agendamento online: formulário em `clinica/agendar.html` → ClinGest, Atendimento › Solicitações do site (ver LEIAME-SISTEMA.md).
- Pendências: dados reais em `dados.js`, domínio real, fotos reais da equipe e do espaço, revisão jurídica da política de privacidade, backend para o agendamento funcionar entre computadores.

## Atualização (segurança, suporte e detalhes)
- Novo `sistema/seguranca.js` (carregado antes de `app.js`): recuperação de senha por código, duas etapas (TOTP real ou e-mail) com códigos de recuperação e computador confiável, saída por inatividade (20 min) e sessão de 8 h, sessão versionada, bloqueio progressivo persistente, regra de senha forte com medidor, senha atual na troca, registro de segurança, caixa de e-mails simulada, Ajuda e suporte (`CG_SUPORTE` em `config.js`).
- ClinGest: consentimento LGPD no cadastro, exportar e anonimizar paciente, log de abertura de fichas, lembretes de consulta (WhatsApp real, e-mail simulado), alerta de bloqueios para o admin, backup se os dados estiverem corrompidos.
- Site: confirmação do telefone por código (simulada), envio pelo Netlify Forms, técnico em nutrição fora do agendamento direto, contraste corrigido, horários do Google vindos de `dados.js`, fontes hospedadas localmente.
- Testado em navegador automatizado: troca obrigatória, ativação de duas etapas por e-mail e por app (TOTP), login com código de recuperação, computador confiável, inatividade, bloqueio após recarregar, recuperação de senha, lembretes, anonimização, agendamento com código. Axe: 0 violações nas 8 páginas do site.
- Pendências: backend (Supabase) para e-mail/SMS reais e segurança de verdade; dados reais; revisão jurídica.

## Atualização (banco de dados MongoDB + back-end na Vercel)
- Dados e login saíram do navegador: agora ficam no MongoDB Atlas, acessados por funções da Vercel em `api/` (auth, conta, usuarios, dados, solicitacoes, emails), com código comum em `lib/` (db.js, seguranca.js, regras.js).
- Login, duas etapas (TOTP e e-mail), recuperação de senha, bloqueio, sessão (cookie HttpOnly + coleção `sessoes`) e permissões por setor são conferidos no servidor. Hash de senha e segredos nunca vão ao navegador.
- `sistema/app.js` sincroniza com a API (`carregarDados()` e `save()` enviando só o que mudou); `sistema/seguranca.js` virou só interface; novo `sistema/api.js`.
- O site envia os pedidos para `POST /api/solicitacoes` (validação e limite de pedidos no servidor).
- Administrador pode importar os dados que ficaram no navegador da versão anterior.
- Configuração: `.env.example` e LEIAME-SISTEMA.md (Atlas, variáveis da Vercel, `npm run dev`, `npm run verificar`).
- Testado com MongoDB real (local): troca obrigatória de senha, duas etapas por e-mail e por aplicativo, código de recuperação, computador confiável, dados de exemplo gravados no banco, criação de usuário, pedido do site chegando ao sistema e virando consulta, bloqueio de gravação fora do setor (403), queda por inatividade no servidor, bloqueio por senha errada valendo em outro navegador, recuperação de senha, lembrete por e-mail.
- Pendências: `CLINGEST_DEMO=0` e e-mail real (Resend) antes de dados reais; backups do Atlas; SMS real no site.
