// Quem lê e quem grava cada coleção. Conferido no servidor em toda leitura e gravação.
// 'at' = Atendimento, 'rh' = RH, 'fin' = Financeiro. O administrador pode tudo.
import { Erro } from './db.js';
import { pode } from './seguranca.js';

export const REGRAS = {
  clientes:     { ler: ['at', 'rh'],        gravar: ['at'] },
  consultas:    { ler: ['at', 'rh', 'fin'], gravar: ['at', 'rh'] },   // o RH marca "Reagendar" quando o profissional atrasa
  funcionarios: { ler: ['*'],               gravar: ['rh'] },          // todos precisam dos nomes; salário só para RH/Financeiro
  pontos:       { ler: ['rh'],              gravar: ['rh'] },
  pagamentos:   { ler: ['rh', 'fin'],       gravar: ['rh'] },
  contas:       { ler: ['fin'],             gravar: ['fin'] },
  obrig:        { ler: ['fin'],             gravar: ['fin'] },
  itens:        { ler: ['fin'],             gravar: ['fin'] },
  compras:      { ler: ['fin'],             gravar: ['fin'] },
  solicitacoes: { ler: ['at'],              gravar: ['at'] },
  log:          { ler: ['*'],               gravar: ['anexar'] },      // só acrescenta, nunca apaga
  seg:          { ler: ['admin'],           gravar: ['anexar'] }
};
const LIMITE_LEITURA = { log: 40, seg: 300 };

export function podeLer(u, c) {
  const r = REGRAS[c]; if (!r) return false;
  return u.admin || r.ler.includes('*') || r.ler.some(s => pode(u, s));
}
export function podeGravar(u, c) {
  const r = REGRAS[c]; if (!r) return false;
  return u.admin || r.gravar.includes('anexar') || r.gravar.some(s => pode(u, s));
}

// Remove do documento o que não pode ir para o banco: chaves com $ ou ponto (injeção) e textos gigantes.
export function limpa(v, prof = 0) {
  if (prof > 4) throw new Erro(400, 'Documento com estrutura profunda demais.');
  if (Array.isArray(v)) return v.slice(0, 200).map(x => limpa(x, prof + 1));
  if (v && typeof v === 'object') {
    const o = {};
    for (const [k, x] of Object.entries(v)) {
      if (k === '_id' || k.startsWith('$') || k.includes('.') || k.length > 40) continue;
      o[k] = limpa(x, prof + 1);
    }
    return o;
  }
  if (typeof v === 'string') return v.slice(0, 4000);
  if (typeof v === 'number' || typeof v === 'boolean' || v === null) return v;
  return null;
}

// Lê as coleções que o usuário pode ver, já filtradas.
export async function leTudo(d, u) {
  const out = {};
  const medSo = !!u.prof && !u.admin && !pode(u, 'at') && !pode(u, 'rh') && !pode(u, 'fin');   // "Minha agenda"
  for (const c of Object.keys(REGRAS)) {
    if (!podeLer(u, c) && !(medSo && (c === 'consultas' || c === 'clientes'))) continue;
    let q = {}, op = { projection: { _id: 0 } };
    if (LIMITE_LEITURA[c]) op = { ...op, sort: { t: -1 }, limit: LIMITE_LEITURA[c] };
    if (medSo && c === 'consultas') q = { prof: u.prof };
    let docs = await d.collection(c).find(q, op).toArray();
    if (medSo && c === 'clientes') {
      const ids = new Set(out.consultas?.map(x => x.cliente));
      docs = docs.filter(x => ids.has(x.id)).map(x => ({ id: x.id, nome: x.nome }));       // só o nome dos próprios pacientes
    }
    if (c === 'funcionarios' && !u.admin && !pode(u, 'rh') && !pode(u, 'fin'))
      docs = docs.map(({ salario, pct, ...x }) => x);                                       // remuneração fica escondida
    out[c] = docs;
  }
  return out;
}

// Aplica as mudanças enviadas pelo navegador: { c: coleção, up: [documentos], del: [ids] }.
export async function gravaMudancas(d, u, ops) {
  if (!Array.isArray(ops) || ops.length > 20) throw new Erro(400, 'Pedido inválido.');
  let total = 0;
  for (const op of ops) {
    const c = op?.c;
    if (!REGRAS[c]) throw new Erro(400, `Coleção desconhecida: ${String(c).slice(0, 30)}.`);
    if (!podeGravar(u, c)) throw new Erro(403, 'Você não tem permissão para alterar estes dados.', 'sem-permissao');
    const up = Array.isArray(op.up) ? op.up : [], del = Array.isArray(op.del) ? op.del : [];
    total += up.length + del.length; if (total > 2000) throw new Erro(413, 'Muitas alterações de uma vez.');
    const col = d.collection(c), anexar = REGRAS[c].gravar.includes('anexar');
    const escritas = [];
    for (const bruto of up) {
      const x = limpa(bruto);
      if (!x || typeof x.id !== 'string' || !/^[\w-]{1,64}$/.test(x.id)) throw new Erro(400, 'Documento sem identificador válido.');
      if (anexar) { x.u = u.nome; x.x = String(x.x || '').slice(0, 300); x.t = Number(x.t) || Date.now(); escritas.push({ updateOne: { filter: { id: x.id }, update: { $setOnInsert: x }, upsert: true } }); }
      else escritas.push({ replaceOne: { filter: { id: x.id }, replacement: x, upsert: true } });
    }
    if (!anexar) for (const id of del) if (typeof id === 'string') escritas.push({ deleteOne: { filter: { id } } });
    if (escritas.length) await col.bulkWrite(escritas, { ordered: false });
  }
  return total;
}
