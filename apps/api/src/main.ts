import "reflect-metadata";
import { assertProductionConfig } from "@kubo-maker/shared";
import { NestFactory } from "@nestjs/core";
import { AppModule } from "./app.module";
import { configureApplication } from "./app.setup";

async function bootstrap(): Promise<void> {
  const listenHost = process.env.API_LISTEN_HOST ?? "0.0.0.0";
  assertProductionConfig({
    nodeEnv: process.env.NODE_ENV,
    cookieSecure: process.env.COOKIE_SECURE,
    betterAuthUrl: process.env.BETTER_AUTH_URL,
    betterAuthSecret: process.env.BETTER_AUTH_SECRET,
    databaseUrl: process.env.DATABASE_URL,
    storageDir: process.env.KUBO_STORAGE_DIR,
    webOrigins: process.env.WEB_ORIGINS ?? process.env.WEB_ORIGIN,
    apiListenHost: listenHost,
  });

  const app = await NestFactory.create(AppModule);
  configureApplication(app);
  app.enableShutdownHooks();
  await app.listen(process.env.PORT ?? 4000, listenHost);
}

void bootstrap();
