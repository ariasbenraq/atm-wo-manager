// Edge Function: envía una respuesta al Google Form «Consumo de repuestos» desde el servidor
// (el navegador no puede leer la respuesta de Google, así que no sabría si falló).
//
// Despliegue:  supabase functions deploy enviar-formulario
// POST JSON { campos: [[clave, valor], ...], pagina: '0,N' }. Solo usuarios activos de la contrata IDERKA.

/* global Deno */
import { createClient } from 'npm:@supabase/supabase-js@2'

const FORM_ID = '1FAIpQLSfuWkTiqfNeFbtB_TJSM8KQmEQW1LvfgSq1dCPWDWS3Bhv4eg'
const URL_ENVIO = `https://docs.google.com/forms/d/e/${FORM_ID}/formResponse`

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
}

function responder(cuerpo, status = 200) {
  return new Response(JSON.stringify(cuerpo), {
    status,
    headers: { ...CORS, 'Content-Type': 'application/json' },
  })
}

Deno.serve(async req => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS })
  if (req.method !== 'POST') return responder({ error: 'METODO_NO_PERMITIDO' }, 405)

  const admin = createClient(Deno.env.get('SUPABASE_URL'), Deno.env.get('SUPABASE_SERVICE_ROLE_KEY'), {
    auth: { persistSession: false, autoRefreshToken: false },
  })

  try {
    const jwt = (req.headers.get('Authorization') || '').replace(/^Bearer\s+/i, '')
    const { data: auth, error: errAuth } = await admin.auth.getUser(jwt)
    if (errAuth || !auth?.user) return responder({ error: 'NO_AUTENTICADO' }, 401)

    const { data: yo } = await admin
      .from('profiles').select('estado, contrata').eq('id', auth.user.id).maybeSingle()
    if (yo?.estado !== 'activo' || String(yo?.contrata || '').toUpperCase() !== 'IDERKA') {
      return responder({ error: 'SOLO_IDERKA' }, 403)
    }

    const { campos, pagina } = await req.json()
    const valido = Array.isArray(campos) && campos.length > 0 && campos.length < 40
      && campos.every(c => Array.isArray(c) && /^entry\.\d+(_year|_month|_day)?$/.test(c[0]) && typeof c[1] === 'string' && c[1].length < 300)
      && /^0,[1-7]$/.test(pagina || '')
    if (!valido) return responder({ error: 'CAMPOS_INVALIDOS' }, 400)

    const cuerpo = new URLSearchParams()
    for (const [k, v] of campos) cuerpo.append(k, v)
    cuerpo.append('pageHistory', pagina)
    cuerpo.append('fvv', '1')

    let res
    try {
      res = await fetch(URL_ENVIO, {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: cuerpo,
        redirect: 'manual',
      })
    } catch {
      return responder({ error: 'GOOGLE_INACCESIBLE' }, 502)
    }
    const texto = res.status === 200 ? await res.text() : ''
    // Éxito: 200 con la página «Se registró tu respuesta» (formResponse) o redirección
    const ok = (res.status === 200 && /freebirdFormviewerViewResponseConfirmationMessage|Tu respuesta se ha registrado|Your response has been recorded|ResponseConfirmation/i.test(texto))
      || (res.status >= 300 && res.status < 400)
    if (!ok) return responder({ error: 'GOOGLE_RECHAZO', status: res.status }, 502)
    return responder({ ok: true })
  } catch {
    return responder({ error: 'ERROR_INTERNO' }, 500)
  }
})
