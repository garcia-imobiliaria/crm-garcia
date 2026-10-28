import type { Usuario } from "@crm/domain/comum/tipos";

declare global {
    namespace Express {
        interface Request {
            usuario?: Usuario;
        }
    }
}
