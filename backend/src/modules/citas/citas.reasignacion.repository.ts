import type { PoolClient } from "pg";
import { pool } from "../../config/database";

export class ErrorReasignacion extends Error {
  constructor(public readonly status: number, message: string) {
    super(message);
    this.name = "ErrorReasignacion";
  }
}

interface CitaBase {
  id_cita: string;
  id_psicologo: string;
  fecha_cita: string;
  hora_inicio: string;
  hora_fin: string;
  modalidad: string;
  estado_cita: string;
}

export interface PsicologoDisponible {
  id_psicologo: string;
  nombre_completo: string;
  especialidad: string | null;
}

const ESTADOS_REASIGNABLES = [
  "pendiente_pago",
  "pendiente_revision",
  "confirmada"
];

const SQL_ALTERNATIVAS = `
  SELECT
    ps.id_psicologo,
    concat_ws(' ', per.nombres, per.apellido_paterno, per.apellido_materno)
      AS nombre_completo,
    ps.especialidad
  FROM public.citas c
  CROSS JOIN public.psicologos ps
  INNER JOIN public.personas per
    ON per.id_persona = ps.id_persona
  INNER JOIN public.usuarios u
    ON u.id_persona = ps.id_persona
  WHERE c.id_cita = $1::uuid
    AND ps.id_psicologo <> c.id_psicologo
    AND ps.activo = TRUE
    AND u.activo = TRUE
    AND ps.numero_colegiatura !~* '^TEST[-_]'
    AND EXISTS (
      SELECT 1
      FROM public.usuario_roles ur
      INNER JOIN public.roles r ON r.id_rol = ur.id_rol
      WHERE ur.id_usuario = u.id_usuario
        AND r.nombre = 'psicologo'
        AND r.activo = TRUE
    )
    AND EXISTS (
      SELECT 1
      FROM public.horarios h
      WHERE h.id_psicologo = ps.id_psicologo
        AND h.activo = TRUE
        AND h.dia_semana = EXTRACT(ISODOW FROM c.fecha_cita)::smallint
        AND h.hora_inicio <= c.hora_inicio
        AND h.hora_fin >= c.hora_fin
        AND h.modalidad IN (c.modalidad, 'ambas')
    )
    AND NOT EXISTS (
      SELECT 1
      FROM public.bloqueos_horarios b
      WHERE b.id_psicologo = ps.id_psicologo
        AND tsrange(
          b.fecha_inicio + b.hora_inicio,
          b.fecha_fin + b.hora_fin,
          '[)'
        ) && tsrange(
          c.fecha_cita + c.hora_inicio,
          c.fecha_cita + c.hora_fin,
          '[)'
        )
    )
    AND NOT EXISTS (
      SELECT 1
      FROM public.citas otra
      WHERE otra.id_psicologo = ps.id_psicologo
        AND otra.estado_cita IN (
          'pendiente_pago', 'pendiente_revision', 'confirmada'
        )
        AND otra.fecha_cita = c.fecha_cita
        AND otra.hora_inicio < c.hora_fin
        AND otra.hora_fin > c.hora_inicio
    )
  ORDER BY per.apellido_paterno, per.nombres
`;

async function obtenerCita(
  db: PoolClient,
  idCita: string,
  bloquear: boolean
): Promise<CitaBase> {
  const resultado = await db.query<CitaBase>(
    `SELECT
       id_cita, id_psicologo, fecha_cita::text AS fecha_cita,
       hora_inicio::text AS hora_inicio,
       hora_fin::text AS hora_fin,
       modalidad, estado_cita
     FROM public.citas
     WHERE id_cita = $1::uuid
     ${bloquear ? "FOR UPDATE" : ""}`,
    [idCita]
  );

  const cita = resultado.rows[0];
  if (!cita) {
    throw new ErrorReasignacion(404, "La cita no existe");
  }
  if (!ESTADOS_REASIGNABLES.includes(cita.estado_cita)) {
    throw new ErrorReasignacion(
      409,
      "Solo pueden reasignarse citas pendientes de pago, en revisión o confirmadas"
    );
  }

  const futura = await db.query<{ futura: boolean }>(
    `SELECT
       ($1::date + $2::time) > (now() AT TIME ZONE 'America/Lima') AS futura`,
    [cita.fecha_cita, cita.hora_inicio]
  );

  if (!futura.rows[0]?.futura) {
    throw new ErrorReasignacion(409, "No puede reasignarse una cita ya iniciada");
  }

  const solicitudes = await db.query<{ existe: boolean }>(
    `SELECT EXISTS (
       SELECT 1 FROM public.reprogramaciones_citas
       WHERE id_cita = $1::uuid AND estado = 'pendiente'
     ) AS existe`,
    [idCita]
  );
  if (solicitudes.rows[0]?.existe) {
    throw new ErrorReasignacion(
      409,
      "La cita tiene una solicitud de reprogramación pendiente; resuélvela primero"
    );
  }

  return cita;
}

async function alternativasConCliente(db: PoolClient, idCita: string) {
  const resultado = await db.query<PsicologoDisponible>(SQL_ALTERNATIVAS, [idCita]);
  return resultado.rows;
}

export async function consultarAlternativasBD(idCita: string) {
  const db = await pool.connect();
  try {
    const cita = await obtenerCita(db, idCita, false);
    const alternativas = await alternativasConCliente(db, idCita);
    return { cita, alternativas };
  } finally {
    db.release();
  }
}

export async function reasignarCitaBD(
  authId: string,
  idCita: string,
  idPsicologoNuevo: string,
  motivo: string
) {
  const db = await pool.connect();
  try {
    await db.query("BEGIN");
    // Se comparte con la función administrativa de habilitación/deshabilitación.
    await db.query("SELECT pg_advisory_xact_lock(2026, 20)");

    const actor = await db.query<{ id_usuario: string }>(
      `SELECT u.id_usuario
       FROM public.usuarios u
       WHERE u.auth_id = $1::uuid AND u.activo = TRUE
         AND EXISTS (
           SELECT 1 FROM public.usuario_roles ur
           JOIN public.roles r ON r.id_rol = ur.id_rol
           WHERE ur.id_usuario = u.id_usuario
             AND r.nombre = 'administrador' AND r.activo = TRUE
         )`,
      [authId]
    );
    if (!actor.rows[0]) {
      throw new ErrorReasignacion(403, "No tienes permisos de administrador");
    }

    const cita = await obtenerCita(db, idCita, true);
    if (cita.id_psicologo === idPsicologoNuevo) {
      throw new ErrorReasignacion(409, "La cita ya pertenece a ese psicólogo");
    }

    // Bloquea la ficha de destino frente a una deshabilitación concurrente.
    const destino = await db.query(
      `SELECT id_psicologo FROM public.psicologos
       WHERE id_psicologo = $1::uuid FOR UPDATE`,
      [idPsicologoNuevo]
    );
    if (!destino.rows[0]) {
      throw new ErrorReasignacion(404, "El psicólogo de destino no existe");
    }

    const disponibles = await alternativasConCliente(db, idCita);
    if (!disponibles.some((p) => p.id_psicologo === idPsicologoNuevo)) {
      throw new ErrorReasignacion(
        409,
        "El psicólogo de destino no está activo o no dispone de ese horario y modalidad"
      );
    }

    // La constraint ex_cita_psicologo de PostgreSQL bloquea colisiones finales.
    const resultado = await db.query(
      `UPDATE public.citas
       SET id_psicologo = $2::uuid
       WHERE id_cita = $1::uuid
         AND id_psicologo = $3::uuid
         AND estado_cita IN ('pendiente_pago','pendiente_revision','confirmada')
       RETURNING id_cita, id_psicologo, estado_cita, fecha_cita, hora_inicio, hora_fin`,
      [idCita, idPsicologoNuevo, cita.id_psicologo]
    );
    if (!resultado.rows[0]) {
      throw new ErrorReasignacion(409, "La cita cambió durante el procedimiento");
    }

    await db.query(
      `INSERT INTO public.reasignaciones_psicologos (
        id_cita, id_psicologo_anterior, id_psicologo_nuevo,
        id_administrador, motivo, aceptacion_paciente_confirmada
       ) VALUES ($1::uuid,$2::uuid,$3::uuid,$4::uuid,$5,TRUE)`,
      [idCita, cita.id_psicologo, idPsicologoNuevo, actor.rows[0].id_usuario, motivo]
    );

    
    await db.query(
      `INSERT INTO public.auditoria_sistema (
        usuario_accion,
        accion,
        tabla_afectada,
        registro_afectado,
        detalles
      )
      VALUES (
        $1::uuid,
        'REASIGNACION_PSICOLOGO',
        'citas',
        $2::uuid,
        jsonb_build_object(
          'psicologo_anterior', $3::uuid,
          'psicologo_nuevo', $4::uuid,
          'motivo', $5::text,
          'aceptacion_paciente_confirmada', true
        )
      )`,
      [
        actor.rows[0].id_usuario,
        idCita,
        cita.id_psicologo,
        idPsicologoNuevo,
        motivo
      ]
    );


    await db.query("COMMIT");
    return resultado.rows[0];
  } catch (error) {
    await db.query("ROLLBACK");
    throw error;
  } finally {
    db.release();
  }
}
