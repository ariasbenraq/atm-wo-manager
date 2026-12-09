// Envío directo al Google Form «Consumo de repuestos» a través de la Edge Function `enviar-formulario`
// (el navegador no puede leer la respuesta de Google; el servidor sí).
import { supabase } from './supabase'
import { esModoDemo } from './demo/modoDemo'
import { construirCamposFormulario, paginaFormulario } from './googleForm'

const MENSAJES = {
  NO_AUTENTICADO: 'Tu sesión expiró. Vuelve a iniciar sesión.',
  SOLO_IDERKA: 'Solo los técnicos de la contrata IDERKA pueden enviar al formulario.',
  CAMPOS_INVALIDOS: 'Los datos del envío no son válidos.',
  GOOGLE_RECHAZO: 'Google rechazó el envío. Usa «Abrir formulario» para enviarlo manualmente.',
  GOOGLE_INACCESIBLE: 'No se pudo contactar con Google. Inténtalo de nuevo.',
}

// envio: { wo, legajo, cliente, fecha, items }. Lanza Error con mensaje en español si falla.
export async function enviarFormulario(envio) {
  if (esModoDemo()) return { ok: true }
  const { data, error } = await supabase.functions.invoke('enviar-formulario', {
    body: { campos: construirCamposFormulario(envio), pagina: paginaFormulario(envio.items.length) },
  })
  if (error) {
    let codigo = null
    try {
      codigo = (await error.context?.json?.())?.error
    } catch {
      // sin JSON: mensaje genérico
    }
    throw new Error(MENSAJES[codigo] || 'No se pudo enviar. ¿Está desplegada la función enviar-formulario?')
  }
  return data
}
