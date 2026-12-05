
import { pool } from "../../config/database";

export interface HorarioPsicologo {
  id_horario: string;
  dia_semana: number;
  hora_inicio: string;
  hora_fin: string;
  modalidad: string;
  activo: boolean;
}

export async function obtenerMisHorariosBD(
  authId: string
): Promise<{
  id_psicologo: string;
  horarios: HorarioPsicologo[];
} | null> {

  const profesional = await pool.query<{
    id_psicologo: string;
  }>(
    `
    SELECT ps.id_psicologo
    FROM public.psicologos ps
    INNER JOIN public.usuarios u
      ON u.id_persona = ps.id_persona
    WHERE u.auth_id = $1::uuid
      AND u.activo = TRUE
    LIMIT 1
    `,
    [authId]
  );

  const idPsicologo =
    profesional.rows[0]?.id_psicologo;

  if (!idPsicologo) {
    return null;
  }

  const resultado = await pool.query<HorarioPsicologo>(
    `
    SELECT
      id_horario,
      dia_semana,
      hora_inicio::text AS hora_inicio,
      hora_fin::text AS hora_fin,
      modalidad,
      activo
    FROM public.horarios
    WHERE id_psicologo = $1::uuid
    ORDER BY
      dia_semana ASC,
      hora_inicio ASC
    `,
    [idPsicologo]
  );

  return {
    id_psicologo: idPsicologo,
    horarios: resultado.rows
  };
}
