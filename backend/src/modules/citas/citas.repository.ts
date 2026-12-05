
import { pool } from "../../config/database";

import type { PoolClient } from "pg";


export interface NuevaCita {
  id_psicologo: string;
  id_servicio: string;
  fecha: string;
  hora_inicio: string;
  modalidad: "presencial" | "virtual";
}

export async function insertarCita(
  authId: string,
  datos: NuevaCita,
  conexion: PoolClient | typeof pool = pool
) {
  const resultado = await conexion.query(
    `
    WITH datos_cita AS (
      SELECT
        pa.id_paciente,
        ps.id_psicologo,
        s.id_servicio,
        s.duracion_minutos,
        s.tarifa,
        $3::date AS fecha,
        $4::time AS inicio,
        ($3::date + $4::time) AS inicio_ts,
        (
          $3::date + $4::time +
          s.duracion_minutos * INTERVAL '1 minute'
        ) AS fin_ts
      FROM public.usuarios u
      JOIN public.pacientes pa
        ON pa.id_persona = u.id_persona
        AND pa.activo = TRUE
      JOIN public.psicologos ps
        ON ps.id_psicologo = $1::uuid
        AND ps.activo = TRUE
      JOIN public.servicios s
        ON s.id_servicio = $2::uuid
        AND s.activo = TRUE
      WHERE u.auth_id = $6::uuid
        AND u.activo = TRUE
    )
    INSERT INTO public.citas (
      id_paciente,
      id_psicologo,
      id_servicio,
      fecha_cita,
      hora_inicio,
      hora_fin,
      modalidad,
      estado_cita,
      tarifa_acordada
    )
    SELECT
      d.id_paciente,
      d.id_psicologo,
      d.id_servicio,
      d.fecha,
      d.inicio,
      d.fin_ts::time,
      $5::varchar,
      'pendiente_pago',
      d.tarifa
    FROM datos_cita d
    WHERE
      d.duracion_minutos > 0
      AND d.tarifa > 0

      -- La cita debe terminar el mismo día
      AND d.fin_ts::date = d.fecha

      -- No permitir reservas en el pasado
      AND d.inicio_ts >
        (NOW() AT TIME ZONE 'America/Lima')

      -- Debe existir un horario activo compatible
      AND EXISTS (
        SELECT 1
        FROM public.horarios h
        WHERE h.id_psicologo = d.id_psicologo
          AND h.activo = TRUE
          AND h.modalidad = $5::varchar
          AND h.dia_semana =
            EXTRACT(ISODOW FROM d.fecha)
          AND d.inicio >= h.hora_inicio
          AND d.fin_ts::time <= h.hora_fin

          -- Coincidir con intervalos de 15 minutos
          AND MOD(
            EXTRACT(
              EPOCH FROM (d.inicio - h.hora_inicio)
            )::integer,
            900
          ) = 0
      )

      -- No debe coincidir con bloqueos
      AND NOT EXISTS (
        SELECT 1
        FROM public.bloqueos_horarios b
        WHERE b.id_psicologo = d.id_psicologo
          AND (b.fecha_inicio + b.hora_inicio)
              < d.fin_ts
          AND (b.fecha_fin + b.hora_fin)
              > d.inicio_ts
      )

    RETURNING
      id_cita,
      id_paciente,
      id_psicologo,
      id_servicio,
      fecha_cita,
      hora_inicio,
      hora_fin,
      modalidad,
      estado_cita,
      tarifa_acordada,
      fecha_registro
    `,
    [
      datos.id_psicologo,
      datos.id_servicio,
      datos.fecha,
      datos.hora_inicio,
      datos.modalidad,
      authId
    ]
  );

  return resultado.rows[0] ?? null;
}



export async function listarCitasPaciente(
  authId: string
) {
  const resultado = await pool.query(
    `
    SELECT
      c.id_cita,
      c.fecha_cita,
      c.hora_inicio,
      c.hora_fin,
      c.modalidad,
      c.estado_cita,
      c.tarifa_acordada,

      s.nombre AS servicio,
      s.duracion_minutos,

      CONCAT_WS(
        ' ',
        pp.nombres,
        pp.apellido_paterno,
        pp.apellido_materno
      ) AS psicologo

    FROM public.citas c

    INNER JOIN public.pacientes pa
      ON pa.id_paciente = c.id_paciente

    INNER JOIN public.usuarios u
      ON u.id_persona = pa.id_persona

    INNER JOIN public.psicologos ps
      ON ps.id_psicologo = c.id_psicologo

    INNER JOIN public.personas pp
      ON pp.id_persona = ps.id_persona

    INNER JOIN public.servicios s
      ON s.id_servicio = c.id_servicio

    WHERE u.auth_id = $1::uuid
      AND u.activo = TRUE

    ORDER BY
      c.fecha_cita DESC,
      c.hora_inicio DESC

    LIMIT 100
    `,
    [authId]
  );

  return resultado.rows;
}


export async function listarCitasAdministracionBD(
  fecha?: string,
  estado?: string
) {
  const resultado = await pool.query(
    `
    SELECT
      c.id_cita,
      c.id_paciente,
      c.id_psicologo,
      c.id_servicio,
      c.fecha_cita,
      c.hora_inicio,
      c.hora_fin,
      c.modalidad,
      c.estado_cita,
      c.tarifa_acordada::text AS tarifa_acordada,

      s.nombre AS servicio,

      CONCAT_WS(
        ' ',
        per_paciente.nombres,
        per_paciente.apellido_paterno,
        per_paciente.apellido_materno
      ) AS paciente,

      CONCAT_WS(
        ' ',
        per_psicologo.nombres,
        per_psicologo.apellido_paterno,
        per_psicologo.apellido_materno
      ) AS psicologo

    FROM public.citas c

    INNER JOIN public.pacientes pa
      ON pa.id_paciente = c.id_paciente

    INNER JOIN public.personas per_paciente
      ON per_paciente.id_persona = pa.id_persona

    INNER JOIN public.psicologos ps
      ON ps.id_psicologo = c.id_psicologo

    INNER JOIN public.personas per_psicologo
      ON per_psicologo.id_persona = ps.id_persona

    INNER JOIN public.servicios s
      ON s.id_servicio = c.id_servicio

    WHERE
      (
        $1::date IS NULL
        OR c.fecha_cita = $1::date
      )
      AND (
        $2::varchar IS NULL
        OR c.estado_cita = $2::varchar
      )

    ORDER BY
      c.fecha_cita DESC,
      c.hora_inicio DESC

    LIMIT 100
    `,
    [fecha ?? null, estado ?? null]
  );

  return resultado.rows;
}


export async function registrarResultadoCitaBD(
  authId: string,
  idCita: string,
  resultado: "atendida" | "no_asistio",
  motivo: string | null,
  conexionExterna?: PoolClient
) {
  const cliente = conexionExterna ?? await pool.connect();
  const transaccionPropia = !conexionExterna;
  let finalizada = false;

  try {
    if (transaccionPropia) {
      await cliente.query("BEGIN");
    }

    // Identificar al empleado responsable.
    const usuario = await cliente.query<{
      id_usuario: string;
    }>(
      `
      SELECT id_usuario
      FROM public.usuarios
      WHERE auth_id = $1::uuid
        AND activo = TRUE
      `,
      [authId]
    );

    if (!usuario.rows[0]) {
      return { estado: "no_autorizado" as const };
    }

    // Bloquear la cita durante el cambio.
    const consulta = await cliente.query<{
      estado_cita: string;
      horario_finalizado: boolean;
    }>(
      `
      SELECT
        estado_cita,
        (
          fecha_cita + hora_fin <=
          NOW() AT TIME ZONE 'America/Lima'
        ) AS horario_finalizado
      FROM public.citas
      WHERE id_cita = $1::uuid
      FOR UPDATE
      `,
      [idCita]
    );

    const cita = consulta.rows[0];

    if (!cita) {
      return { estado: "no_encontrada" as const };
    }

    if (
      cita.estado_cita !== "confirmada" ||
      !cita.horario_finalizado
    ) {
      return { estado: "no_disponible" as const };
    }

    // Para registrar una atención, el importe
    // total debe estar verificado.
    if (resultado === "atendida") {
      const pagos = await cliente.query<{
        anticipo_verificado: boolean;
        saldo_verificado: boolean;
      }>(
        `
        SELECT
          EXISTS (
            SELECT 1
            FROM public.pagos p
            WHERE p.id_cita = c.id_cita
              AND p.tipo_pago = 'anticipo'
              AND p.estado_pago = 'verificado'
              AND p.monto = ROUND(
                c.tarifa_acordada * 0.50, 2
              )
          ) AS anticipo_verificado,

          EXISTS (
            SELECT 1
            FROM public.pagos p
            WHERE p.id_cita = c.id_cita
              AND p.tipo_pago = 'saldo'
              AND p.estado_pago = 'verificado'
              AND p.monto = (
                c.tarifa_acordada -
                ROUND(c.tarifa_acordada * 0.50, 2)
              )
          ) AS saldo_verificado

        FROM public.citas c
        WHERE c.id_cita = $1::uuid
        `,
        [idCita]
      );

      if (
        !pagos.rows[0]?.anticipo_verificado ||
        !pagos.rows[0]?.saldo_verificado
      ) {
        return {
          estado: "pago_incompleto" as const
        };
      }
    }

    // Actualizar el resultado de la cita.
    const actualizacion = await cliente.query(
      `
      UPDATE public.citas
      SET
        estado_cita = $2::varchar,
        fecha_modificacion = NOW()
      WHERE id_cita = $1::uuid
        AND estado_cita = 'confirmada'
      RETURNING
        id_cita,
        fecha_cita,
        hora_inicio,
        hora_fin,
        estado_cita,
        fecha_modificacion
      `,
      [idCita, resultado]
    );

    if (actualizacion.rowCount !== 1) {
      throw new Error(
        "No se pudo actualizar la cita"
      );
    }

    // Conservar historial administrativo.
    await cliente.query(
      `
      INSERT INTO public.citas_historial_estados (
        id_cita,
        estado_anterior,
        estado_nuevo,
        id_usuario,
        motivo
      )
      VALUES (
        $1::uuid,
        'confirmada',
        $2::varchar,
        $3::uuid,
        $4::text
      )
      `,
      [
        idCita,
        resultado,
        usuario.rows[0].id_usuario,
        motivo
      ]
    );

    if (transaccionPropia) {
      await cliente.query("COMMIT");
    }

    finalizada = true;

    return {
      estado: "correcto" as const,
      cita: actualizacion.rows[0]
    };

  } finally {
    if (transaccionPropia) {
      if (!finalizada) {
        try {
          await cliente.query("ROLLBACK");
        } catch (error) {
          console.error(
            "Error al revertir resultado de cita:",
            error
          );
        }
      }

      cliente.release();
    }
  }
}


export async function cancelarCitaPacienteBD(
  authId: string,
  idCita: string,
  motivo: string,
  conexionExterna?: PoolClient
) {
  const cliente = conexionExterna ?? await pool.connect();
  const transaccionPropia = !conexionExterna;
  let completada = false;

  try {
    if (transaccionPropia) {
      await cliente.query("BEGIN");
    }

    // Buscar solamente citas del paciente autenticado.
    // Bloquear la cita para evitar cambios simultáneos.
    const consulta = await cliente.query<{
      id_usuario: string;
      estado_cita: string;
      dentro_plazo: boolean;
    }>(
      `
      SELECT
        u.id_usuario,
        c.estado_cita,
        (
          c.fecha_cita + c.hora_inicio >=
          (NOW() AT TIME ZONE 'America/Lima')
          + INTERVAL '24 hours'
        ) AS dentro_plazo

      FROM public.citas c

      INNER JOIN public.pacientes pa
        ON pa.id_paciente = c.id_paciente

      INNER JOIN public.usuarios u
        ON u.id_persona = pa.id_persona

      WHERE c.id_cita = $1::uuid
        AND u.auth_id = $2::uuid
        AND u.activo = TRUE
        AND pa.activo = TRUE

      FOR UPDATE OF c
      `,
      [idCita, authId]
    );

    const cita = consulta.rows[0];

    if (!cita) {
      return { estado: "no_encontrada" as const };
    }

    if (
      cita.estado_cita !== "pendiente_pago" &&
      cita.estado_cita !== "confirmada"
    ) {
      return { estado: "no_disponible" as const };
    }

    if (!cita.dentro_plazo) {
      return { estado: "fuera_plazo" as const };
    }

    const actualizacion = await cliente.query(
      `
      UPDATE public.citas
      SET
        estado_cita = 'cancelada',
        fecha_modificacion = NOW()

      WHERE id_cita = $1::uuid
        AND estado_cita IN (
          'pendiente_pago',
          'confirmada'
        )

      RETURNING
        id_cita,
        fecha_cita,
        hora_inicio,
        hora_fin,
        estado_cita,
        fecha_modificacion
      `,
      [idCita]
    );

    if (actualizacion.rowCount !== 1) {
      throw new Error(
        "No se pudo actualizar la cancelación"
      );
    }

    // Guardar el cambio en el historial administrativo.
    await cliente.query(
      `
      INSERT INTO public.citas_historial_estados (
        id_cita,
        estado_anterior,
        estado_nuevo,
        id_usuario,
        motivo
      )
      VALUES (
        $1::uuid,
        $2::varchar,
        'cancelada',
        $3::uuid,
        $4::text
      )
      `,
      [
        idCita,
        cita.estado_cita,
        cita.id_usuario,
        motivo
      ]
    );

    if (transaccionPropia) {
      await cliente.query("COMMIT");
    }

    completada = true;

    return {
      estado: "correcto" as const,
      cita: actualizacion.rows[0]
    };

  } finally {
    if (transaccionPropia) {
      if (!completada) {
        try {
          await cliente.query("ROLLBACK");
        } catch (error) {
          console.error(
            "Error al revertir cancelación:",
            error
          );
        }
      }

      cliente.release();
    }
  }
}
