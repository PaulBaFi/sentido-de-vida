
import {
  useEffect,
  useState,
  type FormEvent
} from "react";

import "./ControlAsistencia.css";

interface Cita {
  id_cita: string;
  fecha_cita: string;
  hora_inicio: string;
  hora_fin: string;
  estado_cita: string;
  modalidad: string;
  paciente: string;
  psicologo: string;
  servicio: string;
}

interface RespuestaAPI {
  success?: boolean;
  message?: string;
  citas?: Cita[];
}

interface Props {
  token: string;
  onVolver: () => void;
}

type Resultado = "atendida" | "no_asistio";

interface Seleccion {
  idCita: string;
  resultado: Resultado;
}

function mostrarFecha(fecha: string): string {
  const [anio, mes, dia] = fecha.slice(0, 10).split("-");

  if (!anio || !mes || !dia) return fecha;

  return `${dia}/${mes}/${anio}`;
}

function mostrarHora(hora: string): string {
  return hora.slice(0, 5);
}

// Hora local del centro psicológico (Perú).
function ahoraPeru(): string {
  const partes = new Intl.DateTimeFormat("en-US", {
    timeZone: "America/Lima",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23"
  }).formatToParts(new Date());

  const obtener = (tipo: string) =>
    partes.find((parte) => parte.type === tipo)?.value ?? "";

  return (
    `${obtener("year")}-${obtener("month")}-` +
    `${obtener("day")}T${obtener("hour")}:` +
    obtener("minute")
  );
}

function horarioFinalizado(cita: Cita): boolean {
  const fin =
    `${cita.fecha_cita.slice(0, 10)}T` +
    cita.hora_fin.slice(0, 5);

  return fin <= ahoraPeru();
}

export default function ControlAsistencia({
  token,
  onVolver
}: Props) {
  const [citas, setCitas] = useState<Cita[]>([]);

  const [fecha, setFecha] = useState("");
  const [cargando, setCargando] = useState(true);
  const [recarga, setRecarga] = useState(0);

  const [error, setError] = useState("");
  const [aviso, setAviso] = useState("");

  const [seleccion, setSeleccion] =
    useState<Seleccion | null>(null);

  const [motivo, setMotivo] = useState("");
  const [confirmado, setConfirmado] = useState(false);
  const [procesando, setProcesando] = useState(false);
  const [errorRegistro, setErrorRegistro] = useState("");

  // ============================================
  // CARGAR CITAS CONFIRMADAS
  // ============================================

  useEffect(() => {
    const controlador = new AbortController();

    async function cargarCitas() {
      setCargando(true);
      setError("");

      try {
        const parametros = new URLSearchParams({
          estado: "confirmada"
        });

        if (fecha) {
          parametros.set("fecha", fecha);
        }

        const respuesta = await fetch(
          `/api/citas/administracion?${parametros}`,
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
            "Tu sesión ha expirado. Inicia sesión nuevamente."
          );
        }

        if (respuesta.status === 403) {
          throw new Error(
            "No tienes permisos para controlar la asistencia."
          );
        }

        const datos: RespuestaAPI =
          await respuesta.json();

        if (
          !respuesta.ok ||
          datos.success !== true ||
          !Array.isArray(datos.citas)
        ) {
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

        setCitas([]);
        setError(
          err instanceof Error
            ? err.message
            : "Error al cargar las citas."
        );

      } finally {
        if (!controlador.signal.aborted) {
          setCargando(false);
        }
      }
    }

    void cargarCitas();

    return () => controlador.abort();
  }, [token, fecha, recarga]);

  // ============================================
  // SELECCIONAR RESULTADO
  // ============================================

  function abrirRegistro(
    idCita: string,
    resultado: Resultado
  ) {
    if (procesando) return;

    setSeleccion({ idCita, resultado });
    setMotivo("");
    setConfirmado(false);
    setErrorRegistro("");
    setAviso("");
  }

  function cerrarRegistro() {
    if (procesando) return;

    setSeleccion(null);
    setMotivo("");
    setConfirmado(false);
    setErrorRegistro("");
  }

  // ============================================
  // REGISTRAR ASISTENCIA O INASISTENCIA
  // ============================================

  async function registrarResultado(
    evento: FormEvent<HTMLFormElement>,
    idCita: string
  ) {
    evento.preventDefault();

    if (
      !seleccion ||
      seleccion.idCita !== idCita
    ) {
      return;
    }

    const motivoLimpio = motivo.trim();

    if (
      seleccion.resultado === "no_asistio" &&
      motivoLimpio.length < 5
    ) {
      setErrorRegistro(
        "La inasistencia requiere un motivo de al menos 5 caracteres."
      );
      return;
    }

    if (motivoLimpio.length > 500) {
      setErrorRegistro(
        "El motivo no puede superar los 500 caracteres."
      );
      return;
    }

    if (!confirmado) {
      setErrorRegistro(
        "Debes confirmar la información antes de continuar."
      );
      return;
    }

    setProcesando(true);
    setErrorRegistro("");

    try {
      const respuesta = await fetch(
        `/api/citas/${encodeURIComponent(idCita)}/resultado`,
        {
          method: "PATCH",
          headers: {
            Authorization: `Bearer ${token}`,
            "Content-Type": "application/json"
          },
          body: JSON.stringify({
            resultado: seleccion.resultado,
            motivo: motivoLimpio
          })
        }
      );

      const datos: RespuestaAPI =
        await respuesta.json();

      if (
        !respuesta.ok ||
        datos.success !== true
      ) {
        throw new Error(
          datos.message ||
          "No se pudo registrar el resultado de la cita."
        );
      }

      setAviso(
        seleccion.resultado === "atendida"
          ? "Cita registrada como atendida correctamente."
          : "Inasistencia registrada correctamente."
      );

      setSeleccion(null);
      setMotivo("");
      setConfirmado(false);

      // La cita dejará de aparecer entre las confirmadas.
      setRecarga((valor) => valor + 1);

    } catch (err) {
      setErrorRegistro(
        err instanceof Error
          ? err.message
          : "Error al registrar el resultado."
      );

    } finally {
      setProcesando(false);
    }
  }

  // ============================================
  // INDICADORES
  // ============================================

  const finalizadas = citas.filter(
    horarioFinalizado
  ).length;

  const proximas = citas.length - finalizadas;

  // ============================================
  // INTERFAZ
  // ============================================

  return (
    <section className="asistencia-contenedor">

      <button
        type="button"
        className="asistencia-volver"
        onClick={onVolver}
      >
        ← Volver al panel
      </button>

      <div className="asistencia-encabezado">
        <div>
          <span className="asistencia-etiqueta">
            RECEPCIÓN
          </span>

          <h2>Control de asistencia</h2>

          <p>
            Registra la atención o inasistencia
            de las citas psicológicas confirmadas.
          </p>
        </div>

        <button
          type="button"
          className="asistencia-actualizar"
          disabled={cargando || procesando}
          onClick={() =>
            setRecarga((valor) => valor + 1)
          }
        >
          Actualizar
        </button>
      </div>

      {aviso && (
        <div
          className="asistencia-exito"
          role="status"
        >
          {aviso}
        </div>
      )}

      <div className="asistencia-filtros">
        <label htmlFor="asistencia-fecha">
          Filtrar por fecha
        </label>

        <input
          id="asistencia-fecha"
          type="date"
          value={fecha}
          disabled={procesando}
          onChange={(e) => {
            setFecha(e.target.value);
            cerrarRegistro();
          }}
        />

        <button
          type="button"
          onClick={() => setFecha("")}
          disabled={procesando}
        >
          Todas las fechas
        </button>
      </div>

      <div className="asistencia-resumen">
        <div className="asistencia-indicador">
          <span>Citas confirmadas mostradas</span>
          <strong>{citas.length}</strong>
        </div>

        <div className="asistencia-indicador">
          <span>Con horario finalizado</span>
          <strong>{finalizadas}</strong>
        </div>

        <div className="asistencia-indicador">
          <span>Por finalizar</span>
          <strong>{proximas}</strong>
        </div>
      </div>

      {cargando ? (
        <div className="asistencia-vacio">
          <h3>Cargando citas...</h3>
        </div>

      ) : error ? (
        <div
          className="asistencia-error"
          role="alert"
        >
          <strong>No se pudieron cargar las citas.</strong>
          <p>{error}</p>

          <button
            type="button"
            onClick={() =>
              setRecarga((valor) => valor + 1)
            }
          >
            Reintentar
          </button>
        </div>

      ) : citas.length === 0 ? (
        <div className="asistencia-vacio">
          <div className="asistencia-icono">
            📋
          </div>

          <h3>No hay citas confirmadas</h3>

          <p>
            Cuando existan citas confirmadas,
            aparecerán aquí para registrar
            su asistencia al finalizar la sesión.
          </p>
        </div>

      ) : (
        <div className="asistencia-listado">
          {citas.map((cita) => {
            const finalizada =
              horarioFinalizado(cita);

            const activa =
              seleccion?.idCita === cita.id_cita;

            return (
              <article
                key={cita.id_cita}
                className="asistencia-tarjeta"
              >
                <div className="asistencia-tarjeta-header">
                  <div>
                    <span className="asistencia-etiqueta">
                      CITA CONFIRMADA
                    </span>

                    <h3>{cita.servicio}</h3>

                    <p>
                      Paciente:{" "}
                      <strong>{cita.paciente}</strong>
                    </p>
                  </div>

                  <span
                    className={
                      finalizada
                        ? "asistencia-estado disponible"
                        : "asistencia-estado futura"
                    }
                  >
                    {finalizada
                      ? "Horario finalizado"
                      : "Pendiente de finalizar"}
                  </span>
                </div>

                <div className="asistencia-detalles">
                  <div>
                    <span>Psicólogo</span>
                    <strong>{cita.psicologo}</strong>
                  </div>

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
                    <span>Modalidad</span>
                    <strong>
                      {cita.modalidad === "virtual"
                        ? "Virtual"
                        : "Presencial"}
                    </strong>
                  </div>
                </div>

                {!finalizada && (
                  <p className="asistencia-nota">
                    El resultado solo podrá registrarse
                    cuando termine el horario de atención.
                  </p>
                )}

                <div className="asistencia-acciones">
                  <button
                    type="button"
                    className="asistencia-boton-atendida"
                    disabled={
                      !finalizada || procesando
                    }
                    onClick={() =>
                      abrirRegistro(
                        cita.id_cita,
                        "atendida"
                      )
                    }
                  >
                    Registrar atención
                  </button>

                  <button
                    type="button"
                    className="asistencia-boton-inasistencia"
                    disabled={
                      !finalizada || procesando
                    }
                    onClick={() =>
                      abrirRegistro(
                        cita.id_cita,
                        "no_asistio"
                      )
                    }
                  >
                    Registrar inasistencia
                  </button>
                </div>

                {activa && seleccion && (
                  <form
                    className="asistencia-formulario"
                    onSubmit={(evento) =>
                      void registrarResultado(
                        evento,
                        cita.id_cita
                      )
                    }
                  >
                    <h4>
                      {seleccion.resultado === "atendida"
                        ? "Confirmar cita atendida"
                        : "Registrar inasistencia"}
                    </h4>

                    <p>
                      {seleccion.resultado === "atendida"
                        ? "El backend verificará que el pago total esté confirmado antes de registrar la atención."
                        : "Registra el motivo de la inasistencia. La operación quedará en el historial de la cita."}
                    </p>

                    <label
                      htmlFor={`motivo-${cita.id_cita}`}
                    >
                      {seleccion.resultado === "atendida"
                        ? "Observaciones (opcional)"
                        : "Motivo de inasistencia"}
                    </label>

                    <textarea
                      id={`motivo-${cita.id_cita}`}
                      value={motivo}
                      onChange={(e) =>
                        setMotivo(e.target.value)
                      }
                      rows={4}
                      maxLength={500}
                      required={
                        seleccion.resultado === "no_asistio"
                      }
                      placeholder={
                        seleccion.resultado === "atendida"
                          ? "Observaciones sobre la atención"
                          : "Explica el motivo de la inasistencia"
                      }
                      disabled={procesando}
                    />

                    <small>
                      {motivo.length}/500 caracteres
                    </small>

                    <label className="asistencia-confirmacion">
                      <input
                        type="checkbox"
                        checked={confirmado}
                        onChange={(e) =>
                          setConfirmado(e.target.checked)
                        }
                        disabled={procesando}
                      />

                      <span>
                        Confirmo que el resultado
                        corresponde a esta cita.
                      </span>
                    </label>

                    {errorRegistro && (
                      <div
                        className="asistencia-error"
                        role="alert"
                      >
                        {errorRegistro}
                      </div>
                    )}

                    <div className="asistencia-formulario-acciones">
                      <button
                        type="button"
                        className="asistencia-boton-volver"
                        onClick={cerrarRegistro}
                        disabled={procesando}
                      >
                        Volver
                      </button>

                      <button
                        type="submit"
                        className={
                          seleccion.resultado === "atendida"
                            ? "asistencia-boton-atendida"
                            : "asistencia-boton-inasistencia"
                        }
                        disabled={
                          procesando ||
                          !confirmado ||
                          (
                            seleccion.resultado ===
                            "no_asistio" &&
                            motivo.trim().length < 5
                          )
                        }
                      >
                        {procesando
                          ? "Registrando..."
                          : "Confirmar resultado"}
                      </button>
                    </div>
                  </form>
                )}

                <div className="asistencia-pie">
                  Código de cita: {cita.id_cita}
                </div>
              </article>
            );
          })}
        </div>
      )}

      <p className="asistencia-aclaracion">
        La pantalla consulta las citas confirmadas
        devueltas por la API. El servidor valida
        nuevamente el estado, la fecha, el pago
        y las reglas de negocio antes de registrar
        cualquier resultado.
      </p>
    </section>
  );
}
