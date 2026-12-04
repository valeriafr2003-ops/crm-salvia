"use server";

import { redirect } from "next/navigation";
import { getSupabase } from "@/lib/supabase";
import { leerCriterios, reglasDesdeCriterios } from "@/lib/segmentos";

// Guarda la DEFINICIÓN del segmento (la regla en JSON), nunca la lista de clientas.
export async function guardarSegmento(formData: FormData) {
  const datos = Object.fromEntries(
    [...formData.entries()].filter(([k]) => !k.startsWith("$")).map(([k, v]) => [k, String(v)]),
  );
  const nombre = (datos.nombre ?? "").trim().slice(0, 80);
  const descripcion = (datos.descripcion ?? "").trim().slice(0, 300);
  const reglas = reglasDesdeCriterios(leerCriterios(datos));
  const volver = new URLSearchParams(datos);
  volver.delete("nombre");
  volver.delete("descripcion");

  if (!nombre) {
    volver.set("error", "Ponle un nombre al segmento.");
    redirect(`/segmentos/nuevo?${volver}`);
  }
  if (reglas.condiciones.length === 0) {
    volver.set("error", "Elige al menos un criterio además del canal.");
    redirect(`/segmentos/nuevo?${volver}`);
  }

  const { data, error } = await getSupabase()
    .from("segment")
    .insert({ name: nombre, description: descripcion || null, rules: reglas })
    .select("segment_id")
    .single();

  if (error) {
    volver.set("error", error.code === "23505" ? "Ya existe un segmento con ese nombre." : error.message);
    redirect(`/segmentos/nuevo?${volver}`);
  }
  redirect(`/segmentos/${data.segment_id}`);
}
