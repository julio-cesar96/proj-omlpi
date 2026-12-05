'use strict';

const { sanitizeEntity } = require('strapi-utils');

/**
 * Controller de envio-plano.
 *
 * Só o `create` é customizado: todo envio nasce como `pendente`, sem dados de
 * revisão — mesmo que o payload tente definir outro status. O create só é
 * liberado para o role de serviço usado pelo site (Next.js, server-side).
 * Os demais métodos (find, findOne, count, update) usam o core do Strapi.
 */
module.exports = {
  async create(ctx) {
    if (!ctx.request.body || !ctx.request.body.locale) {
      return ctx.badRequest('Campo "locale" é obrigatório.');
    }

    const data = {
      ...ctx.request.body,
      status: 'pendente',
      motivo_rejeicao: null,
      revisado_em: null,
      revisado_por: null,
    };

    const entity = await strapi.services['envio-plano'].create(data);
    return sanitizeEntity(entity, { model: strapi.models['envio-plano'] });
  },
};
