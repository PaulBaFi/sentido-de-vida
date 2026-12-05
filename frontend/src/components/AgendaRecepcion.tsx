
import { useEffect, useState } from "react";
import "./AgendaRecepcion.css";

// =====================================
// TIPOS
// =====================================

interface CitaAdministrativa {
  id_cita: string;
  id_paciente: string;
  id_psicologo: string;
  id_servicio: string;

  fecha_cita: string;
  hora_inicio: string;
  hora_fin: string;

  modalidad: string;
  estado_cita: string;

  tarifa_acordada: string | number;

  servicio: string;
  paciente: string;
  psicologo: string;
}

interface RespuestaAPI {
  success?: boolean;
  message?: string;
  total?: number;
  citas?: CitaAdministrativa[];
}

interface Props {
  token: string;
  onVolver: () => void;
}

const estados: Record<string, string> = {
  pendiente_pago: "Pendiente de pago",
  pendiente_revision: "Pendiente de revisión",
  confirmada: "Confirmada",
  rechazada: "Rechazada",
  vencida: "Vencida",
  cancelada: "Cancelada",
  atendida: "Atendida",
  no_asistio: "No asistió"
};

// =====================================
// FUNCIONES DE FORMATO
// =====================================

function mostrarFecha(fecha: string): string {
  const [anio, mes, dia] =
    fecha.slice(0, 10).split("-");

  if (!anio || !mes || !dia) {
    return fecha;
  }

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

// =====================================
// COMPONENTE
// =====================================

export default function AgendaRecepcion({
  token,
  onVolver
}: Props) {
  const [citas, setCitas] =
    useState<CitaAdministrativa[]>([]);

  const [fechaFiltro, setFechaFiltro] =
    useState("");

  const [estadoFiltro, setEstadoFiltro] =
    useState("");

  const [cargando, setCargando] =
    useState(true);

  const [error, setError] =
    useState("");

  const [recarga, setRecarga] =
    useState(0);

  // =====================================
  // CONSULTAR CITAS ADMINISTRATIVAS
  // =====================================

  useEffect(() => {
    const controlador = new AbortController();

    async function cargarCitas() {
      setCargando(true);
      setError("");

      try {
        const parametros = new URLSearchParams();

        if (fechaFiltro) {
          parametros.set("fecha", fechaFiltro);
        }

        if (estadoFiltro) {
          parametros.set("estado", estadoFiltro);
        }

        const consulta = parametros.toString();

        const url = consulta
          ? `/api/citas/administracion?${consulta}`
          : "/api/citas/administracion";

        const respuesta = await fetch(url, {
          method: "GET",
          headers: {
            Authorization: `Bearer ${token}`
          },
          cache: "no-store",
          signal: controlador.signal
        });

        if (respuesta.status === 401) {
          throw new Error(
            "Tu sesión ha expirado. Inicia sesión nuevamente."
          );
        }

        if (respuesta.status === 403) {
          throw new Error(
            "No tienes permisos para consultar la agenda."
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
        if (controlador.signal.aborted) {
          return;
        }

        setError(
          err instanceof Error
            ? err.message
            : "Ocurrió un error al consultar las citas."
        );

        setCitas([]);

      } finally {
        if (!controlador.signal.aborted) {
          setCargando(false);
        }
      }
    }

    void cargarCitas();

    return () => controlador.abort();

  }, [
    token,
    fechaFiltro,
    estadoFiltro,
    recarga
  ]);

  // =====================================
  // INDICADORES DE LAS CITAS CARGADAS
  // =====================================

  const confirmadas = citas.filter(
    (cita) => cita.estado_cita === "confirmada"
  ).length;

  const pendientes = citas.filter(
    (cita) =>
      cita.estado_cita === "pendiente_pago" ||
      cita.estado_cita === "pendiente_revision"
  ).length;

  function limpiarFiltros() {
    setFechaFiltro("");
    setEstadoFiltro("");
    setRecarga((valor) => valor + 1);
  }

  // =====================================
  // INTERFAZ
  // =====================================

  return (
    <section className="agenda-contenedor">

      <button
        type="button"
        className="agenda-volver"
        onClick={onVolver}
      >
        ← Volver al panel
      </button>

      <div className="agenda-encabezado">
        <div>
          <span className="agenda-etiqueta">
            RECEPCIÓN
          </span>

          <h2>Agenda de citas</h2>

          <p>
            Consulta las reservas registradas
            en el centro psicológico.
          </p>
        </div>

        <button
          type="button"
          className="agenda-actualizar"
          disabled={cargando}
          onClick={() =>
            setRecarga((valor) => valor + 1)
          }
        >
          Actualizar
        </button>
      </div>

      {/* FILTROS */}

      <div className="agenda-filtros">
        <div className="agenda-campo">
          <label htmlFor="agenda-fecha">
            Fecha de atención
          </label>

          <input
            id="agenda-fecha"
            type="date"
            value={fechaFiltro}
            onChange={(evento) =>
              setFechaFiltro(evento.target.value)
            }
          />
        </div>

        <div className="agenda-campo">
          <label htmlFor="agenda-estado">
            Estado de la cita
          </label>

          <select
            id="agenda-estado"
            value={estadoFiltro}
            onChange={(evento) =>
              setEstadoFiltro(evento.target.value)
            }
          >
            <option value="">
              Todos los estados
            </option>

            {Object.entries(estados).map(
              ([valor, nombre]) => (
                <option
                  key={valor}
                  value={valor}
                >
                  {nombre}
                </option>
              )
            )}
          </select>
        </div>

        <button
          type="button"
          className="agenda-limpiar"
          onClick={limpiarFiltros}
        >
          Limpiar filtros
        </button>
      </div>

      {/* RESUMEN */}

      <div className="agenda-resumen">
        <div className="agenda-indicador">
          <span>Citas mostradas</span>
          <strong>{citas.length}</strong>
        </div>

        <div className="agenda-indicador">
          <span>Confirmadas</span>
          <strong>{confirmadas}</strong>
        </div>

        <div className="agenda-indicador">
          <span>Pendientes</span>
          <strong>{pendientes}</strong>
        </div>
      </div>

      {/* RESULTADOS */}

      {cargando ? (
        <div className="agenda-vacio">
          <h3>Cargando agenda...</h3>
          <p>
            Consultando las citas registradas.
          </p>
        </div>

      ) : error ? (
        <div
          className="agenda-error"
          role="alert"
        >
          <strong>
            No se pudo cargar la agenda.
          </strong>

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
        <div className="agenda-vacio">
          <div className="agenda-vacio-icono">
            📅
          </div>

          <h3>No se encontraron citas</h3>

          <p>
            No hay reservas registradas
            con los filtros seleccionados.
          </p>
        </div>

      ) : (
        <div className="agenda-listado">

          {citas.map((cita) => (
            <article
              key={cita.id_cita}
              className="agenda-tarjeta"
            >

              <div className="agenda-tarjeta-cabecera">
                <div>
                  <span className="agenda-etiqueta">
                    CITA PSICOLÓGICA
                  </span>

                  <h3>{cita.servicio}</h3>
                </div>

                <span
                  className={
                    `agenda-estado estado-${cita.estado_cita}`
                  }
                >
                  {estados[cita.estado_cita] ??
                    cita.estado_cita}
                </span>
              </div>

              <div className="agenda-detalles">

                <div>
                  <span>Paciente</span>
                  <strong>
                    {cita.paciente}
                  </strong>
                </div>

                <div>
                  <span>Psicólogo</span>
                  <strong>
                    {cita.psicologo}
                  </strong>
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
                    {cita.modalidad === "presencial"
                      ? "Presencial"
                      : cita.modalidad === "virtual"
                        ? "Virtual"
                        : cita.modalidad}
                  </strong>
                </div>

                <div>
                  <span>Tarifa acordada</span>
                  <strong>
                    {mostrarMoneda(
                      cita.tarifa_acordada
                    )}
                  </strong>
                </div>

              </div>

              <div className="agenda-tarjeta-pie">
                Código de cita: {cita.id_cita}
              </div>

            </article>
          ))}

        </div>
      )}

      <p className="agenda-nota">
        Esta consulta muestra hasta 100 citas
        según los filtros aplicados.
        Los indicadores corresponden a las
        citas cargadas, no al total histórico
        de la base de datos.
      </p>

    </section>
  );
}
