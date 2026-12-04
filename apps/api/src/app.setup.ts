import type { INestApplication } from "@nestjs/common";
import { productionSecurityHeaders } from "@kubo-maker/shared";
import type { NextFunction, Request, Response } from "express";

export function configureApplication(app: INestApplication): void {
  app.setGlobalPrefix("api/v1");
  const headers = productionSecurityHeaders(process.env.NODE_ENV);
  app.use((_request: Request, response: Response, next: NextFunction) => {
    for (const [name, value] of Object.entries(headers)) {
      if (value) {
        response.setHeader(name, value);
      }
    }
    next();
  });
}
