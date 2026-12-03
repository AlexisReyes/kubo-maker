import { Injectable, type OnModuleDestroy } from "@nestjs/common";
import { createPrismaClient, type PrismaClient } from "@kubo-maker/database";

@Injectable()
export class PrismaService implements OnModuleDestroy {
  private backing: PrismaClient | null = null;

  get client(): PrismaClient {
    this.backing ??= createPrismaClient();
    return this.backing;
  }

  async onModuleDestroy(): Promise<void> {
    await this.backing?.$disconnect();
  }
}
