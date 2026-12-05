
import { pool } from "../../config/database";

export interface CitaAgendaPsicologo {
  id_cita: string;
  fecha_cita: string;
  hora_inicio: string;
  hora_fin: string;
  modalidad: string;
  estado_cita: string;
  servicio: string;
  paciente: string;
}

export async function obtenerPsicologoPorAuthIdBD(
  authId: string
): Promise<string | null> {
  const resultado = await pool.query<{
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

  return resultado.rows[0]?.id_psicologo ?? null;
}

export async function listarAgendaPsicologoBD(
  idPsicologo: string,
  fecha?: string
): Promise<CitaAgendaPsicologo[]> {
  const resultado = await pool.query<CitaAgendaPsicologo>(
    `
    SELECT
      c.id_cita,
      c.fecha_cita::text AS fecha_cita,
      c.hora_inicio::text AS hora_inicio,
      c.hora_fin::text AS hora_fin,
      c.modalidad,
      c.estado_cita,

      COALESCE(s.nombre, 'Servicio no disponible')
        AS servicio,

      TRIM(
        CONCAT_WS(
          ' ',
          p.nombres,
          p.apellido_paterno,
          p.apellido_materno
        )
      ) AS paciente

    FROM public.citas c

    LEFT JOIN public.servicios s
      ON s.id_servicio = c.id_servicio

    LEFT JOIN public.pacientes pa
      ON pa.id_paciente = c.id_paciente

    LEFT JOIN public.personas p
      ON p.id_persona = pa.id_persona

    WHERE c.id_psicologo = $1::uuid
      AND (
        $2::date IS NULL
        OR c.fecha_cita = $2::date
      )

    ORDER BY
      c.fecha_cita DESC,
      c.hora_inicio DESC

    LIMIT 100
    `,
    [idPsicologo, fecha || null]
  );

  return resultado.rows;
}
