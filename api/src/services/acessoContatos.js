const {gestao}=require('./acessoImoveis');
function filtro(usuario,alias='c',parametro='$1') {return gestao(usuario)?'TRUE':`(${alias}.criado_por=${parametro} OR (NOT (${parametro}=ANY(${alias}.bloqueados)) AND (NOT ${alias}.privado OR ${parametro}=ANY(${alias}.acesso_usuarios))))`;}
module.exports={filtro};
