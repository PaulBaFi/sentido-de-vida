
import assert from "node:assert/strict";

import { pool } from "../src/config/database";

import { insertarCita,registrarResultadoCitaBD,cancelarCitaPacienteBD } from "../src/modules/citas/citas.repository";

import {
  ejecutarVencimientosBD
} from "../src/modules/citas/citas.vencimientos.repository";

import {
  revisarAnticipoBD,
  registrarSaldoBD,
  corregirAnticipoBD
} from "../src/modules/pagos/pagos.repository";


import {
  solicitarReprogramacionBD,
  resolverReprogramacionBD
} from "../src/modules/citas/citas.reprogramaciones.repository";



const authId = "7b210b62-d1bc-44f2-b558-621e7cff28d5";

const idPsicologo =
  "f7b6e718-41d1-4e89-89be-6971c0d3bf70";

const idHorario =
  "0b8083e5-6e7a-4243-ba9a-eba724c5b8bf";

const idServicio =
  "4cfd87db-d643-4058-accc-963d2c4fbce2";

async function probarReserva() {
  const conexion = await pool.connect();

  try {
    await conexion.query("BEGIN");

    // Activar temporalmente al psicólogo ficticio.
    const psicologo = await conexion.query(
      `
      UPDATE public.psicologos
      SET activo = TRUE
      WHERE id_psicologo = $1::uuid
        AND numero_colegiatura = 'TEST-0001'
      RETURNING id_psicologo
      `,
      [idPsicologo]
    );

    assert.equal(
      psicologo.rowCount,
      1,
      "No se encontró el psicólogo de prueba"
    );

    // Activar temporalmente su horario.
    const horario = await conexion.query(
      `
      UPDATE public.horarios
      SET activo = TRUE
      WHERE id_horario = $1::uuid
        AND id_psicologo = $2::uuid
      RETURNING id_horario
      `,
      [idHorario, idPsicologo]
    );

    assert.equal(
      horario.rowCount,
      1,
      "No se encontró el horario de prueba"
    );

    // Probar la misma operación SQL del backend.
    const cita = await insertarCita(
      authId,
      {
        id_psicologo: idPsicologo,
        id_servicio: idServicio,
        fecha: "2026-12-07",
        hora_inicio: "13:00",
        modalidad: "presencial"
      },
      conexion
    );

    assert.ok(cita, "No se pudo registrar la cita");

    assert.equal(cita.estado_cita, "pendiente_pago");
    assert.equal(cita.hora_inicio, "13:00:00");
    assert.equal(cita.hora_fin, "13:45:00");

    console.log("✅ Reserva de prueba exitosa");
    console.log("ID de cita:", cita.id_cita);
    console.log("Estado:", cita.estado_cita);
    console.log("Horario:", cita.hora_inicio, "-", cita.hora_fin);
    console.log("Tarifa:", cita.tarifa_acordada);


    // ===========================================
    // PRUEBA: DOS CONEXIONES, MISMO HORARIO
    // ===========================================

    // La conexión principal ya tiene una cita
    // registrada, pero aún sin COMMIT.

    const datosConcurrencia = await conexion.query<{
      id_paciente: string;
      id_psicologo: string;
      id_servicio: string;
      fecha_cita: string;
      hora_inicio: string;
      hora_fin: string;
      modalidad: string;
      tarifa_acordada: string;
    }>(
      `
      SELECT
        id_paciente,
        id_psicologo,
        id_servicio,
        fecha_cita::text,
        hora_inicio::text,
        hora_fin::text,
        modalidad,
        tarifa_acordada::text
      FROM public.citas
      WHERE id_cita = $1::uuid
      `,
      [cita.id_cita]
    );

    const datosOriginales = datosConcurrencia.rows[0];

    assert.ok(
      datosOriginales,
      "No se encontraron los datos de la cita"
    );

    const conexionRival = await pool.connect();

    try {
      await conexionRival.query("BEGIN");

      // Limitar la espera únicamente en esta
      // transacción de prueba.
      await conexionRival.query(
        "SET LOCAL lock_timeout = '1500ms'"
      );

      let codigoError: string | undefined;

      try {
        // Intentar insertar otra cita que ocupa
        // exactamente el mismo horario.
        // Esta inserción prueba directamente
        // la restricción PostgreSQL.
        await conexionRival.query(
          `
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
          VALUES (
            $1::uuid,
            $2::uuid,
            $3::uuid,
            $4::date,
            $5::time,
            $6::time,
            $7::varchar,
            'pendiente_pago',
            $8::numeric
          )
          `,
          [
            datosOriginales.id_paciente,
            datosOriginales.id_psicologo,
            datosOriginales.id_servicio,
            datosOriginales.fecha_cita,
            datosOriginales.hora_inicio,
            datosOriginales.hora_fin,
            datosOriginales.modalidad,
            datosOriginales.tarifa_acordada
          ]
        );

      } catch (error: unknown) {
        if (
          typeof error === "object" &&
          error !== null &&
          "code" in error
        ) {
          codigoError = String(error.code);
        } else {
          throw error;
        }
      }

      assert.equal(
        codigoError,
        "55P03",
        "La segunda conexión debía esperar por el horario ocupado"
      );

      console.log(
        "✅ Conflicto entre dos conexiones detectado"
      );

      console.log(
        "✅ Segunda reserva bloqueada por PostgreSQL"
      );

    } finally {
      try {
        await conexionRival.query("ROLLBACK");
      } finally {
        conexionRival.release();
      }
    }

    console.log(
      "✅ Segunda transacción revertida"
    );


    // PRUEBA: Cancelación ordinaria del paciente.
    await conexion.query(
      "SAVEPOINT antes_cancelacion"
    );

    const cancelacion =
      await cancelarCitaPacienteBD(
        authId,
        cita.id_cita,
        "Cancelación anticipada de prueba",
        conexion
      );

    assert.equal(
      cancelacion.estado,
      "correcto",
      "No se pudo cancelar la cita"
    );

    const estadoCancelado = await conexion.query<{
      estado_cita: string;
    }>(
      `
      SELECT estado_cita
      FROM public.citas
      WHERE id_cita = $1::uuid
      `,
      [cita.id_cita]
    );

    assert.equal(
      estadoCancelado.rows[0].estado_cita,
      "cancelada"
    );

    const historialCancelacion = await conexion.query<{
      estado_anterior: string;
      estado_nuevo: string;
      id_usuario: string;
    }>(
      `
      SELECT
        estado_anterior,
        estado_nuevo,
        id_usuario
      FROM public.citas_historial_estados
      WHERE id_cita = $1::uuid
        AND estado_nuevo = 'cancelada'
      `,
      [cita.id_cita]
    );

    assert.equal(
      historialCancelacion.rows.length,
      1
    );

    assert.equal(
      historialCancelacion.rows[0].estado_anterior,
      "pendiente_pago"
    );

    assert.ok(
      historialCancelacion.rows[0].id_usuario
    );

    console.log(
      "✅ Cancelación anticipada registrada"
    );

    console.log(
      "✅ Historial de cancelación registrado"
    );

    // Impedir cancelar nuevamente la misma cita.
    const segundaCancelacion =
      await cancelarCitaPacienteBD(
        authId,
        cita.id_cita,
        "Segunda cancelación de prueba",
        conexion
      );

    assert.equal(
      segundaCancelacion.estado,
      "no_disponible"
    );

    console.log(
      "✅ Segunda cancelación rechazada"
    );

    // Restaurar la reserva original para
    // continuar las pruebas de pagos y atención.
    await conexion.query(
      "ROLLBACK TO SAVEPOINT antes_cancelacion"
    );

    
    // PRUEBA: Reserva vencida después de 24 horas.
    await conexion.query(
      "SAVEPOINT antes_vencimiento_reserva"
    );

    await conexion.query(
      `
      UPDATE public.citas
      SET fecha_registro =
        NOW() - INTERVAL '25 hours'
      WHERE id_cita = $1::uuid
      `,
      [cita.id_cita]
    );

    const vencimientoReserva =
      await ejecutarVencimientosBD({
        conexion,
        idCita: cita.id_cita
      });

    assert.equal(
      vencimientoReserva.reservas_vencidas,
      1
    );

    const citaVencida = await conexion.query<{
      estado_cita: string;
    }>(
      `
      SELECT estado_cita
      FROM public.citas
      WHERE id_cita = $1::uuid
      `,
      [cita.id_cita]
    );

    assert.equal(
      citaVencida.rows[0].estado_cita,
      "vencida"
    );

    console.log(
      "✅ Reserva sin pagar vencida después de 24 horas"
    );

    // Restaurar la cita pendiente de pago
    // para continuar con las demás pruebas.
    await conexion.query(
      "ROLLBACK TO SAVEPOINT antes_vencimiento_reserva"
    );


  
    // Registrar un anticipo ficticio del 50 %
    const resultadoPago = await conexion.query<{
      id_pago: string;
      monto: string;
      estado_pago: string;
    }>(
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
      SELECT
        c.id_cita,
        'anticipo',
        ROUND(c.tarifa_acordada * 0.50, 2),
        'transferencia',
        'pendiente_verificacion',
        'PRUEBA-0001',
        'pruebas/comprobante-simulado.pdf'
      FROM public.citas c
      WHERE c.id_cita = $1::uuid
      RETURNING
        id_pago,
        monto::text AS monto,
        estado_pago
      `,
      [cita.id_cita]
    );

    const pago = resultadoPago.rows[0];

    assert.ok(pago, "No se registró el anticipo");
    assert.equal(Number(pago.monto), 35);
    assert.equal(
      pago.estado_pago,
      "pendiente_verificacion"
    );

    // Cambiar el estado de la cita
    await conexion.query(
      `
      UPDATE public.citas
      SET
        estado_cita = 'pendiente_revision',
        fecha_modificacion = NOW()
      WHERE id_cita = $1::uuid
      `,
      [cita.id_cita]
    );

    // Comprobar el estado final
    const verificacion = await conexion.query<{
      estado_cita: string;
    }>(
      `
      SELECT estado_cita
      FROM public.citas
      WHERE id_cita = $1::uuid
      `,
      [cita.id_cita]
    );

    assert.equal(
      verificacion.rows[0].estado_cita,
      "pendiente_revision"
    );

    console.log("✅ Anticipo registrado correctamente");
    console.log("Monto:", pago.monto);
    console.log("Estado del pago:", pago.estado_pago);
    console.log(
      "Estado de la cita:",
      verificacion.rows[0].estado_cita
    );

  
    // Guardar el estado anterior a la revisión.
    await conexion.query(
      "SAVEPOINT antes_revision"
    );

    // PRUEBA 1: Observar el anticipo.
    const observacion = await revisarAnticipoBD(
      pago.id_pago,
      authId,
      "observar",
      "Comprobante ilegible - prueba",
      conexion
    );

    assert.equal(
      observacion.estado,
      "correcto",
      "No se pudo observar el anticipo"
    );

    const estadoObservado = await conexion.query(
      `
      SELECT
        pg.estado_pago,
        c.estado_cita
      FROM public.pagos pg
      INNER JOIN public.citas c
        ON c.id_cita = pg.id_cita
      WHERE pg.id_pago = $1::uuid
      `,
      [pago.id_pago]
    );

    assert.equal(
      estadoObservado.rows[0].estado_pago,
      "observado"
    );

    assert.equal(
      estadoObservado.rows[0].estado_cita,
      "pendiente_revision"
    );

    console.log("✅ Observación de anticipo correcta");


    // PRUEBA: Corrección vencida después de 12 horas.
    await conexion.query(
      "SAVEPOINT antes_vencimiento_correccion"
    );

    await conexion.query(
      `
      UPDATE public.pagos
      SET fecha_observacion =
        NOW() - INTERVAL '13 hours'
      WHERE id_pago = $1::uuid
      `,
      [pago.id_pago]
    );

    const vencimientoCorreccion =
      await ejecutarVencimientosBD({
        conexion,
        idCita: cita.id_cita
      });

    assert.equal(
      vencimientoCorreccion.correcciones_vencidas,
      1
    );

    const citaPorCorreccion =
      await conexion.query<{
        estado_cita: string;
      }>(
        `
        SELECT estado_cita
        FROM public.citas
        WHERE id_cita = $1::uuid
        `,
        [cita.id_cita]
      );

    assert.equal(
      citaPorCorreccion.rows[0].estado_cita,
      "vencida"
    );

    console.log(
      "✅ Corrección vencida después de 12 horas"
    );

    // Restaurar la observación original
    // para continuar probando el reenvío.
    await conexion.query(
      "ROLLBACK TO SAVEPOINT antes_vencimiento_correccion"
    );



    // PRUEBA 3: Corregir un comprobante observado.
    const fechaObservacion = await conexion.query<{
      fecha_observacion: Date | null;
    }>(
      `
      SELECT fecha_observacion
      FROM public.pagos
      WHERE id_pago = $1::uuid
      `,
      [pago.id_pago]
    );

    assert.ok(
      fechaObservacion.rows[0]?.fecha_observacion,
      "No se registró el inicio del plazo de corrección"
    );

    const rutaAnterior =
      "pruebas/comprobante-simulado.pdf";

    const rutaNueva =
      "pruebas/comprobante-corregido.pdf";

    const correccion = await corregirAnticipoBD(
      authId,
      pago.id_pago,
      rutaNueva,
      conexion
    );

    assert.equal(
      correccion.estado,
      "correcto",
      "No se pudo corregir el anticipo"
    );

    // Comprobar que se conservó el mismo pago.
    const pagoCorregido = await conexion.query<{
      id_pago: string;
      estado_pago: string;
      comprobante_path: string;
      fecha_observacion: Date | null;
      verificado_por: string | null;
      estado_cita: string;
    }>(
      `
      SELECT
        pg.id_pago,
        pg.estado_pago,
        pg.comprobante_path,
        pg.fecha_observacion,
        pg.verificado_por,
        c.estado_cita
      FROM public.pagos pg
      INNER JOIN public.citas c
        ON c.id_cita = pg.id_cita
      WHERE pg.id_pago = $1::uuid
      `,
      [pago.id_pago]
    );

    const registro = pagoCorregido.rows[0];

    assert.ok(registro);
    assert.equal(registro.id_pago, pago.id_pago);
    assert.equal(
      registro.estado_pago,
      "pendiente_verificacion"
    );
    assert.equal(registro.comprobante_path, rutaNueva);
    assert.equal(
      registro.estado_cita,
      "pendiente_revision"
    );
    assert.equal(registro.fecha_observacion, null);
    assert.equal(registro.verificado_por, null);

    // Verificar historial del comprobante reemplazado.
    const historial = await conexion.query<{
      comprobante_anterior: string;
      comprobante_nuevo: string;
      observacion_anterior: string | null;
      observado_por: string | null;
      corregido_por: string;
    }>(
      `
      SELECT
        comprobante_anterior,
        comprobante_nuevo,
        observacion_anterior,
        observado_por,
        corregido_por
      FROM public.pagos_historial_comprobantes
      WHERE id_pago = $1::uuid
      `,
      [pago.id_pago]
    );

    assert.equal(
      historial.rows.length,
      1,
      "El historial debe contener una corrección"
    );

    const cambio = historial.rows[0];

    assert.equal(
      cambio.comprobante_anterior,
      rutaAnterior
    );
    assert.equal(
      cambio.comprobante_nuevo,
      rutaNueva
    );
    assert.equal(
      cambio.observacion_anterior,
      "Comprobante ilegible - prueba"
    );
    assert.ok(cambio.observado_por);
    assert.ok(cambio.corregido_por);

    console.log("✅ Corrección de comprobante exitosa");
    console.log("✅ Historial de comprobantes registrado");
    console.log("Estado del pago:", registro.estado_pago);
    console.log("Estado de la cita:", registro.estado_cita);


    // Deshacer solo la revisión, conservando
    // la cita y el anticipo de prueba.
    await conexion.query(
      "ROLLBACK TO SAVEPOINT antes_revision"
    );

    // PRUEBA 2: Aprobar el mismo anticipo.
    const aprobacion = await revisarAnticipoBD(
      pago.id_pago,
      authId,
      "aprobar",
      "Transferencia verificada - prueba",
      conexion
    );

    assert.equal(
      aprobacion.estado,
      "correcto",
      "No se pudo aprobar el anticipo"
    );

    const estadoAprobado = await conexion.query(
      `
      SELECT
        pg.estado_pago,
        pg.verificado_por,
        pg.fecha_verificacion,
        c.estado_cita
      FROM public.pagos pg
      INNER JOIN public.citas c
        ON c.id_cita = pg.id_cita
      WHERE pg.id_pago = $1::uuid
      `,
      [pago.id_pago]
    );

    assert.equal(
      estadoAprobado.rows[0].estado_pago,
      "verificado"
    );

    assert.equal(
      estadoAprobado.rows[0].estado_cita,
      "confirmada"
    );

    assert.ok(
      estadoAprobado.rows[0].verificado_por,
      "Falta registrar el usuario revisor"
    );

    assert.ok(
      estadoAprobado.rows[0].fecha_verificacion,
      "Falta registrar la fecha de verificación"
    );

    console.log("✅ Aprobación de anticipo correcta");
    console.log(
      "Estado del pago:",
      estadoAprobado.rows[0].estado_pago
    );
    console.log(
      "Estado de la cita:",
      estadoAprobado.rows[0].estado_cita
    );
    console.log("✅ Usuario y fecha de revisión registrados");

    
    // ========================================
    // PRUEBA: HORARIO OCUPADO ANTES DE APROBAR
    // ========================================

    await conexion.query(
      "SAVEPOINT antes_conflicto_reprogramacion"
    );

    // 1. Solicitar un horario que está libre.
    const solicitudConflicto =
      await solicitarReprogramacionBD(
        authId,
        cita.id_cita,
        {
          fecha_nueva: "2026-12-14",
          hora_inicio_nueva: "13:00",
          motivo: "Cambio de fecha para prueba de conflicto"
        },
        conexion
      );

    assert.equal(
      solicitudConflicto.estado,
      "correcto"
    );

    if (solicitudConflicto.estado !== "correcto") {
      throw new Error(
        "No se creó la solicitud de prueba"
      );
    }

    console.log(
      "✅ Solicitud para horario libre registrada"
    );

    // 2. Simular que el horario solicitado
    // ahora es ocupado por otra reserva.
    const citaOcupante = await insertarCita(
      authId,
      {
        id_psicologo: idPsicologo,
        id_servicio: idServicio,
        fecha: "2026-12-14",
        hora_inicio: "13:00",
        modalidad: "presencial"
      },
      conexion
    );

    assert.ok(
      citaOcupante,
      "No se pudo simular la ocupación del horario"
    );

    console.log(
      "✅ Horario solicitado ocupado por otra reserva"
    );

    // 3. Recepción intenta aprobar el cambio.
    const resolucionConflicto =
      await resolverReprogramacionBD(
        authId,
        solicitudConflicto.solicitud.id_reprogramacion,
        "aprobar",
        "Verificación de disponibilidad",
        conexion
      );

    assert.equal(
      resolucionConflicto.estado,
      "horario_no_disponible"
    );

    console.log(
      "✅ Aprobación rechazada por conflicto de horario"
    );

    // 4. Verificar que la cita original
    // no cambió de fecha ni de estado.
    const citaSinCambios = await conexion.query<{
      fecha_cita: string;
      hora_inicio: string;
      estado_cita: string;
    }>(
      `
      SELECT
        fecha_cita::text AS fecha_cita,
        hora_inicio::text AS hora_inicio,
        estado_cita
      FROM public.citas
      WHERE id_cita = $1::uuid
      `,
      [cita.id_cita]
    );

    assert.equal(
      citaSinCambios.rows[0].fecha_cita,
      "2026-12-07"
    );

    assert.equal(
      citaSinCambios.rows[0].hora_inicio,
      "13:00:00"
    );

    assert.equal(
      citaSinCambios.rows[0].estado_cita,
      "confirmada"
    );

    // 5. Verificar que la solicitud
    // continúa pendiente.
    const solicitudSinResolver =
      await conexion.query<{
        estado: string;
      }>(
        `
        SELECT estado
        FROM public.reprogramaciones_citas
        WHERE id_reprogramacion = $1::uuid
        `,
        [
          solicitudConflicto.solicitud.id_reprogramacion
        ]
      );

    assert.equal(
      solicitudSinResolver.rows[0].estado,
      "pendiente"
    );

    console.log(
      "✅ Cita original conservada"
    );

    console.log(
      "✅ Solicitud permanece pendiente"
    );

    // 6. Revertir este escenario completo.
    await conexion.query(
      "ROLLBACK TO SAVEPOINT antes_conflicto_reprogramacion"
    );

    console.log(
      "✅ Escenario de conflicto revertido"
    );


    // ========================================
    // PRUEBAS DE REPROGRAMACIÓN DE CITAS
    // ========================================

    await conexion.query(
      "SAVEPOINT antes_reprogramaciones"
    );

    // Guardar el horario original.
    const original = await conexion.query<{
      fecha_cita: string;
      hora_inicio: string;
      estado_cita: string;
    }>(
      `
      SELECT
        fecha_cita::text AS fecha_cita,
        hora_inicio::text AS hora_inicio,
        estado_cita
      FROM public.citas
      WHERE id_cita = $1::uuid
      `,
      [cita.id_cita]
    );

    const horarioOriginal = original.rows[0];

    assert.equal(
      horarioOriginal.estado_cita,
      "confirmada"
    );

    // ========================================
    // PRUEBA 1: SOLICITAR REPROGRAMACIÓN
    // ========================================

    const solicitud = await solicitarReprogramacionBD(
      authId,
      cita.id_cita,
      {
        fecha_nueva: "2026-12-14",
        hora_inicio_nueva: "13:00",
        motivo: "Cambio de fecha por motivos personales"
      },
      conexion
    );

    assert.equal(
      solicitud.estado,
      "correcto",
      "No se pudo registrar la solicitud"
    );

    if (solicitud.estado !== "correcto") {
      throw new Error("Solicitud no registrada");
    }

    const idReprogramacion =
      solicitud.solicitud.id_reprogramacion;

    assert.equal(
      solicitud.solicitud.estado,
      "pendiente"
    );

    console.log(
      "✅ Solicitud de reprogramación registrada"
    );

    // Verificar que una solicitud pendiente
    // no modifica inmediatamente la cita.
    const citaPendiente = await conexion.query<{
      fecha_cita: string;
      hora_inicio: string;
    }>(
      `
      SELECT
        fecha_cita::text AS fecha_cita,
        hora_inicio::text AS hora_inicio
      FROM public.citas
      WHERE id_cita = $1::uuid
      `,
      [cita.id_cita]
    );

    assert.equal(
      citaPendiente.rows[0].fecha_cita,
      horarioOriginal.fecha_cita
    );

    assert.equal(
      citaPendiente.rows[0].hora_inicio,
      horarioOriginal.hora_inicio
    );

    console.log(
      "✅ Horario original conservado"
    );

    // ========================================
    // PRUEBA 2: EVITAR SOLICITUD DUPLICADA
    // ========================================

    const duplicada = await solicitarReprogramacionBD(
      authId,
      cita.id_cita,
      {
        fecha_nueva: "2026-12-14",
        hora_inicio_nueva: "13:00",
        motivo: "Segunda solicitud de prueba"
      },
      conexion
    );

    assert.equal(
      duplicada.estado,
      "solicitud_pendiente"
    );

    console.log(
      "✅ Solicitud pendiente duplicada rechazada"
    );

    // Conservar la solicitud original
    // para probar dos decisiones distintas.
    await conexion.query(
      "SAVEPOINT antes_resolucion"
    );

    // ========================================
    // PRUEBA 3: RECHAZAR REPROGRAMACIÓN
    // ========================================

    const rechazo = await resolverReprogramacionBD(
      authId,
      idReprogramacion,
      "rechazar",
      "Horario no autorizado por recepción",
      conexion
    );

    assert.equal(
      rechazo.estado,
      "correcto",
      "No se pudo rechazar la solicitud"
    );

    if (rechazo.estado !== "correcto") {
      throw new Error("Rechazo no registrado");
    }

    assert.equal(
      rechazo.solicitud.estado,
      "rechazada"
    );

    const citaRechazada = await conexion.query<{
      fecha_cita: string;
      hora_inicio: string;
    }>(
      `
      SELECT
        fecha_cita::text AS fecha_cita,
        hora_inicio::text AS hora_inicio
      FROM public.citas
      WHERE id_cita = $1::uuid
      `,
      [cita.id_cita]
    );

    assert.equal(
      citaRechazada.rows[0].fecha_cita,
      horarioOriginal.fecha_cita
    );

    assert.equal(
      citaRechazada.rows[0].hora_inicio,
      horarioOriginal.hora_inicio
    );

    console.log(
      "✅ Reprogramación rechazada correctamente"
    );

    console.log(
      "✅ Cita original conservada tras el rechazo"
    );

    // Restaurar la solicitud pendiente,
    // para comprobar ahora la aprobación.
    await conexion.query(
      "ROLLBACK TO SAVEPOINT antes_resolucion"
    );

    // ========================================
    // PRUEBA 4: APROBAR REPROGRAMACIÓN
    // ========================================

    
    
const aprobacionReprogramacion =
  await resolverReprogramacionBD(
    authId,
    idReprogramacion,
    "aprobar",
    "Nuevo horario autorizado por recepción",
    conexion
  );

assert.equal(
  aprobacionReprogramacion.estado,
  "correcto",
  "No se pudo aprobar la reprogramación"
);

if (aprobacionReprogramacion.estado !== "correcto") {
  throw new Error("Aprobación no registrada");
}

assert.equal(
  aprobacionReprogramacion.solicitud.estado,
  "aprobada"
);

assert.ok(
  aprobacionReprogramacion.solicitud.aprobado_por
);

assert.ok(
  aprobacionReprogramacion.solicitud.fecha_resolucion
);



    assert.equal(
      aprobacionReprogramacion.estado,
      "correcto",
      "No se pudo aprobar la reprogramación"
    );

    if (aprobacionReprogramacion.estado !== "correcto") {
      throw new Error("Aprobación no registrada");
    }

    assert.equal(
      aprobacionReprogramacion.solicitud.estado,
      "aprobada"
    );

    assert.ok(
      aprobacionReprogramacion.solicitud.aprobado_por
    );

    assert.ok(
      aprobacionReprogramacion.solicitud.fecha_resolucion
    );

    const citaReprogramada = await conexion.query<{
      id_cita: string;
      fecha_cita: string;
      hora_inicio: string;
      hora_fin: string;
      estado_cita: string;
    }>(
      `
      SELECT
        id_cita,
        fecha_cita::text AS fecha_cita,
        hora_inicio::text AS hora_inicio,
        hora_fin::text AS hora_fin,
        estado_cita
      FROM public.citas
      WHERE id_cita = $1::uuid
      `,
      [cita.id_cita]
    );

    const nuevaCita = citaReprogramada.rows[0];

    assert.equal(
      nuevaCita.id_cita,
      cita.id_cita
    );

    assert.equal(
      nuevaCita.fecha_cita,
      "2026-12-14"
    );

    assert.equal(
      nuevaCita.hora_inicio,
      "13:00:00"
    );

    assert.equal(
      nuevaCita.hora_fin,
      "13:45:00"
    );

    assert.equal(
      nuevaCita.estado_cita,
      "confirmada"
    );

    console.log(
      "✅ Reprogramación aprobada correctamente"
    );

    console.log(
      "✅ Nuevo horario: 2026-12-14 13:00 - 13:45"
    );

    // ========================================
    // PRUEBA 5: CONSERVAR EL ANTICIPO
    // ========================================

    const pagoConservado = await conexion.query<{
      total: number;
      monto: string;
    }>(
      `
      SELECT
        COUNT(*)::integer AS total,
        COALESCE(SUM(monto), 0)::text AS monto
      FROM public.pagos
      WHERE id_cita = $1::uuid
        AND tipo_pago = 'anticipo'
        AND estado_pago = 'verificado'
      `,
      [cita.id_cita]
    );

    assert.equal(
      pagoConservado.rows[0].total,
      1
    );

    assert.equal(
      Number(pagoConservado.rows[0].monto),
      35
    );

    console.log(
      "✅ Anticipo de S/ 35.00 conservado"
    );

    // ========================================
    // PRUEBA 6: IMPEDIR DOBLE APROBACIÓN
    // ========================================

    const segundaAprobacion =
      await resolverReprogramacionBD(
        authId,
        idReprogramacion,
        "aprobar",
        "Intento de segunda aprobación",
        conexion
      );

    assert.equal(
      segundaAprobacion.estado,
      "ya_resuelta"
    );

    console.log(
      "✅ Segunda resolución rechazada"
    );



    // ========================================
    // PRUEBA: MÁXIMO DOS REPROGRAMACIONES
    // ========================================

    // La primera reprogramación aprobada
    // fue para el 14 de diciembre.

    // SEGUNDA REPROGRAMACIÓN
    const segundaSolicitud =
      await solicitarReprogramacionBD(
        authId,
        cita.id_cita,
        {
          fecha_nueva: "2026-12-21",
          hora_inicio_nueva: "13:00",
          motivo: "Segundo cambio de fecha de prueba"
        },
        conexion
      );

    assert.equal(
      segundaSolicitud.estado,
      "correcto"
    );

    if (segundaSolicitud.estado !== "correcto") {
      throw new Error(
        "No se registró la segunda solicitud"
      );
    }

    const segundaAprobacionReprogramacion =
      await resolverReprogramacionBD(
        authId,
        segundaSolicitud.solicitud.id_reprogramacion,
        "aprobar",
        "Segunda reprogramación autorizada",
        conexion
      );

    assert.equal(
      segundaAprobacionReprogramacion.estado,
      "correcto"
    );

    console.log(
      "✅ Segunda reprogramación aprobada"
    );

    // TERCER INTENTO
    const tercerIntento =
      await solicitarReprogramacionBD(
        authId,
        cita.id_cita,
        {
          fecha_nueva: "2026-12-28",
          hora_inicio_nueva: "13:00",
          motivo: "Tercer cambio de fecha de prueba"
        },
        conexion
      );

    assert.equal(
      tercerIntento.estado,
      "limite_alcanzado"
    );

    console.log(
      "✅ Tercera reprogramación rechazada"
    );

    // Comprobar que únicamente existen
    // dos reprogramaciones aprobadas.
    const conteoReprogramaciones =
      await conexion.query<{
        total: number;
      }>(
        `
        SELECT COUNT(*)::integer AS total
        FROM public.reprogramaciones_citas
        WHERE id_cita = $1::uuid
          AND estado = 'aprobada'
        `,
        [cita.id_cita]
      );

    assert.equal(
      conteoReprogramaciones.rows[0].total,
      2
    );

    console.log(
      "✅ Límite máximo de dos cambios verificado"
    );

    // Comprobar que el tercer intento
    // no modificó el horario de la cita.
    const horarioFinal = await conexion.query<{
      fecha_cita: string;
      estado_cita: string;
    }>(
      `
      SELECT
        fecha_cita::text AS fecha_cita,
        estado_cita
      FROM public.citas
      WHERE id_cita = $1::uuid
      `,
      [cita.id_cita]
    );

    assert.equal(
      horarioFinal.rows[0].fecha_cita,
      "2026-12-21"
    );

    assert.equal(
      horarioFinal.rows[0].estado_cita,
      "confirmada"
    );

    console.log(
      "✅ Cita confirmada y horario conservado"
    );

    // Restaurar todos los cambios de
    // reprogramación para continuar las
    // pruebas anteriores de saldo y atención.
    await conexion.query(
      "ROLLBACK TO SAVEPOINT antes_reprogramaciones"
    );

    console.log(
      "✅ Horario original restaurado para continuar pruebas"
    );

    // Simular que llegó el día de la atención.
    // Solo dentro de esta transacción de prueba.
    await conexion.query(
      `
      UPDATE public.citas
      SET fecha_cita =
        (NOW() AT TIME ZONE 'America/Lima')::date
      WHERE id_cita = $1::uuid
      `,
      [cita.id_cita]
    );

    const saldo = await registrarSaldoBD(
      authId,
      {
        id_cita: cita.id_cita,
        metodo_pago: "efectivo",
        numero_operacion: null,
        observaciones: "Cobro presencial de prueba"
      },
      conexion
    );

    assert.equal(
      saldo.estado,
      "correcto",
      "No se pudo registrar el saldo"
    );

    if (saldo.estado !== "correcto") {
      throw new Error("Saldo no registrado");
    }

    assert.equal(Number(saldo.pago.monto), 35);
    assert.equal(saldo.pago.estado_pago, "verificado");

    console.log("✅ Saldo del 50 % registrado");
    console.log("Monto del saldo:", saldo.pago.monto);
    console.log("Estado:", saldo.pago.estado_pago);

    // Comprobar que no permite cobrar dos veces.
    const duplicado = await registrarSaldoBD(
      authId,
      {
        id_cita: cita.id_cita,
        metodo_pago: "efectivo",
        numero_operacion: null,
        observaciones: "Segundo cobro de prueba"
      },
      conexion
    );

    assert.equal(duplicado.estado, "duplicado");

    console.log("✅ Segundo cobro rechazado");

    // Verificar el total pagado.
    const total = await conexion.query<{
      total_pagado: string;
    }>(
      `
      SELECT
        COALESCE(SUM(monto), 0)::text
          AS total_pagado
      FROM public.pagos
      WHERE id_cita = $1::uuid
        AND estado_pago = 'verificado'
        AND tipo_pago IN ('anticipo', 'saldo')
      `,
      [cita.id_cita]
    );

    assert.equal(
      Number(total.rows[0].total_pagado),
      70
    );

    console.log(
      "✅ Total pagado:",
      total.rows[0].total_pagado
    );

    
    // ========================================
    // PRUEBA: RESULTADO DE LA ATENCIÓN
    // ========================================

    // Simular que la cita ocurrió ayer.
    // Este cambio solo existe dentro de
    // nuestra transacción de prueba.
    await conexion.query(
      `
      UPDATE public.citas
      SET fecha_cita =
        (NOW() AT TIME ZONE 'America/Lima')::date - 1
      WHERE id_cita = $1::uuid
      `,
      [cita.id_cita]
    );

    await conexion.query(
      "SAVEPOINT antes_resultado"
    );

    // ========================================
    // PRUEBA 1: PACIENTE NO ASISTIÓ
    // ========================================

    const inasistencia = await registrarResultadoCitaBD(
      authId,
      cita.id_cita,
      "no_asistio",
      "Paciente no se presentó a la cita",
      conexion
    );

    assert.equal(
      inasistencia.estado,
      "correcto",
      "No se pudo registrar la inasistencia"
    );

    const estadoInasistencia = await conexion.query<{
      estado_cita: string;
    }>(
      `
      SELECT estado_cita
      FROM public.citas
      WHERE id_cita = $1::uuid
      `,
      [cita.id_cita]
    );

    assert.equal(
      estadoInasistencia.rows[0].estado_cita,
      "no_asistio"
    );

    const historialInasistencia = await conexion.query<{
      estado_anterior: string;
      estado_nuevo: string;
      id_usuario: string;
      motivo: string | null;
    }>(
      `
      SELECT
        estado_anterior,
        estado_nuevo,
        id_usuario,
        motivo
      FROM public.citas_historial_estados
      WHERE id_cita = $1::uuid
        AND estado_nuevo = 'no_asistio'
      `,
      [cita.id_cita]
    );

    assert.equal(historialInasistencia.rows.length, 1);
    assert.equal(
      historialInasistencia.rows[0].estado_anterior,
      "confirmada"
    );
    assert.equal(
      historialInasistencia.rows[0].estado_nuevo,
      "no_asistio"
    );
    assert.ok(historialInasistencia.rows[0].id_usuario);
    assert.ok(historialInasistencia.rows[0].motivo);

    console.log("✅ Inasistencia registrada correctamente");
    console.log("✅ Historial de inasistencia registrado");

    // Deshacer únicamente la inasistencia.
    // La cita vuelve a confirmada.
    await conexion.query(
      "ROLLBACK TO SAVEPOINT antes_resultado"
    );

    // ========================================
    // PRUEBA 2: CITA ATENDIDA
    // ========================================

    const atencion = await registrarResultadoCitaBD(
      authId,
      cita.id_cita,
      "atendida",
      "Atención realizada y pago completo verificado",
      conexion
    );

    assert.equal(
      atencion.estado,
      "correcto",
      "No se pudo registrar la atención"
    );

    const estadoAtencion = await conexion.query<{
      estado_cita: string;
    }>(
      `
      SELECT estado_cita
      FROM public.citas
      WHERE id_cita = $1::uuid
      `,
      [cita.id_cita]
    );

    assert.equal(
      estadoAtencion.rows[0].estado_cita,
      "atendida"
    );

    const historialAtencion = await conexion.query<{
      estado_anterior: string;
      estado_nuevo: string;
      id_usuario: string;
    }>(
      `
      SELECT
        estado_anterior,
        estado_nuevo,
        id_usuario
      FROM public.citas_historial_estados
      WHERE id_cita = $1::uuid
        AND estado_nuevo = 'atendida'
      `,
      [cita.id_cita]
    );

    assert.equal(historialAtencion.rows.length, 1);
    assert.equal(
      historialAtencion.rows[0].estado_anterior,
      "confirmada"
    );
    assert.equal(
      historialAtencion.rows[0].estado_nuevo,
      "atendida"
    );
    assert.ok(historialAtencion.rows[0].id_usuario);

    console.log("✅ Cita atendida correctamente");
    console.log("✅ Historial de atención registrado");

    // ========================================
    // PRUEBA 3: EVITAR RESULTADOS DUPLICADOS
    // ========================================

    const segundoResultado =
      await registrarResultadoCitaBD(
        authId,
        cita.id_cita,
        "no_asistio",
        "Intento de modificar una cita atendida",
        conexion
      );

    assert.equal(
      segundoResultado.estado,
      "no_disponible"
    );

    console.log("✅ Segundo resultado rechazado");

  } finally {
    // Deshacer TODOS los cambios de esta prueba.
    try {
      await conexion.query("ROLLBACK");
      console.log("↩️ Transacción revertida");
    } finally {
      conexion.release();
      await pool.end();
    }
  }
}

probarReserva().catch(error => {
  console.error("❌ Error en la prueba:", error);
  process.exitCode = 1;
});
