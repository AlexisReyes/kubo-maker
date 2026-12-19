const MESSAGES: Record<string, string> = {
  invalid_credentials: "Correo o contraseña incorrectos.",
  password_policy: "La contraseña debe tener al menos 10 caracteres.",
  forbidden: "No tienes permiso para esta operación.",
  csrf: "La sesión del formulario expiró. Inténtalo de nuevo.",
  origin: "El origen de la solicitud no está permitido.",
  email_taken: "Ese correo ya está registrado.",
  last_administrator: "Debe permanecer al menos un administrador activo.",
  invalid_reset_token: "El enlace de recuperación no es válido o expiró.",
  validation: "Revisa los datos ingresados.",
  unauthenticated: "Tu sesión expiró. Vuelve a iniciar sesión.",
  not_found: "No se encontró el registro.",
  insufficient_stock: "No hay existencia suficiente para ese consumo.",
  finished_unavailable: "No hay producto terminado suficiente para esa entrega.",
  not_stockable: "Solo se puede registrar existencia de productos Propio.",
  cost_profile_required: "Ese producto necesita un perfil de costo con materiales.",
  product_inactive: "Ese producto está inactivo.",
  variant_inactive: "Esa variante está inactiva.",
  exceeds_ordered: "La cantidad supera lo que falta por entregar de esa partida.",
  not_deliverable: "Esa partida no está lista para entrega.",
  empty_delivery: "Indica al menos una cantidad a entregar.",
  order_closed: "Ese pedido no admite entregas.",
  lot_capacity: "Ese ajuste supera el peso registrado de la bobina.",
  cost_settings_missing: "Primero configura los costos generales.",
  material_inactive: "Ese material está inactivo.",
  printer_inactive: "Esa impresora está inactiva.",
  inventory_busy: "El inventario está ocupado. Inténtalo de nuevo.",
};

export function messageFromPayload(payload: unknown): string {
  if (!payload || typeof payload !== "object") {
    return "No se pudo completar la operación.";
  }
  const record = payload as { code?: unknown; message?: unknown };
  if (typeof record.code === "string" && MESSAGES[record.code]) {
    return MESSAGES[record.code];
  }
  if (typeof record.message === "string") {
    return record.message;
  }
  return "No se pudo completar la operación.";
}
