
import {
  useEffect,
  useState,
  type FormEvent
} from "react";

import "./MiPerfil.css";

interface PerfilPersonal {
  id_persona: string;
  dni: string | null;
  nombres: string;
  apellido_paterno: string;
  apellido_materno: string | null;
  fecha_nacimiento: string | null;
  sexo: string | null;
  telefono: string | null;
  correo: string | null;
  direccion: string | null;
  fecha_registro: string;
  fecha_modificacion: string | null;
}

interface RespuestaPerfil {
  success: boolean;
  message?: string;
  perfil?: PerfilPersonal;
}

interface FormularioPerfil {
  dni: string;
  nombres: string;
  apellido_paterno: string;
  apellido_materno: string;
  fecha_nacimiento: string;
  sexo: string;
  telefono: string;
  direccion: string;
}

interface Props {
  token: string;
  roles: string[];
  onVolver: () => void;
  onActualizado: (
    nombres: string,
    apellidoPaterno: string,
    apellidoMaterno: string
  ) => void;
}

const inicial: FormularioPerfil = {
  dni: "",
  nombres: "",
  apellido_paterno: "",
  apellido_materno: "",
  fecha_nacimiento: "",
  sexo: "",
  telefono: "",
  direccion: ""
};

function convertirFormulario(
  perfil: PerfilPersonal
): FormularioPerfil {
  return {
    dni: perfil.dni ?? "",
    nombres: perfil.nombres,
    apellido_paterno: perfil.apellido_paterno,
    apellido_materno: perfil.apellido_materno ?? "",
    fecha_nacimiento:
      perfil.fecha_nacimiento?.slice(0, 10) ?? "",
    sexo: perfil.sexo ?? "",
    telefono: perfil.telefono ?? "",
    direccion: perfil.direccion ?? ""
  };
}

function mostrarValor(valor?: string | null) {
  return valor?.trim() || "No registrado";
}

function mostrarFecha(valor?: string | null) {
  if (!valor) return "No registrada";

  const fecha = new Date(valor);

  if (Number.isNaN(fecha.getTime())) {
    return "No disponible";
  }

  return new Intl.DateTimeFormat("es-PE", {
    timeZone: "America/Lima",
    dateStyle: "long",
    timeStyle: "short"
  }).format(fecha);
}

function mostrarNacimiento(valor?: string | null) {
  if (!valor) return "No registrada";

  const [anio, mes, dia] =
    valor.slice(0, 10).split("-");

  return `${dia}/${mes}/${anio}`;
}

export default function MiPerfil({
  token,
  roles,
  onVolver,
  onActualizado
}: Props) {
  const [perfil, setPerfil] =
    useState<PerfilPersonal | null>(null);

  const [formulario, setFormulario] =
    useState<FormularioPerfil>(inicial);

  const [editando, setEditando] = useState(false);
  const [cargando, setCargando] = useState(true);
  const [guardando, setGuardando] = useState(false);

  const [error, setError] = useState("");
  const [aviso, setAviso] = useState("");
  const [recarga, setRecarga] = useState(0);

  useEffect(() => {
    const controlador = new AbortController();

    async function cargar() {
      setCargando(true);
      setError("");

      try {
        const respuesta = await fetch(
          "/api/perfil",
          {
            headers: {
              Authorization: `Bearer ${token}`
            },
            cache: "no-store",
            signal: controlador.signal
          }
        );

        const datos: RespuestaPerfil =
          await respuesta.json();

        if (
          !respuesta.ok ||
          !datos.success ||
          !datos.perfil
        ) {
          throw new Error(
            datos.message ||
            "No se pudo cargar tu perfil."
          );
        }

        if (!controlador.signal.aborted) {
          setPerfil(datos.perfil);
          setFormulario(
            convertirFormulario(datos.perfil)
          );
        }
      } catch (err) {
        if (!controlador.signal.aborted) {
          setError(
            err instanceof Error
              ? err.message
              : "Error al consultar el perfil."
          );
        }
      } finally {
        if (!controlador.signal.aborted) {
          setCargando(false);
        }
      }
    }

    void cargar();

    return () => controlador.abort();
  }, [token, recarga]);

  function cambiarCampo(
    campo: keyof FormularioPerfil,
    valor: string
  ) {
    setFormulario((actual) => ({
      ...actual,
      [campo]: valor
    }));

    setError("");
  }

  function cancelarEdicion() {
    if (guardando || !perfil) return;

    setFormulario(convertirFormulario(perfil));
    setEditando(false);
    setError("");
  }

  async function guardar(
    evento: FormEvent<HTMLFormElement>
  ) {
    evento.preventDefault();

    if (guardando) return;

    if (!/^\d{8}$/.test(formulario.dni.trim())) {
      setError(
        "El DNI debe tener exactamente 8 dígitos."
      );
      return;
    }

    if (
      !formulario.nombres.trim() ||
      !formulario.apellido_paterno.trim() ||
      !formulario.apellido_materno.trim()
    ) {
      setError(
        "Completa tus nombres y ambos apellidos."
      );
      return;
    }

    setGuardando(true);
    setError("");
    setAviso("");

    try {
      const respuesta = await fetch(
        "/api/perfil",
        {
          method: "PUT",
          headers: {
            Authorization: `Bearer ${token}`,
            "Content-Type": "application/json"
          },
          body: JSON.stringify({
            dni: formulario.dni.trim(),
            nombres: formulario.nombres.trim(),
            apellido_paterno:
              formulario.apellido_paterno.trim(),
            apellido_materno:
              formulario.apellido_materno.trim(),
            fecha_nacimiento:
              formulario.fecha_nacimiento || null,
            sexo: formulario.sexo.trim() || null,
            telefono:
              formulario.telefono.trim() || null,
            direccion:
              formulario.direccion.trim() || null
          })
        }
      );

      const datos: RespuestaPerfil =
        await respuesta.json();

      if (
        !respuesta.ok ||
        !datos.success ||
        !datos.perfil
      ) {
        throw new Error(
          datos.message ||
          "No se pudo actualizar tu perfil."
        );
      }

      setPerfil(datos.perfil);
      setFormulario(
        convertirFormulario(datos.perfil)
      );

      onActualizado(
        datos.perfil.nombres,
        datos.perfil.apellido_paterno,
        datos.perfil.apellido_materno ?? ""
      );

      setEditando(false);
      setAviso("Tus datos se actualizaron correctamente.");

    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Error al guardar los datos."
      );
    } finally {
      setGuardando(false);
    }
  }

  const nombreCompleto = perfil
    ? [
        perfil.nombres,
        perfil.apellido_paterno,
        perfil.apellido_materno
      ].filter(Boolean).join(" ")
    : "";

  const campos = perfil ? [
    ["DNI", perfil.dni],
    ["Nombres", perfil.nombres],
    ["Apellido paterno", perfil.apellido_paterno],
    ["Apellido materno", perfil.apellido_materno],
    [
      "Fecha de nacimiento",
      mostrarNacimiento(perfil.fecha_nacimiento)
    ],
    ["Sexo", perfil.sexo],
    ["Teléfono", perfil.telefono],
    ["Correo electrónico", perfil.correo],
    ["Dirección", perfil.direccion]
  ] : [];

  return (
    <section className="miperfil-contenedor">
      <button
        type="button"
        className="miperfil-volver"
        onClick={onVolver}
      >
        ← Volver al panel
      </button>

      <div className="miperfil-encabezado">
        <div>
          <span className="miperfil-etiqueta">
            MI CUENTA
          </span>
          <h2>Mi perfil personal</h2>
          <p>
            Consulta, completa y actualiza
            tus datos personales.
          </p>
        </div>

        {perfil && !editando && (
          <button
            type="button"
            className="miperfil-principal"
            onClick={() => setEditando(true)}
          >
            Editar perfil
          </button>
        )}
      </div>

      {aviso && (
        <div className="miperfil-exito" role="status">
          {aviso}
        </div>
      )}

      {error && (
        <div className="miperfil-error" role="alert">
          {error}
        </div>
      )}

      {cargando ? (
        <div className="miperfil-tarjeta">
          Cargando datos personales...
        </div>
      ) : !perfil ? (
        <div className="miperfil-tarjeta">
          No se pudo mostrar el perfil.
          <button
            type="button"
            className="miperfil-secundario"
            onClick={() => setRecarga(v => v + 1)}
          >
            Reintentar
          </button>
        </div>
      ) : (
        <>
          <div className="miperfil-tarjeta">
            <div className="miperfil-identidad">
              <div className="miperfil-avatar">
                {perfil.nombres.charAt(0).toUpperCase()}
              </div>

              <div>
                <span className="miperfil-etiqueta">
                  USUARIO REGISTRADO
                </span>
                <h3>{nombreCompleto}</h3>
                <p>{mostrarValor(perfil.correo)}</p>
              </div>
            </div>

            <div className="miperfil-roles">
              {roles.map((rol) => (
                <span key={rol}>{rol}</span>
              ))}
            </div>

            {!perfil.dni && (
              <div className="miperfil-advertencia">
                Tu DNI todavía no está registrado.
                Es obligatorio completar este dato.
                Selecciona «Editar perfil».
              </div>
            )}
          </div>

          {editando ? (
            <form
              className="miperfil-tarjeta"
              onSubmit={(e) => void guardar(e)}
            >
              <h3>Editar información personal</h3>

              <div className="miperfil-grid">
                <label>
                  DNI *
                  <input
                    type="text"
                    inputMode="numeric"
                    pattern="[0-9]{8}"
                    maxLength={8}
                    value={formulario.dni}
                    onChange={(e) =>
                      cambiarCampo("dni", e.target.value)
                    }
                    required
                    disabled={guardando}
                  />
                </label>

                <label>
                  Nombres *
                  <input
                    value={formulario.nombres}
                    onChange={(e) =>
                      cambiarCampo("nombres", e.target.value)
                    }
                    minLength={2}
                    maxLength={100}
                    required
                    disabled={guardando}
                  />
                </label>

                <label>
                  Apellido paterno *
                  <input
                    value={formulario.apellido_paterno}
                    onChange={(e) =>
                      cambiarCampo(
                        "apellido_paterno",
                        e.target.value
                      )
                    }
                    minLength={2}
                    maxLength={100}
                    required
                    disabled={guardando}
                  />
                </label>

                <label>
                  Apellido materno *
                  <input
                    value={formulario.apellido_materno}
                    onChange={(e) =>
                      cambiarCampo(
                        "apellido_materno",
                        e.target.value
                      )
                    }
                    minLength={2}
                    maxLength={100}
                    required
                    disabled={guardando}
                  />
                </label>

                <label>
                  Fecha de nacimiento
                  <input
                    type="date"
                    value={formulario.fecha_nacimiento}
                    onChange={(e) =>
                      cambiarCampo(
                        "fecha_nacimiento",
                        e.target.value
                      )
                    }
                    disabled={guardando}
                  />
                </label>

                <label>
                  Sexo
                  <input
                    value={formulario.sexo}
                    onChange={(e) =>
                      cambiarCampo("sexo", e.target.value)
                    }
                    maxLength={30}
                    placeholder="Opcional"
                    disabled={guardando}
                  />
                </label>

                <label>
                  Teléfono
                  <input
                    type="tel"
                    value={formulario.telefono}
                    onChange={(e) =>
                      cambiarCampo("telefono", e.target.value)
                    }
                    maxLength={20}
                    placeholder="Ej. 987654321"
                    disabled={guardando}
                  />
                </label>

                <label className="miperfil-ancho">
                  Dirección
                  <textarea
                    value={formulario.direccion}
                    onChange={(e) =>
                      cambiarCampo("direccion", e.target.value)
                    }
                    rows={3}
                    maxLength={300}
                    disabled={guardando}
                  />
                </label>
              </div>

              <p className="miperfil-ayuda">
                El correo electrónico y la contraseña
                se administran por separado a través
                de Supabase Auth.
              </p>

              <div className="miperfil-acciones">
                <button
                  type="button"
                  className="miperfil-secundario"
                  onClick={cancelarEdicion}
                  disabled={guardando}
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="miperfil-principal"
                  disabled={guardando}
                >
                  {guardando
                    ? "Guardando..."
                    : "Guardar cambios"}
                </button>
              </div>
            </form>
          ) : (
            <div className="miperfil-tarjeta">
              <h3>Información personal</h3>
              <div className="miperfil-grid">
                {campos.map(([nombre, valor]) => (
                  <div
                    key={nombre}
                    className="miperfil-dato"
                  >
                    <span>{nombre}</span>
                    <strong>{mostrarValor(valor)}</strong>
                  </div>
                ))}
              </div>
            </div>
          )}

          <div className="miperfil-tarjeta">
            <h3>Información del registro</h3>
            <div className="miperfil-grid">
              <div className="miperfil-dato">
                <span>Fecha de registro</span>
                <strong>
                  {mostrarFecha(perfil.fecha_registro)}
                </strong>
              </div>
              <div className="miperfil-dato">
                <span>Última modificación</span>
                <strong>
                  {perfil.fecha_modificacion
                    ? mostrarFecha(perfil.fecha_modificacion)
                    : "Sin modificaciones"}
                </strong>
              </div>
            </div>
          </div>
        </>
      )}
    </section>
  );
}
