
import { useEffect, useState } from "react";
import "./ReservarCita.css";
import PerfilPublicoPsicologo from "./PerfilPublicoPsicologo";


interface Psicologo {
  id_psicologo: string;
  nombres: string;
  apellido_paterno: string;
  apellido_materno: string;
  especialidad: string | null;
}

interface Servicio {
  id_servicio: string;
  nombre: string;
  descripcion: string | null;
  duracion_minutos: number;
  tarifa: string | number;
}

interface Horario {
  hora_inicio: string;
  hora_fin: string;
}

interface Cita {
  id_cita: string;
  fecha_cita: string;
  hora_inicio: string;
  hora_fin: string;
  estado_cita: string;
  tarifa_acordada: string | number;
}

interface RespuestaAPI {
  success?: boolean;
  message?: string;
  psicologos?: Psicologo[];
  servicios?: Servicio[];
  horarios?: Horario[];
  cita?: Cita;
}

interface Props {
  token: string;
  onVolver: () => void;
}

function obtenerFechaPeru(): string {
  const partes = new Intl.DateTimeFormat(
    "en-US",
    {
      timeZone: "America/Lima",
      year: "numeric",
      month: "2-digit",
      day: "2-digit"
    }
  ).formatToParts(new Date());

  const valor = (tipo: string) =>
    partes.find((parte) => parte.type === tipo)
      ?.value ?? "";

  return `${valor("year")}-${valor("month")}-${valor("day")}`;
}

function formatoMoneda(valor: string | number) {
  return new Intl.NumberFormat("es-PE", {
    style: "currency",
    currency: "PEN"
  }).format(Number(valor));
}

export default function ReservarCita({
  token,
  onVolver
}: Props) {
  const [psicologos, setPsicologos] =
    useState<Psicologo[]>([]);

  const [servicios, setServicios] =
    useState<Servicio[]>([]);

  const [idPsicologo, setIdPsicologo] = useState("");
  const [idServicio, setIdServicio] = useState("");

  const [modalidad, setModalidad] =
    useState<"presencial" | "virtual">("presencial");

  const [fecha, setFecha] = useState(
    obtenerFechaPeru()
  );

  const [horarios, setHorarios] =
    useState<Horario[]>([]);

  const [horaSeleccionada, setHoraSeleccionada] =
    useState("");

  const [cargandoCatalogos, setCargandoCatalogos] =
    useState(true);

  const [cargandoHorarios, setCargandoHorarios] =
    useState(false);

  const [reservando, setReservando] = useState(false);

  const [error, setError] = useState("");
  const [errorDisponibilidad, setErrorDisponibilidad] =
    useState("");

  const [citaCreada, setCitaCreada] =
    useState<Cita | null>(null);

  const [recarga, setRecarga] = useState(0);

  // ======================================
  // CARGAR PSICÓLOGOS Y SERVICIOS
  // ======================================

  useEffect(() => {
    const controlador = new AbortController();

    async function cargarCatalogos() {
      setCargandoCatalogos(true);
      setError("");

      try {
        const [respuestaPsicologos, respuestaServicios] =
          await Promise.all([
            fetch("/api/psicologos", {
              signal: controlador.signal
            }),
            fetch("/api/servicios", {
              signal: controlador.signal
            })
          ]);

        const datosPsicologos: RespuestaAPI =
          await respuestaPsicologos.json();

        const datosServicios: RespuestaAPI =
          await respuestaServicios.json();

        if (
          !respuestaPsicologos.ok ||
          datosPsicologos.success === false ||
          !Array.isArray(datosPsicologos.psicologos)
        ) {
          throw new Error(
            datosPsicologos.message ||
            "No se pudieron cargar los psicólogos"
          );
        }

        if (
          !respuestaServicios.ok ||
          datosServicios.success === false ||
          !Array.isArray(datosServicios.servicios)
        ) {
          throw new Error(
            datosServicios.message ||
            "No se pudieron cargar los servicios"
          );
        }

        if (controlador.signal.aborted) return;

        setPsicologos(datosPsicologos.psicologos);
        setServicios(datosServicios.servicios);

      } catch (err) {
        if (controlador.signal.aborted) return;

        setError(
          err instanceof Error
            ? err.message
            : "No se pudieron cargar los datos"
        );
      } finally {
        if (!controlador.signal.aborted) {
          setCargandoCatalogos(false);
        }
      }
    }

    void cargarCatalogos();

    return () => controlador.abort();
  }, []);

  // ======================================
  // CONSULTAR DISPONIBILIDAD
  // ======================================

  useEffect(() => {
    setHorarios([]);
    setHoraSeleccionada("");
    setErrorDisponibilidad("");

    if (!idPsicologo || !idServicio || !fecha) {
      setCargandoHorarios(false);
      return;
    }

    const controlador = new AbortController();

    async function consultarDisponibilidad() {
      setCargandoHorarios(true);

      try {
        const parametros = new URLSearchParams({
          id_psicologo: idPsicologo,
          id_servicio: idServicio,
          fecha,
          modalidad
        });

        const respuesta = await fetch(
          `/api/disponibilidad?${parametros.toString()}`,
          {
            signal: controlador.signal,
            cache: "no-store"
          }
        );

        const datos: RespuestaAPI =
          await respuesta.json();

        if (
          !respuesta.ok ||
          datos.success === false ||
          !Array.isArray(datos.horarios)
        ) {
          throw new Error(
            datos.message ||
            "No se pudo consultar la disponibilidad"
          );
        }

        if (!controlador.signal.aborted) {
          setHorarios(datos.horarios);
        }

      } catch (err) {
        if (controlador.signal.aborted) return;

        setErrorDisponibilidad(
          err instanceof Error
            ? err.message
            : "Error al consultar los horarios"
        );
      } finally {
        if (!controlador.signal.aborted) {
          setCargandoHorarios(false);
        }
      }
    }

    void consultarDisponibilidad();

    return () => controlador.abort();

  }, [
    idPsicologo,
    idServicio,
    fecha,
    modalidad,
    recarga
  ]);

  // ======================================
  // REGISTRAR RESERVA
  // ======================================

  async function reservarCita() {
    if (
      !idPsicologo ||
      !idServicio ||
      !fecha ||
      !horaSeleccionada
    ) {
      setError("Debes completar la reserva");
      return;
    }

    setReservando(true);
    setError("");

    try {
      const respuesta = await fetch("/api/citas", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${token}`,
          "Content-Type": "application/json"
        },
        body: JSON.stringify({
          id_psicologo: idPsicologo,
          id_servicio: idServicio,
          fecha,
          hora_inicio: horaSeleccionada.slice(0, 5),
          modalidad
        })
      });

      const datos: RespuestaAPI =
        await respuesta.json();

      if (
        !respuesta.ok ||
        datos.success !== true ||
        !datos.cita
      ) {
        throw new Error(
          datos.message ||
          "No se pudo registrar la cita"
        );
      }

      setCitaCreada(datos.cita);

      // Actualizar los horarios disponibles.
      setRecarga((valor) => valor + 1);

    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Error al registrar la reserva"
      );

      // El horario pudo haber sido reservado
      // por otra persona mientras se seleccionaba.
      setRecarga((valor) => valor + 1);

    } finally {
      setReservando(false);
    }
  }

  const servicioSeleccionado = servicios.find(
    (servicio) =>
      servicio.id_servicio === idServicio
  );

  const psicologoSeleccionado = psicologos.find(
    (psicologo) =>
      psicologo.id_psicologo === idPsicologo
  );

  // ======================================
  // CONFIRMACIÓN DE RESERVA
  // ======================================

  if (citaCreada) {
    return (
      <section className="reserva-contenedor">
        <button
          type="button"
          className="reserva-volver"
          onClick={onVolver}
        >
          ← Volver al panel
        </button>

        <div className="reserva-confirmacion">
          <div className="reserva-confirmacion-icono">
            ✓
          </div>

          <h2>¡Reserva registrada!</h2>

          <p>
            Tu cita se registró correctamente.
            Para solicitar su confirmación,
            debes realizar el adelanto del 50 %.
          </p>

          <div className="reserva-resumen">
            <p>
              <strong>Fecha:</strong>{" "}
              {fecha}
            </p>

            <p>
              <strong>Horario:</strong>{" "}
              {citaCreada.hora_inicio.slice(0, 5)}
              {" - "}
              {citaCreada.hora_fin.slice(0, 5)}
            </p>

            <p>
              <strong>Psicólogo:</strong>{" "}
              {psicologoSeleccionado?.nombres}{" "}
              {psicologoSeleccionado?.apellido_paterno}
            </p>

            <p>
              <strong>Estado:</strong>{" "}
              {citaCreada.estado_cita}
            </p>

            <p>
              <strong>Tarifa:</strong>{" "}
              {formatoMoneda(
                citaCreada.tarifa_acordada
              )}
            </p>

            <p>
              <strong>ID de cita:</strong>{" "}
              <span className="reserva-id">
                {citaCreada.id_cita}
              </span>
            </p>
          </div>

          <p className="reserva-aviso">
            La reserva todavía no está confirmada.
            El comprobante de adelanto será
            gestionado desde el módulo de pagos.
          </p>

          <button
            type="button"
            className="reserva-boton"
            onClick={() => {
              setCitaCreada(null);
              setHoraSeleccionada("");
            }}
          >
            Realizar otra reserva
          </button>
        </div>
      </section>
    );
  }

  // ======================================
  // FORMULARIO DE RESERVA
  // ======================================

  return (
    <section className="reserva-contenedor">
      <button
        type="button"
        className="reserva-volver"
        onClick={onVolver}
      >
        ← Volver al panel
      </button>

      <div className="reserva-encabezado">
        <span className="reserva-etiqueta">
          PACIENTES
        </span>

        <h2>Reservar cita psicológica</h2>

        <p>
          Selecciona el servicio, profesional,
          modalidad y horario que prefieras.
        </p>
      </div>

      {error && (
        <div className="reserva-error" role="alert">
          {error}
        </div>
      )}

      {cargandoCatalogos ? (
        <div className="reserva-mensaje">
          Cargando servicios y psicólogos...
        </div>
      ) : (
        <div className="reserva-tarjeta">

          <div className="reserva-grid">

            <div className="reserva-campo">
              <label htmlFor="servicio">
                Servicio psicológico
              </label>

              <select
                id="servicio"
                value={idServicio}
                onChange={(e) =>
                  setIdServicio(e.target.value)
                }
              >
                <option value="">
                  Selecciona un servicio
                </option>

                {servicios.map((servicio) => (
                  <option
                    key={servicio.id_servicio}
                    value={servicio.id_servicio}
                  >
                    {servicio.nombre} —{" "}
                    {formatoMoneda(servicio.tarifa)}
                  </option>
                ))}
              </select>

              {servicios.length === 0 && (
                <small>
                  No hay servicios activos disponibles.
                </small>
              )}
            </div>

            <div className="reserva-campo">
              <label htmlFor="psicologo">
                Psicólogo
              </label>

              <select
                id="psicologo"
                value={idPsicologo}
                onChange={(e) =>
                  setIdPsicologo(e.target.value)
                }
              >
                <option value="">
                  Selecciona un profesional
                </option>

                {psicologos.map((psicologo) => (
                  <option
                    key={psicologo.id_psicologo}
                    value={psicologo.id_psicologo}
                  >
                    {psicologo.nombres}{" "}
                    {psicologo.apellido_paterno}
                    {" "}
                    {psicologo.apellido_materno}
                  </option>
                ))}
              </select>

              
              <PerfilPublicoPsicologo
                token={token}
                idPsicologo={idPsicologo}
              />

              
              {psicologos.length === 0 && (
                <small>
                  No hay psicólogos activos disponibles.
                </small>
              )}
            </div>

            <div className="reserva-campo">
              <label htmlFor="modalidad">
                Modalidad
              </label>

              <select
                id="modalidad"
                value={modalidad}
                onChange={(e) =>
                  setModalidad(
                    e.target.value as
                      "presencial" | "virtual"
                  )
                }
              >
                <option value="presencial">
                  Presencial
                </option>
                <option value="virtual">
                  Virtual
                </option>
              </select>
            </div>

            <div className="reserva-campo">
              <label htmlFor="fecha">
                Fecha de atención
              </label>

              <input
                id="fecha"
                type="date"
                value={fecha}
                min={obtenerFechaPeru()}
                onChange={(e) =>
                  setFecha(e.target.value)
                }
              />
            </div>
          </div>

          {servicioSeleccionado && (
            <div className="reserva-detalle-servicio">
              <strong>
                {servicioSeleccionado.nombre}
              </strong>

              <p>
                Duración:{" "}
                {servicioSeleccionado.duracion_minutos}
                {" "}minutos
              </p>

              <p>
                Tarifa:{" "}
                {formatoMoneda(
                  servicioSeleccionado.tarifa
                )}
              </p>

              <p>
                Adelanto requerido: 50 % de
                la tarifa acordada.
              </p>
            </div>
          )}

          <div className="reserva-horarios">
            <h3>Horarios disponibles</h3>

            {!idPsicologo || !idServicio ? (
              <p className="reserva-mensaje">
                Selecciona un servicio y un psicólogo
                para consultar la disponibilidad.
              </p>
            ) : cargandoHorarios ? (
              <p className="reserva-mensaje">
                Consultando horarios...
              </p>
            ) : errorDisponibilidad ? (
              <div
                className="reserva-error"
                role="alert"
              >
                {errorDisponibilidad}
              </div>
            ) : horarios.length === 0 ? (
              <p className="reserva-mensaje">
                No hay horarios disponibles para
                la fecha y modalidad seleccionadas.
              </p>
            ) : (
              <div className="reserva-lista-horarios">
                {horarios.map((horario) => (
                  <button
                    type="button"
                    key={horario.hora_inicio}
                    className={
                      horaSeleccionada ===
                      horario.hora_inicio
                        ? "reserva-hora activa"
                        : "reserva-hora"
                    }
                    aria-pressed={
                      horaSeleccionada ===
                      horario.hora_inicio
                    }
                    onClick={() =>
                      setHoraSeleccionada(
                        horario.hora_inicio
                      )
                    }
                  >
                    {horario.hora_inicio.slice(0, 5)}
                    {" - "}
                    {horario.hora_fin.slice(0, 5)}
                  </button>
                ))}
              </div>
            )}
          </div>

          <div className="reserva-acciones">
            <p>
              La cita se registrará inicialmente
              como pendiente de pago.
            </p>

            <button
              type="button"
              className="reserva-boton"
              disabled={
                reservando ||
                cargandoHorarios ||
                !horaSeleccionada
              }
              onClick={() => void reservarCita()}
            >
              {reservando
                ? "Registrando..."
                : "Confirmar reserva"}
            </button>
          </div>

        </div>
      )}
    </section>
  );
}
