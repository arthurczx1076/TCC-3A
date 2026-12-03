# ClinGest: instalação, banco de dados, acesso e permissões

O ClinGest e o site da The Vitality Clinic guardam os dados no **MongoDB Atlas**. O back-end são funções da **Vercel** (pasta `api/`), publicadas junto com o site. O navegador nunca fala direto com o banco: tudo passa pela API, que confere login, sessão e permissões.

```
navegador (site / ClinGest)  →  /api/... (funções da Vercel, Node.js)  →  MongoDB Atlas
```

## 1. Configurar o MongoDB Atlas (uma vez)
1. **Usuário do banco:** Atlas › *Database Access* › *Add New Database User*. Crie um usuário com senha e permissão *Read and write to any database*. Use uma senha sem `@`, `:` ou `/`, ou troque esses caracteres por `%40`, `%3A` e `%2F` na string de conexão.
2. **Acesso de rede:** Atlas › *Network Access* › *Add IP Address* › **Allow access from anywhere** (`0.0.0.0/0`). A Vercel não tem IP fixo, então isso é necessário no plano gratuito. A proteção fica por conta do usuário e da senha do banco.
3. **String de conexão:** *Database* › *Connect* › *Drivers* › Node.js. Copie o endereço `mongodb+srv://...` e troque `<db_password>` pela senha do passo 1.

## 2. Configurar a Vercel
1. Na Vercel, abra o projeto › **Settings › Environment Variables** e cadastre:

| Variável | Valor | Obrigatória |
| --- | --- | --- |
| `MONGODB_URI` | a string de conexão do Atlas | sim |
| `MONGODB_DB` | `clingest` (nome do banco) | não (padrão `clingest`) |
| `CLINGEST_ADMIN_SENHA` | senha temporária do primeiro administrador | recomendada |
| `CLINGEST_ADMIN_EMAIL` | `admin@clingest.local` | não |
| `CLINGEST_DEMO` | `1` para a apresentação do TCC (mostra a caixa de e-mails simulada); `0` com pacientes reais | não |
| `RESEND_API_KEY` e `EMAIL_REMETENTE` | para enviar e-mails de verdade pelo resend.com | não |
| `CLINGEST_CLINICA` | `The Vitality Clinic` (usado nos lembretes) | não |

2. **Settings › Build and Deployment:** Framework Preset `Other`, Build Command vazio, Output Directory vazio, Root Directory = a pasta onde estão `index.html`, `api/` e `package.json`.
3. **Deployments › Redeploy.** Variáveis novas só valem depois de publicar de novo.
4. Abra `https://SEU-PROJETO.vercel.app/sistema/` e entre como administrador.

Sem `MONGODB_URI`, a API responde "O banco de dados não está configurado".

## 3. Primeiro acesso do administrador
- Quando o banco ainda não tem nenhum usuário, o primeiro login cria o administrador `admin@clingest.local` (ou o valor de `CLINGEST_ADMIN_EMAIL`).
- A senha temporária é a de `CLINGEST_ADMIN_SENHA`. Sem essa variável, vale a senha temporária entregue com o projeto.
- No primeiro acesso o sistema obriga a trocar a senha (10+ caracteres, com letras e números, sem o nome ou o e-mail) e a ativar a verificação em duas etapas.
- **Dados da versão anterior:** se o navegador ainda tiver dados da versão sem servidor, o Início mostra ao administrador o botão **Importar dados salvos neste navegador**. Clientes, consultas, RH e financeiro vão para o banco. Usuários e senhas não são importados.

## 4. Rodar no seu computador (opcional)
1. Instale o Node.js 20 ou mais novo.
2. Copie `.env.example` para `.env` e preencha `MONGODB_URI` (pode ser o mesmo cluster ou outro banco, por exemplo `MONGODB_DB=clingest_teste`).
3. No terminal, dentro da pasta do projeto:
   ```
   npm install
   npm run verificar   # testa a conexão e lista as coleções
   npm run dev         # abre em http://localhost:3000
   ```
O `.env` tem a senha do banco: ele está no `.gitignore` e **nunca** deve ir para o GitHub.

## 5. Coleções no MongoDB

| Coleção | O que guarda |
| --- | --- |
| `usuarios` | contas da equipe: nome, e-mail, setores, hash da senha (PBKDF2), duas etapas |
| `sessoes` | sessões abertas (somem sozinhas ao expirar) |
| `clientes`, `consultas` | atendimento |
| `funcionarios`, `pontos`, `pagamentos` | RH |
| `contas`, `obrig`, `itens`, `compras` | financeiro |
| `solicitacoes` | pedidos de agendamento do site |
| `log`, `seg`, `alertas` | atividades, registro de segurança e alertas de bloqueio |
| `emails` | e-mails enviados ou simulados (apagados após 30 dias) |
| `config` | meta de faturamento e política de duas etapas |
| `desafios`, `bloqueios`, `limites` | etapa 2 do login, bloqueio por senha errada e limite de pedidos (temporários) |

## 6. Permissões (conferidas no servidor, em `lib/regras.js`)

| Perfil | Lê | Grava |
| --- | --- | --- |
| Administrador | tudo, mais usuários e registro de segurança | tudo |
| Atendimento | clientes, consultas, solicitações do site, nomes da equipe | clientes, consultas, solicitações |
| RH | equipe (com remuneração), ponto, pagamentos, consultas, clientes | equipe, ponto, pagamentos, consultas |
| Financeiro | contas, impostos, estoque, pagamentos, consultas, equipe (com remuneração) | contas, impostos, estoque |
| Profissional vinculado ("Minha agenda") | só as próprias consultas e o nome dos próprios pacientes | nada |

Uma tentativa de gravar fora do próprio setor recebe "sem permissão" (erro 403), mesmo que alguém altere o JavaScript no navegador. Hash de senha, segredo do aplicativo autenticador e códigos de recuperação nunca saem do servidor.

## 7. Segurança da conta
- **Login:** senha conferida no servidor; 5 senhas erradas bloqueiam por 30 s, e o tempo dobra a cada novo bloqueio (até 15 min), em qualquer computador. Após 3 bloqueios, o administrador recebe um alerta.
- **Sessão:** cookie `HttpOnly` com um código aleatório; a sessão fica no banco e cai após 20 min sem uso ou 8 h. Trocar a senha encerra as outras sessões.
- **Recuperação de senha:** código de 6 dígitos por e-mail (10 min, 5 tentativas, uso único). A resposta é sempre a mesma, exista ou não o e-mail.
- **Duas etapas:** aplicativo autenticador (TOTP) ou código por e-mail; 8 códigos de recuperação; "confiar neste computador" por 30 dias. Obrigatória para administração e financeiro (pode ser desligada em Usuários › Política de acesso).
- **E-mails:** com `RESEND_API_KEY` e `EMAIL_REMETENTE`, saem de verdade. Sem eles, ficam na **Caixa de e-mails simulada**, que só existe com `CLINGEST_DEMO=1`. **Atenção:** a caixa simulada mostra códigos de acesso para quem souber o e-mail. Use-a só na apresentação e desligue (`CLINGEST_DEMO=0`) antes de cadastrar pacientes reais.
- **Formulário do site:** limite de 5 pedidos por hora por endereço de internet e 3 por dia por telefone, com armadilha para robôs.

## 8. Usuários, médicos e meta
- Só o administrador abre **Usuários**: cadastra, edita, desativa/reativa, redefine senha (a senha temporária aparece uma única vez) e redefine a verificação em duas etapas de quem perdeu o celular.
- **Área do médico:** em Usuários, escolha o "Profissional vinculado" (cadastrado em RH, com cargo clínico e situação Ativo). A conta entra por `sistema/?acesso=medico` e vê só a própria agenda.
- **Meta de faturamento:** Financeiro › Dashboard. Padrão R$ 15.000; o administrador altera em "Alterar meta".

## 9. Site da clínica (`clinica/`)
- Páginas: `index.html`, `nutricao.html`, `fisioterapia.html`, `cardiologia.html`, `massoterapia.html`, `agendar.html`, `privacidade.html` e `404.html`.
- **Dados da clínica em `clinica/dados.js`:** razão social, CNPJ, endereço, telefone, WhatsApp, e-mail, horários, responsáveis técnicos e equipe. Com `demonstrativo: true`, o rodapé avisa que os dados são de exemplo.
- **Agendamento:** o formulário confirma o telefone com código (simulado: sem serviço de SMS, o código aparece na tela) e envia para `POST /api/solicitacoes`. O pedido aparece no ClinGest em Atendimento › **Solicitações do site**, em qualquer computador. Aberto sem o servidor, o site guarda o pedido só no navegador, como demonstração.
- Mapa: cole em `mapaEmbed` o link "Incorporar um mapa" do Google Maps.
- Domínio: troque `https://www.seudominio.com.br` pelo domínio real nos `.html` de `clinica/` (tag `og:image`), em `clinica/sitemap.xml` e em `robots.txt`.
- Política de privacidade: texto-modelo para o TCC; revisar com um profissional de direito antes de usar com pacientes reais.

## 10. Estrutura do projeto
```
index.html            página inicial do ClinGest
sistema/              telas do ClinGest (app.js, seguranca.js, api.js, config.js)
clinica/              site da The Vitality Clinic
api/                  funções da Vercel: auth, conta, usuarios, dados, solicitacoes, emails
lib/                  código do servidor: conexão (db.js), segurança (seguranca.js), permissões (regras.js)
scripts/              servidor local (npm run dev) e teste de conexão (npm run verificar)
.env.example          modelo das variáveis de ambiente
```

## 11. Limites que ainda existem
- Duas pessoas editando o mesmo registro ao mesmo tempo: vale a última gravação.
- O código por SMS do site é simulado; para SMS real é preciso um serviço pago (ex.: Twilio, Zenvia).
- Backups: o plano gratuito do Atlas não faz backup automático. Exporte os dados periodicamente (Atlas › *Collections* › *Export*, ou `mongodump`).
- Antes de usar com pacientes reais: `CLINGEST_DEMO=0`, e-mail real configurado, dados reais em `clinica/dados.js` e revisão jurídica da política de privacidade.
