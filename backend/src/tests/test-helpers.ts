import { createServer } from "node:http";
import type { Express } from "express";

export function stubMethod(
  target: object,
  methodName: string,
  implementation: (...args: unknown[]) => unknown,
): () => void {
  const original = Reflect.get(target, methodName);
  Object.defineProperty(target, methodName, {
    configurable: true,
    value: implementation,
  });

  return () => {
    Object.defineProperty(target, methodName, {
      configurable: true,
      value: original,
    });
  };
}

export async function withApi(
  app: Express,
  run: (baseUrl: string) => Promise<void>,
): Promise<void> {
  const server = createServer(app);

  await new Promise<void>((resolve, reject) => {
    server.once("error", reject);
    server.listen(0, "127.0.0.1", resolve);
  });

  const address = server.address();

  if (!address || typeof address === "string") {
    throw new Error("Could not determine test server address");
  }

  try {
    await run(`http://127.0.0.1:${address.port}`);
  } finally {
    server.closeAllConnections();
    await new Promise<void>((resolve, reject) => {
      server.close((error) => (error ? reject(error) : resolve()));
    });
  }
}
