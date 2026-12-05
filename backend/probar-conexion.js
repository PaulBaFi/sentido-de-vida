
require("dotenv").config();

const { Client } = require("pg");

const client = new Client({
  connectionString: process.env.DATABASE_URL,
  connectionTimeoutMillis: 10000,
});

async function probarConexion() {
  try {
    await client.connect();

    const resultado = await client.query(`
      SELECT
        current_database() AS base_de_datos,
        CURRENT_TIMESTAMP AS fecha_conexion;
    `);

    const datos = resultado.rows[0];

    console.log("✅ Conexión exitosa a Supabase");
    console.log("Base de datos:", datos.base_de_datos);

    console.log(
      "Fecha de conexión:",
      new Date(datos.fecha_conexion).toLocaleString(
        "es-PE",
        { timeZone: "America/Lima" }
      )
    );

  } catch (error) {
    console.error(
      "❌ Error de conexión:",
      error.message
    );
    process.exitCode = 1;

  } finally {
    await client.end().catch(() => {});
  }
}

probarConexion();
