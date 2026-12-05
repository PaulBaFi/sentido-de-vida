
import { pool } from "../../config/database";

export interface HoraDisponible {
  hora_inicio: string;
  hora_fin: string;
}

export async function obtenerDuracionServicioActivo(
  idPsicologo: string,
  idServicio: string
): Promise<number | null> {
  const resultado = await pool.query<{
    duracion_minutos: number;
  }>(
    `
    SELECT s.duracion_minutos
    FROM public.psicologos p
    CROSS JOIN public.servicios s
    WHERE p.id_psicologo = $1::uuid
      AND p.activo = TRUE
      AND s.id_servicio = $2::uuid
      AND s.activo = TRUE
      AND s.duracion_minutos > 0
    `,
    [idPsicologo, idServicio]
  );

  return resultado.rows[0]?.duracion_minutos ?? null;
}

export async function obtenerHorasDisponiblesBD(
  idPsicologo: string,
  fecha: string,
  modalidad: "presencial" | "virtual",
  duracionMinutos: number
): Promise<HoraDisponible[]> {
  const resultado = await pool.query<HoraDisponible>(
    `
    WITH ventanas AS (
      SELECT
        $2::date + h.hora_inicio AS inicio_jornada,
        $2::date + h.hora_fin AS fin_jornada
      FROM public.horarios h
      WHERE h.id_psicologo = $1::uuid
        AND h.activo = TRUE
        AND h.modalidad = $3::varchar
        AND h.dia_semana =
          EXTRACT(ISODOW FROM $2::date)
    ),
    candidatos AS (
      SELECT
        serie.inicio,
        serie.inicio +
          ($4::integer * INTERVAL '1 minute') AS fin
      FROM ventanas v
      CROSS JOIN LATERAL generate_series(
        v.inicio_jornada,
        v.fin_jornada -
          ($4::integer * INTERVAL '1 minute'),
        INTERVAL '15 minutes'
      ) AS serie(inicio)
    )
    SELECT DISTINCT
      TO_CHAR(c.inicio, 'HH24:MI') AS hora_inicio,
      TO_CHAR(c.fin, 'HH24:MI') AS hora_fin
    FROM candidatos c
    WHERE
      -- No ofrecer horas pasadas
      c.inicio > (
        NOW() AT TIME ZONE 'America/Lima'
      )

      -- Excluir bloqueos del psicólogo
      AND NOT EXISTS (
        SELECT 1
        FROM public.bloqueos_horarios b
        WHERE b.id_psicologo = $1::uuid
          AND (
            b.fecha_inicio + b.hora_inicio
          ) < c.fin
          AND (
            b.fecha_fin + b.hora_fin
          ) > c.inicio
      )

      -- Excluir citas que mantienen ocupado el horario
      AND NOT EXISTS (
        SELECT 1
        FROM public.citas ci
        WHERE ci.id_psicologo = $1::uuid
          AND ci.fecha_cita = $2::date
          AND ci.estado_cita NOT IN (
            'cancelada',
            'rechazada',
            'vencida',
            'atendida',
            'no_asistio'
          )
          AND (
            ci.fecha_cita + ci.hora_inicio
          ) < c.fin
          AND (
            ci.fecha_cita + ci.hora_fin
          ) > c.inicio
      )
    ORDER BY hora_inicio, hora_fin
    `,
    [
      idPsicologo,
      fecha,
      modalidad,
      duracionMinutos
    ]
  );

  return resultado.rows;
}
