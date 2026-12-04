import {
  ProductionDetailAdmin,
  type MaterialOption,
  type PrinterOption,
  type ProductionOrderDetail,
} from "../../../../components/production-detail-admin";
import { apiGet, requireSession } from "../../../../lib/session";
import { PermissionAlert } from "../../../../components/permission-alert";

type MaterialPayload = { materials: Array<{ id: string; name: string; isActive: boolean }> };
type PrinterPayload = { printers: Array<{ id: string; name: string; isActive: boolean }> };

export default async function ProductionDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const session = await requireSession();
  const { id } = await params;
  const order = await apiGet<ProductionOrderDetail>(`/production/orders/${id}`);
  if (!order) {
    return <PermissionAlert message="No tienes permiso para consultar esta orden o no existe." />;
  }
  const materials = (await apiGet<MaterialPayload>("/materials")) ?? { materials: [] };
  const printers = (await apiGet<PrinterPayload>("/costs/printers")) ?? { printers: [] };
  return (
    <ProductionDetailAdmin
      order={order}
      materials={materials.materials as MaterialOption[]}
      printers={printers.printers as PrinterOption[]}
      canManage={session.permissions.includes("production.manage")}
    />
  );
}
