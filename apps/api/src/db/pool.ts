// src/db/pool.js
// Pool de conexões com o PostgreSQL. Reaproveitado por todos os controllers.

const { Pool } = require("pg");
require("dotenv").config();

const pool = new Pool({
	...(process.env.DATABASE_URL ? { connectionString: process.env.DATABASE_URL } : {}),
	host: process.env.DB_HOST || "localhost",
	port: process.env.DB_PORT || 5432,
	user: process.env.DB_USER || "postgres",
	password: process.env.DB_PASSWORD,
	database: process.env.DB_NAME || "crm_imobiliario",
	...(process.env.DB_SSL === "true"
		? {
				ssl: {
					rejectUnauthorized: true,
					...(process.env.DB_SSL_CA ? { ca: process.env.DB_SSL_CA.replace(/\\n/g, "\n") } : {}),
				},
			}
		: {}),
	max: 10, // conexões simultâneas no pool
	idleTimeoutMillis: 30000,
	connectionTimeoutMillis: 5000,
	statement_timeout: 15000,
});

pool.on("error", (err) => {
	console.error("Erro inesperado no pool do PostgreSQL:", err);
});

module.exports = pool;
