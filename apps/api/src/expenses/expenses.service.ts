import { Injectable } from "@nestjs/common";
import { Prisma } from "@prisma/client";
import { DASHBOARD_SERIES_DAYS } from "@kubo-maker/shared";
import { AuditService } from "../audit/audit.service";
import { businessDayBounds, recentBusinessDates } from "../commerce/business-time";
import type { ExpenseListQuery } from "../http/expense-validation";
import { fixed } from "../inventory/inventory-views";
import { PrismaService } from "../prisma/prisma.service";
import type { AuthenticatedUser } from "../security/authenticated-request";

export type OperatingExpenseView = {
  id: string;
  category: string;
  description: string;
  amount: string;
  spentAt: string;
  userId: string;
  createdAt: string;
};

@Injectable()
export class ExpensesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
  ) {}

  async list(query: ExpenseListQuery): Promise<{
    expenses: OperatingExpenseView[];
    total: number;
    from: string;
    to: string;
    limit: number;
  }> {
    const range = this.range(query);
    const where = { spentAt: { gte: range.gte, lt: range.lt } };
    const [total, rows] = await Promise.all([
      this.prisma.client.operatingExpense.count({ where }),
      this.prisma.client.operatingExpense.findMany({
        where,
        orderBy: [{ spentAt: "desc" }, { id: "desc" }],
        take: query.limit,
      }),
    ]);
    return {
      expenses: rows.map(presentExpense),
      total,
      from: range.from,
      to: range.to,
      limit: query.limit,
    };
  }

  async create(
    actor: AuthenticatedUser,
    input: { category: string; description: string; amount: string; spentAt: string },
  ): Promise<OperatingExpenseView> {
    return this.prisma.client.$transaction(async (tx) => {
      const expense = await tx.operatingExpense.create({
        data: {
          category: input.category,
          description: input.description,
          amount: new Prisma.Decimal(input.amount),
          spentAt: new Date(input.spentAt),
          userId: actor.id,
        },
      });
      const view = presentExpense(expense);
      await this.audit.record(tx, {
        userId: actor.id,
        action: "operating_expense.created",
        entityType: "operating_expense",
        entityId: expense.id,
        newData: view,
      });
      return view;
    });
  }

  private range(query: ExpenseListQuery): { from: string; to: string; gte: Date; lt: Date } {
    const dates = recentBusinessDates(DASHBOARD_SERIES_DAYS);
    const from = query.from ?? dates[0];
    const to = query.to ?? dates[dates.length - 1];
    return {
      from,
      to,
      gte: businessDayBounds(from).gte,
      lt: businessDayBounds(to).lt,
    };
  }
}

function presentExpense(expense: {
  id: string;
  category: string;
  description: string;
  amount: Prisma.Decimal;
  spentAt: Date;
  userId: string;
  createdAt: Date;
}): OperatingExpenseView {
  return {
    id: expense.id,
    category: expense.category,
    description: expense.description,
    amount: fixed(expense.amount, 2),
    spentAt: expense.spentAt.toISOString(),
    userId: expense.userId,
    createdAt: expense.createdAt.toISOString(),
  };
}
