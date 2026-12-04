import { createClient } from "@supabase/supabase-js";

// Cliente de Supabase SOLO para el servidor.
// Usa la clave secreta: nunca debe llegar al navegador.
export function getSupabase() {
  const url = process.env.SUPABASE_URL;
  const key = process.env.SUPABASE_SECRET_KEY;
  if (!url || !key) {
    throw new Error("Faltan SUPABASE_URL o SUPABASE_SECRET_KEY");
  }
  return createClient(url, key, { auth: { persistSession: false } });
}