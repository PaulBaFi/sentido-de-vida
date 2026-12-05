
import type { PoolClient } from "pg";
import { pool } from "../../config/database";

export class ErrorRevisionPsicologo extends Error {
  constructor(
    public readonly estadoHTTP: number,
    message: string
  ) {
    super(message);
    this.name = "ErrorRevisionPsicologo";
  }
}

interface FilaRequisitos {
  id_psicologo: string;
  activo: boolean;
  numero_colegiatura: string;
  especialidad: string | null;
  formacion_academica: string | null;
  descripcion_profesional: string | null;
  curriculum_path: string | null;
  foto_perfil_url: string | null;
  dni: string | null;
  usuario_activo: boolean;
  paciente_activo: boolean;
  tiene_rol_psicologo: boolean;
  total_certificaciones: number;
  certificaciones_verificadas: number;
}

export interface RequisitosPsicologo {
  id_psicologo: string;
  activo: boolean;
  total_certificaciones: number;
  certificaciones_verificadas: number;
  certificaciones_pendientes: number;
  cv_registrado: boolean;
  foto_registrada: boolean;
  faltantes: string[];
  puede_activar: boolean;
}

const SQL_REQUISITOS = `
  SELECT
    ps.id_psicologo,
    ps.activo,
    ps.numero_colegiatura,
    ps.especialidad,
    ps.formacion_academica,
    ps.descripcion_profesional,
    ps.curriculum_path,
    ps.foto_perfil_url,
    p.dni,

    COALESCE(u.activo, FALSE) AS usuario_activo,

    EXISTS (
      SELECT 1
      FROM public.pacientes pa
      WHERE pa.id_persona = ps.id_persona
        AND pa.activo = TRUE
    ) AS paciente_activo,

    EXISTS (
      SELECT 1
      FROM public.usuario_roles ur
      INNER JOIN public.roles r
        ON r.id_rol = ur.id_rol
      WHERE ur.id_usuario = u.id_usuario
        AND r.nombre = 'psicologo'
        AND r.activo = TRUE
    ) AS tiene_rol_psicologo,

    (
      SELECT COUNT(*)::integer
      FROM public.certificaciones_psicologos c
      WHERE c.id_psicologo = ps.id_psicologo
    ) AS total_certificaciones,

    (
      SELECT COUNT(*)::integer
      FROM public.certificaciones_psicologos c
      WHERE c.id_psicologo = ps.id_psicologo
        AND c.verificado = TRUE
        AND NULLIF(
          BTRIM(c.archivo_path),
          ''
        ) IS NOT NULL
    ) AS certificaciones_verificadas

  FROM public.psicologos ps
  INNER JOIN public.personas p
    ON p.id_persona = ps.id_persona
  LEFT JOIN public.usuarios u
    ON u.id_persona = ps.id_persona

  WHERE ps.id_psicologo = $1::uuid
  LIMIT 1
`;

function textoRegistrado(
  valor: string | null
): boolean {
  return Boolean(valor?.trim());
}

function evaluarRequisitos(
  fila: FilaRequisitos
): RequisitosPsicologo {
  const faltantes: string[] = [];

  if (!fila.usuario_activo) {
    faltantes.push("Cuenta de usuario activa");
  }

  if (
    !fila.dni ||
    !/^[0-9]{8}$/.test(fila.dni)
  ) {
    faltantes.push("DNI registrado");
  }

  if (!fila.paciente_activo) {
    faltantes.push("Ficha de paciente activa");
  }

  if (!fila.tiene_rol_psicologo) {
    faltantes.push("Rol Psicólogo asignado");
  }

  if (!textoRegistrado(fila.numero_colegiatura)) {
    faltantes.push("Número de colegiatura");
  } else if (
    /^TEST[-_]/i.test(fila.numero_colegiatura.trim())
  ) {
    faltantes.push(
      "Reemplazar la colegiatura de prueba"
    );
  }

  if (!textoRegistrado(fila.especialidad)) {
    faltantes.push("Especialidad profesional");
  }

  if (!textoRegistrado(fila.formacion_academica)) {
    faltantes.push("Formación académica");
  }

  if (!textoRegistrado(fila.descripcion_profesional)) {
    faltantes.push("Presentación profesional");
  }

  const cvRegistrado =
    textoRegistrado(fila.curriculum_path);

  const fotoRegistrada =
    textoRegistrado(fila.foto_perfil_url);

  if (!cvRegistrado) {
    faltantes.push("Curriculum vitae");
  }

  if (!fotoRegistrada) {
    faltantes.push("Fotografía profesional");
  }

  const total = fila.total_certificaciones;
  const verificadas =
    fila.certificaciones_verificadas;

  if (total < 1) {
    faltantes.push(
      "Al menos una certificación documentada"
    );
  } else if (verificadas !== total) {
    faltantes.push(
      "Todas las certificaciones deben estar verificadas"
    );
  }

  return {
    id_psicologo: fila.id_psicologo,
    activo: fila.activo,
    total_certificaciones: total,
    certificaciones_verificadas: verificadas,
    certificaciones_pendientes:
      total - verificadas,
    cv_registrado: cvRegistrado,
    foto_registrada: fotoRegistrada,
    faltantes,
    puede_activar: faltantes.length === 0
  };
}

async function consultarConCliente(
  cliente: PoolClient,
  idPsicologo: string
): Promise<RequisitosPsicologo | null> {
  const resultado =
    await cliente.query<FilaRequisitos>(
      SQL_REQUISITOS,
      [idPsicologo]
    );

  const fila = resultado.rows[0];

  return fila ? evaluarRequisitos(fila) : null;
}

export async function consultarRequisitosPsicologoBD(
  idPsicologo: string
): Promise<RequisitosPsicologo | null> {
  const resultado =
    await pool.query<FilaRequisitos>(
      SQL_REQUISITOS,
      [idPsicologo]
    );

  const fila = resultado.rows[0];

  return fila ? evaluarRequisitos(fila) : null;
}

export async function cambiarHabilitacionPsicologoBD(
  idPsicologo: string,
  activo: boolean
): Promise<{
  id_psicologo: string;
  activo: boolean;
}> {
  const cliente = await pool.connect();

  try {
    await cliente.query("BEGIN");

    await cliente.query(
      "SELECT pg_advisory_xact_lock(2026, 20)"
    );

    const actual = await cliente.query<{
      activo: boolean;
    }>(
      `
      SELECT activo
      FROM public.psicologos
      WHERE id_psicologo = $1::uuid
      FOR UPDATE
      `,
      [idPsicologo]
    );

    if (!actual.rows[0]) {
      throw new ErrorRevisionPsicologo(
        404,
        "Psicólogo no encontrado"
      );
    }

    if (actual.rows[0].activo === activo) {
      throw new ErrorRevisionPsicologo(
        409,
        activo
          ? "El psicólogo ya está activo"
          : "El psicólogo ya está inactivo"
      );
    }

    if (activo) {
      const requisitos =
        await consultarConCliente(
          cliente,
          idPsicologo
        );

      if (!requisitos?.puede_activar) {
        throw new ErrorRevisionPsicologo(
          409,
          "No se puede habilitar al psicólogo: " +
          (requisitos?.faltantes.join("; ") ??
            "perfil no disponible")
        );
      }

    } else {
      // No desactivar con citas futuras
      // que todavía bloquean horarios.

      const pendientes = await cliente.query<{
        total: number;
      }>(
        `
        SELECT COUNT(*)::integer AS total
        FROM public.citas
        WHERE id_psicologo = $1::uuid
          AND estado_cita IN (
            'pendiente_pago',
            'pendiente_revision',
            'confirmada'
          )
          AND (
            fecha_cita + hora_fin
          ) > (
            NOW() AT TIME ZONE 'America/Lima'
          )
        `,
        [idPsicologo]
      );

      if ((pendientes.rows[0]?.total ?? 0) > 0) {
        throw new ErrorRevisionPsicologo(
          409,
          "El profesional tiene citas futuras pendientes. Debes resolverlas antes de desactivarlo."
        );
      }
    }

    const resultado = await cliente.query<{
      id_psicologo: string;
      activo: boolean;
    }>(
      `
      UPDATE public.psicologos
      SET activo = $2::boolean
      WHERE id_psicologo = $1::uuid
      RETURNING id_psicologo, activo
      `,
      [idPsicologo, activo]
    );

    await cliente.query("COMMIT");

    return resultado.rows[0];

  } catch (error) {
    await cliente.query("ROLLBACK");
    throw error;

  } finally {
    cliente.release();
  }
}

export async function verificarCertificadoAdminBD(
  idPsicologo: string,
  idCertificacion: string,
  verificado: boolean
) {
  const cliente = await pool.connect();

  try {
    await cliente.query("BEGIN");

    const profesional = await cliente.query<{
      activo: boolean;
    }>(
      `
      SELECT activo
      FROM public.psicologos
      WHERE id_psicologo = $1::uuid
      FOR UPDATE
      `,
      [idPsicologo]
    );

    if (!profesional.rows[0]) {
      throw new ErrorRevisionPsicologo(
        404,
        "Psicólogo no encontrado"
      );
    }

    if (profesional.rows[0].activo) {
      throw new ErrorRevisionPsicologo(
        409,
        "Desactiva el perfil antes de modificar la verificación documental"
      );
    }

    const resultado = await cliente.query<{
      id_certificacion: string;
      nombre_certificacion: string;
      verificado: boolean;
    }>(
      `
      UPDATE public.certificaciones_psicologos
      SET verificado = $3::boolean
      WHERE id_psicologo = $1::uuid
        AND id_certificacion = $2::uuid
        AND (
          $3::boolean = FALSE
          OR NULLIF(
            BTRIM(archivo_path),
            ''
          ) IS NOT NULL
        )
      RETURNING
        id_certificacion,
        nombre_certificacion,
        verificado
      `,
      [idPsicologo, idCertificacion, verificado]
    );

    if (!resultado.rows[0]) {
      throw new ErrorRevisionPsicologo(
        409,
        "Certificación inexistente o sin documento adjunto"
      );
    }

    await cliente.query("COMMIT");

    return resultado.rows[0];

  } catch (error) {
    await cliente.query("ROLLBACK");
    throw error;

  } finally {
    cliente.release();
  }
}
