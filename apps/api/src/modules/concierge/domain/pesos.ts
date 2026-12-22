const CENTAVOS_PER_PESO = 100;

/** Shoppers and the model speak in pesos; the catalog stores centavos. */
export function pesosToCentavos(pesos: number): number {
  return Math.round(pesos * CENTAVOS_PER_PESO);
}

export function centavosToPesos(centavos: number): number {
  return centavos / CENTAVOS_PER_PESO;
}
