
import { createClient } from "@supabase/supabase-js";

export interface DatosRegistroPaciente {
  nombres: string;
  apellido_paterno: string;
  apellido_materno?: string;
  correo: string;
  contrasena: string;
}

export async function registrarPacienteAuth(
  datos: DatosRegistroPaciente
): Promise<void> {
  const url = process.env.SUPABASE_URL;
  const key = process.env.SUPABASE_PUBLISHABLE_KEY;

  if (!url || !key) {
    throw new Error(
      "Configuración de Supabase incompleta"
    );
  }

  // Cliente separado, sin persistir sesiones
  const cliente = createClient(url, key, {
    auth: {
      autoRefreshToken: false,
      persistSession: false,
      detectSessionInUrl: false
    }
  });

  const { error } = await cliente.auth.signUp({
    email: datos.correo,
    password: datos.contrasena,
    options: {
      data: {
        tipo_registro: "paciente",
        nombres: datos.nombres,
        apellido_paterno: datos.apellido_paterno,
        apellido_materno:
          datos.apellido_materno || null
      },
      emailRedirectTo:
        process.env.FRONTEND_URL ||
        "http://localhost:5173/"
    }
  });

  if (error) {
    if (error.status === 429) {
      throw new Error(
        "LIMITE_REGISTRO"
      );
    }

    throw new Error(
      "REGISTRO_NO_DISPONIBLE"
    );
  }
}
