import { useEffect, useState, type FormEvent } from "react";
import "./ReasignarPsicologoCita.css";

interface Alternativa {
  id_psicologo: string;
  nombre_completo: string;
  especialidad: string | null;
}

interface DatosAlternativas {
  success: boolean;
  message?: string;
  alternativas?: Alternativa[];
}

interface Props {
  token: string;
  idCita: string;
  onReasignada: () => void;
}

const BASE = "/api/citas/administracion";

async function respuestaJSON(respuesta: Response): Promise<DatosAlternativas> {
  const datos = (await respuesta.json()) as DatosAlternativas;
  if (!respuesta.ok || datos.success !== true) {
    throw new Error(datos.message || `Error HTTP ${respuesta.status}`);
  }
  return datos;
}

export default function ReasignarPsicologoCita({
  token,
  idCita,
  onReasignada
}: Props) {
  const [alternativas, setAlternativas] = useState<Alternativa[]>([]);
  const [nuevoPsicologo, setNuevoPsicologo] = useState("");
  const [motivo, setMotivo] = useState("");
  const [aceptacion, setAceptacion] = useState(false);
  const [cargando, setCargando] = useState(true);
  const [guardando, setGuardando] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    const controlador = new AbortController();
    setCargando(true);
    setError("");

    async function cargar() {
      try {
        const respuesta = await fetch(
          `${BASE}/${encodeURIComponent(idCita)}/psicologos-disponibles`,
          {
            headers: { Authorization: `Bearer ${token}` },
            cache: "no-store",
            signal: controlador.signal
          }
        );
        const datos = await respuestaJSON(respuesta);
        if (!controlador.signal.aborted) {
          setAlternativas(datos.alternativas ?? []);
        }
      } catch (e) {
        if (!controlador.signal.aborted) {
          setError(e instanceof Error ? e.message : "No se pudo consultar la disponibilidad");
        }
      } finally {
        if (!controlador.signal.aborted) setCargando(false);
      }
    }

    void cargar();
    return () => controlador.abort();
  }, [idCita, token]);

  async function confirmar(evento: FormEvent<HTMLFormElement>) {
    evento.preventDefault();
    if (guardando || !nuevoPsicologo || !aceptacion || motivo.trim().length < 15) return;

    const seleccionado = alternativas.find((p) => p.id_psicologo === nuevoPsicologo);
    if (!seleccionado) return;

    if (!window.confirm(
      `¿Reasignar esta cita a ${seleccionado.nombre_completo}?\n` +
      "La fecha, las horas, el servicio y los pagos no cambiarán."
    )) return;

    setGuardando(true);
    setError("");
    try {
      const respuesta = await fetch(
        `${BASE}/${encodeURIComponent(idCita)}/psicologo`,
        {
          method: "PATCH",
          headers: {
            Authorization: `Bearer ${token}`,
            "Content-Type": "application/json"
          },
          body: JSON.stringify({
            id_psicologo_nuevo: nuevoPsicologo,
            motivo: motivo.trim(),
            aceptacion_paciente_confirmada: true
          })
        }
      );
      await respuestaJSON(respuesta);
      onReasignada();
    } catch (e) {
      setError(e instanceof Error ? e.message : "No se pudo reasignar la cita");
      setGuardando(false);
    }
  }

  return (
    <form className="reasig-contenedor" onSubmit={(e) => void confirmar(e)}>
      <h4>Reasignar psicólogo</h4>
      <p>
        Solo se muestran profesionales activos con horario compatible,
        sin bloqueos ni citas superpuestas. Se conserva la fecha y hora originales.
      </p>

      {error && <div className="reasig-error" role="alert">{error}</div>}

      {cargando ? (
        <p>Buscando psicólogos disponibles...</p>
      ) : alternativas.length === 0 ? (
        <div className="reasig-aviso">
          No hay psicólogos disponibles para este horario. Coordina una
          reprogramación con el paciente antes de deshabilitar al profesional actual.
        </div>
      ) : (
        <>
          <label htmlFor={`reasig-destino-${idCita}`}>Nuevo psicólogo</label>
          <select
            id={`reasig-destino-${idCita}`}
            value={nuevoPsicologo}
            onChange={(e) => setNuevoPsicologo(e.target.value)}
            required
            disabled={guardando}
          >
            <option value="">Selecciona un profesional disponible</option>
            {alternativas.map((p) => (
              <option key={p.id_psicologo} value={p.id_psicologo}>
                {p.nombre_completo}{p.especialidad ? ` — ${p.especialidad}` : ""}
              </option>
            ))}
          </select>

          <label htmlFor={`reasig-motivo-${idCita}`}>Motivo del cambio</label>
          <textarea
            id={`reasig-motivo-${idCita}`}
            rows={3}
            minLength={15}
            maxLength={500}
            value={motivo}
            onChange={(e) => setMotivo(e.target.value)}
            placeholder="Indica la razón administrativa de la reasignación"
            required
            disabled={guardando}
          />

          <label className="reasig-confirmacion">
            <input
              type="checkbox"
              checked={aceptacion}
              onChange={(e) => setAceptacion(e.target.checked)}
              disabled={guardando}
            />
            <span>
              Confirmo que coordiné el cambio con el paciente y que aceptó
              ser atendido por este profesional. Debo conservar el respaldo de su aceptación.
            </span>
          </label>

          <button
            type="submit"
            className="reasig-boton"
            disabled={
              guardando || !nuevoPsicologo || !aceptacion ||
              motivo.trim().length < 15
            }
          >
            {guardando ? "Reasignando..." : "Confirmar reasignación"}
          </button>
        </>
      )}
      <p className="reasig-nota">
        El sistema registra qué administrador hizo el cambio. La notificación
        automática al paciente todavía no está implementada.
      </p>
    </form>
  );
}
