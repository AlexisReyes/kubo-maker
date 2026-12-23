export type NavMatch = "exact" | "prefix";

export type NavItem = {
  id: string;
  label: string;
  href: string;
  permission?: string;
  /** Shown when the user holds at least one of these. */
  anyPermission?: string[];
  match?: NavMatch;
};

export type NavGroup = {
  id: string;
  label: string | null;
  items: NavItem[];
};

export const PANEL_NAV: NavGroup[] = [
  {
    id: "home",
    label: null,
    items: [{ id: "home", label: "Inicio", href: "/panel", match: "exact" }],
  },
  {
    id: "catalog",
    label: "Catálogo",
    items: [
      { id: "categories", label: "Categorías", href: "/panel/categories", permission: "catalog.read" },
      { id: "products", label: "Productos", href: "/panel/products", permission: "catalog.read" },
    ],
  },
  {
    id: "customers",
    label: "Clientes",
    items: [{ id: "customers", label: "Clientes", href: "/panel/customers", permission: "customers.read" }],
  },
  {
    id: "commerce",
    label: "Comercial",
    items: [
      { id: "quotes", label: "Cotizaciones", href: "/panel/quotes", permission: "quotes.read" },
      { id: "orders", label: "Pedidos", href: "/panel/orders", permission: "orders.read" },
    ],
  },
  {
    id: "inventory-costs",
    label: "Inventario y costos",
    items: [
      { id: "materials", label: "Materiales", href: "/panel/materials", permission: "inventory.read" },
      { id: "costs", label: "Costos", href: "/panel/costs", permission: "costs.read", match: "exact" },
      {
        id: "calculate",
        label: "Calcular precio",
        href: "/panel/costs/calculate",
        permission: "costs.calculate",
      },
    ],
  },
  {
    id: "production",
    label: "Producción",
    items: [
      { id: "production", label: "Taller", href: "/panel/production", permission: "production.read" },
      { id: "printers", label: "Impresoras", href: "/panel/printers", permission: "production.read" },
      { id: "maintenance", label: "Mantenimiento", href: "/panel/maintenance", permission: "production.read" },
    ],
  },
  {
    id: "fulfillment",
    label: "Entregas",
    items: [
      {
        id: "finished",
        label: "Terminados",
        href: "/panel/finished",
        permission: "finished_inventory.read",
      },
      { id: "deliveries", label: "Entregas", href: "/panel/deliveries", permission: "deliveries.read" },
    ],
  },
  {
    id: "admin",
    label: "Administración",
    items: [
      {
        id: "alerts",
        label: "Alertas",
        href: "/panel/alerts",
        anyPermission: ["finished_inventory.manage", "inventory.manage", "production.manage"],
      },
      { id: "users", label: "Usuarios", href: "/panel/users", permission: "users.manage" },
      { id: "audit", label: "Auditoría", href: "/panel/audit", permission: "audit.read" },
    ],
  },
];

export function filterNavByPermissions(permissions: string[]): NavGroup[] {
  return PANEL_NAV.map((group) => ({
    ...group,
    items: group.items.filter(
      (item) =>
        (!item.permission || permissions.includes(item.permission)) &&
        (!item.anyPermission || item.anyPermission.some((permission) => permissions.includes(permission))),
    ),
  })).filter((group) => group.items.length > 0);
}

export function isNavItemActive(pathname: string, item: NavItem): boolean {
  if (item.match === "exact") {
    return pathname === item.href;
  }
  return pathname === item.href || pathname.startsWith(`${item.href}/`);
}
