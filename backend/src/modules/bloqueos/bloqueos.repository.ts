
import { pool } from "../../config/database";

export interface NuevoBloqueo {
  id_psicologo: string;
  fecha_inicio: string;
  hora_inicio: string;
  fecha_fin: string;
  hora_fin: string;
  tipo_bloqueo: string;
  motivo: string | null;
}

export async function registrarBloqueoBD(
  datos: NuevoBloqueo
) {
  const resultado = await pool.query(
    `
    INSERT INTO public.bloqueos_horarios (
      id_psicologo,
      fecha_inicio,
      hora_inicio,
      fecha_fin,
      hora_fin,
      tipo_bloqueo,
      motivo
    )
    VALUES (
      $1::uuid,
      $2::date,
      $3::time,
      $4::date,
      $5::time,
      $6::varchar,
      $7::text
    )
    RETURNING *
    `,
    [
      datos.id_psicologo,
      datos.fecha_inicio,
      datos.hora_inicio,
      datos.fecha_fin,
      datos.hora_fin,
      datos.tipo_bloqueo,
      datos.motivo
    ]
  );

  return resultado.rows[0];
}

export async function listarBloqueosBD(
  idPsicologo: string
) {
  const resultado = await pool.query(
    `
    SELECT
      id_bloqueo,
      id_psicologo,
      fecha_inicio,
      hora_inicio,
      fecha_fin,
      hora_fin,
      tipo_bloqueo,
      motivo,
      fecha_registro
    FROM public.bloqueos_horarios
    WHERE id_psicologo = $1::uuid
    ORDER BY fecha_inicio, hora_inicio
    `,
    [idPsicologo]
  );

  return resultado.rows;
}
