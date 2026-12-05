
import type { PoolClient } from "pg";
import { pool } from "../../config/database";

interface OpcionesVencimiento {
  conexion?: PoolClient;
  idCita?: string;
}

interface ResultadoVencimientos {
  reservas_vencidas: number;
  correcciones_vencidas: number;
  total: number;
}

export async function ejecutarVencimientosBD(
  opciones: OpcionesVencimiento = {}
): Promise<ResultadoVencimientos> {

  const conexion = opciones.conexion ?? pool;

  const resultado =
    await conexion.query<ResultadoVencimientos>(
      `
      SELECT
        reservas_vencidas,
        correcciones_vencidas,
        total
      FROM public.procesar_vencimientos_citas(
        $1::uuid
      )
      `,
      [opciones.idCita ?? null]
    );

  return resultado.rows[0];
}
