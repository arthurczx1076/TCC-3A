/* ClinGest: comunicação com o servidor (pasta api/ na Vercel, banco MongoDB).
   API('dados') faz GET; API('auth', {...}) faz POST com JSON. O cookie de sessão vai junto automaticamente. */
async function API(rota, corpo) {
  let r;
  try {
    r = await fetch('/api/' + rota, corpo === undefined ? { credentials: 'same-origin' }
      : { method: 'POST', credentials: 'same-origin', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(corpo) });
  } catch (e) { throw Object.assign(new Error('Sem conexão com o servidor. Verifique a internet e tente de novo.'), { status: 0 }) }
  let j = {}; try { j = await r.json() } catch (e) {}
  if (!r.ok) {
    const e = Object.assign(new Error(j.erro || (r.status === 404 ? 'O servidor do ClinGest não foi encontrado. Publique o projeto na Vercel ou rode "npm run dev".' : 'Não foi possível concluir. Tente de novo.')), { status: r.status, codigo: j.codigo });
    // Sessão expirada em qualquer tela do sistema: volta ao login com o motivo.
    if (r.status === 401 && typeof USER !== 'undefined' && USER && !rota.startsWith('auth')) setTimeout(() => sair(e.message), 0);
    throw e;
  }
  return j;
}
