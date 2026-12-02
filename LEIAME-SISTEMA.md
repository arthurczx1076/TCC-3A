# ClinGest: acesso, permissões e limites

## Primeiro acesso do administrador
- Usuário: `admin@clingest.local`. A senha temporária foi entregue no chat (o repositório só guarda o HASH em `sistema/config.js`).
- Entre em `sistema/`, defina uma nova senha (obrigatória, 10+ caracteres com letras e números) e ative a verificação em duas etapas (obrigatória para administração e financeiro).
- Trocar a senha depois: menu lateral, "Minha conta".

## Recuperar o acesso do administrador
1. Opção simples: no navegador, limpe os dados do site (isso apaga TODOS os dados locais). A conta volta com a senha temporária de `config.js`.
2. Para outra senha temporária: rode no console do navegador e copie o resultado para `config.js`:
   `crypto.subtle.importKey('raw',new TextEncoder().encode('NOVA_SENHA'),'PBKDF2',false,['deriveBits']).then(k=>crypto.subtle.deriveBits({name:'PBKDF2',salt:new TextEncoder().encode('SAL'),iterations:150000,hash:'SHA-256'},k,256)).then(b=>console.log([...new Uint8Array(b)].map(x=>x.toString(16).padStart(2,'0')).join('')))`
   (use o mesmo texto de `SAL` em `salt`).

## Acesso do médico
Em Usuários, escolha o "Profissional vinculado" (cadastrado em RH, com cargo clínico e situação Ativo). Essa conta ganha a aba "Minha agenda" e pode entrar por `sistema/?acesso=medico` (botão "Área do médico" na página inicial do ClinGest, `index.html`).

## Meta de faturamento
Financeiro > Dashboard mostra o faturamento do mês (consultas concluídas) contra a meta, padrão R$ 15.000. O administrador altera a meta no botão "Alterar meta".

## Usuários e permissões
- Somente o administrador abre "Usuários": cadastra, edita, desativa/reativa e redefine senhas. A senha temporária é gerada e mostrada uma única vez.
- Setores independentes por funcionário: Atendimento, RH, Financeiro. Menu, URL e operações de gravação respeitam as permissões; mudanças valem no próximo clique.

## LIMITAÇÕES
- Sem servidor: dados, usuários e login ficam no navegador (localStorage). Quem tiver o aparelho ou o DevTools consegue ler ou alterar tudo. As permissões são verificadas no JavaScript, não em um backend. **Não é segurança real; não use com dados reais de pacientes.**
- Cada navegador tem seu próprio conjunto de usuários e dados. Um funcionário criado em um computador não existe em outro.
- Recuperação de senha por e-mail não existe: a redefinição é feita pelo administrador.

## Para funcionar de verdade
Backend com banco (ex.: Supabase, Firebase ou Node + PostgreSQL), autenticação e autorização no servidor, HTTPS, backups e LGPD. Troque `Store`, `telaLogin`/`entrar` e as funções de usuários em `sistema/app.js` por chamadas à API.

## Site da clínica (`clinica/`)
- Páginas: `index.html` (início), `nutricao.html`, `fisioterapia.html`, `cardiologia.html`, `massoterapia.html`, `agendar.html`, `privacidade.html` e `404.html`.
- **Todos os dados da clínica ficam em `clinica/dados.js`**: razão social, CNPJ, endereço, telefone, WhatsApp, e-mail, horários, responsáveis técnicos e equipe. Troque ali e o site inteiro se atualiza. Com `demonstrativo: true`, o rodapé avisa que os dados são de exemplo; mude para `false` quando os dados forem reais.
- WhatsApp: com `whatsapp: ''` os botões de WhatsApp ficam ocultos; preencha só com dígitos (ex.: `5511999998888`) para exibi-los.
- Mapa: cole em `mapaEmbed` o link "Incorporar um mapa" do Google Maps (o endereço que começa com `https://www.google.com/maps/embed`).
- Domínio: troque `https://www.seudominio.com.br` pelo domínio real em todos os `.html` de `clinica/` (tag `og:image`), em `clinica/sitemap.xml` e em `robots.txt`.
- Fotos da equipe: coloque em `clinica/assets/equipe/` (quadradas, em WebP) e informe o caminho no campo `foto` de cada pessoa.
- Política de privacidade: texto-modelo para o TCC; revisar com um profissional de direito antes de usar com pacientes reais.

## Agendamento online (site → ClinGest)
- O formulário de `clinica/agendar.html` grava a solicitação na chave `clingest-solicitacoes` do navegador (e, no Netlify, envia pelo Netlify Forms).
- No ClinGest: Atendimento › **Solicitações do site**. O botão "Agendar" cadastra o cliente (ou reaproveita, se o telefone ou e-mail já existir) e abre a consulta preenchida; ao salvar, a solicitação vira "Agendada". "Descartar" arquiva o pedido. O Início mostra um alerta quando há solicitações novas.
- LIMITAÇÃO: sem servidor, a solicitação só aparece no ClinGest **aberto no mesmo navegador** em que o formulário foi enviado. Com backend, troque `salvaSolicitacao()` (em `clinica/script.js`) por um envio à API e `SOL` (em `sistema/app.js`) por uma consulta ao banco.

## Segurança da conta (`sistema/seguranca.js`)
- **Recuperação de senha**: "Esqueci minha senha" envia um código de 6 dígitos (10 min, 5 tentativas, uso único). A resposta é sempre a mesma, exista ou não o e-mail. Redefinir a senha encerra as sessões abertas.
- **Verificação em duas etapas**: aplicativo autenticador (TOTP, funciona de verdade com Google/Microsoft Authenticator) ou código por e-mail. Gera 8 códigos de recuperação (uso único) e permite "confiar neste computador por 30 dias". Obrigatória para administração e financeiro (desligável em Usuários › Política de acesso). O administrador pode redefinir a segunda etapa de quem perdeu o celular.
- **Sessão**: sai após 20 min sem uso (com aviso 1 min antes) e após 8 h. Trocar a senha ou usar "Encerrar outras sessões" desconecta os outros navegadores. "Lembrar meu e-mail" substitui o antigo "Manter conectado".
- **Bloqueio**: 5 senhas erradas bloqueiam por 30 s; cada novo bloqueio dobra o tempo (até 15 min). Após 3 bloqueios, o administrador recebe um alerta no Início. O bloqueio continua após recarregar a página.
- **Senha**: mínimo de 10 caracteres com letras e números; recusa senhas comuns e o próprio nome ou e-mail; medidor de força. A troca normal pede a senha atual.
- **Registro de segurança** (Usuários): logins, senhas erradas, bloqueios, redefinições, duas etapas, abertura de fichas de pacientes, exportações e anonimizações.
- **E-mails**: boas-vindas, código de acesso, senha alterada, novo computador, lembretes. SEM SERVIDOR ELES SÃO SIMULADOS: aparecem em "Caixa de e-mails simulada" (link na tela de login, enquanto `demonstrativo: true` em `CG_SUPORTE`).
- **Ajuda e suporte**: no login e no menu. Contatos em `sistema/config.js` (`CG_SUPORTE`).

## LGPD e lembretes no ClinGest
- Cadastro do paciente: campos "Consentimento LGPD" e data. Na ficha: "Exportar dados do paciente" (arquivo JSON) e, para o administrador, "Anonimizar" (apaga nome e contatos e mantém as consultas sem identificação).
- Início › Lembretes de amanhã: botão WhatsApp (abre a conversa com a mensagem pronta, funciona de verdade) e E-mail (simulado).
- Se os dados salvos no navegador estiverem corrompidos, o sistema guarda uma cópia (`clingest2-backup-…`) antes de começar vazio.

## O que exige servidor para ser seguro de verdade
Sem backend, quem tem acesso ao computador e ao DevTools consegue ler e alterar os dados e pular as verificações. Com Supabase (ou Firebase / Node + PostgreSQL): autenticação, recuperação de senha e duas etapas no servidor, envio real de e-mail e SMS, banco de dados com permissões por linha, HTTPS, backups e registro de auditoria imutável.

## Site: confirmação do telefone e envio dos pedidos
- O formulário confirma o telefone com código de 6 dígitos. Sem serviço de SMS, o código aparece na tela (`verificacaoTelefone: 'demonstracao'` em `dados.js`; use `'desligada'` para pular).
- Publicado no Netlify, cada pedido também é enviado pelo **Netlify Forms** (`envioNetlify: true`). Ative as notificações por e-mail em Netlify › Forms › agendamento. Assim a clínica recebe os pedidos mesmo sem o ClinGest no mesmo navegador.
- As fontes (Lora, Mulish e Inter) estão hospedadas no próprio projeto (`clinica/fonts/` e `assets/fonts/`, licença SIL OFL).

## Equipe de exemplo no RH
- RH › Cargos e funções › **Adicionar equipe do site**: cadastra os 7 profissionais do site da The Vitality Clinic (os 6 de `clinica/dados.js` mais a recepcionista Marta Alves), com cargo, registro profissional, funções, jornada e remuneração demonstrativos. Quem já existe (mesmo nome) não é duplicado.
- "Carregar dados de exemplo" (Início, só administrador) também usa essa equipe.
- Novo cargo "Técnico em Nutrição" e novo campo "Registro profissional".
