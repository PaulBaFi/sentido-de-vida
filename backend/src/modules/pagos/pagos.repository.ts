
import { pool } from "../../config/database";

import type { PoolClient } from "pg";

export interface ResumenPago {
  id_cita: string;
  estado_cita: string;
  tarifa_total: string;
  monto_anticipo: string;
  monto_saldo: string;
  anticipo_registrado: boolean;
}

export async function obtenerResumenPagoBD(
  authId: string,
  idCita: string
): Promise<ResumenPago | null> {
  const resultado = await pool.query<ResumenPago>(
    `
    SELECT
      c.id_cita,
      c.estado_cita,
      c.tarifa_acordada::text AS tarifa_total,

      ROUND(
        c.tarifa_acordada * 0.50,
        2
      )::text AS monto_anticipo,

      (
        c.tarifa_acordada -
        ROUND(c.tarifa_acordada * 0.50, 2)
      )::text AS monto_saldo,

      EXISTS (
        SELECT 1
        FROM public.pagos pg
        WHERE pg.id_cita = c.id_cita
          AND pg.tipo_pago = 'anticipo'
          AND pg.estado_pago IN (
            'pendiente_verificacion',
            'verificado'
          )
      ) AS anticipo_registrado

    FROM public.citas c

    INNER JOIN public.pacientes pa
      ON pa.id_paciente = c.id_paciente

    INNER JOIN public.usuarios u
      ON u.id_persona = pa.id_persona

    WHERE c.id_cita = $1::uuid
      AND u.auth_id = $2::uuid
      AND u.activo = TRUE
      AND pa.activo = TRUE
    `,
    [idCita, authId]
  );

  return resultado.rows[0] ?? null;
}



export async function registrarAnticipoBD(
  authId: string,
  idCita: string,
  metodo: string,
  numeroOperacion: string,
  rutaComprobante: string
) {
  const cliente = await pool.connect();

  try {
    await cliente.query("BEGIN");

    // Bloquear la cita para evitar anticipos simultáneos.
    const consulta = await cliente.query<{
      estado_cita: string;
      monto_anticipo: string;
      plazo_valido: boolean;
      cita_futura: boolean;
    }>(
      `
      SELECT
        c.estado_cita,
        ROUND(c.tarifa_acordada * 0.50, 2)::text
          AS monto_anticipo,
        (
          NOW() < c.fecha_registro + INTERVAL '24 hours'
        ) AS plazo_valido,
        (
          c.fecha_cita + c.hora_inicio >
          NOW() AT TIME ZONE 'America/Lima'
        ) AS cita_futura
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
      await cliente.query("ROLLBACK");
      return { estado: "no_encontrada" as const };
    }

    if (
      cita.estado_cita !== "pendiente_pago" ||
      !cita.plazo_valido ||
      !cita.cita_futura
    ) {
      await cliente.query("ROLLBACK");
      return { estado: "no_disponible" as const };
    }

    // Impedir dos anticipos activos para la misma cita.
    const existente = await cliente.query(
      `
      SELECT 1
      FROM public.pagos
      WHERE id_cita = $1::uuid
        AND tipo_pago = 'anticipo'
        AND estado_pago IN (
          'pendiente_verificacion',
          'observado',
          'verificado'
        )
      LIMIT 1
      `,
      [idCita]
    );

    if (existente.rows.length > 0) {
      await cliente.query("ROLLBACK");
      return { estado: "duplicado" as const };
    }

    const pago = await cliente.query(
      `
      INSERT INTO public.pagos (
        id_cita,
        tipo_pago,
        monto,
        metodo_pago,
        estado_pago,
        numero_operacion,
        comprobante_path
      )
      VALUES (
        $1::uuid,
        'anticipo',
        $2::numeric,
        $3::varchar,
        'pendiente_verificacion',
        $4::varchar,
        $5::text
      )
      RETURNING
        id_pago,
        id_cita,
        tipo_pago,
        monto::text AS monto,
        metodo_pago,
        estado_pago,
        fecha_registro
      `,
      [
        idCita,
        cita.monto_anticipo,
        metodo,
        numeroOperacion,
        rutaComprobante
      ]
    );

    await cliente.query(
      `
      UPDATE public.citas
      SET
        estado_cita = 'pendiente_revision',
        fecha_modificacion = NOW()
      WHERE id_cita = $1::uuid
      `,
      [idCita]
    );

    await cliente.query("COMMIT");

    return {
      estado: "correcto" as const,
      pago: pago.rows[0]
    };

  } catch (error) {
    try {
      await cliente.query("ROLLBACK");
    } catch (errorRollback) {
      console.error("Error al revertir pago:", errorRollback);
    }

    throw error;

  } finally {
    cliente.release();
  }
}


export async function listarPagosPendientesBD() {
  const resultado = await pool.query(
    `
    SELECT
      pg.id_pago,
      pg.id_cita,
      pg.tipo_pago,
      pg.monto::text AS monto,
      pg.metodo_pago,
      pg.estado_pago,
      pg.numero_operacion,
      pg.comprobante_path,
      pg.fecha_registro,

      c.fecha_cita,
      c.hora_inicio,
      c.estado_cita,

      CONCAT_WS(
        ' ',
        p.nombres,
        p.apellido_paterno,
        p.apellido_materno
      ) AS paciente,

      s.nombre AS servicio

    FROM public.pagos pg

    INNER JOIN public.citas c
      ON c.id_cita = pg.id_cita

    INNER JOIN public.pacientes pa
      ON pa.id_paciente = c.id_paciente

    INNER JOIN public.personas p
      ON p.id_persona = pa.id_persona

    INNER JOIN public.servicios s
      ON s.id_servicio = c.id_servicio

    WHERE pg.tipo_pago = 'anticipo'
      AND pg.estado_pago = 'pendiente_verificacion'
      AND c.estado_cita = 'pendiente_revision'

    ORDER BY pg.fecha_registro ASC
    LIMIT 100
    `
  );

  return resultado.rows;
}


export async function obtenerRutaComprobanteBD(
  idPago: string
): Promise<string | null> {

  const resultado = await pool.query<{
    comprobante_path: string | null;
  }>(
    `
    SELECT comprobante_path
    FROM public.pagos
    WHERE id_pago = $1::uuid
      AND tipo_pago = 'anticipo'
    `,
    [idPago]
  );

  return resultado.rows[0]?.comprobante_path ?? null;
}



export async function revisarAnticipoBD(
  idPago: string,
  authIdRevisor: string,
  decision: "aprobar" | "observar",
  observaciones: string,
  conexionExterna?: PoolClient
) {
  const cliente =
    conexionExterna ?? await pool.connect();

  const transaccionPropia = !conexionExterna;

  let confirmada = false;


  try {
    if (transaccionPropia) {
    await cliente.query("BEGIN");
}

    // Identificar al usuario que realiza la revisión
    const revisor = await cliente.query<{
      id_usuario: string;
    }>(
      `
      SELECT id_usuario
      FROM public.usuarios
      WHERE auth_id = $1::uuid
        AND activo = TRUE
      `,
      [authIdRevisor]
    );

    if (!revisor.rows[0]) {
      return { estado: "no_autorizado" as const };
    }

    // Localizar la cita asociada al anticipo
    const referencia = await cliente.query<{
      id_cita: string;
    }>(
      `
      SELECT id_cita
      FROM public.pagos
      WHERE id_pago = $1::uuid
        AND tipo_pago = 'anticipo'
      `,
      [idPago]
    );

    if (!referencia.rows[0]) {
      return { estado: "no_encontrado" as const };
    }

    const idCita = referencia.rows[0].id_cita;

    // Bloquear la cita durante la revisión
    const citaResultado = await cliente.query<{
      estado_cita: string;
      tarifa_acordada: string;
      cita_futura: boolean;
    }>(
      `
      SELECT
        estado_cita,
        tarifa_acordada::text,
        (
          fecha_cita + hora_inicio >
          (NOW() AT TIME ZONE 'America/Lima')
        ) AS cita_futura
      FROM public.citas
      WHERE id_cita = $1::uuid
      FOR UPDATE
      `,
      [idCita]
    );

    const cita = citaResultado.rows[0];

    // Bloquear el pago para evitar revisiones simultáneas
    const pagoResultado = await cliente.query<{
      estado_pago: string;
      comprobante_path: string | null;
      monto_correcto: boolean;
    }>(
      `
      SELECT
        estado_pago,
        comprobante_path,
        (
          monto = ROUND($2::numeric * 0.50, 2)
        ) AS monto_correcto
      FROM public.pagos
      WHERE id_pago = $1::uuid
        AND tipo_pago = 'anticipo'
      FOR UPDATE
      `,
      [idPago, cita?.tarifa_acordada ?? "0"]
    );

    const pago = pagoResultado.rows[0];

    if (
      !cita ||
      !pago ||
      cita.estado_cita !== "pendiente_revision" ||
      pago.estado_pago !== "pendiente_verificacion" ||
      !cita.cita_futura
    ) {
      return { estado: "no_disponible" as const };
    }

    // Nunca aprobar sin comprobante o monto correcto.
    if (
      decision === "aprobar" &&
      (!pago.comprobante_path || !pago.monto_correcto)
    ) {
      return { estado: "no_disponible" as const };
    }

    const nuevoEstado =
      decision === "aprobar" ? "verificado" : "observado";

    const actualizacionPago = await cliente.query(
      `
      UPDATE public.pagos
      SET
        estado_pago = $2::varchar,
        observaciones = $3::text,
        verificado_por = $4::uuid,
        fecha_verificacion =
          CASE
            WHEN $2::varchar = 'verificado'
            THEN NOW()
            ELSE NULL
          END,
        
        fecha_observacion =
          CASE
            WHEN $2::varchar = 'observado'
            THEN NOW()
            ELSE NULL
          END,
        fecha_modificacion = NOW()

      WHERE id_pago = $1::uuid
        AND estado_pago = 'pendiente_verificacion'
      RETURNING
        id_pago,
        id_cita,
        tipo_pago,
        monto::text AS monto,
        estado_pago,
        observaciones,
        verificado_por,
        fecha_verificacion
      `,
      [
        idPago,
        nuevoEstado,
        observaciones,
        revisor.rows[0].id_usuario
      ]
    );

    if (actualizacionPago.rowCount !== 1) {
      throw new Error("No se pudo actualizar el anticipo");
    }

    // Solo una aprobación confirma la cita
    if (decision === "aprobar") {
      const actualizacionCita = await cliente.query(
        `
        UPDATE public.citas
        SET
          estado_cita = 'confirmada',
          fecha_modificacion = NOW()
        WHERE id_cita = $1::uuid
          AND estado_cita = 'pendiente_revision'
        RETURNING estado_cita
        `,
        [idCita]
      );

      if (actualizacionCita.rowCount !== 1) {
        throw new Error("No se pudo confirmar la cita");
      }
    }

    if (transaccionPropia) {
      await cliente.query("COMMIT");
    }

    confirmada = true;

    return {
      estado: "correcto" as const,
      pago: actualizacionPago.rows[0],
      estado_cita:
        decision === "aprobar"
          ? "confirmada"
          : "pendiente_revision"
    };

  } finally {
    if (transaccionPropia) {
      if (!confirmada) {
        try {
          await cliente.query("ROLLBACK");
        } catch (error) {
          console.error(
            "Error al revertir revisión:",
            error
          );
        }
      }

      cliente.release();
    }
  }
}


export async function obtenerCorreccionAnticipoBD(
  authId: string,
  idPago: string
) {
  const resultado = await pool.query<{
    id_cita: string;
    estado_pago: string;
    estado_cita: string;
    plazo_valido: boolean;
    cita_futura: boolean;
  }>(
    `
    SELECT
      c.id_cita,
      pg.estado_pago,
      c.estado_cita,

      (
        pg.fecha_observacion IS NOT NULL
        AND NOW() <
          pg.fecha_observacion + INTERVAL '12 hours'
      ) AS plazo_valido,

      (
        c.fecha_cita + c.hora_inicio >
        NOW() AT TIME ZONE 'America/Lima'
      ) AS cita_futura

    FROM public.pagos pg
    INNER JOIN public.citas c
      ON c.id_cita = pg.id_cita
    INNER JOIN public.pacientes pa
      ON pa.id_paciente = c.id_paciente
    INNER JOIN public.usuarios u
      ON u.id_persona = pa.id_persona

    WHERE pg.id_pago = $1::uuid
      AND pg.tipo_pago = 'anticipo'
      AND u.auth_id = $2::uuid
      AND u.activo = TRUE
      AND pa.activo = TRUE
    `,
    [idPago, authId]
  );

  return resultado.rows[0] ?? null;
}

export async function corregirAnticipoBD(
  authId: string,
  idPago: string,
  nuevaRuta: string,
  conexionExterna?: PoolClient
) {
  const cliente = conexionExterna ?? await pool.connect();
  const transaccionPropia = !conexionExterna;
  let finalizada = false;

  try {
    if (transaccionPropia) {
      await cliente.query("BEGIN");
    }

    const referencia = await cliente.query<{
      id_cita: string;
      id_usuario: string;
    }>(
      `
      SELECT
        c.id_cita,
        u.id_usuario
      FROM public.pagos pg
      INNER JOIN public.citas c
        ON c.id_cita = pg.id_cita
      INNER JOIN public.pacientes pa
        ON pa.id_paciente = c.id_paciente
      INNER JOIN public.usuarios u
        ON u.id_persona = pa.id_persona
      WHERE pg.id_pago = $1::uuid
        AND pg.tipo_pago = 'anticipo'
        AND u.auth_id = $2::uuid
        AND u.activo = TRUE
        AND pa.activo = TRUE
      `,
      [idPago, authId]
    );

    const propietario = referencia.rows[0];

    if (!propietario) {
      return { estado: "no_encontrado" as const };
    }

    // Mantener el mismo orden de bloqueo:
    // primero cita, después pago.
    const citaResultado = await cliente.query<{
      estado_cita: string;
      cita_futura: boolean;
    }>(
      `
      SELECT
        estado_cita,
        (
          fecha_cita + hora_inicio >
          NOW() AT TIME ZONE 'America/Lima'
        ) AS cita_futura
      FROM public.citas
      WHERE id_cita = $1::uuid
      FOR UPDATE
      `,
      [propietario.id_cita]
    );

    const pagoResultado = await cliente.query<{
      estado_pago: string;
      comprobante_path: string | null;
      observaciones: string | null;
      verificado_por: string | null;
      plazo_valido: boolean;
    }>(
      `
      SELECT
        estado_pago,
        comprobante_path,
        observaciones,
        verificado_por,
        (
          fecha_observacion IS NOT NULL
          AND NOW() <
            fecha_observacion + INTERVAL '12 hours'
        ) AS plazo_valido
      FROM public.pagos
      WHERE id_pago = $1::uuid
        AND tipo_pago = 'anticipo'
      FOR UPDATE
      `,
      [idPago]
    );

    const cita = citaResultado.rows[0];
    const pago = pagoResultado.rows[0];

    if (
      !cita ||
      !pago ||
      cita.estado_cita !== "pendiente_revision" ||
      pago.estado_pago !== "observado" ||
      !cita.cita_futura
    ) {
      return { estado: "no_disponible" as const };
    }

    if (!pago.plazo_valido) {
      return { estado: "plazo_vencido" as const };
    }

    if (!pago.comprobante_path) {
      return { estado: "no_disponible" as const };
    }

    // Preservar la evidencia anterior.
    await cliente.query(
      `
      INSERT INTO public.pagos_historial_comprobantes (
        id_pago,
        comprobante_anterior,
        comprobante_nuevo,
        observacion_anterior,
        observado_por,
        corregido_por
      )
      VALUES (
        $1::uuid,
        $2::text,
        $3::text,
        $4::text,
        $5::uuid,
        $6::uuid
      )
      `,
      [
        idPago,
        pago.comprobante_path,
        nuevaRuta,
        pago.observaciones,
        pago.verificado_por,
        propietario.id_usuario
      ]
    );

    const actualizacion = await cliente.query(
      `
      UPDATE public.pagos
      SET
        estado_pago = 'pendiente_verificacion',
        comprobante_path = $2::text,
        observaciones = NULL,
        verificado_por = NULL,
        fecha_verificacion = NULL,
        fecha_observacion = NULL,
        fecha_modificacion = NOW()
      WHERE id_pago = $1::uuid
        AND estado_pago = 'observado'
      RETURNING
        id_pago,
        id_cita,
        estado_pago,
        fecha_modificacion
      `,
      [idPago, nuevaRuta]
    );

    if (actualizacion.rowCount !== 1) {
      throw new Error(
        "No se pudo actualizar el comprobante"
      );
    }

    if (transaccionPropia) {
      await cliente.query("COMMIT");
    }
    finalizada = true;

    return {
      estado: "correcto" as const,
      pago: actualizacion.rows[0]
    };

  
  } finally {
    if (transaccionPropia) {
      if (!finalizada) {
        try {
          await cliente.query("ROLLBACK");
        } catch (error) {
          console.error(
            "Error al revertir corrección:",
            error
          );
        }
      }

      cliente.release();
    }
  }
}


export interface DatosSaldo {
  id_cita: string;
  metodo_pago: string;
  numero_operacion: string | null;
  observaciones: string | null;
}

export async function registrarSaldoBD(
  authIdRevisor: string,
  datos: DatosSaldo,
  conexionExterna?: PoolClient
) {
  const cliente = conexionExterna ?? await pool.connect();
  const transaccionPropia = !conexionExterna;
  let finalizada = false;

  try {
    if (transaccionPropia) {
      await cliente.query("BEGIN");
    }

    // Identificar al empleado responsable del cobro.
    const usuario = await cliente.query<{
      id_usuario: string;
    }>(
      `
      SELECT id_usuario
      FROM public.usuarios
      WHERE auth_id = $1::uuid
        AND activo = TRUE
      `,
      [authIdRevisor]
    );

    if (!usuario.rows[0]) {
      return { estado: "no_autorizado" as const };
    }

    // Bloquear la cita durante el registro.
    const consultaCita = await cliente.query<{
      estado_cita: string;
      es_dia_cita: boolean;
      monto_anticipo: string;
      monto_saldo: string;
    }>(
      `
      SELECT
        c.estado_cita,

        (
          c.fecha_cita =
          (NOW() AT TIME ZONE 'America/Lima')::date
        ) AS es_dia_cita,

        ROUND(
          c.tarifa_acordada * 0.50, 2
        )::text AS monto_anticipo,

        (
          c.tarifa_acordada -
          ROUND(c.tarifa_acordada * 0.50, 2)
        )::text AS monto_saldo

      FROM public.citas c
      WHERE c.id_cita = $1::uuid
      FOR UPDATE OF c
      `,
      [datos.id_cita]
    );

    const cita = consultaCita.rows[0];

    if (!cita) {
      return { estado: "no_encontrada" as const };
    }

    if (
      cita.estado_cita !== "confirmada" ||
      !cita.es_dia_cita
    ) {
      return { estado: "no_disponible" as const };
    }

    // Exigir un anticipo previamente verificado.
    const anticipo = await cliente.query(
      `
      SELECT id_pago
      FROM public.pagos
      WHERE id_cita = $1::uuid
        AND tipo_pago = 'anticipo'
        AND estado_pago = 'verificado'
        AND monto = $2::numeric
      LIMIT 1
      `,
      [datos.id_cita, cita.monto_anticipo]
    );

    if (anticipo.rows.length === 0) {
      return {
        estado: "anticipo_no_verificado" as const
      };
    }

    // No registrar un segundo saldo para la misma cita.
    const saldoExistente = await cliente.query(
      `
      SELECT id_pago
      FROM public.pagos
      WHERE id_cita = $1::uuid
        AND tipo_pago = 'saldo'
      LIMIT 1
      `,
      [datos.id_cita]
    );

    if (saldoExistente.rows.length > 0) {
      return { estado: "duplicado" as const };
    }

    // Recepción registra un cobro ya comprobado.
    const resultado = await cliente.query(
      `
      INSERT INTO public.pagos (
        id_cita,
        tipo_pago,
        monto,
        metodo_pago,
        estado_pago,
        fecha_pago,
        numero_operacion,
        comprobante_path,
        verificado_por,
        fecha_verificacion,
        observaciones
      )
      VALUES (
        $1::uuid,
        'saldo',
        $2::numeric,
        $3::varchar,
        'verificado',
        NOW(),
        $4::varchar,
        NULL,
        $5::uuid,
        NOW(),
        $6::text
      )
      RETURNING
        id_pago,
        id_cita,
        tipo_pago,
        monto::text AS monto,
        metodo_pago,
        estado_pago,
        verificado_por,
        fecha_verificacion
      `,
      [
        datos.id_cita,
        cita.monto_saldo,
        datos.metodo_pago,
        datos.numero_operacion,
        usuario.rows[0].id_usuario,
        datos.observaciones
      ]
    );

    if (transaccionPropia) {
      await cliente.query("COMMIT");
    }

    finalizada = true;

    return {
      estado: "correcto" as const,
      pago: resultado.rows[0]
    };

  } finally {
    if (transaccionPropia) {
      if (!finalizada) {
        try {
          await cliente.query("ROLLBACK");
        } catch (error) {
          console.error(
            "Error al revertir saldo:",
            error
          );
        }
      }

      cliente.release();
    }
  }
}
