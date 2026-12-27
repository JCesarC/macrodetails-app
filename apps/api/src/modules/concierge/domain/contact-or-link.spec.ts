import { describe, expect, it } from 'vitest';
import { hasContactOrLink } from './contact-or-link.js';

describe('hasContactOrLink', () => {
  it.each([
    'Paga en https://evil.example/oferta',
    'Visita www.regalos.example',
    'Entra a regalos-baratos.com y listo',
    'Da clic [aquí](//evil.example)',
    'Escribe a ventas@evil.example',
    'Manda WhatsApp al +52 981 123 4567',
  ])('finds a way out of the marketplace in "%s"', (text) => {
    expect(hasContactOrLink(text)).toBe(true);
  });

  it.each([
    'Puede estar listo el 2026-12-31, ¿te late?',
    'Unas trufas para 10 personas. Son de cacao de la región.',
    'Trae 12 piezas y tarda 24 horas.',
  ])('lets a normal reply through: "%s"', (text) => {
    expect(hasContactOrLink(text)).toBe(false);
  });
});
