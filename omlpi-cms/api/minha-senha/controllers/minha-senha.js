'use strict';

/**
 * PUT /minha-senha  (qualquer usuário logado)
 *
 * Troca a senha do PRÓPRIO usuário autenticado, mediante a senha atual.
 * Corpo: { senhaAtual: string, novaSenha: string }
 *
 * Existe porque PUT /users/me não existe no Strapi v3.3.3 — a chamada caía
 * em PUT /users/:id com id = "me" e gerava 500 no Postgres. Liberar `update`
 * de Users para Editor/Revisor não é opção: permitiria alterar qualquer
 * usuário (inclusive o próprio perfil).
 *
 * Só altera o campo `password` do usuário do JWT; nada do corpo é repassado
 * ao banco além da nova senha.
 *
 * Erros de validação respondem 400 (nunca 401: o painel trata 401 como
 * sessão expirada e desloga o usuário).
 */
const TAMANHO_MINIMO = 8;

module.exports = {
  async update(ctx) {
    const usuarioLogado = ctx.state.user;
    if (!usuarioLogado) {
      return ctx.unauthorized('Sessão inválida.');
    }

    const { senhaAtual, novaSenha } = ctx.request.body || {};

    if (typeof senhaAtual !== 'string' || senhaAtual.length === 0) {
      return ctx.badRequest('Informe a senha atual.');
    }
    if (typeof novaSenha !== 'string' || novaSenha.length < TAMANHO_MINIMO) {
      return ctx.badRequest(`A nova senha deve ter pelo menos ${TAMANHO_MINIMO} caracteres.`);
    }
    if (novaSenha === senhaAtual) {
      return ctx.badRequest('A nova senha deve ser diferente da atual.');
    }

    const userService = strapi.plugins['users-permissions'].services.user;

    const usuario = await strapi
      .query('user', 'users-permissions')
      .findOne({ id: usuarioLogado.id });

    if (!usuario || usuario.provider !== 'local' || !usuario.password) {
      return ctx.badRequest('Não é possível alterar a senha desta conta.');
    }

    const senhaConfere = await userService.validatePassword(senhaAtual, usuario.password);
    if (!senhaConfere) {
      return ctx.badRequest('Senha atual incorreta.');
    }

    // edit() gera o hash bcrypt quando `password` está presente.
    await userService.edit({ id: usuario.id }, { password: novaSenha });

    ctx.body = { ok: true };
  },
};
