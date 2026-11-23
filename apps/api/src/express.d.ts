import type { Usuario } from "@crm/domain/src/comum/tipos";

declare global {
    namespace Express {
        interface Request {
            usuario?: Usuario;
        }
    }
}
