import "reflect-metadata";
import { NestFactory } from "@nestjs/core";
import { AppModule } from "./app.module.js";
import { EnvValidationError, loadEnv } from "./platform/config/env.js";
import { PinoNestLogger } from "./platform/logger/index.js";

async function bootstrap() {
  let port: number;
  try {
    port = loadEnv(process.env).PORT;
  } catch (error) {
    if (!(error instanceof EnvValidationError)) throw error;
    console.error(error.message);
    process.exit(1);
  }

  // bufferLogs: los logs del arranque esperan al logger JSON en vez de salir con el de Nest.
  const app = await NestFactory.create(AppModule, { bufferLogs: true });
  app.useLogger(app.get(PinoNestLogger));
  app.setGlobalPrefix("v1");
  app.enableShutdownHooks();
  // 0.0.0.0 para que el celular llegue por la red wifi local.
  await app.listen(port, "0.0.0.0");
}

await bootstrap();
