
import {
  useEffect,
  useState,
  type FormEvent
} from "react";

import "./ReprogramacionesRecepcion.css";

// =====================================
// TIPOS
// =====================================

interface SolicitudReprogramacion {
  id_reprogramacion: string;
  id_cita: string;

  fecha_anterior: string;
  hora_inicio_anterior: string;
  hora_fin_anterior: string;

  fecha_nueva: string;
  hora_inicio_nueva: string;
  hora_fin_nueva: string;

  motivo: string | null;
  estado: string;
  origen_solicitud?: string;

  fecha_registro: string;

  paciente: string;
  psicologo: string;
  servicio: string;
}

interface RespuestaPendientes {
  success?: boolean;
  message?: string;
  total?: number;
  solicitudes?: SolicitudReprogramacion[];
}

interface RespuestaResolucion {
  success?: boolean;
  message?: string;
}

interface Props {
  token: string;
  onVolver: () => void;
}

type Decision = "aprobar" | "rechazar";

interface RevisionActiva {
  id_reprogramacion: string;
  decision: Decision;
}

// =====================================
// FUNCIONES DE FORMATO
// =====================================

function mostrarFecha(
  fecha: string | null | undefined
): string {
  if (!fecha) return "No disponible";

  const [anio, mes, dia] =
    fecha.slice(0, 10).split("-");

  if (!anio || !mes || !dia) {
    return fecha;
  }

  return `${dia}/${mes}/${anio}`;
}

function mostrarHora(
  hora: string | null | undefined
): string {
  return hora?.slice(0, 5) || "—";
}

function mostrarFechaRegistro(
  fecha: string | null | undefined
): string {
  if (!fecha) return "No disponible";

  const valor = new Date(fecha);

  if (Number.isNaN(valor.getTime())) {
    return "No disponible";
  }

  return new Intl.DateTimeFormat("es-PE", {
    timeZone: "America/Lima",
    dateStyle: "medium",
    timeStyle: "short"
  }).format(valor);
}

// =====================================
// COMPONENTE PRINCIPAL
// =====================================

export default function ReprogramacionesRecepcion({
  token,
  onVolver
}: Props) {

  const [solicitudes, setSolicitudes] =
    useState<SolicitudReprogramacion[]>([]);

  const [cargando, setCargando] =
    useState(true);

  const [error, setError] =
    useState("");

  const [aviso, setAviso] =
    useState("");

  const [recarga, setRecarga] =
    useState(0);

  // FORMULARIO DE REVISIÓN

  const [revision, setRevision] =
    useState<RevisionActiva | null>(null);

  const [motivoResolucion, setMotivoResolucion] =
    useState("");

  const [confirmado, setConfirmado] =
    useState(false);

  const [procesando, setProcesando] =
    useState(false);

  const [errorRevision, setErrorRevision] =
    useState("");

  // =====================================
  // CONSULTAR SOLICITUDES PENDIENTES
  // =====================================

  useEffect(() => {
    const controlador = new AbortController();

    async function cargarSolicitudes() {
      setCargando(true);
      setError("");

      try {
        const respuesta = await fetch(
          "/api/citas/reprogramaciones/pendientes",
          {
            method: "GET",
            headers: {
              Authorization: `Bearer ${token}`
            },
            cache: "no-store",
            signal: controlador.signal
          }
        );

        if (respuesta.status === 401) {
          throw new Error(
            "La sesión expiró. Inicia sesión nuevamente."
          );
        }

        if (respuesta.status === 403) {
          throw new Error(
            "No tienes permisos para revisar reprogramaciones."
          );
        }

        const datos: RespuestaPendientes =
          await respuesta.json();

        if (
          !respuesta.ok ||
          datos.success !== true ||
          !Array.isArray(datos.solicitudes)
        ) {
          throw new Error(
            datos.message ||
            "No se pudieron obtener las solicitudes."
          );
        }

        if (!controlador.signal.aborted) {
          setSolicitudes(datos.solicitudes);
        }

      } catch (err) {
        if (controlador.signal.aborted) return;

        setSolicitudes([]);

        setError(
          err instanceof Error
            ? err.message
            : "Error al consultar las reprogramaciones."
        );

      } finally {
        if (!controlador.signal.aborted) {
          setCargando(false);
        }
      }
    }

    void cargarSolicitudes();

    return () => controlador.abort();

  }, [token, recarga]);

  // =====================================
  // ABRIR FORMULARIO
  // =====================================

  function abrirRevision(
    idReprogramacion: string,
    decision: Decision
  ) {
    if (procesando) return;

    setRevision({
      id_reprogramacion: idReprogramacion,
      decision
    });

    setMotivoResolucion("");
    setConfirmado(false);
    setErrorRevision("");
    setAviso("");
  }

  function cerrarRevision() {
    if (procesando) return;

    setRevision(null);
    setMotivoResolucion("");
    setConfirmado(false);
    setErrorRevision("");
  }

  // =====================================
  // APROBAR O RECHAZAR REPROGRAMACIÓN
  // =====================================

  async function resolverSolicitud(
    evento: FormEvent<HTMLFormElement>,
    idReprogramacion: string
  ) {
    evento.preventDefault();

    if (
      !revision ||
      revision.id_reprogramacion !== idReprogramacion
    ) {
      return;
    }

    const motivo = motivoResolucion.trim();

    if (
      motivo.length < 5 ||
      motivo.length > 500
    ) {
      setErrorRevision(
        "El motivo debe tener entre 5 y 500 caracteres."
      );
      return;
    }

    if (
      revision.decision === "aprobar" &&
      !confirmado
    ) {
      setErrorRevision(
        "Debes confirmar que revisaste la solicitud."
      );
      return;
    }

    setProcesando(true);
    setErrorRevision("");

    try {
      const respuesta = await fetch(
        `/api/citas/reprogramaciones/${encodeURIComponent(
          idReprogramacion
        )}/resolucion`,
        {
          method: "PATCH",
          headers: {
            Authorization: `Bearer ${token}`,
            "Content-Type": "application/json"
          },
          body: JSON.stringify({
            decision: revision.decision,
            motivo
          })
        }
      );

      const datos: RespuestaResolucion =
        await respuesta.json();

      if (
        !respuesta.ok ||
        datos.success !== true
      ) {
        throw new Error(
          datos.message ||
          "No se pudo resolver la solicitud."
        );
      }

      setAviso(
        revision.decision === "aprobar"
          ? "Reprogramación aprobada. El nuevo horario quedó registrado en la cita."
          : "Reprogramación rechazada. El horario original de la cita se conserva."
      );

      setRevision(null);
      setMotivoResolucion("");
      setConfirmado(false);

      // Obtener la lista actualizada.
      setRecarga((valor) => valor + 1);

    } catch (err) {
      setErrorRevision(
        err instanceof Error
          ? err.message
          : "Error al resolver la reprogramación."
      );

    } finally {
      setProcesando(false);
    }
  }

  // =====================================
  // ACTUALIZAR
  // =====================================

  function actualizar() {
    if (procesando) return;

    cerrarRevision();
    setAviso("");
    setRecarga((valor) => valor + 1);
  }

  // =====================================
  // INTERFAZ
  // =====================================

  return (
    <section className="recep-reprog-contenedor">

      <button
        type="button"
        className="recep-reprog-volver"
        onClick={onVolver}
      >
        ← Volver al panel
      </button>

      {/* ENCABEZADO */}

      <div className="recep-reprog-encabezado">
        <div>
          <span className="recep-reprog-etiqueta">
            RECEPCIÓN
          </span>

          <h2>Reprogramaciones pendientes</h2>

          <p>
            Revisa las solicitudes de cambio
            de fecha y horario de los pacientes.
          </p>
        </div>

        <button
          type="button"
          className="recep-reprog-actualizar"
          onClick={actualizar}
          disabled={cargando || procesando}
        >
          Actualizar
        </button>
      </div>

      {/* RESUMEN */}

      <div className="recep-reprog-resumen">
        <div className="recep-reprog-indicador">
          <span>Solicitudes pendientes</span>
          <strong>{solicitudes.length}</strong>
        </div>

        <div className="recep-reprog-indicador">
          <span>Estado de revisión</span>
          <strong className="recep-reprog-texto-estado">
            {cargando
              ? "Consultando..."
              : "Actualizado"}
          </strong>
        </div>
      </div>

      {aviso && (
        <div
          className="recep-reprog-exito"
          role="status"
        >
          {aviso}
        </div>
      )}

      {/* RESULTADOS */}

      {cargando ? (
        <div className="recep-reprog-vacio">
          <h3>Cargando solicitudes...</h3>
          <p>
            Consultando las reprogramaciones pendientes.
          </p>
        </div>

      ) : error ? (
        <div
          className="recep-reprog-error"
          role="alert"
        >
          <strong>
            No se pudieron cargar las solicitudes.
          </strong>

          <p>{error}</p>

          <button
            type="button"
            onClick={actualizar}
          >
            Reintentar
          </button>
        </div>

      ) : solicitudes.length === 0 ? (
        <div className="recep-reprog-vacio">
          <div className="recep-reprog-icono">
            📆
          </div>

          <h3>No hay reprogramaciones pendientes</h3>

          <p>
            Cuando un paciente solicite
            cambiar su cita, la solicitud
            aparecerá aquí para su revisión.
          </p>
        </div>

      ) : (
        <div className="recep-reprog-listado">

          {solicitudes.map((solicitud) => (
            <article
              key={solicitud.id_reprogramacion}
              className="recep-reprog-tarjeta"
            >

              {/* INFORMACIÓN PRINCIPAL */}

              <div className="recep-reprog-tarjeta-header">
                <div>
                  <span className="recep-reprog-etiqueta">
                    SOLICITUD DE REPROGRAMACIÓN
                  </span>

                  <h3>
                    {solicitud.servicio ||
                      "Servicio psicológico"}
                  </h3>

                  <p>
                    Paciente:{" "}
                    <strong>
                      {solicitud.paciente ||
                        "No disponible"}
                    </strong>
                  </p>
                </div>

                <span className="recep-reprog-estado">
                  Pendiente de revisión
                </span>
              </div>

              {/* DATOS */}

              <div className="recep-reprog-detalles">
                <div>
                  <span>Psicólogo</span>
                  <strong>
                    {solicitud.psicologo ||
                      "No disponible"}
                  </strong>
                </div>

                <div>
                  <span>Fecha de solicitud</span>
                  <strong>
                    {mostrarFechaRegistro(
                      solicitud.fecha_registro
                    )}
                  </strong>
                </div>

                <div>
                  <span>Origen</span>
                  <strong>
                    {solicitud.origen_solicitud ===
                    "paciente"
                      ? "Paciente"
                      : solicitud.origen_solicitud ===
                          "recepcion"
                        ? "Recepción"
                        : solicitud.origen_solicitud ||
                          "No disponible"}
                  </strong>
                </div>
              </div>

              {/* COMPARACIÓN DE HORARIOS */}

              <div className="recep-reprog-horarios">

                <div className="recep-reprog-horario">
                  <span>Horario anterior</span>

                  <strong>
                    {mostrarFecha(
                      solicitud.fecha_anterior
                    )}
                  </strong>

                  <p>
                    {mostrarHora(
                      solicitud.hora_inicio_anterior
                    )}
                    {" - "}
                    {mostrarHora(
                      solicitud.hora_fin_anterior
                    )}
                  </p>
                </div>

                <div className="recep-reprog-flecha">
                  →
                </div>

                <div className="recep-reprog-horario nuevo">
                  <span>Nuevo horario solicitado</span>

                  <strong>
                    {mostrarFecha(
                      solicitud.fecha_nueva
                    )}
                  </strong>

                  <p>
                    {mostrarHora(
                      solicitud.hora_inicio_nueva
                    )}
                    {" - "}
                    {mostrarHora(
                      solicitud.hora_fin_nueva
                    )}
                  </p>
                </div>

              </div>

              {/* MOTIVO DEL PACIENTE */}

              <div className="recep-reprog-motivo">
                <strong>Motivo de la solicitud</strong>

                <p>
                  {solicitud.motivo ||
                    "El paciente no registró un motivo."}
                </p>
              </div>

              {/* BOTONES DE REVISIÓN */}

              <div className="recep-reprog-acciones">

                <button
                  type="button"
                  className="recep-reprog-aprobar"
                  disabled={procesando}
                  onClick={() =>
                    abrirRevision(
                      solicitud.id_reprogramacion,
                      "aprobar"
                    )
                  }
                >
                  Aprobar solicitud
                </button>

                <button
                  type="button"
                  className="recep-reprog-rechazar"
                  disabled={procesando}
                  onClick={() =>
                    abrirRevision(
                      solicitud.id_reprogramacion,
                      "rechazar"
                    )
                  }
                >
                  Rechazar solicitud
                </button>
              </div>

              {/* FORMULARIO DE RESOLUCIÓN */}

              {revision?.id_reprogramacion ===
                solicitud.id_reprogramacion && (
                <form
                  className="recep-reprog-formulario"
                  onSubmit={(evento) =>
                    void resolverSolicitud(
                      evento,
                      solicitud.id_reprogramacion
                    )
                  }
                >

                  <h4>
                    {revision.decision === "aprobar"
                      ? "Aprobar reprogramación"
                      : "Rechazar reprogramación"}
                  </h4>

                  {revision.decision === "aprobar" ? (
                    <p>
                      Si la solicitud cumple las reglas,
                      el backend actualizará el horario
                      de la cita y registrará quién
                      aprobó el cambio.
                    </p>
                  ) : (
                    <p>
                      La solicitud se rechazará y
                      la cita conservará su horario
                      original.
                    </p>
                  )}

                  <label
                    htmlFor={
                      `motivo-resolucion-${solicitud.id_reprogramacion}`
                    }
                  >
                    {revision.decision === "aprobar"
                      ? "Motivo de aprobación"
                      : "Motivo del rechazo"}
                  </label>

                  <textarea
                    id={
                      `motivo-resolucion-${solicitud.id_reprogramacion}`
                    }
                    rows={4}
                    maxLength={500}
                    value={motivoResolucion}
                    onChange={(evento) =>
                      setMotivoResolucion(
                        evento.target.value
                      )
                    }
                    placeholder={
                      revision.decision === "aprobar"
                        ? "Indica qué condiciones verificaste."
                        : "Explica por qué se rechaza la solicitud."
                    }
                    required
                    disabled={procesando}
                  />

                  <small>
                    {motivoResolucion.length}/500 caracteres
                  </small>

                  {revision.decision === "aprobar" && (
                    <label className="recep-reprog-confirmacion">

                      <input
                        type="checkbox"
                        checked={confirmado}
                        disabled={procesando}
                        onChange={(evento) =>
                          setConfirmado(
                            evento.target.checked
                          )
                        }
                      />

                      <span>
                        Confirmo que revisé
                        la solicitud y deseo aprobar
                        la reprogramación. El servidor
                        verificará nuevamente
                        las reglas y la disponibilidad.
                      </span>
                    </label>
                  )}

                  {errorRevision && (
                    <div
                      className="recep-reprog-error"
                      role="alert"
                    >
                      {errorRevision}
                    </div>
                  )}

                  <div className="recep-reprog-formulario-acciones">

                    <button
                      type="button"
                      className="recep-reprog-volver-formulario"
                      onClick={cerrarRevision}
                      disabled={procesando}
                    >
                      Volver
                    </button>

                    <button
                      type="submit"
                      className={
                        revision.decision === "aprobar"
                          ? "recep-reprog-aprobar"
                          : "recep-reprog-rechazar"
                      }
                      disabled={
                        procesando ||
                        motivoResolucion.trim().length < 5 ||
                        (revision.decision === "aprobar" &&
                          !confirmado)
                      }
                    >
                      {procesando
                        ? "Procesando..."
                        : revision.decision === "aprobar"
                          ? "Confirmar aprobación"
                          : "Confirmar rechazo"}
                    </button>
                  </div>

                </form>
              )}

              <div className="recep-reprog-pie">
                <span>
                  Solicitud: {solicitud.id_reprogramacion}
                </span>

                <span>
                  Cita: {solicitud.id_cita}
                </span>
              </div>

            </article>
          ))}
        </div>
      )}

      <p className="recep-reprog-nota">
        Este módulo consulta exclusivamente
        solicitudes pendientes. Las solicitudes
        aprobadas y rechazadas pueden consultarse
        desde el historial del paciente.
        La decisión final la valida el backend,
        no la interfaz React.
      </p>

    </section>
  );
}
