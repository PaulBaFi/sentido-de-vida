
import type { PoolClient } from "pg";
import { pool } from "../../config/database";

export interface DatosReprogramacion {
  fecha_nueva: string;
  hora_inicio_nueva: string;
  motivo: string;
}

export async function solicitarReprogramacionBD(
  authId: string,
  idCita: string,
  datos: DatosReprogramacion,
  conexionExterna?: PoolClient
) {
  const cliente = conexionExterna ?? await pool.connect();
  const transaccionPropia = !conexionExterna;
  let completada = false;

  try {
    if (transaccionPropia) {
      await cliente.query("BEGIN");
    }

    // 1. Verificar que la cita pertenezca al paciente.
    // Bloquearla para evitar solicitudes simultáneas.
    const consulta = await cliente.query<{
      id_usuario: string;
      estado_cita: string;
      dentro_plazo: boolean;
      mismo_horario: boolean;
    }>(
      `
      SELECT
        u.id_usuario,
        c.estado_cita,

        (
          c.fecha_cita + c.hora_inicio >=
          (NOW() AT TIME ZONE 'America/Lima')
            + INTERVAL '12 hours'
        ) AS dentro_plazo,

        (
          c.fecha_cita = $3::date
          AND c.hora_inicio = $4::time
        ) AS mismo_horario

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
      [
        idCita,
        authId,
        datos.fecha_nueva,
        datos.hora_inicio_nueva
      ]
    );

    const cita = consulta.rows[0];

    if (!cita) {
      return { estado: "no_encontrada" as const };
    }

    if (cita.estado_cita !== "confirmada") {
      return { estado: "no_disponible" as const };
    }

    if (!cita.dentro_plazo) {
      return { estado: "fuera_plazo" as const };
    }

    if (cita.mismo_horario) {
      return { estado: "mismo_horario" as const };
    }

    // 2. Máximo dos reprogramaciones aprobadas
    // y una sola solicitud pendiente.
    const conteo = await cliente.query<{
      aprobadas: number;
      pendientes: number;
    }>(
      `
      SELECT
        COUNT(*) FILTER (
          WHERE estado = 'aprobada'
        )::integer AS aprobadas,

        COUNT(*) FILTER (
          WHERE estado = 'pendiente'
        )::integer AS pendientes

      FROM public.reprogramaciones_citas
      WHERE id_cita = $1::uuid
      `,
      [idCita]
    );

    if (conteo.rows[0].aprobadas >= 2) {
      return { estado: "limite_alcanzado" as const };
    }

    if (conteo.rows[0].pendientes > 0) {
      return { estado: "solicitud_pendiente" as const };
    }

    // 3. Exigir anticipo verificado.
    const anticipo = await cliente.query<{
      verificado: boolean;
    }>(
      `
      SELECT EXISTS (
        SELECT 1
        FROM public.pagos p
        WHERE p.id_cita = c.id_cita
          AND p.tipo_pago = 'anticipo'
          AND p.estado_pago = 'verificado'
          AND p.monto = ROUND(
            c.tarifa_acordada * 0.50, 2
          )
      ) AS verificado

      FROM public.citas c
      WHERE c.id_cita = $1::uuid
      `,
      [idCita]
    );

    if (!anticipo.rows[0]?.verificado) {
      return {
        estado: "anticipo_no_verificado" as const
      };
    }

    // 4. Validar disponibilidad del nuevo horario.
    const disponibilidad = await cliente.query<{
      disponible: boolean;
    }>(
      `
      WITH propuesta AS (
        SELECT
          c.id_cita,
          c.id_psicologo,
          c.id_paciente,
          c.modalidad,

          $2::date AS fecha_nueva,
          $3::time AS hora_nueva,

          (
            $2::date + $3::time
          ) AS inicio_nuevo,

          (
            $2::date + $3::time
            + (c.hora_fin - c.hora_inicio)
          ) AS fin_nuevo,

          ps.activo AS psicologo_activo,
          s.activo AS servicio_activo

        FROM public.citas c

        INNER JOIN public.psicologos ps
          ON ps.id_psicologo = c.id_psicologo

        INNER JOIN public.servicios s
          ON s.id_servicio = c.id_servicio

        WHERE c.id_cita = $1::uuid
      )

      SELECT (
        p.psicologo_activo
        AND p.servicio_activo

        -- No permitir citas que terminen
        -- al día siguiente.
        AND p.fin_nuevo::date = p.fecha_nueva

        -- El nuevo horario debe ser futuro.
        AND p.inicio_nuevo >=
          (NOW() AT TIME ZONE 'America/Lima')
          + INTERVAL '12 hours'

        -- Debe existir horario activo.
        AND EXISTS (
          SELECT 1
          FROM public.horarios h
          WHERE h.id_psicologo = p.id_psicologo
            AND h.activo = TRUE
            AND h.modalidad = p.modalidad
            AND h.dia_semana =
              EXTRACT(
                ISODOW FROM p.fecha_nueva
              )::integer

            AND h.hora_inicio <= p.hora_nueva
            AND h.hora_fin >= p.fin_nuevo::time

            -- Intervalos de 15 minutos.
            AND MOD(
              EXTRACT(
                EPOCH FROM (
                  p.hora_nueva - h.hora_inicio
                )
              )::integer,
              900
            ) = 0
        )

        -- Sin bloqueos del psicólogo.
        AND NOT EXISTS (
          SELECT 1
          FROM public.bloqueos_horarios b
          WHERE b.id_psicologo = p.id_psicologo

            AND tsrange(
              b.fecha_inicio + b.hora_inicio,
              b.fecha_fin + b.hora_fin,
              '[)'
            ) && tsrange(
              p.inicio_nuevo,
              p.fin_nuevo,
              '[)'
            )
        )

        -- Sin conflictos de psicólogo o paciente.
        AND NOT EXISTS (
          SELECT 1
          FROM public.citas cx
          WHERE cx.id_cita <> p.id_cita
            AND cx.fecha_cita = p.fecha_nueva

            AND cx.estado_cita IN (
              'pendiente_pago',
              'pendiente_revision',
              'confirmada'
            )

            AND (
              cx.id_psicologo = p.id_psicologo
              OR cx.id_paciente = p.id_paciente
            )

            AND tsrange(
              cx.fecha_cita + cx.hora_inicio,
              cx.fecha_cita + cx.hora_fin,
              '[)'
            ) && tsrange(
              p.inicio_nuevo,
              p.fin_nuevo,
              '[)'
            )
        )
      ) AS disponible

      FROM propuesta p
      `,
      [
        idCita,
        datos.fecha_nueva,
        datos.hora_inicio_nueva
      ]
    );

    if (!disponibilidad.rows[0]?.disponible) {
      return {
        estado: "horario_no_disponible" as const
      };
    }

    // 5. Registrar la solicitud, sin cambiar
    // todavía la fecha de la cita original.
    const resultado = await cliente.query(
      `
      INSERT INTO public.reprogramaciones_citas (
        id_cita,
        fecha_anterior,
        hora_inicio_anterior,
        hora_fin_anterior,
        fecha_nueva,
        hora_inicio_nueva,
        hora_fin_nueva,
        motivo,
        solicitado_por,
        aprobado_por,
        estado,
        origen_solicitud,
        fecha_resolucion
      )
      SELECT
        c.id_cita,
        c.fecha_cita,
        c.hora_inicio,
        c.hora_fin,
        $2::date,
        $3::time,

        (
          $2::date + $3::time
          + (c.hora_fin - c.hora_inicio)
        )::time,

        $4::text,
        $5::uuid,
        NULL,
        'pendiente',
        'paciente',
        NULL

      FROM public.citas c
      WHERE c.id_cita = $1::uuid

      RETURNING
        id_reprogramacion,
        id_cita,
        fecha_anterior,
        hora_inicio_anterior,
        hora_fin_anterior,
        fecha_nueva,
        hora_inicio_nueva,
        hora_fin_nueva,
        estado,
        origen_solicitud,
        fecha_registro
      `,
      [
        idCita,
        datos.fecha_nueva,
        datos.hora_inicio_nueva,
        datos.motivo,
        cita.id_usuario
      ]
    );

    if (transaccionPropia) {
      await cliente.query("COMMIT");
    }

    completada = true;

    return {
      estado: "correcto" as const,
      solicitud: resultado.rows[0]
    };

  } finally {
    if (transaccionPropia) {
      if (!completada) {
        try {
          await cliente.query("ROLLBACK");
        } catch (error) {
          console.error(
            "Error al revertir reprogramación:",
            error
          );
        }
      }

      cliente.release();
    }
  }
}


export async function resolverReprogramacionBD(
  authId: string,
  idReprogramacion: string,
  decision: "aprobar" | "rechazar",
  motivoResolucion: string,
  conexionExterna?: PoolClient
) {
  const cliente = conexionExterna ?? await pool.connect();
  const transaccionPropia = !conexionExterna;
  let completada = false;

  try {
    if (transaccionPropia) {
      await cliente.query("BEGIN");
    }

    // 1. Identificar al empleado responsable.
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

    // 2. Buscar la cita de la solicitud.
    const referencia = await cliente.query<{
      id_cita: string;
    }>(
      `
      SELECT id_cita
      FROM public.reprogramaciones_citas
      WHERE id_reprogramacion = $1::uuid
      `,
      [idReprogramacion]
    );

    if (!referencia.rows[0]) {
      return { estado: "no_encontrada" as const };
    }

    const idCita = referencia.rows[0].id_cita;

    // 3. Bloquear primero la cita.
    const consultaCita = await cliente.query<{
      estado_cita: string;
      dentro_plazo: boolean;
    }>(
      `
      SELECT
        estado_cita,
        (
          fecha_cita + hora_inicio >=
          (NOW() AT TIME ZONE 'America/Lima')
          + INTERVAL '12 hours'
        ) AS dentro_plazo
      FROM public.citas
      WHERE id_cita = $1::uuid
      FOR UPDATE
      `,
      [idCita]
    );

    const cita = consultaCita.rows[0];

    if (!cita) {
      return { estado: "no_encontrada" as const };
    }

    // 4. Bloquear la solicitud.
    const consultaSolicitud = await cliente.query<{
      estado: string;
      coincide_original: boolean;
    }>(
      `
      SELECT
        r.estado,
        (
          r.fecha_anterior = c.fecha_cita
          AND r.hora_inicio_anterior = c.hora_inicio
          AND r.hora_fin_anterior = c.hora_fin
        ) AS coincide_original
      FROM public.reprogramaciones_citas r
      INNER JOIN public.citas c
        ON c.id_cita = r.id_cita
      WHERE r.id_reprogramacion = $1::uuid
      FOR UPDATE OF r
      `,
      [idReprogramacion]
    );

    const solicitud = consultaSolicitud.rows[0];

    if (!solicitud || solicitud.estado !== "pendiente") {
      return { estado: "ya_resuelta" as const };
    }

    // 5. Aprobar requiere validaciones adicionales.
    if (decision === "aprobar") {

      if (cita.estado_cita !== "confirmada") {
        return { estado: "cita_no_confirmada" as const };
      }

      if (!solicitud.coincide_original) {
        return { estado: "solicitud_desactualizada" as const };
      }

      if (!cita.dentro_plazo) {
        return { estado: "fuera_plazo" as const };
      }

      // No superar dos reprogramaciones aprobadas.
      const conteo = await cliente.query<{
        total: number;
      }>(
        `
        SELECT COUNT(*)::integer AS total
        FROM public.reprogramaciones_citas
        WHERE id_cita = $1::uuid
          AND estado = 'aprobada'
        `,
        [idCita]
      );

      if (conteo.rows[0].total >= 2) {
        return { estado: "limite_alcanzado" as const };
      }

      // Comprobar el adelanto verificado.
      const anticipo = await cliente.query<{
        verificado: boolean;
      }>(
        `
        SELECT EXISTS (
          SELECT 1
          FROM public.pagos p
          WHERE p.id_cita = c.id_cita
            AND p.tipo_pago = 'anticipo'
            AND p.estado_pago = 'verificado'
            AND p.monto =
              ROUND(c.tarifa_acordada * 0.50, 2)
        ) AS verificado
        FROM public.citas c
        WHERE c.id_cita = $1::uuid
        `,
        [idCita]
      );

      if (!anticipo.rows[0]?.verificado) {
        return { estado: "anticipo_no_verificado" as const };
      }

      // 6. Revalidar la disponibilidad.
      const disponibilidad = await cliente.query<{
        disponible: boolean;
      }>(
        `
        SELECT (
          ps.activo
          AND s.activo

          AND r.hora_fin_nueva > r.hora_inicio_nueva

          AND (
            r.hora_fin_nueva - r.hora_inicio_nueva
          ) = (
            c.hora_fin - c.hora_inicio
          )

          AND (
            r.fecha_nueva + r.hora_inicio_nueva
          ) >= (
            NOW() AT TIME ZONE 'America/Lima'
          ) + INTERVAL '12 hours'

          -- Horario del profesional.
          AND EXISTS (
            SELECT 1
            FROM public.horarios h
            WHERE h.id_psicologo = c.id_psicologo
              AND h.activo = TRUE
              AND h.modalidad = c.modalidad

              AND h.dia_semana =
                EXTRACT(
                  ISODOW FROM r.fecha_nueva
                )::integer

              AND h.hora_inicio <= r.hora_inicio_nueva
              AND h.hora_fin >= r.hora_fin_nueva

              AND MOD(
                EXTRACT(
                  EPOCH FROM (
                    r.hora_inicio_nueva - h.hora_inicio
                  )
                )::integer,
                900
              ) = 0
          )

          -- Bloqueos del profesional.
          AND NOT EXISTS (
            SELECT 1
            FROM public.bloqueos_horarios b
            WHERE b.id_psicologo = c.id_psicologo

              AND tsrange(
                b.fecha_inicio + b.hora_inicio,
                b.fecha_fin + b.hora_fin,
                '[)'
              ) && tsrange(
                r.fecha_nueva + r.hora_inicio_nueva,
                r.fecha_nueva + r.hora_fin_nueva,
                '[)'
              )
          )

          -- Citas superpuestas.
          AND NOT EXISTS (
            SELECT 1
            FROM public.citas cx
            WHERE cx.id_cita <> c.id_cita

              AND cx.estado_cita IN (
                'pendiente_pago',
                'pendiente_revision',
                'confirmada'
              )

              AND (
                cx.id_psicologo = c.id_psicologo
                OR cx.id_paciente = c.id_paciente
              )

              AND tsrange(
                cx.fecha_cita + cx.hora_inicio,
                cx.fecha_cita + cx.hora_fin,
                '[)'
              ) && tsrange(
                r.fecha_nueva + r.hora_inicio_nueva,
                r.fecha_nueva + r.hora_fin_nueva,
                '[)'
              )
          )
        ) AS disponible

        FROM public.reprogramaciones_citas r

        INNER JOIN public.citas c
          ON c.id_cita = r.id_cita

        INNER JOIN public.psicologos ps
          ON ps.id_psicologo = c.id_psicologo

        INNER JOIN public.servicios s
          ON s.id_servicio = c.id_servicio

        WHERE r.id_reprogramacion = $1::uuid
          AND r.id_cita = $2::uuid
        `,
        [idReprogramacion, idCita]
      );

      if (!disponibilidad.rows[0]?.disponible) {
        return { estado: "horario_no_disponible" as const };
      }

      // 7. Aplicar el nuevo horario.
      // Los pagos y el estado confirmado se conservan.
      const actualizacionCita = await cliente.query(
        `
        UPDATE public.citas AS c
        SET
          fecha_cita = r.fecha_nueva,
          hora_inicio = r.hora_inicio_nueva,
          hora_fin = r.hora_fin_nueva,
          fecha_modificacion = NOW()

        FROM public.reprogramaciones_citas r

        WHERE c.id_cita = $1::uuid
          AND r.id_reprogramacion = $2::uuid
          AND r.id_cita = c.id_cita
          AND c.estado_cita = 'confirmada'

        RETURNING c.id_cita
        `,
        [idCita, idReprogramacion]
      );

      if (actualizacionCita.rowCount !== 1) {
        throw new Error(
          "No se pudo actualizar el horario"
        );
      }
    }

    // 8. Guardar la resolución administrativa.
    const nuevoEstado =
      decision === "aprobar" ? "aprobada" : "rechazada";

    const resolucion = await cliente.query(
      `
      UPDATE public.reprogramaciones_citas
      SET
        estado = $2::varchar,
        aprobado_por = $3::uuid,
        motivo_resolucion = $4::text,
        fecha_resolucion = NOW()

      WHERE id_reprogramacion = $1::uuid
        AND estado = 'pendiente'

      RETURNING
        id_reprogramacion,
        id_cita,
        estado,
        fecha_anterior,
        hora_inicio_anterior,
        fecha_nueva,
        hora_inicio_nueva,
        aprobado_por,
        motivo_resolucion,
        fecha_resolucion
      `,
      [
        idReprogramacion,
        nuevoEstado,
        usuario.rows[0].id_usuario,
        motivoResolucion
      ]
    );

    if (resolucion.rowCount !== 1) {
      throw new Error(
        "No se pudo guardar la resolución"
      );
    }

    if (transaccionPropia) {
      await cliente.query("COMMIT");
    }

    completada = true;

    return {
      estado: "correcto" as const,
      solicitud: resolucion.rows[0],
      estado_cita: cita.estado_cita
    };

  } finally {
    if (transaccionPropia) {
      if (!completada) {
        try {
          await cliente.query("ROLLBACK");
        } catch (error) {
          console.error(
            "Error al revertir la resolución:",
            error
          );
        }
      }

      cliente.release();
    }
  }
}


export async function listarReprogramacionesPendientesBD() {
  const resultado = await pool.query(
    `
    SELECT
      r.id_reprogramacion,
      r.id_cita,

      r.fecha_anterior,
      r.hora_inicio_anterior,
      r.hora_fin_anterior,

      r.fecha_nueva,
      r.hora_inicio_nueva,
      r.hora_fin_nueva,

      r.motivo,
      r.estado,
      r.origen_solicitud,
      r.fecha_registro,

      c.estado_cita,
      c.modalidad,

      s.nombre AS servicio,

      CONCAT_WS(
        ' ',
        paciente.nombres,
        paciente.apellido_paterno,
        paciente.apellido_materno
      ) AS nombre_paciente,

      CONCAT_WS(
        ' ',
        profesional.nombres,
        profesional.apellido_paterno,
        profesional.apellido_materno
      ) AS nombre_psicologo

    FROM public.reprogramaciones_citas r

    INNER JOIN public.citas c
      ON c.id_cita = r.id_cita

    INNER JOIN public.pacientes pa
      ON pa.id_paciente = c.id_paciente

    INNER JOIN public.personas paciente
      ON paciente.id_persona = pa.id_persona

    INNER JOIN public.psicologos ps
      ON ps.id_psicologo = c.id_psicologo

    INNER JOIN public.personas profesional
      ON profesional.id_persona = ps.id_persona

    INNER JOIN public.servicios s
      ON s.id_servicio = c.id_servicio

    WHERE r.estado = 'pendiente'

    ORDER BY r.fecha_registro ASC

    LIMIT 100
    `
  );

  return resultado.rows;
}
