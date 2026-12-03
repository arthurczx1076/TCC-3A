// Conexão com o MongoDB (Atlas). Uma conexão por instância da função, reaproveitada entre chamadas.
import { MongoClient } from 'mongodb';

let promessa = null;

export class Erro extends Error {
  constructor(status, mensagem, codigo) { super(mensagem); this.status = status; this.codigo = codigo; }
}

export function db() {
  const uri = process.env.MONGODB_URI;
  if (!uri) throw new Erro(500, 'O banco de dados não está configurado (variável MONGODB_URI).', 'sem-banco');
  if (!promessa) {
    const cliente = new MongoClient(uri, { maxPoolSize: 5, serverSelectionTimeoutMS: 8000 });
    promessa = cliente.connect()
      .then(async c => { const d = c.db(process.env.MONGODB_DB || 'clingest'); await indices(d); return d; })
      .catch(e => { promessa = null; throw e; });
  }
  return promessa;
}

// Índices criados uma vez por instância (createIndex não faz nada se o índice já existe).
async function indices(d) {
  await Promise.all([
    d.collection('usuarios').createIndex({ email: 1 }, { unique: true }),
    d.collection('sessoes').createIndex({ exp: 1 }, { expireAfterSeconds: 0 }),      // sessões somem sozinhas ao expirar
    d.collection('sessoes').createIndex({ uid: 1 }),
    d.collection('desafios').createIndex({ exp: 1 }, { expireAfterSeconds: 0 }),     // etapa 2 do login
    d.collection('bloqueios').createIndex({ exp: 1 }, { expireAfterSeconds: 0 }),
    d.collection('limites').createIndex({ exp: 1 }, { expireAfterSeconds: 0 }),      // limite de pedidos do site
    d.collection('emails').createIndex({ para: 1, t: -1 }),
    d.collection('emails').createIndex({ expira: 1 }, { expireAfterSeconds: 0 }),
    d.collection('log').createIndex({ t: -1 }),
    d.collection('seg').createIndex({ t: -1 }),
    d.collection('alertas').createIndex({ t: -1 }),
    d.collection('solicitacoes').createIndex({ criada: -1 }),
    d.collection('consultas').createIndex({ data: 1, prof: 1 }),
    ...['clientes', 'consultas', 'funcionarios', 'pontos', 'pagamentos', 'contas', 'obrig', 'itens', 'compras', 'solicitacoes', 'log', 'seg', 'usuarios']
      .map(c => d.collection(c).createIndex({ id: 1 }, { unique: true }))
  ]);
}
