/* Dados da clínica usados em todas as páginas (contato, rodapé legal, equipe e dados para o Google).
   TROQUE os valores abaixo pelos dados reais antes de publicar.
   Enquanto "demonstrativo" for true, o site mostra um aviso de que os dados são de exemplo. */
window.CLINICA = {
  demonstrativo: true,

  nome: 'The Vitality Clinic',
  razaoSocial: 'The Vitality Clinic Serviços de Saúde Ltda.',
  cnpj: '00.000.000/0001-00',
  registroCRM: 'CRM-SP PJ 000000',            // cadastro do estabelecimento no CRM

  endereco: { rua: 'Rua Exemplo, 123', bairro: 'Vila Mariana', cidade: 'São Paulo', uf: 'SP', cep: '04000-000' },
  telefone: '(11) 0000-0000',
  whatsapp: '',                                // só dígitos com DDI e DDD (ex.: 5511999998888). Vazio = botões de WhatsApp ficam ocultos
  email: 'contato@exemplo.com.br',
  horarios: [['Segunda a sexta', '8h às 18h'], ['Sábado', '8h às 12h']],
  horariosGoogle: ['Mo-Fr 08:00-18:00', 'Sa 08:00-12:00'],   // os mesmos horários no formato que o Google lê
  // Agendamento online
  envioNetlify: true,                          // envia cada pedido pelo Netlify Forms (chega por e-mail; ative as notificações no painel do Netlify)
  verificacaoTelefone: 'demonstracao',         // 'demonstracao' mostra o código na tela; 'desligada' pula a etapa. Para SMS real é preciso um serviço (ex.: Twilio, Zenvia) e um servidor
  mapaEmbed: '',                               // opcional: link "Incorporar mapa" do Google Maps (https://www.google.com/maps/embed?...)

  dpoNome: 'Encarregado de dados da clínica',
  dpoEmail: 'privacidade@exemplo.com.br',
  atualizacaoPrivacidade: '02/12/2026',

  // Responsáveis técnicos exibidos no rodapé (exigência dos conselhos profissionais)
  responsaveis: [
    { funcao: 'Diretora técnica médica', nome: 'Dra. Helena Souza', registro: 'CRM-SP 000000 · RQE 00000' },
    { funcao: 'Responsável técnica em nutrição', nome: 'Ana Lima', registro: 'CRN-3 00000' }
  ],

  // Equipe. area: nutricao, fisioterapia, cardiologia ou massoterapia. foto: caminho opcional (ex.: 'assets/equipe/ana.webp')
  equipe: [
    { nome: 'Ana Lima', cargo: 'Nutricionista', registro: 'CRN-3 00000', area: 'nutricao', sobre: 'Nutrição clínica e esportiva, reeducação alimentar e acompanhamento de atletas.' },
    { nome: 'Rafael Costa', cargo: 'Técnico em Nutrição e Dietética', registro: 'CRN-3 TND 00000', area: 'nutricao', sobre: 'Apoio na execução do plano alimentar, sob supervisão da nutricionista.' },
    { nome: 'Dra. Helena Souza', cargo: 'Médica nutróloga', registro: 'CRM-SP 000000 · RQE 00000', area: 'nutricao', sobre: 'Avaliação médica nutricional, exames, carências e suplementação. Diretora técnica.' },
    { nome: 'Carlos Mendes', cargo: 'Fisioterapeuta', registro: 'CREFITO-3 000000-F', area: 'fisioterapia', sobre: 'Avaliação funcional, prevenção de lesões e reabilitação.' },
    { nome: 'Dr. Paulo Ribeiro', cargo: 'Médico cardiologista', registro: 'CRM-SP 000000 · RQE 00000', area: 'cardiologia', sobre: 'Prevenção e acompanhamento cardiovascular.' },
    { nome: 'Juliana Rocha', cargo: 'Massoterapeuta', registro: 'Formação técnica em massoterapia', area: 'massoterapia', sobre: 'Massagem relaxante e técnicas manuais de bem-estar.' }
  ]
};
