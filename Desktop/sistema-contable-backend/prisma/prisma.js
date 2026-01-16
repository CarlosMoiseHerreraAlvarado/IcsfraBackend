require("dotenv").config();

const mariadb = require("mariadb");
const { PrismaClient } = require("@prisma/client");
const { PrismaMariaDb } = require("@prisma/adapter-mariadb");

if (!process.env.DATABASE_URL) {
  throw new Error("DATABASE_URL no está definida en .env");
}

const u = new URL(process.env.DATABASE_URL);

const pool = mariadb.createPool({
  host: u.hostname,
  port: Number(u.port || 3306),
  user: decodeURIComponent(u.username || "root"),
  password: decodeURIComponent(u.password || ""),
  database: u.pathname.replace("/", ""),
  connectionLimit: 5,
});

const adapter = new PrismaMariaDb(pool);

const prisma = new PrismaClient({ adapter });

module.exports = { prisma };
