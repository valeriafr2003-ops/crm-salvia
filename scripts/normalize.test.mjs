// Pruebas de las funciones de normalización.  Uso: npm test
import { test } from "node:test";
import assert from "node:assert/strict";
import { normalizarEmail, normalizarMovil, pareceTelefono, normalizarNombre, compararNombres, normalizarFecha, normalizarSiNo, normalizarTarjeta } from "./normalize.mjs";

test("email: limpia espacios exteriores y mayúsculas sin considerarlo corrección", () => {
  assert.deepEqual(normalizarEmail("  Maria.Garcia@GMAIL.com "), { email: "maria.garcia@gmail.com", correccion: null });
});
test("email: NO quita los puntos de Gmail (son personas distintas en los datos)", () => {
  assert.equal(normalizarEmail("andrea.martin@gmail.com").email, "andrea.martin@gmail.com");
});
test("email: corrige solo lo inequívoco", () => {
  assert.equal(normalizarEmail("maria @ gmail.com").email, "maria@gmail.com");
  assert.equal(normalizarEmail("ana.vidal15@@gmail.com").email, "ana.vidal15@gmail.com");
  assert.equal(normalizarEmail("luis_gomezgmail.com").email, "luis_gomez@gmail.com");
  assert.equal(normalizarEmail("adrianacalvo@gmail").email, "adrianacalvo@gmail.com");
  assert.equal(normalizarEmail("adrianacalvo@gmail").correccion, "dominio sin terminación");
});
test("email: si hay duda, devuelve null (no adivina)", () => {
  assert.equal(normalizarEmail("ana@hotmail"), null);      // .com o .es
  assert.equal(normalizarEmail("anamartin"), null);
  assert.equal(normalizarEmail(""), null);
  assert.equal(normalizarEmail(null), null);
  assert.equal(normalizarEmail("a@b@c.com"), null);
});

test("móvil: acepta todos los formatos y devuelve 9 dígitos", () => {
  for (const t of ["612345678", "612 34 56 78", "+34 612 345 678", "612-34-56-78", "0034612345678", "(+34) 612345678"]) assert.equal(normalizarMovil(t), "612345678");
});
test("móvil: rechaza lo que no es un móvil español", () => {
  assert.equal(normalizarMovil("91 123 45 67"), null);  // fijo
  assert.equal(normalizarMovil("61234567"), null);       // le falta un dígito
  assert.equal(normalizarMovil("abc"), null);
  assert.equal(normalizarMovil(null), null);
});
test("detecta un móvil escrito en el campo del nombre", () => {
  assert.equal(pareceTelefono("622-09-91-90"), true);
  assert.equal(pareceTelefono("María García"), false);
});

test("nombre: limpia para comparar y conserva tildes para mostrar", () => {
  assert.deepEqual(normalizarNombre("  MARÍA  GARCÍA LÓPEZ "), { mostrar: "María García López", comparar: "maria garcia lopez" });
  assert.equal(normalizarNombre("maria garcia lopez").comparar, normalizarNombre("María García López").comparar);
  assert.equal(normalizarNombre("612 34 56 78"), null);
});
test("nombre: compara apellidos", () => {
  assert.equal(compararNombres("maria garcia lopez", "maria garcia lopez"), "igual");
  assert.equal(compararNombres("maria garcia", "maria garcia lopez"), "incompleto");
  assert.equal(compararNombres("maria garcia lopez", "maria perez garcia"), "distinto");
  // nombre compuesto: no se sabe si "jose" es nombre o apellido -> "incompleto" (va a revisión, nunca se une solo)
  assert.equal(compararNombres("maria jose", "maria jose garcia"), "incompleto");
});

test("fechas: cada fuente con su formato", () => {
  assert.equal(normalizarFecha("2025-03-14 10:22:05", "web_orders"), "2025-03-14T10:22:05");
  assert.equal(normalizarFecha("14/03/2025 18:42", "store_sales"), "2025-03-14T18:42:00");
  assert.equal(normalizarFecha("14-03-2025 17:30", "consultations"), "2025-03-14T17:30:00");
});
test("fechas: rechaza formatos cruzados y fechas imposibles", () => {
  assert.equal(normalizarFecha("14/03/2025 18:42", "web_orders"), null);
  assert.equal(normalizarFecha("31/02/2025 10:00", "store_sales"), null);
  assert.equal(normalizarFecha("", "store_sales"), null);
});

test("sí/no y tarjeta", () => {
  assert.equal(normalizarSiNo("sí"), true);
  assert.equal(normalizarSiNo("false"), false);
  assert.equal(normalizarSiNo("quizá"), null);
  assert.equal(normalizarTarjeta(" 1001234 "), "1001234");
  assert.equal(normalizarTarjeta("12"), null);
});
