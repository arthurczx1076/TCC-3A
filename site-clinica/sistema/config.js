/* Conta administrativa inicial. Só guarda o HASH da senha temporária (nunca a senha).
   A senha temporária é trocada obrigatoriamente no primeiro acesso. Para gerar outra, veja LEIAME-SISTEMA.md. */
window.CG_ADMIN={nome:'Administrador',email:'admin@clingest.local',salt:'270a78ac407e95e3b16d044e4d6e94b0',hash:'2f692015cc9761e6d1256bf3649dd3dd48c353e4d2325bb789dfcbd3fb5aa197'};

/* Contatos de suporte exibidos em "Ajuda e suporte" (login e menu do sistema). TROQUE pelos dados reais.
   demonstrativo: true mostra o aviso de dados de exemplo e o link para a caixa de e-mails simulada. */
window.CG_SUPORTE={nome:'Suporte técnico ClinGest',telefone:'(11) 0000-0000',whatsapp:'',email:'suporte@exemplo.com.br',horario:'Segunda a sexta, 8h às 18h',clinica:'The Vitality Clinic',demonstrativo:true};
