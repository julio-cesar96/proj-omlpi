/**
 * Segredo de assinatura dos JWT do /admin nativo do Strapi (super admin).
 *
 * Sem fallback: um segredo escrito aqui ficaria público no repositório e
 * permitiria forjar login de administrador. Se ADMIN_JWT_SECRET não estiver
 * definido (variável de ambiente ou .env na raiz do Strapi), o Strapi não sobe.
 * Gerar com: openssl rand -hex 48
 */
module.exports = ({ env }) => {
  const adminJwtSecret = env('ADMIN_JWT_SECRET');

  if (!adminJwtSecret) {
    throw new Error(
      '[server] ADMIN_JWT_SECRET não definido. Configure no .env do Strapi (ex.: openssl rand -hex 48).'
    );
  }

  return {
    host: env('HOST', '0.0.0.0'),
    port: env.int('PORT', 1337),
    // Necessário para config/functions/cron.js (ZIP diário dos planos).
    cron: {
      enabled: env.bool('CRON_ENABLED', true),
    },
    admin: {
      auth: {
        secret: adminJwtSecret,
      },
    },
  };
};
