import { afterEach, describe, expect, it, vi } from "vitest";

const { waitUntilMock } = vi.hoisted(() => ({ waitUntilMock: vi.fn() }));
vi.mock("@vercel/functions", () => ({ waitUntil: waitUntilMock }));

import { afterResponse } from "./after-response.js";

const KEY = Symbol.for("@vercel/request-context");
const globals = globalThis as Record<symbol, unknown>;

function setVercelContext() {
  globals[KEY] = { get: () => ({ waitUntil: () => {} }) };
}

afterEach(() => {
  delete globals[KEY];
  waitUntilMock.mockReset();
});

describe("afterResponse", () => {
  it("hands the work to waitUntil on Vercel", async () => {
    setVercelContext();
    let done = false;
    const work = new Promise<void>((resolve) =>
      setTimeout(() => {
        done = true;
        resolve();
      }, 10),
    );

    await afterResponse(work);

    expect(waitUntilMock).toHaveBeenCalledTimes(1);
    expect(waitUntilMock.mock.calls[0]![0]).toBeInstanceOf(Promise);
    expect(done).toBe(false); // returned without waiting
    await work;
  });

  it("awaits the promise outside Vercel", async () => {
    let done = false;
    await afterResponse(
      new Promise<void>((resolve) =>
        setTimeout(() => {
          done = true;
          resolve();
        }, 10),
      ),
    );
    expect(waitUntilMock).not.toHaveBeenCalled();
    expect(done).toBe(true);
  });

  it("still awaits when waitUntil throws", async () => {
    setVercelContext();
    waitUntilMock.mockImplementation(() => {
      throw new Error("no context");
    });
    let done = false;
    await afterResponse(
      new Promise<void>((resolve) =>
        setTimeout(() => {
          done = true;
          resolve();
        }, 10),
      ),
    );
    expect(done).toBe(true);
  });

  it("does not propagate a rejection", async () => {
    await expect(
      afterResponse(Promise.reject(new Error("boom"))),
    ).resolves.toBeUndefined();

    setVercelContext();
    await expect(
      afterResponse(Promise.reject(new Error("boom"))),
    ).resolves.toBeUndefined();
  });
});
