
import express from "express";

import healthRoutes from "./modules/health/health.routes";
import authRoutes from "./modules/auth/auth.routes";
import pacientesRoutes from "./modules/pacientes/pacientes.routes";
import psicologosRoutes from "./modules/psicologos/psicologos.routes";
import serviciosRoutes from "./modules/servicios/servicios.routes";
import horariosRoutes from "./modules/horarios/horarios.routes";
import bloqueosRoutes from "./modules/bloqueos/bloqueos.routes";
import disponibilidadRoutes from "./modules/disponibilidad/disponibilidad.routes";
import citasRoutes from "./modules/citas/citas.routes";
import pagosRoutes from "./modules/pagos/pagos.routes";
import perfilRoutes from "./modules/perfil/perfil.routes";
import usuariosRoutes from "./modules/usuarios/usuarios.routes";



const app = express();

app.use(express.json());

app.use("/api/health", healthRoutes);
app.use("/api/auth", authRoutes);
app.use("/api/pacientes", pacientesRoutes);
app.use("/api/psicologos", psicologosRoutes);
app.use("/api/servicios", serviciosRoutes);
app.use("/api/horarios", horariosRoutes);
app.use("/api/bloqueos", bloqueosRoutes);
app.use("/api/disponibilidad", disponibilidadRoutes);
app.use("/api/citas", citasRoutes);
app.use("/api/pagos", pagosRoutes);
app.use("/api/perfil", perfilRoutes);
app.use("/api/usuarios", usuariosRoutes);
app.use("/api/psicologos", psicologosRoutes);



export default app;
