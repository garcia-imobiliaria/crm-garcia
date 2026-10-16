import type { Usuario } from "./tipos";

declare global {
    namespace Express {
        interface Request {
            usuario?: Usuario;
        }
    }
}
