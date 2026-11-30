# ADR 0005 · API en Vercel Functions

- **Estado:** aceptado
- **Fecha:** 2026-11-30

## Contexto

La demo necesita una URL pública cuanto antes. La web ya se despliega en Vercel y la API (NestJS 12) tenía tres destinos posibles:

| Opción                         | Costo para la demo | Acceso a AWS (S3, Bedrock)        | Esfuerzo                       |
| ------------------------------ | ------------------ | --------------------------------- | ------------------------------ |
| Vercel Functions               | $0 (Hobby)         | Roles temporales vía OIDC         | Bajo: NestJS sin configuración |
| AWS Lambda o ECS Fargate (CDK) | $0 o ≈ $30/mes     | Rol de IAM nativo                 | Medio: stack nuevo de CDK      |
| DigitalOcean App Platform      | Desde $5/mes       | Solo con access keys estáticas ❌ | Bajo                           |

## Decisión

- La API se despliega como un **segundo proyecto de Vercel** con Root Directory `apps/api`. Vercel detecta `src/main.ts` y ejecuta toda la app como una sola función con Fluid compute.
- La función corre en **`cle1` (Cleveland)**, la región de AWS us-east-2, junto al cluster de Atlas y al bucket de media.
- Mientras ningún endpoint público use S3, `MEDIA_BUCKET` y `MEDIA_BASE_URL` quedan vacíos en Vercel y el storage se desactiva. Cuando la API necesite AWS (Bedrock en M3, subidas firmadas), obtendrá credenciales temporales con **OIDC federation** hacia un rol de IAM: nunca access keys.
- La imagen de Docker (`apps/api/Dockerfile`) se mantiene y CI la construye en cada PR, para poder mover la API a Lambda o Fargate sin cambios de código.

## Consecuencias

- ✅ URL pública sin infraestructura nueva y previews de API por PR, igual que la web.
- ✅ Sin credenciales de larga duración en ningún proveedor.
- ⚠️ El plan Hobby de Vercel es de uso no comercial: si MacroDetails opera como negocio hay que pasar a Pro o mover la API a AWS con la imagen existente.
- ⚠️ Las IPs de salida de Vercel no son fijas y Atlas M0 no admite conexiones privadas: el acceso de red de Atlas queda abierto (`0.0.0.0/0`) y la protección depende de un usuario de base de datos con contraseña fuerte y permisos mínimos.
- ⚠️ Límites de Vercel Functions: 300 s por petición y 4.5 MB de cuerpo (salvo respuestas en streaming). Suficiente para la API y el chat del concierge en streaming.
