
import { useEffect, useState } from "react";
import "./GestionCitas.css";

import ReasignarPsicologoCita from "./ReasignarPsicologoCita";

interface CitaAdministrativa {
  id_cita: string;
  id_paciente?: string;
  id_psicologo?: string;
  id_servicio?: string;
  fecha_cita: string;
  hora_inicio: string;
  hora_fin: string;
  modalidad: string;
  estado_cita: string;
  tarifa_acordada: string | number;
  paciente?: string | null;
  psicologo?: string | null;
  servicio?: string | null;
  observaciones?: string | null;
  fecha_registro?: string | null;
}

interface RespuestaCitas {
  success?: boolean;
  message?: string;
  total?: number;
  citas?: CitaAdministrativa[];
}

interface Props {
  token: string;
  onVolver: () => void;
}

const nombresEstados: Record<string, string> = {
  pendiente_pago: "Pendiente de pago",
  pendiente_revision: "Pendiente de revisión",
  confirmada: "Confirmada",
  rechazada: "Rechazada",
  vencida: "Vencida",
  cancelada: "Cancelada",
  atendida: "Atendida",
  no_asistio: "No asistió"
};

function mostrarFecha(fecha: string): string {
  const [anio, mes, dia] = fecha.slice(0, 10).split("-");

  if (!anio || !mes || !dia) return fecha;

  return `${dia}/${mes}/${anio}`;
}

function mostrarHora(hora: string): string {
  return hora.slice(0, 5);
}

function mostrarMoneda(valor: string | number): string {
  const numero = Number(valor);

  if (!Number.isFinite(numero)) {
    return "No disponible";
  }

  return new Intl.NumberFormat("es-PE", {
    style: "currency",
    currency: "PEN"
  }).format(numero);
}

function mostrarFechaRegistro(
  fecha?: string | null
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

export default function GestionCitas({
  token,
  onVolver
}: Props) {
  const [citas, setCitas] =
    useState<CitaAdministrativa[]>([]);

  const [fecha, setFecha] = useState("");
  const [estado, setEstado] = useState("");
  const [busqueda, setBusqueda] = useState("");

  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState("");
  const [recarga, setRecarga] = useState(0);

  const [idDetalle, setIdDetalle] =
    useState<string | null>(null);

  // ========================================
  // CONSULTAR CITAS ADMINISTRATIVAS
  // ========================================

  useEffect(() => {
    const controlador = new AbortController();

    async function consultarCitas() {
      setCargando(true);
      setError("");

      try {
        const parametros = new URLSearchParams();

        if (fecha) {
          parametros.set("fecha", fecha);
        }

        if (estado) {
          parametros.set("estado", estado);
        }

        const cadena = parametros.toString();

        const url = cadena
          ? `/api/citas/administracion?${cadena}`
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
            "Tu sesión expiró. Inicia sesión nuevamente."
          );
        }

        if (respuesta.status === 403) {
          throw new Error(
            "No tienes permisos para supervisar las citas."
          );
        }

        const datos: RespuestaCitas =
          await respuesta.json();

        if (
          !respuesta.ok ||
          datos.success !== true ||
          !Array.isArray(datos.citas)
        ) {
          throw new Error(
            datos.message ||
            "No se pudieron obtener las citas."
          );
        }

        if (!controlador.signal.aborted) {
          setCitas(datos.citas);
          setIdDetalle(null);
        }

      } catch (err) {
        if (controlador.signal.aborted) return;

        setCitas([]);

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

    void consultarCitas();

    return () => controlador.abort();
  }, [token, fecha, estado, recarga]);

  // ========================================
  // BÚSQUEDA LOCAL
  // ========================================

  const textoBusqueda = busqueda.trim().toLowerCase();

  const citasFiltradas = citas.filter((cita) => {
    const texto = [
      cita.id_cita,
      cita.paciente ?? "",
      cita.psicologo ?? "",
      cita.servicio ?? "",
      cita.estado_cita
    ].join(" ").toLowerCase();

    return texto.includes(textoBusqueda);
  });

  const confirmadas = citasFiltradas.filter(
    (cita) => cita.estado_cita === "confirmada"
  ).length;

  const pendientes = citasFiltradas.filter(
    (cita) =>
      cita.estado_cita === "pendiente_pago" ||
      cita.estado_cita === "pendiente_revision"
  ).length;

  const finalizadas = citasFiltradas.filter(
    (cita) =>
      cita.estado_cita === "atendida" ||
      cita.estado_cita === "no_asistio"
  ).length;

  function limpiarFiltros() {
    setFecha("");
    setEstado("");
    setBusqueda("");
    setIdDetalle(null);
    setRecarga((valor) => valor + 1);
  }

  // ========================================
  // INTERFAZ
  // ========================================

  return (
    <section className="admincitas-contenedor">

      <button
        type="button"
        className="admincitas-volver"
        onClick={onVolver}
      >
        ← Volver al panel
      </button>

      <div className="admincitas-encabezado">
        <div>
          <span className="admincitas-etiqueta">
            ADMINISTRACIÓN
          </span>

          <h2>Supervisión de citas</h2>

          <p>
            Consulta las reservas del centro,
            sus horarios y estados registrados.
          </p>
        </div>

        <button
          type="button"
          className="admincitas-secundario"
          disabled={cargando}
          onClick={() =>
            setRecarga((valor) => valor + 1)
          }
        >
          Actualizar
        </button>
      </div>

      {/* FILTROS */}

      <div className="admincitas-filtros">
        <div className="admincitas-campo">
          <label htmlFor="admincitas-busqueda">
            Buscar cita
          </label>

          <input
            id="admincitas-busqueda"
            type="search"
            value={busqueda}
            onChange={(e) => setBusqueda(e.target.value)}
            placeholder="Paciente, psicólogo, servicio o código"
          />
        </div>

        <div className="admincitas-campo">
          <label htmlFor="admincitas-fecha">
            Fecha de atención
          </label>

          <input
            id="admincitas-fecha"
            type="date"
            value={fecha}
            onChange={(e) => setFecha(e.target.value)}
          />
        </div>

        <div className="admincitas-campo">
          <label htmlFor="admincitas-estado">
            Estado
          </label>

          <select
            id="admincitas-estado"
            value={estado}
            onChange={(e) => setEstado(e.target.value)}
          >
            <option value="">Todos los estados</option>

            {Object.entries(nombresEstados).map(
              ([valor, nombre]) => (
                <option key={valor} value={valor}>
                  {nombre}
                </option>
              )
            )}
          </select>
        </div>

        <button
          type="button"
          className="admincitas-secundario"
          onClick={limpiarFiltros}
          disabled={cargando}
        >
          Limpiar filtros
        </button>
      </div>

      {/* INDICADORES */}

      <div className="admincitas-resumen">
        <div className="admincitas-indicador">
          <span>Citas mostradas</span>
          <strong>{citasFiltradas.length}</strong>
        </div>

        <div className="admincitas-indicador">
          <span>Confirmadas</span>
          <strong>{confirmadas}</strong>
        </div>

        <div className="admincitas-indicador">
          <span>Pendientes</span>
          <strong>{pendientes}</strong>
        </div>

        <div className="admincitas-indicador">
          <span>Atendidas e inasistencias</span>
          <strong>{finalizadas}</strong>
        </div>
      </div>

      {/* RESULTADOS */}

      {cargando ? (
        <div className="admincitas-vacio">
          <h3>Cargando citas...</h3>
        </div>

      ) : error ? (
        <div
          className="admincitas-error"
          role="alert"
        >
          <strong>No se pudo cargar el listado.</strong>
          <p>{error}</p>

          <button
            type="button"
            className="admincitas-secundario"
            onClick={() =>
              setRecarga((valor) => valor + 1)
            }
          >
            Reintentar
          </button>
        </div>

      ) : citasFiltradas.length === 0 ? (
        <div className="admincitas-vacio">
          <div className="admincitas-icono">📅</div>

          <h3>No se encontraron citas</h3>

          <p>
            No existen reservas que coincidan
            con los filtros seleccionados.
          </p>
        </div>

      ) : (
        <div className="admincitas-listado">
          {citasFiltradas.map((cita) => {
            const abierto =
              idDetalle === cita.id_cita;

            return (
              <article
                key={cita.id_cita}
                className="admincitas-tarjeta"
              >
                <div className="admincitas-tarjeta-header">
                  <div>
                    <span className="admincitas-etiqueta">
                      RESERVA PSICOLÓGICA
                    </span>

                    <h3>
                      {cita.servicio ||
                        "Servicio psicológico"}
                    </h3>

                    <p>
                      Paciente:{" "}
                      <strong>
                        {cita.paciente ||
                          "No disponible"}
                      </strong>
                    </p>
                  </div>

                  <span
                    className={
                      `admincitas-estado estado-${cita.estado_cita}`
                    }
                  >
                    {nombresEstados[cita.estado_cita] ??
                      cita.estado_cita}
                  </span>
                </div>

                <div className="admincitas-detalles">
                  <div>
                    <span>Psicólogo</span>
                    <strong>
                      {cita.psicologo ||
                        "No disponible"}
                    </strong>
                  </div>

                  <div>
                    <span>Fecha de atención</span>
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
                        : cita.modalidad === "presencial"
                          ? "Presencial"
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

                <div className="admincitas-acciones">
                  <button
                    type="button"
                    className="admincitas-secundario"
                    aria-expanded={abierto}
                    onClick={() =>
                      setIdDetalle(
                        abierto ? null : cita.id_cita
                      )
                    }
                  >
                    {abierto
                      ? "Ocultar detalles"
                      : "Ver detalles"}
                  </button>
                </div>

                {abierto && (
                  <div className="admincitas-ampliacion">
                    <h4>Información de la reserva</h4>

                    <div className="admincitas-detalles">
                      <div>
                        <span>Código de cita</span>
                        <strong>{cita.id_cita}</strong>
                      </div>

                      <div>
                        <span>Código de paciente</span>
                        <strong>
                          {cita.id_paciente || "No disponible"}
                        </strong>
                      </div>

                      <div>
                        <span>Código de psicólogo</span>
                        <strong>
                          {cita.id_psicologo || "No disponible"}
                        </strong>
                      </div>

                      <div>
                        <span>Código de servicio</span>
                        <strong>
                          {cita.id_servicio || "No disponible"}
                        </strong>
                      </div>

                      <div>
                        <span>Fecha de registro</span>
                        <strong>
                          {mostrarFechaRegistro(
                            cita.fecha_registro
                          )}
                        </strong>
                      </div>
                    </div>

                    
                    {cita.observaciones && (
                      <div className="admincitas-observacion">
                        <span>Observaciones</span>
                        <p>{cita.observaciones}</p>
                      </div>
                    )}

                    {/* REASIGNACIÓN ADMINISTRATIVA */}

                    {[
                      "pendiente_pago",
                      "pendiente_revision",
                      "confirmada"
                    ].includes(cita.estado_cita) && (
                      <ReasignarPsicologoCita
                        token={token}
                        idCita={cita.id_cita}
                        onReasignada={() =>
                          setRecarga((actual) => actual + 1)
                        }
                      />
                    )}

                    </div>
                    )}


                <div className="admincitas-tarjeta-pie">
                  Código: {cita.id_cita}
                </div>

              </article>
            );
          })}
        </div>
      )}

      <p className="admincitas-nota">
        Los indicadores corresponden únicamente
        a las citas recibidas y filtradas en
        esta consulta. El endpoint puede limitar
        la cantidad de registros, por lo que
        no representan necesariamente los
        totales históricos del centro.
      </p>

    </section>
  );
}
