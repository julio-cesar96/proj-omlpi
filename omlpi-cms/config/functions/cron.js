'use strict';

/**
 * Cron config that gives you an opportunity
 * to run scheduled jobs.
 *
 * The cron format consists of:
 * [SECOND (optional)] [MINUTE] [HOUR] [DAY OF MONTH] [MONTH OF YEAR] [DAY OF WEEK]
 *
 * See more details here: https://strapi.io/documentation/v3.x/concepts/configurations.html#cron-tasks
 */

module.exports = {
  /**
   * Pacote "Baixar todos" (planos das localidades em ZIP).
   * Todo dia às 06:00 no fuso do container (UTC) = 03:00 em Brasília.
   * Só regenera se algo mudou — ver api/locales/services/zip-planos.js.
   */
  '0 6 * * *': async () => {
    await strapi.services['zip-planos'].gerarSeNecessario();
  },
};
