
import { pool } from "../../config/database";

export interface PsicologoPublico {
  id_psicologo: string;
  nombres: string;
  apellido_paterno: string;
  apellido_materno: string | null;
  numero_colegiatura: string;
  especialidad: string | null;
  formacion_academica: string | null;
  descripcion_profesional: string | null;
  foto_perfil_url: string | null;
}

const camposPublicos = `
  ps.id_psicologo,
  p.nombres,
  p.apellido_paterno,
  p.apellido_materno,
  ps.numero_colegiatura,
  ps.especialidad,
  ps.formacion_academica,
  ps.descripcion_profesional,
  ps.foto_perfil_url
`;

export async function listarPsicologos() {
  const resultado = await pool.query<PsicologoPublico>(
    `
    SELECT ${camposPublicos}
    FROM public.psicologos ps
    INNER JOIN public.personas p
      ON p.id_persona = ps.id_persona
    WHERE ps.activo = TRUE
    ORDER BY p.apellido_paterno, p.nombres
    `
  );

  return resultado.rows;
}

export async function buscarPsicologoPorId(
  idPsicologo: string
) {
  const resultado = await pool.query<PsicologoPublico>(
    `
    SELECT ${camposPublicos}
    FROM public.psicologos ps
    INNER JOIN public.personas p
      ON p.id_persona = ps.id_persona
    WHERE ps.id_psicologo = $1
      AND ps.activo = TRUE
    `,
    [idPsicologo]
  );

  return resultado.rows[0] ?? null;
}


export interface DatosRegistroPsicologo {
  id_persona: string;
  numero_colegiatura: string;
  especialidad: string | null;
}


export async function registrarPsicologo(
  datos: DatosRegistroPsicologo
) {
  const resultado = await pool.query(
    `
    INSERT INTO public.psicologos (
      id_persona,
      numero_colegiatura,
      especialidad,
      activo
    )
    SELECT
      $1::uuid,
      $2::varchar,
      $3::varchar,
      FALSE
    WHERE EXISTS (
      SELECT 1
      FROM public.usuarios u
      INNER JOIN public.usuario_roles ur
        ON ur.id_usuario = u.id_usuario
      INNER JOIN public.roles r
        ON r.id_rol = ur.id_rol
      WHERE u.id_persona = $1::uuid
        AND u.activo = TRUE
        AND r.activo = TRUE
        AND r.nombre = 'psicologo'
    )
    AND NOT EXISTS (
      SELECT 1
      FROM public.psicologos ps
      WHERE ps.id_persona = $1::uuid
         OR ps.numero_colegiatura = $2::varchar
    )
    ON CONFLICT DO NOTHING
    RETURNING
      id_psicologo,
      id_persona,
      numero_colegiatura,
      especialidad,
      activo,
      fecha_registro
    `,
    [
      datos.id_persona,
      datos.numero_colegiatura,
      datos.especialidad
    ]
  );

  return resultado.rows[0] ?? null;
}


export const camposEditablesPsicologo = [
  "especialidad",
  "numero_rne",
  "fecha_inicio_profesional",
  "fecha_ingreso_centro",
  "formacion_academica",
  "descripcion_profesional"
] as const;

export type DatosActualizacionPsicologo = Partial<
  Record<
    typeof camposEditablesPsicologo[number],
    string | null
  >
>;

export async function actualizarPsicologo(
  idPsicologo: string,
  datos: DatosActualizacionPsicologo
) {
  const campos = camposEditablesPsicologo.filter(
    campo => datos[campo] !== undefined
  );

  if (campos.length === 0) {
    return null;
  }

  const valores = campos.map(campo => datos[campo]);

  const asignaciones = campos.map(
    (campo, indice) => `${campo} = $${indice + 2}`
  );

  const resultado = await pool.query(
    `
    UPDATE public.psicologos
    SET
      ${asignaciones.join(", ")},
      fecha_modificacion = NOW()
    WHERE id_psicologo = $1::uuid
    RETURNING
      id_psicologo,
      id_persona,
      numero_colegiatura,
      numero_rne,
      especialidad,
      fecha_inicio_profesional,
      fecha_ingreso_centro,
      formacion_academica,
      descripcion_profesional,
      activo,
      fecha_modificacion
    `,
    [idPsicologo, ...valores]
  );

  return resultado.rows[0] ?? null;
}


export async function cambiarEstadoPsicologo(
  idPsicologo: string,
  activo: boolean
) {
  const resultado = await pool.query(
    `
    UPDATE public.psicologos AS ps
    SET
      activo = $2::boolean,
      fecha_modificacion = NOW()
    WHERE ps.id_psicologo = $1::uuid
      AND (
        $2::boolean = FALSE
        OR (
          ps.numero_colegiatura NOT ILIKE 'TEST-%'
          AND EXISTS (
            SELECT 1
            FROM public.usuarios u
            INNER JOIN public.usuario_roles ur
              ON ur.id_usuario = u.id_usuario
            INNER JOIN public.roles r
              ON r.id_rol = ur.id_rol
            WHERE u.id_persona = ps.id_persona
              AND u.activo = TRUE
              AND r.activo = TRUE
              AND r.nombre = 'psicologo'
          )
        )
      )
    RETURNING
      id_psicologo,
      id_persona,
      numero_colegiatura,
      especialidad,
      activo,
      fecha_modificacion
    `,
    [idPsicologo, activo]
  );

  return resultado.rows[0] ?? null;
}


export async function guardarCurriculumPsicologo(
  idPsicologo: string,
  ruta: string
) {
  const resultado = await pool.query(
    `
    UPDATE public.psicologos
    SET
      curriculum_path = $2,
      fecha_modificacion = NOW()
    WHERE id_psicologo = $1::uuid
      AND curriculum_path IS NULL
    RETURNING
      id_psicologo,
      curriculum_path,
      fecha_modificacion
    `,
    [idPsicologo, ruta]
  );

  return resultado.rows[0] ?? null;
}


export async function obtenerRutaCurriculum(
  idPsicologo: string
): Promise<string | null> {
  const resultado = await pool.query<{
    curriculum_path: string | null
  }>(
    `
    SELECT curriculum_path
    FROM public.psicologos
    WHERE id_psicologo = $1::uuid
    `,
    [idPsicologo]
  );

  return resultado.rows[0]?.curriculum_path ?? null;
}


export interface NuevaCertificacion {
  id_psicologo: string;
  nombre_certificacion: string;
  institucion_emisora: string;
  fecha_emision: string | null;
  archivo_path: string;
}

export async function existePerfilPsicologo(
  idPsicologo: string
): Promise<boolean> {
  const resultado = await pool.query(
    `SELECT EXISTS (
       SELECT 1
       FROM public.psicologos
       WHERE id_psicologo = $1::uuid
     ) AS existe`,
    [idPsicologo]
  );

  return resultado.rows[0].existe === true;
}

export async function guardarCertificacion(
  datos: NuevaCertificacion
) {
  const resultado = await pool.query(
    `
    INSERT INTO public.certificaciones_psicologos (
      id_psicologo,
      nombre_certificacion,
      institucion_emisora,
      fecha_emision,
      archivo_path,
      verificado
    )
    VALUES (
      $1::uuid,
      $2::varchar,
      $3::varchar,
      $4::date,
      $5::text,
      FALSE
    )
    RETURNING
      id_certificacion,
      id_psicologo,
      nombre_certificacion,
      institucion_emisora,
      fecha_emision,
      archivo_path,
      verificado,
      fecha_registro
    `,
    [
      datos.id_psicologo,
      datos.nombre_certificacion,
      datos.institucion_emisora,
      datos.fecha_emision,
      datos.archivo_path
    ]
  );

  return resultado.rows[0];
}


export async function listarCertificacionesPsicologo(
  idPsicologo: string
) {
  const resultado = await pool.query(
    `
    SELECT
      id_certificacion,
      id_psicologo,
      nombre_certificacion,
      institucion_emisora,
      fecha_emision,
      archivo_path,
      verificado,
      fecha_registro
    FROM public.certificaciones_psicologos
    WHERE id_psicologo = $1::uuid
    ORDER BY fecha_registro DESC
    `,
    [idPsicologo]
  );

  return resultado.rows;
}


export async function obtenerRutaCertificacion(
  idPsicologo: string,
  idCertificacion: string
): Promise<string | null> {
  const resultado = await pool.query<{
    archivo_path: string;
  }>(
    `
    SELECT archivo_path
    FROM public.certificaciones_psicologos
    WHERE id_psicologo = $1::uuid
      AND id_certificacion = $2::uuid
    `,
    [idPsicologo, idCertificacion]
  );

  return resultado.rows[0]?.archivo_path ?? null;
}


export async function cambiarVerificacionCertificacion(
  idPsicologo: string,
  idCertificacion: string,
  verificado: boolean
) {
  const resultado = await pool.query(
    `
    UPDATE public.certificaciones_psicologos AS c
    SET
      verificado = $3::boolean,
      fecha_modificacion = NOW()
    FROM public.psicologos AS p
    WHERE c.id_psicologo = p.id_psicologo
      AND c.id_psicologo = $1::uuid
      AND c.id_certificacion = $2::uuid
      AND (
        $3::boolean = FALSE
        OR (
          p.numero_colegiatura NOT ILIKE 'TEST-%'
          AND c.nombre_certificacion NOT ILIKE '%prueba%'
          AND c.institucion_emisora NOT ILIKE '%prueba%'
        )
      )
    RETURNING
      c.id_certificacion,
      c.id_psicologo,
      c.nombre_certificacion,
      c.institucion_emisora,
      c.verificado,
      c.fecha_modificacion
    `,
    [idPsicologo, idCertificacion, verificado]
  );

  return resultado.rows[0] ?? null;
}


export async function guardarFotoPsicologo(
  idPsicologo: string,
  fotoUrl: string
) {
  const resultado = await pool.query(
    `
    UPDATE public.psicologos
    SET
      foto_perfil_url = $2::text,
      fecha_modificacion = NOW()
    WHERE id_psicologo = $1::uuid
      AND foto_perfil_url IS NULL
    RETURNING
      id_psicologo,
      foto_perfil_url,
      activo,
      fecha_modificacion
    `,
    [idPsicologo, fotoUrl]
  );

  return resultado.rows[0] ?? null;
}

