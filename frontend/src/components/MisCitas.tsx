
import {
  useEffect,
  useState,
  type FormEvent
} from "react";

import "./MisCitas.css";

interface Cita {
  id_cita: string;
  id_psicologo?: string;
  id_servicio?: string;
  fecha_cita: string;
  hora_inicio: string;
  hora_fin: string;
  modalidad: string;
  estado_cita: string;
  tarifa_acordada: string | number;
  servicio: string;
  duracion_minutos?: number;
  psicologo: string;
}

interface Horario {
  hora_inicio: string;
  hora_fin: string;
}

interface RespuestaAPI {
  success?: boolean;
  message?: string;
  citas?: Cita[];
  horarios?: Horario[];
}

interface Props {
  token: string;
  onVolver: () => void;
}

type Filtro = "todas" | "proximas" | "historial";
type TipoAccion = "cancelar" | "reprogramar";

interface AccionActiva {
  idCita: string;
  tipo: TipoAccion;
}

const estados: Record<string, string> = {
  pendiente_pago: "Pendiente de pago",
  pendiente_revision: "En revisión",
  confirmada: "Confirmada",
  rechazada: "Rechazada",
  vencida: "Vencida",
  cancelada: "Cancelada",
  atendida: "Atendida",
  no_asistio: "No asistió"
};

const estadosActivos = [
  "pendiente_pago",
  "pendiente_revision",
  "confirmada"
];

// ========================================
// FUNCIONES DE FORMATO
// ========================================

function fechaActualPeru(): string {
  const partes = new Intl.DateTimeFormat("en-US", {
    timeZone: "America/Lima",
    year: "numeric",
    month: "2-digit",
    day: "2-digit"
  }).formatToParts(new Date());

  const valor = (tipo: string) =>
    partes.find((parte) => parte.type === tipo)
      ?.value ?? "";

  return (
    `${valor("year")}-` +
    `${valor("month")}-` +
    `${valor("day")}`
  );
}

function mostrarFecha(fecha: string): string {
  const [anio, mes, dia] =
    fecha.slice(0, 10).split("-");

  if (!anio || !mes || !dia) return fecha;

  return `${dia}/${mes}/${anio}`;
}

function mostrarHora(hora: string): string {
  return hora.slice(0, 5);
}

function mostrarMoneda(
  valor: string | number
): string {
  const numero = Number(valor);

  if (!Number.isFinite(numero)) {
    return "No disponible";
  }

  return new Intl.NumberFormat("es-PE", {
    style: "currency",
    currency: "PEN"
  }).format(numero);
}

function esProxima(cita: Cita): boolean {
  if (!estadosActivos.includes(cita.estado_cita)) {
    return false;
  }

  const finalCita =
    `${cita.fecha_cita.slice(0, 10)}T` +
    cita.hora_fin.slice(0, 5);

  // Hora actual expresada en Perú.
  const partes = new Intl.DateTimeFormat("en-US", {
    timeZone: "America/Lima",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23"
  }).formatToParts(new Date());

  const valor = (tipo: string) =>
    partes.find((parte) => parte.type === tipo)
      ?.value ?? "";

  const ahora =
    `${valor("year")}-${valor("month")}-` +
    `${valor("day")}T${valor("hour")}:` +
    valor("minute");

  return finalCita >= ahora;
}

// ========================================
// COMPONENTE PRINCIPAL
// ========================================

export default function MisCitas({
  token,
  onVolver
}: Props) {
  const [citas, setCitas] = useState<Cita[]>([]);
  const [cargando, setCargando] = useState(true);

  const [error, setError] = useState("");
  const [aviso, setAviso] = useState("");

  const [filtro, setFiltro] =
    useState<Filtro>("todas");

  const [recarga, setRecarga] = useState(0);

  // Formulario activo.
  const [accion, setAccion] =
    useState<AccionActiva | null>(null);

  const [motivo, setMotivo] = useState("");
  const [procesando, setProcesando] = useState(false);
  const [errorAccion, setErrorAccion] = useState("");

  // Datos específicos de reprogramación.
  const [fechaNueva, setFechaNueva] =
    useState(fechaActualPeru());

  const [horaNueva, setHoraNueva] = useState("");

  const [horarios, setHorarios] =
    useState<Horario[]>([]);

  const [cargandoHorarios, setCargandoHorarios] =
    useState(false);

  const [errorHorarios, setErrorHorarios] =
    useState("");

  const citaEnGestion = citas.find(
    (cita) => cita.id_cita === accion?.idCita
  );

  // ========================================
  // CONSULTAR CITAS
  // ========================================

  useEffect(() => {
    const controlador = new AbortController();

    async function cargarCitas() {
      setCargando(true);
      setError("");

      try {
        const respuesta = await fetch(
          "/api/citas/me",
          {
            headers: {
              Authorization: `Bearer ${token}`
            },
            cache: "no-store",
            signal: controlador.signal
          }
        );

        const datos: RespuestaAPI =
          await respuesta.json();

        if (!respuesta.ok || !Array.isArray(datos.citas)) {
          throw new Error(
            datos.message ||
            "No se pudieron consultar las citas."
          );
        }

        if (!controlador.signal.aborted) {
          setCitas(datos.citas);
        }

      } catch (err) {
        if (controlador.signal.aborted) return;

        setError(
          err instanceof Error
            ? err.message
            : "Error al consultar las citas."
        );

      } finally {
        if (!controlador.signal.aborted) {
          setCargando(false);
        }
      }
    }

    void cargarCitas();

    return () => controlador.abort();
  }, [token, recarga]);

  // ========================================
  // CONSULTAR DISPONIBILIDAD DEL NUEVO HORARIO
  // ========================================

  useEffect(() => {
    setHorarios([]);
    setHoraNueva("");
    setErrorHorarios("");

    if (
      accion?.tipo !== "reprogramar" ||
      !citaEnGestion?.id_psicologo ||
      !citaEnGestion?.id_servicio ||
      !fechaNueva
    ) {
      setCargandoHorarios(false);
      return;
    }

    const controlador = new AbortController();

    async function consultarHorarios() {
      setCargandoHorarios(true);

      try {
        const parametros = new URLSearchParams({
          id_psicologo:
            citaEnGestion!.id_psicologo!,
          id_servicio:
            citaEnGestion!.id_servicio!,
          fecha: fechaNueva,
          modalidad: citaEnGestion!.modalidad
        });

        const respuesta = await fetch(
          `/api/disponibilidad?${parametros}`,
          {
            signal: controlador.signal,
            cache: "no-store"
          }
        );

        const datos: RespuestaAPI =
          await respuesta.json();

        if (
          !respuesta.ok ||
          !Array.isArray(datos.horarios)
        ) {
          throw new Error(
            datos.message ||
            "No se pudo consultar la disponibilidad."
          );
        }

        if (!controlador.signal.aborted) {
          setHorarios(datos.horarios);
        }

      } catch (err) {
        if (controlador.signal.aborted) return;

        setErrorHorarios(
          err instanceof Error
            ? err.message
            : "Error al consultar horarios."
        );

      } finally {
        if (!controlador.signal.aborted) {
          setCargandoHorarios(false);
        }
      }
    }

    void consultarHorarios();

    return () => controlador.abort();

  }, [
    accion?.idCita,
    accion?.tipo,
    citaEnGestion?.id_psicologo,
    citaEnGestion?.id_servicio,
    citaEnGestion?.modalidad,
    fechaNueva
  ]);

  // ========================================
  // ABRIR O CERRAR FORMULARIOS
  // ========================================

  function abrirAccion(
    idCita: string,
    tipo: TipoAccion
  ) {
    setAccion({ idCita, tipo });
    setMotivo("");
    setErrorAccion("");
    setAviso("");

    setFechaNueva(fechaActualPeru());
    setHoraNueva("");
    setHorarios([]);
    setErrorHorarios("");
  }

  function cerrarAccion() {
    if (procesando) return;

    setAccion(null);
    setMotivo("");
    setErrorAccion("");
    setHoraNueva("");
  }

  // ========================================
  // CANCELAR CITA
  // ========================================

  async function cancelarCita(
    evento: FormEvent<HTMLFormElement>,
    idCita: string
  ) {
    evento.preventDefault();

    if (
      motivo.trim().length < 5 ||
      motivo.trim().length > 500
    ) {
      setErrorAccion(
        "El motivo debe tener entre 5 y 500 caracteres."
      );
      return;
    }

    setProcesando(true);
    setErrorAccion("");

    try {
      const respuesta = await fetch(
        `/api/citas/${idCita}/cancelacion`,
        {
          method: "PATCH",
          headers: {
            Authorization: `Bearer ${token}`,
            "Content-Type": "application/json"
          },
          body: JSON.stringify({
            motivo: motivo.trim()
          })
        }
      );

      const datos: RespuestaAPI =
        await respuesta.json();

      if (!respuesta.ok || datos.success !== true) {
        throw new Error(
          datos.message ||
          "No se pudo cancelar la cita."
        );
      }

      setAccion(null);
      setMotivo("");

      setAviso("La cita se canceló correctamente.");
      setRecarga((valor) => valor + 1);

    } catch (err) {
      setErrorAccion(
        err instanceof Error
          ? err.message
          : "Error al cancelar la cita."
      );

    } finally {
      setProcesando(false);
    }
  }

  // ========================================
  // SOLICITAR REPROGRAMACIÓN
  // ========================================

  async function solicitarReprogramacion(
    evento: FormEvent<HTMLFormElement>,
    idCita: string
  ) {
    evento.preventDefault();

    if (!fechaNueva || !horaNueva) {
      setErrorAccion(
        "Selecciona una fecha y un horario disponibles."
      );
      return;
    }

    if (
      motivo.trim().length < 5 ||
      motivo.trim().length > 500
    ) {
      setErrorAccion(
        "El motivo debe tener entre 5 y 500 caracteres."
      );
      return;
    }

    setProcesando(true);
    setErrorAccion("");

    try {
      const respuesta = await fetch(
        `/api/citas/${idCita}/reprogramaciones`,
        {
          method: "POST",
          headers: {
            Authorization: `Bearer ${token}`,
            "Content-Type": "application/json"
          },
          body: JSON.stringify({
            fecha_nueva: fechaNueva,
            hora_inicio_nueva: horaNueva.slice(0, 5),
            motivo: motivo.trim()
          })
        }
      );

      const datos: RespuestaAPI =
        await respuesta.json();

      if (!respuesta.ok || datos.success !== true) {
        throw new Error(
          datos.message ||
          "No se pudo solicitar la reprogramación."
        );
      }

      setAccion(null);
      setMotivo("");
      setHoraNueva("");

      setAviso(
        "Solicitud de reprogramación enviada. " +
        "Recepción deberá revisarla. " +
        "Tu cita conserva su horario original " +
        "hasta que sea aprobada."
      );

      setRecarga((valor) => valor + 1);

    } catch (err) {
      setErrorAccion(
        err instanceof Error
          ? err.message
          : "Error al solicitar la reprogramación."
      );

    } finally {
      setProcesando(false);
    }
  }

  // ========================================
  // FILTROS Y ESTADÍSTICAS
  // ========================================

  const citasFiltradas = citas.filter((cita) => {
    if (filtro === "proximas") {
      return esProxima(cita);
    }

    if (filtro === "historial") {
      return !esProxima(cita);
    }

    return true;
  });

  const totalProximas =
    citas.filter(esProxima).length;

  const totalHistorial =
    citas.length - totalProximas;

  // ========================================
  // INTERFAZ
  // ========================================

  return (
    <section className="mis-citas-contenedor">

      <button
        type="button"
        className="mis-citas-volver"
        onClick={onVolver}
      >
        ← Volver al panel
      </button>

      <div className="mis-citas-encabezado">
        <div>
          <span className="mis-citas-etiqueta">
            PACIENTES
          </span>

          <h2>Mis citas psicológicas</h2>

          <p>
            Consulta, cancela o solicita
            reprogramar tus citas.
          </p>
        </div>

        <button
          type="button"
          className="mis-citas-actualizar"
          disabled={cargando || procesando}
          onClick={() =>
            setRecarga((valor) => valor + 1)
          }
        >
          Actualizar
        </button>
      </div>

      {aviso && (
        <div className="mis-citas-exito" role="status">
          {aviso}
        </div>
      )}

      <div className="mis-citas-resumen">
        <div className="mis-citas-indicador">
          <span>Total de citas</span>
          <strong>{citas.length}</strong>
        </div>

        <div className="mis-citas-indicador">
          <span>Próximas</span>
          <strong>{totalProximas}</strong>
        </div>

        <div className="mis-citas-indicador">
          <span>Historial</span>
          <strong>{totalHistorial}</strong>
        </div>
      </div>

      <div className="mis-citas-filtros">
        {(
          [
            ["todas", "Todas"],
            ["proximas", "Próximas"],
            ["historial", "Historial"]
          ] as const
        ).map(([valor, nombre]) => (
          <button
            key={valor}
            type="button"
            className={
              filtro === valor
                ? "mis-citas-filtro activo"
                : "mis-citas-filtro"
            }
            onClick={() => setFiltro(valor)}
          >
            {nombre}
          </button>
        ))}
      </div>

      {cargando ? (
        <div className="mis-citas-vacio">
          <h3>Cargando tus citas...</h3>
        </div>

      ) : error ? (
        <div className="mis-citas-error" role="alert">
          {error}
        </div>

      ) : citasFiltradas.length === 0 ? (
        <div className="mis-citas-vacio">
          <div className="mis-citas-vacio-icono">
            📅
          </div>

          <h3>
            {citas.length === 0
              ? "Todavía no tienes citas registradas"
              : "No hay citas en esta categoría"}
          </h3>

          <p>
            {citas.length === 0
              ? "Tus próximas reservas aparecerán aquí cuando registres una cita."
              : "Selecciona otro filtro para consultar tus reservas."}
          </p>
        </div>

      ) : (
        <div className="mis-citas-listado">
          {citasFiltradas.map((cita) => (
            <article
              className="mis-citas-tarjeta"
              key={cita.id_cita}
            >
              <div className="mis-citas-tarjeta-cabecera">
                <div>
                  <span className="mis-citas-subtitulo">
                    SERVICIO PSICOLÓGICO
                  </span>

                  <h3>{cita.servicio}</h3>
                </div>

                <span
                  className={
                    `mis-citas-estado estado-${cita.estado_cita}`
                  }
                >
                  {estados[cita.estado_cita] ??
                    cita.estado_cita}
                </span>
              </div>

              <div className="mis-citas-detalles">

                <div>
                  <span>Fecha</span>
                  <strong>
                    {mostrarFecha(cita.fecha_cita)}
                  </strong>
                </div>

                <div>
                  <span>Horario</span>
                  <strong>
                    {mostrarHora(cita.hora_inicio)}
                    {" - "}
                    {mostrarHora(cita.hora_fin)}
                  </strong>
                </div>

                <div>
                  <span>Psicólogo</span>
                  <strong>
                    {cita.psicologo || "No disponible"}
                  </strong>
                </div>

                <div>
                  <span>Modalidad</span>
                  <strong>
                    {cita.modalidad === "presencial"
                      ? "Presencial"
                      : cita.modalidad === "virtual"
                        ? "Virtual"
                        : cita.modalidad}
                  </strong>
                </div>

                <div>
                  <span>Duración</span>
                  <strong>
                    {cita.duracion_minutos ?? "—"}
                    {" "}minutos
                  </strong>
                </div>

                <div>
                  <span>Tarifa</span>
                  <strong>
                    {mostrarMoneda(
                      cita.tarifa_acordada
                    )}
                  </strong>
                </div>
              </div>

              {/* ACCIONES DISPONIBLES */}

              <div className="mis-citas-acciones">

                {(cita.estado_cita === "pendiente_pago" ||
                  cita.estado_cita === "confirmada") && (
                  <button
                    type="button"
                    className="mis-citas-boton-cancelar"
                    disabled={procesando}
                    onClick={() =>
                      abrirAccion(
                        cita.id_cita,
                        "cancelar"
                      )
                    }
                  >
                    Cancelar cita
                  </button>
                )}

                {cita.estado_cita === "confirmada" && (
                  <button
                    type="button"
                    className="mis-citas-boton-reprogramar"
                    disabled={procesando}
                    onClick={() =>
                      abrirAccion(
                        cita.id_cita,
                        "reprogramar"
                      )
                    }
                  >
                    Reprogramar cita
                  </button>
                )}

              </div>

              {/* FORMULARIO DE CANCELACIÓN */}

              {accion?.idCita === cita.id_cita &&
                accion.tipo === "cancelar" && (
                <form
                  className="mis-citas-formulario-cancelacion"
                  onSubmit={(evento) =>
                    void cancelarCita(
                      evento,
                      cita.id_cita
                    )
                  }
                >
                  <h4>Cancelar esta cita</h4>

                  <p>
                    Esta operación requiere
                    24 horas de anticipación.
                    No genera un reembolso automático.
                  </p>

                  <label htmlFor="motivo-cancelacion">
                    Motivo de cancelación
                  </label>

                  <textarea
                    id="motivo-cancelacion"
                    value={motivo}
                    onChange={(e) =>
                      setMotivo(e.target.value)
                    }
                    maxLength={500}
                    rows={4}
                    required
                    disabled={procesando}
                  />

                  {errorAccion && (
                    <div className="mis-citas-error">
                      {errorAccion}
                    </div>
                  )}

                  <div className="mis-citas-formulario-acciones">
                    <button
                      type="button"
                      className="mis-citas-boton-secundario"
                      onClick={cerrarAccion}
                      disabled={procesando}
                    >
                      Volver
                    </button>

                    <button
                      type="submit"
                      className="mis-citas-boton-confirmar"
                      disabled={
                        procesando ||
                        motivo.trim().length < 5
                      }
                    >
                      {procesando
                        ? "Procesando..."
                        : "Confirmar cancelación"}
                    </button>
                  </div>
                </form>
              )}

              {/* FORMULARIO DE REPROGRAMACIÓN */}

              {accion?.idCita === cita.id_cita &&
                accion.tipo === "reprogramar" && (
                <form
                  className="mis-citas-formulario-reprogramacion"
                  onSubmit={(evento) =>
                    void solicitarReprogramacion(
                      evento,
                      cita.id_cita
                    )
                  }
                >
                  <h4>Solicitar reprogramación</h4>

                  <p>
                    Puedes solicitar hasta dos
                    reprogramaciones aprobadas,
                    con un mínimo de 12 horas
                    de anticipación.
                  </p>

                  <div className="mis-citas-horario-actual">
                    <strong>Horario actual</strong>
                    <span>
                      {mostrarFecha(cita.fecha_cita)}
                      {" · "}
                      {mostrarHora(cita.hora_inicio)}
                      {" - "}
                      {mostrarHora(cita.hora_fin)}
                    </span>
                  </div>

                  <label htmlFor="fecha-nueva">
                    Nueva fecha
                  </label>

                  <input
                    id="fecha-nueva"
                    type="date"
                    min={fechaActualPeru()}
                    value={fechaNueva}
                    onChange={(e) =>
                      setFechaNueva(e.target.value)
                    }
                    disabled={procesando}
                    required
                  />

                  <label>Nuevos horarios disponibles</label>

                  {!cita.id_psicologo ||
                  !cita.id_servicio ? (
                    <div className="mis-citas-error">
                      La información de la cita no incluye
                      los identificadores del psicólogo
                      y del servicio. Revisa el endpoint
                      GET /api/citas/me.
                    </div>

                  ) : cargandoHorarios ? (
                    <p className="mis-citas-mensaje">
                      Consultando disponibilidad...
                    </p>

                  ) : errorHorarios ? (
                    <div className="mis-citas-error">
                      {errorHorarios}
                    </div>

                  ) : horarios.length === 0 ? (
                    <p className="mis-citas-mensaje">
                      No hay horarios disponibles
                      para la fecha seleccionada.
                    </p>

                  ) : (
                    <div className="mis-citas-lista-horarios">
                      {horarios.map((horario) => (
                        <button
                          key={horario.hora_inicio}
                          type="button"
                          className={
                            horaNueva === horario.hora_inicio
                              ? "mis-citas-hora activa"
                              : "mis-citas-hora"
                          }
                          aria-pressed={
                            horaNueva === horario.hora_inicio
                          }
                          onClick={() =>
                            setHoraNueva(
                              horario.hora_inicio
                            )
                          }
                          disabled={procesando}
                        >
                          {mostrarHora(horario.hora_inicio)}
                          {" - "}
                          {mostrarHora(horario.hora_fin)}
                        </button>
                      ))}
                    </div>
                  )}

                  <label htmlFor="motivo-reprogramacion">
                    Motivo de la reprogramación
                  </label>

                  <textarea
                    id="motivo-reprogramacion"
                    value={motivo}
                    onChange={(e) =>
                      setMotivo(e.target.value)
                    }
                    maxLength={500}
                    rows={4}
                    placeholder="Explica brevemente el motivo del cambio."
                    disabled={procesando}
                    required
                  />

                  {errorAccion && (
                    <div
                      className="mis-citas-error"
                      role="alert"
                    >
                      {errorAccion}
                    </div>
                  )}

                  <p className="mis-citas-nota">
                    Tu horario actual se conservará
                    hasta que recepción apruebe
                    la solicitud.
                  </p>

                  <div className="mis-citas-formulario-acciones">
                    <button
                      type="button"
                      className="mis-citas-boton-secundario"
                      onClick={cerrarAccion}
                      disabled={procesando}
                    >
                      Volver
                    </button>

                    <button
                      type="submit"
                      className="mis-citas-boton-enviar"
                      disabled={
                        procesando ||
                        cargandoHorarios ||
                        !horaNueva ||
                        motivo.trim().length < 5
                      }
                    >
                      {procesando
                        ? "Enviando..."
                        : "Enviar solicitud"}
                    </button>
                  </div>
                </form>
              )}

              <div className="mis-citas-tarjeta-pie">
                <span>
                  Código: {cita.id_cita}
                </span>

                <span>
                  {estados[cita.estado_cita] ??
                    cita.estado_cita}
                </span>
              </div>

            </article>
          ))}
        </div>
      )}
    </section>
  );
}
