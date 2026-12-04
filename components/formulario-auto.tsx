"use client";

import Form from "next/form";
import { useRef } from "react";

// Formulario que se envía solo al cambiar un criterio, para que el recuento
// se actualice en el momento (con una pequeña espera mientras se escribe).
export function FormularioAuto({ action, children, className }: { action: string; children: React.ReactNode; className?: string }) {
  const espera = useRef<ReturnType<typeof setTimeout> | null>(null);
  return (
    <Form
      action={action}
      className={className}
      onChange={(e) => {
        const form = e.currentTarget;
        if (espera.current) clearTimeout(espera.current);
        espera.current = setTimeout(() => form.requestSubmit(), 450);
      }}
    >
      {children}
    </Form>
  );
}
