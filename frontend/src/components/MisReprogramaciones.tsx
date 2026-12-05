
import { useEffect, useState } from "react";
import "./MisReprogramaciones.css";

interface Solicitud {
  id_reprogramacion: string;
  id_cita: string;

  fecha_anterior: string;
  hora_inicio_anterior: string;
  hora_fin_anterior: string;

  fecha_nueva: string;
  hora_inicio_nueva: string;
  hora_fin_nueva: string;

  motivo: string | null;
  motivo_resolucion: string | null;

  estado: "pendiente" | "aprobada" | "rechazada";

  fecha_registro: string;
  fecha_resolucion: string | null;

  servicio: string;
  psicologo: string;
}

interface RespuestaAPI {
  success: boolean;
  message?: string;
  solicitudes?: Solicitud[];
}

interface Props {
  token: string;
  onVolver: () => void;
}

type Filtro =
  | "todas"
  | "pendiente"
  | "aprobada"
  | "rechazada";

function mostrarFecha(fecha: string): string {
  const [anio, mes, dia] = fecha.slice(0, 10).split("-");

  if (!anio || !mes || !dia) return fecha;

  return `${dia}/${mes}/${anio}`;
}

function mostrarHora(hora: string): string {
  return hora.slice(0, 5);
}

function mostrarFechaRegistro(fecha: string | null) {
  if (!fecha) return "Pendiente";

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

const nombresEstados = {
  pendiente: "Pendiente",
  aprobada: "Aprobada",
  rechazada: "Rechazada"
};

export default function MisReprogramaciones({
  token,
  onVolver
}: Props) {
  const [solicitudes, setSolicitudes] =
    useState<Solicitud[]>([]);

  const [filtro, setFiltro] = useState<Filtro>("todas");
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState("");
  const [recarga, setRecarga] = useState(0);

  // CONSULTAR SOLICITUDES DEL PACIENTE

  useEffect(() => {
    const controlador = new AbortController();

    async function cargarSolicitudes() {
      setCargando(true);
      setError("");

      try {
        const respuesta = await fetch(
          "/api/citas/reprogramaciones/mis-solicitudes",
          {
            method: "GET",
            headers: {
              Authorization: `Bearer ${token}`
            },
            cache: "no-store",
            signal: controlador.signal
          }
        );

        const datos: RespuestaAPI =
          await respuesta.json();

        if (
          !respuesta.ok ||
          datos.success !== true ||
          !Array.isArray(datos.solicitudes)
        ) {
          throw new Error(
            datos.message ||
            "No se pudieron consultar las solicitudes"
          );
        }

        if (!controlador.signal.aborted) {
          setSolicitudes(datos.solicitudes);
        }

      } catch (err) {
        if (controlador.signal.aborted) return;

        setError(
          err instanceof Error
            ? err.message
            : "Error al cargar las solicitudes"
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

  const pendientes = solicitudes.filter(
    (s) => s.estado === "pendiente"
  ).length;

  const aprobadas = solicitudes.filter(
    (s) => s.estado === "aprobada"
  ).length;

  const rechazadas = solicitudes.filter(
    (s) => s.estado === "rechazada"
  ).length;

  const filtradas = solicitudes.filter(
    (s) => filtro === "todas" || s.estado === filtro
  );

  return (
    <section className="reprog-contenedor">

      <button
        type="button"
        className="reprog-volver"
        onClick={onVolver}
      >
        ← Volver al panel
      </button>

      <div className="reprog-encabezado">
        <div>
          <span className="reprog-etiqueta">
            PACIENTES
          </span>

          <h2>Mis reprogramaciones</h2>

          <p>
            Consulta el estado de tus solicitudes
            de cambio de fecha y horario.
          </p>
        </div>

        <button
          type="button"
          className="reprog-actualizar"
          onClick={() => setRecarga((n) => n + 1)}
          disabled={cargando}
        >
          Actualizar
        </button>
      </div>

      {/* RESUMEN */}

      <div className="reprog-resumen">
        <div className="reprog-indicador">
          <span>Total de solicitudes</span>
          <strong>{solicitudes.length}</strong>
        </div>

        <div className="reprog-indicador">
          <span>Pendientes</span>
          <strong>{pendientes}</strong>
        </div>

        <div className="reprog-indicador">
          <span>Aprobadas</span>
          <strong>{aprobadas}</strong>
        </div>

        <div className="reprog-indicador">
          <span>Rechazadas</span>
          <strong>{rechazadas}</strong>
        </div>
      </div>

      {/* FILTROS */}

      <div className="reprog-filtros">
        {(
          [
            ["todas", "Todas"],
            ["pendiente", "Pendientes"],
            ["aprobada", "Aprobadas"],
            ["rechazada", "Rechazadas"]
          ] as const
        ).map(([valor, texto]) => (
          <button
            key={valor}
            type="button"
            className={
              filtro === valor
                ? "reprog-filtro activo"
                : "reprog-filtro"
            }
            onClick={() => setFiltro(valor)}
          >
            {texto}
          </button>
        ))}
      </div>

      {/* RESULTADOS */}

      {cargando ? (
        <div className="reprog-vacio">
          Cargando solicitudes...
        </div>

      ) : error ? (
        <div className="reprog-error" role="alert">
          <p>{error}</p>

          <button
            type="button"
            onClick={() => setRecarga((n) => n + 1)}
          >
            Reintentar
          </button>
        </div>

      ) : filtradas.length === 0 ? (
        <div className="reprog-vacio">
          <div className="reprog-icono">
            📆
          </div>

          <h3>
            {solicitudes.length === 0
              ? "Todavía no tienes solicitudes de reprogramación"
              : "No hay solicitudes en esta categoría"}
          </h3>

          <p>
            Cuando solicites un cambio de horario,
            podrás consultar su estado desde aquí.
          </p>
        </div>

      ) : (
        <div className="reprog-listado">
          {filtradas.map((solicitud) => (
            <article
              key={solicitud.id_reprogramacion}
              className="reprog-tarjeta"
            >
              <div className="reprog-tarjeta-header">
                <div>
                  <span className="reprog-etiqueta">
                    SOLICITUD DE REPROGRAMACIÓN
                  </span>

                  <h3>{solicitud.servicio}</h3>

                  <p>
                    Psicólogo: {solicitud.psicologo}
                  </p>
                </div>

                <span
                  className={
                    `reprog-estado ${solicitud.estado}`
                  }
                >
                  {nombresEstados[solicitud.estado]}
                </span>
              </div>

              <div className="reprog-horarios">
                <div className="reprog-horario">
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

                <div className="reprog-flecha">
                  →
                </div>

                <div className="reprog-horario nuevo">
                  <span>Horario solicitado</span>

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

              <div className="reprog-detalles">
                <div>
                  <span>Motivo de solicitud</span>
                  <p>
                    {solicitud.motivo ||
                      "Sin motivo registrado"}
                  </p>
                </div>

                <div>
                  <span>Fecha de solicitud</span>
                  <p>
                    {mostrarFechaRegistro(
                      solicitud.fecha_registro
                    )}
                  </p>
                </div>

                <div>
                  <span>Fecha de resolución</span>
                  <p>
                    {mostrarFechaRegistro(
                      solicitud.fecha_resolucion
                    )}
                  </p>
                </div>

                {solicitud.motivo_resolucion && (
                  <div>
                    <span>Respuesta de recepción</span>
                    <p>
                      {solicitud.motivo_resolucion}
                    </p>
                  </div>
                )}
              </div>

              <div
                className={
                  `reprog-aviso ${solicitud.estado}`
                }
              >
                {solicitud.estado === "pendiente" &&
                  "Tu solicitud está pendiente de revisión. La cita conserva su horario original."}

                {solicitud.estado === "aprobada" &&
                  "Tu solicitud fue aprobada. Consulta Mis citas para verificar el nuevo horario."}

                {solicitud.estado === "rechazada" &&
                  "Tu solicitud fue rechazada. El cambio solicitado no se aplicó."}
              </div>

              <div className="reprog-pie">
                Código de cita: {solicitud.id_cita}
              </div>
            </article>
          ))}
        </div>
      )}
    </section>
  );
}
