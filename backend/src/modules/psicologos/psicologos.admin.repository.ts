
import { pool } from "../../config/database";

export interface PsicologoAdministrativo {
  id_psicologo: string;
  nombres: string;
  apellido_paterno: string;
  apellido_materno: string;
  numero_colegiatura: string;
  especialidad: string;
  numero_rne: string | null;
  formacion_academica: string | null;
  descripcion_profesional: string | null;
  foto_perfil_url: string | null;
  activo: boolean;
}

export async function listarPsicologosAdminBD():
  Promise<PsicologoAdministrativo[]> {

  const resultado =
    await pool.query<PsicologoAdministrativo>(
      `
      SELECT
        ps.id_psicologo,
        p.nombres,
        p.apellido_paterno,
        p.apellido_materno,
        ps.numero_colegiatura,
        ps.especialidad,
        ps.numero_rne,
        ps.formacion_academica,
        ps.descripcion_profesional,
        ps.foto_perfil_url,
        ps.activo

      FROM public.psicologos ps

      INNER JOIN public.personas p
        ON p.id_persona = ps.id_persona

      ORDER BY
        ps.activo DESC,
        p.apellido_paterno ASC,
        p.nombres ASC

      LIMIT 100
      `
    );

  return resultado.rows;
}
