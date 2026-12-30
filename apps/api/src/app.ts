import cors from "cors";
import express from "express";

import { ErroDominio } from "@crm/domain/src/comum/erros";

import { confiancaProxy, origensCors } from "./configuracao";
import * as acessos from "./controllers/acessosController";
import { tratarErroDominio } from "./controllers/erros";
import * as grupoOlxController from "./controllers/grupoOlxController";
import * as saude from "./controllers/saudeController";
import * as vitrine from "./controllers/vitrineController";
import criarLimitador from "./middlewares/limitarLogin";
import cadastroPublicoRoutes from "./routes/cadastroPublicoRoutes";
import imovelRoutes from "./routes/imovelRoutes";
import usuarioRoutes from "./routes/usuarioRoutes";

import type { NextFunction, Request, Response } from "express";

import type { ErroComCodigo } from "./controllers/erros";
// `req.usuario`: Vercel type-checks from this entry alone, so the augmentation is imported here.
import type {} from "./express";

const app = express();
// Express 5 usa o parser "simple" por padrão; mantemos o "extended" (qs) para que `page[]=1` e similares sigam sendo validados.
app.set("query parser", "extended");
app.disable("x-powered-by");
// `req.ip` (limite de login) vem de X-Forwarded-For só quando a conexão chega pelos proxies de
// TRUST_PROXY; sem a variável, vale o endereço da conexão.
app.set("trust proxy", confiancaProxy(process.env.TRUST_PROXY));
const origens = origensCors(process.env.CORS_ORIGINS);
app.use(
	cors({ origin: (origin, callback) => callback(null, !origin || origens.includes(origin)) }),
);
app.use(express.json({ limit: "1mb" }));
app.use("/api", (req, res, next) => {
	res.set("Cache-Control", "no-store");
	next();
});
app.get("/health", (req, res) => res.json({ status: "ok" }));
app.get("/health/armazenamento", saude.armazenamento);

app.get("/publico/imoveis", vitrine.listar);
app.get("/publico/imoveis/:id", vitrine.buscar);
app.get("/publico/fotos/:id", vitrine.foto);
// Muita gente divide um endereço (a rede do celular), por isso o limite é folgado.
app.post(
	"/publico/acessos",
	criarLimitador({ max: 300, mensagem: "Muitas requisições. Aguarde alguns minutos." }),
	acessos.registrar,
);
app.use("/publico/cadastros", cadastroPublicoRoutes());
app.get("/integracoes/grupo-olx.xml", grupoOlxController.feed);
app.use("/api", usuarioRoutes);
app.use("/api", imovelRoutes);
app.use((req, res) => res.status(404).json({ sucesso: false, mensagem: "Rota não encontrada." }));
app.use((erro: ErroComCodigo, req: Request, res: Response, next: NextFunction) => {
	if (res.headersSent) {
		next(erro);
		return;
	}
	if (erro instanceof ErroDominio) {
		tratarErroDominio(erro, res, next);
		return;
	}
	if (erro.type === "entity.parse.failed")
		return res.status(400).json({ sucesso: false, mensagem: "JSON inválido." });
	if (erro.type === "entity.too.large")
		return res.status(413).json({ sucesso: false, mensagem: "Corpo da requisição muito grande." });
	console.error("Falha na requisição:", erro.code || erro.name);
	return res
		.status(500)
		.json({ sucesso: false, mensagem: "Não foi possível concluir a operação." });
});
export default app;
