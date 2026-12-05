
import { pool } from "../../config/database";

export interface NuevoHorario {
  id_psicologo: string;
  dia_semana: number;
  hora_inicio: string;
  hora_fin: string;
  modalidad: "presencial" | "virtual";
}

export type CambiosHorario = Partial<
  Omit<NuevoHorario, "id_psicologo"> & {
    activo: boolean;
  }
>;

export interface Horario extends NuevoHorario {
  id_horario: string;
  activo: boolean;
}

// Catálogo público: solo psicólogos y horarios activos
export async function listarHorariosPublicos(
  idPsicologo: string
) {
  const resultado = await pool.query<Horario>(
    `
    SELECT h.*
    FROM public.horarios h
    INNER JOIN public.psicologos p
      ON p.id_psicologo = h.id_psicologo
    WHERE h.id_psicologo = $1::uuid
      AND h.activo = TRUE
      AND p.activo = TRUE
    ORDER BY h.dia_semana, h.hora_inicio
    `,
    [idPsicologo]
  );

  return resultado.rows;
}

// Administración: incluye horarios inactivos
export async function listarHorariosAdministracion(
  idPsicologo: string
) {
  const resultado = await pool.query<Horario>(
    `
    SELECT *
    FROM public.horarios
    WHERE id_psicologo = $1::uuid
    ORDER BY dia_semana, hora_inicio
    `,
    [idPsicologo]
  );

  return resultado.rows;
}

export async function buscarHorarioPorId(
  idHorario: string
) {
  const resultado = await pool.query<Horario>(
    `
    SELECT *
    FROM public.horarios
    WHERE id_horario = $1::uuid
    `,
    [idHorario]
  );

  return resultado.rows[0] ?? null;
}

export async function insertarHorario(
  datos: NuevoHorario
) {
  const resultado = await pool.query<Horario>(
    `
    INSERT INTO public.horarios (
      id_psicologo,
      dia_semana,
      hora_inicio,
      hora_fin,
      modalidad,
      activo
    )
    VALUES (
      $1::uuid,
      $2::smallint,
      $3::time,
      $4::time,
      $5::varchar,
      TRUE
    )
    RETURNING *
    `,
    [
      datos.id_psicologo,
      datos.dia_semana,
      datos.hora_inicio,
      datos.hora_fin,
      datos.modalidad
    ]
  );

  return resultado.rows[0];
}

export async function actualizarHorarioPorId(
  idHorario: string,
  datos: CambiosHorario
) {
  const tipos = {
    dia_semana: "smallint",
    hora_inicio: "time",
    hora_fin: "time",
    modalidad: "varchar",
    activo: "boolean"
  } as const;

  const campos = (
    Object.keys(tipos) as Array<keyof typeof tipos>
  ).filter(campo => datos[campo] !== undefined);

  const asignaciones = campos.map(
    (campo, indice) =>
      `${campo} = $${indice + 2}::${tipos[campo]}`
  );

  const valores = campos.map(campo => datos[campo]);

  const resultado = await pool.query<Horario>(
    `
    UPDATE public.horarios
    SET
      ${asignaciones.join(", ")},
      fecha_modificacion = NOW()
    WHERE id_horario = $1::uuid
    RETURNING *
    `,
    [idHorario, ...valores]
  );

  return resultado.rows[0] ?? null;
}
