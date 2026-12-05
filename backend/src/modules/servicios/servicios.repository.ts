
import { pool } from "../../config/database";

export interface NuevoServicio {
  nombre: string;
  descripcion: string | null;
  duracion_minutos: number;
  tarifa: string;
}

export type CambiosServicio = Partial<
  NuevoServicio & { activo: boolean }
>;

// Consultar únicamente servicios activos
export async function listarServiciosActivos() {
  const resultado = await pool.query(`
    SELECT
      id_servicio,
      nombre,
      descripcion,
      duracion_minutos,
      tarifa,
      activo
    FROM public.servicios
    WHERE activo = TRUE
    ORDER BY nombre
  `);

  return resultado.rows;
}

// Registrar un nuevo servicio
export async function insertarServicio(
  datos: NuevoServicio
) {
  const resultado = await pool.query(
    `
    INSERT INTO public.servicios (
      nombre,
      descripcion,
      duracion_minutos,
      tarifa
    )
    VALUES (
      $1::varchar,
      $2::text,
      $3::integer,
      $4::numeric
    )
    RETURNING *
    `,
    [
      datos.nombre,
      datos.descripcion,
      datos.duracion_minutos,
      datos.tarifa
    ]
  );

  return resultado.rows[0];
}

// Actualizar únicamente campos permitidos
export async function actualizarServicioPorId(
  idServicio: string,
  datos: CambiosServicio
) {
  const tipos = {
    nombre: "varchar",
    descripcion: "text",
    duracion_minutos: "integer",
    tarifa: "numeric",
    activo: "boolean"
  } as const;

  const campos = (
    Object.keys(tipos) as Array<keyof typeof tipos>
  ).filter(campo => datos[campo] !== undefined);

  if (campos.length === 0) {
    return null;
  }

  const asignaciones = campos.map(
    (campo, indice) =>
      `${campo} = $${indice + 2}::${tipos[campo]}`
  );

  const valores = campos.map(campo => datos[campo]);

  const resultado = await pool.query(
    `
    UPDATE public.servicios
    SET
      ${asignaciones.join(", ")},
      fecha_modificacion = NOW()
    WHERE id_servicio = $1::uuid
    RETURNING *
    `,
    [idServicio, ...valores]
  );

  return resultado.rows[0] ?? null;
}
