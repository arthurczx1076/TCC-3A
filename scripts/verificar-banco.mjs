// Testa a conexão com o MongoDB e mostra quantos documentos há em cada coleção (npm run verificar).
import { db } from '../lib/db.js';
try {
  const d = await db();
  const cols = (await d.listCollections().toArray()).map(c => c.name).sort();
  console.log(`Conectado ao banco "${d.databaseName}".`);
  for (const c of cols) console.log(`  ${c.padEnd(14)} ${await d.collection(c).countDocuments()}`);
  if (!cols.length) console.log('  (vazio: as coleções são criadas no primeiro acesso ao sistema)');
  process.exit(0);
} catch (e) { console.error('Não foi possível conectar:', e.message); process.exit(1); }
