const express = require("express");
const cors = require("cors");
const imovelRoutes = require("./routes/imovelRoutes");
const usuarioRoutes = require("./routes/usuarioRoutes");

const app = express();
app.disable("x-powered-by");
const origens = (process.env.CORS_ORIGINS || "http://localhost:3001")
	.split(",")
	.map((s) => s.trim());
app.use(
	cors({ origin: (origin, callback) => callback(null, !origin || origens.includes(origin)) }),
);
app.use(express.json({ limit: "1mb" }));
app.use("/api", (req, res, next) => {
	res.set("Cache-Control", "no-store");
	next();
});
app.get("/health", (req, res) => res.json({ status: "ok" }));
const vitrine = require("./controllers/vitrineController");
app.get("/publico/imoveis", vitrine.listar);
app.get("/publico/imoveis/:id", vitrine.buscar);
app.get("/publico/fotos/:nome", vitrine.foto);
app.get("/integracoes/grupo-olx.xml", require("./controllers/grupoOlxController").feed);
app.use("/api", usuarioRoutes);
app.use("/api", imovelRoutes);
app.use((req, res) => res.status(404).json({ sucesso: false, mensagem: "Rota não encontrada." }));
app.use((erro, req, res, next) => {
	if (res.headersSent) return next(erro);
	if (erro.type === "entity.parse.failed")
		return res.status(400).json({ sucesso: false, mensagem: "JSON inválido." });
	if (erro.type === "entity.too.large")
		return res.status(413).json({ sucesso: false, mensagem: "Corpo da requisição muito grande." });
	console.error("Falha na requisição:", erro.code || erro.name);
	return res
		.status(500)
		.json({ sucesso: false, mensagem: "Não foi possível concluir a operação." });
});
module.exports = app;
