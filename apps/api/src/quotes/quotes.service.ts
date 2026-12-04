import { Injectable } from "@nestjs/common";
import { Prisma } from "@prisma/client";
import {
  CostingError,
  PERMISSION_DISCOUNTS_APPLY,
  QUOTE_STATUS_ACCEPTED,
  QUOTE_STATUS_DRAFT,
  QUOTE_STATUS_EXPIRED,
  QUOTE_STATUS_SENT,
  calculateDocumentTotals,
  canTransitionQuote,
  hasPermission,
  type QuoteStatus,
} from "@kubo-maker/shared";
import { AuditService } from "../audit/audit.service";
import { businessCalendarDate } from "../commerce/business-time";
import { nextDocumentFolio } from "../commerce/document-folio";
import { CostsService } from "../costs/costs.service";
import { apiError } from "../http/api-error";
import {
  hasDiscount,
  type DeliveryAddressBody,
  type DiscountBody,
  type QuoteItemBody,
} from "../http/commerce-validation";
import { PrismaService } from "../prisma/prisma.service";
import type { AuthenticatedUser } from "../security/authenticated-request";
import { OBJECT_STORAGE, type ObjectStorage } from "../storage/storage.port";
import { Inject } from "@nestjs/common";
import { presentOrder } from "../orders/order-views";
import { buildQuotePdf } from "./quote-pdf";
import { decimal, presentQuote, type QuoteView } from "./quote-views";

type Tx = Prisma.TransactionClient;

const quoteInclude = {
  items: true,
  customer: true,
  order: true,
} as const;

@Injectable()
export class QuotesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    private readonly costs: CostsService,
    @Inject(OBJECT_STORAGE) private readonly storage: ObjectStorage,
  ) {}

  async list(input: {
    customerId?: string;
    status?: string;
    limit: number;
    offset: number;
  }): Promise<{ total: number; quotes: QuoteView[] }> {
    const where: Prisma.QuoteWhereInput = {};
    if (input.customerId) where.customerId = input.customerId;
    if (input.status) where.status = input.status;
    const [total, quotes] = await Promise.all([
      this.prisma.client.quote.count({ where }),
      this.prisma.client.quote.findMany({
        where,
        include: quoteInclude,
        orderBy: { createdAt: "desc" },
        take: input.limit,
        skip: input.offset,
      }),
    ]);
    const presented = [];
    for (const quote of quotes) {
      presented.push(presentQuote(await this.expireIfNeeded(quote)));
    }
    return { total, quotes: presented };
  }

  async get(quoteId: string): Promise<QuoteView> {
    const quote = await this.load(quoteId);
    return presentQuote(await this.expireIfNeeded(quote));
  }

  async create(actor: AuthenticatedUser, input: {
    customerId: string;
    notes: string | null;
    validUntil: string | null;
    discount: DiscountBody;
    items: QuoteItemBody[];
  }): Promise<QuoteView> {
    this.assertDiscountPermission(actor, input);
    return this.prisma.client.$transaction(async (tx) => {
      await this.assertCustomer(tx, input.customerId);
      const prepared = await this.prepareItems(tx, input.items);
      const totals = this.totalsOrThrow(prepared.lineInputs, input.discount);
      const folio = await nextDocumentFolio(tx, "quotes");
      const quote = await tx.quote.create({
        data: {
          folio,
          customerId: input.customerId,
          userId: actor.id,
          status: QUOTE_STATUS_DRAFT,
          subtotal: decimal(totals.subtotal),
          discountType: input.discount.type,
          discountValue: input.discount.value === null ? null : decimal(input.discount.value),
          discountAmount: decimal(totals.discountAmount),
          discountReason: input.discount.reason,
          total: decimal(totals.total),
          validUntil: input.validUntil ? new Date(`${input.validUntil}T00:00:00.000Z`) : null,
          notes: input.notes,
          items: {
            create: prepared.rows.map((row, index) => ({
              ...row,
              sortOrder: index,
              discountAmount: decimal(totals.lines[index].discountAmount),
              lineTotal: decimal(totals.lines[index].lineTotal),
            })),
          },
        },
        include: quoteInclude,
      });
      const view = presentQuote(quote);
      await this.audit.record(tx, {
        userId: actor.id,
        action: "quote.created",
        entityType: "quote",
        entityId: quote.id,
        newData: { folio: quote.folio, status: quote.status, total: view.total },
      });
      return view;
    });
  }

  async replaceDraft(
    actor: AuthenticatedUser,
    quoteId: string,
    input: {
      customerId: string;
      notes: string | null;
      validUntil: string | null;
      discount: DiscountBody;
      items: QuoteItemBody[];
    },
  ): Promise<QuoteView> {
    this.assertDiscountPermission(actor, input);
    return this.prisma.client.$transaction(async (tx) => {
      const existing = await tx.quote.findUnique({ where: { id: quoteId }, include: quoteInclude });
      if (!existing) throw apiError("not_found", "not_found", "Quote does not exist.");
      if (existing.status !== QUOTE_STATUS_DRAFT) {
        throw apiError("conflict", "quote_not_editable", "Only draft quotes can be edited.");
      }
      await this.assertCustomer(tx, input.customerId);
      const prepared = await this.prepareItems(tx, input.items);
      const totals = this.totalsOrThrow(prepared.lineInputs, input.discount);
      await tx.quoteItem.deleteMany({ where: { quoteId } });
      const quote = await tx.quote.update({
        where: { id: quoteId },
        data: {
          customerId: input.customerId,
          notes: input.notes,
          validUntil: input.validUntil ? new Date(`${input.validUntil}T00:00:00.000Z`) : null,
          subtotal: decimal(totals.subtotal),
          discountType: input.discount.type,
          discountValue: input.discount.value === null ? null : decimal(input.discount.value),
          discountAmount: decimal(totals.discountAmount),
          discountReason: input.discount.reason,
          total: decimal(totals.total),
          items: {
            create: prepared.rows.map((row, index) => ({
              ...row,
              sortOrder: index,
              discountAmount: decimal(totals.lines[index].discountAmount),
              lineTotal: decimal(totals.lines[index].lineTotal),
            })),
          },
        },
        include: quoteInclude,
      });
      const view = presentQuote(quote);
      await this.audit.record(tx, {
        userId: actor.id,
        action: "quote.updated",
        entityType: "quote",
        entityId: quote.id,
        previousData: { folio: existing.folio, total: presentQuote(existing).total },
        newData: { folio: quote.folio, total: view.total },
      });
      return view;
    });
  }

  async transition(actor: AuthenticatedUser, quoteId: string, status: QuoteStatus): Promise<QuoteView> {
    const sent = await this.prisma.client.$transaction(async (tx) => {
      const locked = await tx.$queryRaw<{ id: string }[]>`
        SELECT "id" FROM "quotes" WHERE "id" = CAST(${quoteId} AS uuid) FOR UPDATE
      `;
      if (locked.length === 0) throw apiError("not_found", "not_found", "Quote does not exist.");
      const existing = await tx.quote.findUniqueOrThrow({ where: { id: quoteId }, include: quoteInclude });
      const current = (await this.expireIfNeeded(existing, tx)).status as QuoteStatus;
      if (!canTransitionQuote(current, status)) {
        throw apiError("conflict", "invalid_quote_transition", `Cannot move a quote from ${current} to ${status}.`);
      }
      if (status === QUOTE_STATUS_SENT) {
        if (!existing.validUntil) {
          throw apiError("bad_request", "validation", "A validity date is required before sending.");
        }
        const validUntil = existing.validUntil.toISOString().slice(0, 10);
        if (validUntil < businessCalendarDate()) {
          throw apiError("bad_request", "validation", "The validity date must be today or later.");
        }
        await this.snapshotCosts(tx, existing.items);
        const quote = await tx.quote.update({
          where: { id: quoteId },
          data: { status },
          include: quoteInclude,
        });
        await this.audit.record(tx, {
          userId: actor.id,
          action: "quote.sent",
          entityType: "quote",
          entityId: quote.id,
          previousData: { status: current },
          newData: { status },
        });
        return { quote, writePdf: true as const };
      }
      const quote = await tx.quote.update({
        where: { id: quoteId },
        data: { status },
        include: quoteInclude,
      });
      await this.audit.record(tx, {
        userId: actor.id,
        action: `quote.${status.toLowerCase()}`,
        entityType: "quote",
        entityId: quote.id,
        previousData: { status: current },
        newData: { status },
      });
      return { quote, writePdf: false as const };
    });
    if (!sent.writePdf) return presentQuote(sent.quote);
    const pdfKey = await this.writePdf(sent.quote);
    const withPdf = await this.prisma.client.quote.update({
      where: { id: quoteId },
      data: { pdfStorageKey: pdfKey },
      include: quoteInclude,
    });
    return presentQuote(withPdf);
  }

  async pdfPath(quoteId: string): Promise<{ absolutePath: string; filename: string; folio: string }> {
    const quote = presentQuote(await this.expireIfNeeded(await this.load(quoteId)));
    if (!quote.pdfStorageKey) {
      throw apiError("conflict", "quote_pdf_missing", "The quote PDF is not available yet.");
    }
    return {
      absolutePath: this.storage.resolve(quote.pdfStorageKey),
      filename: `${quote.folio}.pdf`,
      folio: quote.folio,
    };
  }

  async convert(
    actor: AuthenticatedUser,
    quoteId: string,
    delivery: {
      deliveryName: string;
      deliveryPhone: string | null;
      deliveryAddress: DeliveryAddressBody;
    },
  ) {
    return this.prisma.client.$transaction(async (tx) => {
      const quote = await this.expireIfNeeded(
        await tx.quote.findUnique({ where: { id: quoteId }, include: quoteInclude }).then((row) => {
          if (!row) throw apiError("not_found", "not_found", "Quote does not exist.");
          return row;
        }),
        tx,
      );
      if (quote.status !== QUOTE_STATUS_ACCEPTED) {
        throw apiError("conflict", "quote_not_accepted", "Only accepted quotes can become orders.");
      }
      if (quote.order) {
        throw apiError("conflict", "quote_already_converted", "This quote already has an order.");
      }
      const folio = await nextDocumentFolio(tx, "orders");
      const order = await tx.order.create({
        data: {
          folio,
          customerId: quote.customerId,
          quoteId: quote.id,
          status: "OPEN",
          subtotal: quote.subtotal,
          discountType: quote.discountType,
          discountValue: quote.discountValue,
          discountAmount: quote.discountAmount,
          discountReason: quote.discountReason,
          total: quote.total,
          deliveryName: delivery.deliveryName,
          deliveryPhone: delivery.deliveryPhone,
          deliveryAddress: delivery.deliveryAddress,
          items: {
            create: quote.items.map((item) => ({
              productId: item.productId,
              variantId: item.variantId,
              descriptionSnapshot: item.description,
              skuSnapshot: item.skuSnapshot,
              quantity: item.quantity,
              unitPrice: item.unitPrice,
              discountType: item.discountType,
              discountValue: item.discountValue,
              discountAmount: item.discountAmount,
              discountReason: item.discountReason,
              lineTotal: item.lineTotal,
              isCustom: item.isCustom,
              sortOrder: item.sortOrder,
            })),
          },
        },
        include: { items: true, payments: true, customer: true, quote: true },
      });
      await this.audit.record(tx, {
        userId: actor.id,
        action: "quote.converted",
        entityType: "order",
        entityId: order.id,
        newData: { orderFolio: order.folio, quoteFolio: quote.folio },
      });
      return presentOrder(order);
    });
  }

  async previewItemCost(input: QuoteItemBody) {
    if (!input.costInput) {
      throw apiError("bad_request", "validation", "A cost recipe is required for the preview.");
    }
    return this.costs.preview({
      productId: input.productId,
      variantId: input.variantId,
      printerId: input.costInput.printerId,
      printHours: input.costInput.printHours,
      laborHours: input.costInput.laborHours,
      materials: input.costInput.materials,
      additionalItems: input.costInput.additionalItems,
      saveProfile: false,
    });
  }

  private async load(quoteId: string) {
    const quote = await this.prisma.client.quote.findUnique({
      where: { id: quoteId },
      include: quoteInclude,
    });
    if (!quote) throw apiError("not_found", "not_found", "Quote does not exist.");
    return quote;
  }

  private async expireIfNeeded<T extends { id: string; status: string; validUntil: Date | null }>(
    quote: T,
    tx?: Tx,
  ): Promise<T> {
    if (quote.status !== QUOTE_STATUS_SENT || !quote.validUntil) return quote;
    const today = businessCalendarDate();
    const validUntil = quote.validUntil.toISOString().slice(0, 10);
    if (validUntil >= today) return quote;
    const client = tx ?? this.prisma.client;
    const updated = await client.quote.update({
      where: { id: quote.id },
      data: { status: QUOTE_STATUS_EXPIRED },
      include: quoteInclude,
    });
    return updated as unknown as T;
  }

  private assertDiscountPermission(
    actor: AuthenticatedUser,
    input: { discount: DiscountBody; items: QuoteItemBody[] },
  ) {
    const needed =
      hasDiscount(input.discount) || input.items.some((item) => hasDiscount(item.discount));
    if (needed && !hasPermission(actor.permissions, PERMISSION_DISCOUNTS_APPLY)) {
      throw apiError("forbidden", "forbidden", "Discount permission is required.");
    }
  }

  private async assertCustomer(tx: Tx, customerId: string) {
    const customer = await tx.customer.findUnique({ where: { id: customerId } });
    if (!customer || !customer.isActive) {
      throw apiError("not_found", "not_found", "Customer does not exist.");
    }
  }

  private async prepareItems(tx: Tx, items: QuoteItemBody[]) {
    const rows = [];
    const lineInputs = [];
    for (const item of items) {
      let skuSnapshot: string | null = null;
      let description = item.description;
      if (item.variantId) {
        const variant = await tx.productVariant.findUnique({
          where: { id: item.variantId },
          include: { product: true },
        });
        if (!variant || !variant.isActive || !variant.product.isActive) {
          throw apiError("not_found", "not_found", "Variant does not exist.");
        }
        if (item.productId && item.productId !== variant.productId) {
          throw apiError("bad_request", "validation", "Variant does not belong to the product.");
        }
        skuSnapshot = variant.sku;
        if (!description) description = `${variant.product.name} — ${variant.name}`;
      } else if (item.productId) {
        const product = await tx.product.findUnique({ where: { id: item.productId } });
        if (!product || !product.isActive) {
          throw apiError("not_found", "not_found", "Product does not exist.");
        }
        skuSnapshot = product.sku;
        if (!description) description = product.name;
      }
      rows.push({
        productId: item.productId,
        variantId: item.variantId,
        description,
        skuSnapshot,
        quantity: decimal(item.quantity),
        unitPrice: decimal(item.unitPrice),
        discountType: item.discount.type,
        discountValue: item.discount.value === null ? null : decimal(item.discount.value),
        discountReason: item.discount.reason,
        isCustom: item.isCustom,
        costInput: item.costInput
          ? ({
              printerId: item.costInput.printerId,
              printHours: item.costInput.printHours,
              laborHours: item.costInput.laborHours,
              materials: item.costInput.materials,
              additionalItems: item.costInput.additionalItems,
            } as Prisma.InputJsonValue)
          : Prisma.JsonNull,
      });
      lineInputs.push({
        quantity: item.quantity,
        unitPrice: item.unitPrice,
        discount: item.discount,
      });
    }
    return { rows, lineInputs };
  }

  private totalsOrThrow(
    lines: Array<{ quantity: string; unitPrice: string; discount: DiscountBody }>,
    documentDiscount: DiscountBody,
  ) {
    try {
      return calculateDocumentTotals(lines, documentDiscount);
    } catch (error) {
      if (error instanceof CostingError) {
        throw apiError("bad_request", error.code, error.message);
      }
      throw error;
    }
  }

  private async snapshotCosts(
    tx: Tx,
    items: Array<{ id: string; costInput: Prisma.JsonValue | null; productId: string | null; variantId: string | null }>,
  ) {
    for (const item of items) {
      if (!item.costInput || typeof item.costInput !== "object" || Array.isArray(item.costInput)) {
        continue;
      }
      const recipe = item.costInput as {
        printerId: string | null;
        printHours: string;
        laborHours: string;
        materials: Array<{ materialId: string; weightG: string }>;
        additionalItems: Array<{ description: string; amount: string }>;
      };
      await this.costs.persistQuoteItemCalculation(tx, item.id, {
        productId: item.productId,
        variantId: item.variantId,
        printerId: recipe.printerId,
        printHours: recipe.printHours,
        laborHours: recipe.laborHours,
        materials: recipe.materials,
        additionalItems: recipe.additionalItems,
        saveProfile: false,
      });
    }
  }

  private async writePdf(
    quote: Prisma.QuoteGetPayload<{ include: typeof quoteInclude }>,
  ): Promise<string> {
    const bytes = await buildQuotePdf({
      folio: quote.folio,
      status: QUOTE_STATUS_SENT,
      customerName: quote.customer.name,
      validUntil: quote.validUntil ? quote.validUntil.toISOString().slice(0, 10) : null,
      notes: quote.notes,
      createdAt: quote.createdAt,
      subtotal: presentQuote(quote).subtotal,
      discountAmount: presentQuote(quote).discountAmount,
      total: presentQuote(quote).total,
      items: presentQuote(quote).items.map((item) => ({
        description: item.description,
        quantity: item.quantity,
        unitPrice: item.unitPrice,
        discountAmount: item.discountAmount,
        lineTotal: item.lineTotal,
      })),
    });
    const storageKey = `documents/quotes/${quote.id}.pdf`;
    await this.storage.putReplace(storageKey, bytes);
    return storageKey;
  }
}
