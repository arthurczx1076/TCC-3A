// Pedido de agendamento enviado pelo site da clínica (público, sem login). Vai para a coleção "solicitacoes",
// que o ClinGest mostra em Atendimento › Solicitações do site.
import { db, Erro } from '../lib/db.js';
import { rota, texto } from '../lib/http.js';
import { agora, limite, ipDe } from '../lib/seguranca.js';
import crypto from 'node:crypto';

const ESP = { nutricionista: 'Nutrição: nutricionista', nutrologo: 'Nutrição: nutrólogo', fisioterapia: 'Fisioterapia', cardiologia: 'Cardiologia', massoterapia: 'Massoterapia' };

export default rota(['POST'], async ({ req, corpo }) => {
  if (corpo.site) return { ok: true, protocolo: 'VC-OK' };                      // armadilha para robôs: finge sucesso
  const nome = texto(corpo.nome, 80), tel = texto(corpo.telefone, 20), digitos = tel.replace(/\D/g, '');
  const data = texto(corpo.data, 10), periodo = corpo.periodo === 'Tarde' ? 'Tarde' : corpo.periodo === 'Manhã' ? 'Manhã' : '';
  if (!ESP[corpo.esp]) throw new Erro(400, 'Escolha a especialidade.');
  if (!/^\d{4}-\d{2}-\d{2}$/.test(data)) throw new Erro(400, 'Escolha uma data válida.');
  const dia = new Date(data + 'T12:00:00Z'), hojeMs = Date.now();
  if (isNaN(dia) || dia < hojeMs || dia - hojeMs > 92 * 864e5) throw new Erro(400, 'Escolha uma data entre amanhã e os próximos 90 dias.');
  if (dia.getUTCDay() === 0) throw new Erro(400, 'A clínica não abre aos domingos.');
  if (!periodo) throw new Erro(400, 'Escolha o período.');
  if (dia.getUTCDay() === 6 && periodo === 'Tarde') throw new Erro(400, 'Aos sábados o atendimento é só pela manhã.');
  if (nome.length < 3) throw new Erro(400, 'Informe o nome completo.');
  if (digitos.length < 10 || digitos.length > 11) throw new Erro(400, 'Informe um telefone com DDD.');
  const em = texto(corpo.email, 120); if (em && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(em)) throw new Erro(400, 'Confira o e-mail.');
  if (!corpo.aceite) throw new Erro(400, 'É preciso concordar com a Política de privacidade.');
  await limite('sol-ip:' + ipDe(req), 5, 60 * 60e3);
  await limite('sol-tel:' + digitos, 3, 24 * 60 * 60e3);
  const id = 'VC-' + crypto.randomBytes(4).toString('hex').toUpperCase();
  await (await db()).collection('solicitacoes').insertOne({
    id, criada: new Date(agora()).toISOString(), nome, telefone: tel, email: em, esp: ESP[corpo.esp], tipo: corpo.tipo === 'Retorno' ? 'Retorno' : 'Consulta',
    data, periodo, msg: texto(corpo.msg, 400), status: 'Nova', origem: 'site', telVerificado: !!corpo.telVerificado
  });
  return { ok: true, protocolo: id };
});
