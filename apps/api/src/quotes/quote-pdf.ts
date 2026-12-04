import PDFDocument from "pdfkit";
import { formatBusinessDateTime } from "../commerce/business-time";

export type QuotePdfInput = {
  folio: string;
  status: string;
  customerName: string;
  validUntil: string | null;
  notes: string | null;
  createdAt: Date;
  subtotal: string;
  discountAmount: string;
  total: string;
  items: Array<{
    description: string;
    quantity: string;
    unitPrice: string;
    discountAmount: string;
    lineTotal: string;
  }>;
};

export async function buildQuotePdf(input: QuotePdfInput): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({ size: "LETTER", margin: 50 });
    const chunks: Buffer[] = [];
    doc.on("data", (chunk: Buffer) => chunks.push(chunk));
    doc.on("end", () => resolve(Buffer.concat(chunks)));
    doc.on("error", reject);

    doc.fontSize(18).text("Kubo Maker — Cotización", { align: "left" });
    doc.moveDown(0.5);
    doc.fontSize(11);
    doc.text(`Folio: ${input.folio}`);
    doc.text(`Estado: ${input.status}`);
    doc.text(`Cliente: ${input.customerName}`);
    doc.text(`Creada: ${formatBusinessDateTime(input.createdAt)}`);
    if (input.validUntil) doc.text(`Vigente hasta: ${input.validUntil}`);
    doc.moveDown();

    for (const item of input.items) {
      doc.text(item.description);
      doc.text(
        `Cantidad ${item.quantity} × $${item.unitPrice} − desc. $${item.discountAmount} = $${item.lineTotal}`,
      );
      doc.moveDown(0.4);
    }

    doc.moveDown();
    doc.text(`Subtotal: $${input.subtotal}`);
    doc.text(`Descuento: $${input.discountAmount}`);
    doc.fontSize(13).text(`Total: $${input.total}`);
    if (input.notes) {
      doc.moveDown();
      doc.fontSize(11).text(`Notas: ${input.notes}`);
    }
    doc.end();
  });
}
