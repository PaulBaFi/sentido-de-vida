
import { pool } from "../../config/database";

export interface SolicitudReprogramacionPaciente {
  id_reprogramacion: string;
  id_cita: string;

  fecha_anterior: string;
  hora_inicio_anterior: string;
  hora_fin_anterior: string;

  fecha_nueva: string;
  hora_inicio_nueva: string;
  hora_fin_nueva: string;

  motivo: string | null;
  motivo_resolucion: string | null;

  estado: string;
  origen_solicitud: string;

  fecha_registro: string;
  fecha_resolucion: string | null;

  estado_cita: string;
  fecha_cita_actual: string;
  hora_inicio_actual: string;

  servicio: string;
  psicologo: string;
}

export async function listarMisReprogramacionesBD(
  authId: string
): Promise<SolicitudReprogramacionPaciente[]> {
  const resultado =
    await pool.query<SolicitudReprogramacionPaciente>(
      `
      SELECT
        r.id_reprogramacion,
        r.id_cita,

        r.fecha_anterior::text AS fecha_anterior,
        r.hora_inicio_anterior::text
          AS hora_inicio_anterior,
        r.hora_fin_anterior::text
          AS hora_fin_anterior,

        r.fecha_nueva::text AS fecha_nueva,
        r.hora_inicio_nueva::text
          AS hora_inicio_nueva,
        r.hora_fin_nueva::text
          AS hora_fin_nueva,

        r.motivo,
        r.motivo_resolucion,
        r.estado,
        r.origen_solicitud,
        r.fecha_registro,
        r.fecha_resolucion,

        c.estado_cita,
        c.fecha_cita::text AS fecha_cita_actual,
        c.hora_inicio::text AS hora_inicio_actual,

        s.nombre AS servicio,

        CONCAT_WS(
          ' ',
          persona_psicologo.nombres,
          persona_psicologo.apellido_paterno,
          persona_psicologo.apellido_materno
        ) AS psicologo

      FROM public.reprogramaciones_citas r

      INNER JOIN public.citas c
        ON c.id_cita = r.id_cita

      INNER JOIN public.pacientes pa
        ON pa.id_paciente = c.id_paciente

      INNER JOIN public.usuarios u
        ON u.id_persona = pa.id_persona

      INNER JOIN public.servicios s
        ON s.id_servicio = c.id_servicio

      INNER JOIN public.psicologos ps
        ON ps.id_psicologo = c.id_psicologo

      INNER JOIN public.personas persona_psicologo
        ON persona_psicologo.id_persona = ps.id_persona

      WHERE u.auth_id = $1::uuid
        AND u.activo = TRUE
        AND pa.activo = TRUE

      ORDER BY
        r.fecha_registro DESC,
        r.id_reprogramacion DESC

      LIMIT 100
      `,
      [authId]
    );

  return resultado.rows;
}
