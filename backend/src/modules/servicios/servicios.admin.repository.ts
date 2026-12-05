
import { pool } from "../../config/database";

export interface ServicioAdministrativo {
  id_servicio: string;
  nombre: string;
  descripcion: string | null;
  duracion_minutos: number;
  tarifa: string;
  activo: boolean;
}

export async function listarServiciosAdminBD():
  Promise<ServicioAdministrativo[]> {

  const resultado =
    await pool.query<ServicioAdministrativo>(
      `
      SELECT
        id_servicio,
        nombre,
        descripcion,
        duracion_minutos,
        tarifa::text AS tarifa,
        activo
      FROM public.servicios
      ORDER BY activo DESC, nombre ASC
      LIMIT 100
      `
    );

  return resultado.rows;
}
