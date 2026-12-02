'use strict';

/**
 * Segredo de assinatura dos JWT do painel (plugin users-permissions).
 *
 * Sem fallback: um segredo escrito aqui ficaria público no repositório e
 * permitiria forjar login de qualquer usuário. Se JWT_SECRET não estiver
 * definido (variável de ambiente ou .env na raiz do Strapi), o Strapi não sobe.
 * Gerar com: openssl rand -hex 48
 */
const jwtSecret = process.env.JWT_SECRET;

if (!jwtSecret) {
  throw new Error(
    '[users-permissions] JWT_SECRET não definido. Configure no .env do Strapi (ex.: openssl rand -hex 48).'
  );
}

module.exports = { jwtSecret };
