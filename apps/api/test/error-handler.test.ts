/**
 * Tests for `src/shared/error-handler.ts`, the last-resort Hono error handler: an unexpected
 * thrown error is logged and answered with a generic 500 that does not leak its message.
 */

import { expect, spyOn, test } from "bun:test";
import { Hono } from "hono";

import { errorHandler } from "@/shared/error-handler.js";

test("turns an unexpected thrown error into a generic 500", async () => {
  const logged = spyOn(console, "error").mockImplementation(() => {});
  const app = new Hono();
  app.onError(errorHandler);
  app.get("/boom", () => {
    throw new Error("database exploded");
  });

  const response = await app.request("/boom");

  expect(response.status).toBe(500);
  expect(await response.json()).toEqual({
    error: { code: "INTERNAL_SERVER_ERROR", message: "An unexpected error occurred" },
  });
  expect(logged).toHaveBeenCalledTimes(1);
  logged.mockRestore();
});
