import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { renderHook, waitFor } from "@testing-library/react";
import type { ReactNode } from "react";
import { createOsrsApi, OsrsApiError } from "@osrs-api/client";
import { describe, expect, it } from "vitest";
import { OsrsApiProvider, usePrayers, useQuest, useSkill, useSlayerMaster, useSlayerTasks, useSlayerUnlocks, useSpells, useDbRow, useDbRows, useDbTable, useDbTables, useEnum, useEnums, useItem, useItems, useNpc, useObject, useParamDefinition, useParamDefinitions, useRevision, useSprite, useSprites, useStruct, useStructs } from "./index.js";

function setup(respond: (url: URL) => Response | Promise<Response> = () => Response.json({})) {
  const urls: string[] = [];
  const client = createOsrsApi({
    baseUrl: "http://api.test",
    fetch: async (request) => {
      urls.push(new URL(request.url).pathname + new URL(request.url).search);
      return respond(new URL(request.url));
    },
  });
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const wrapper = ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={queryClient}>
      <OsrsApiProvider client={client}>{children}</OsrsApiProvider>
    </QueryClientProvider>
  );
  return { urls, wrapper };
}

const whip = { id: 4151, name: "Abyssal whip", kind: "item", relations: [] };

describe("detail hooks", () => {
  it("fetches an item and exposes it as typed data", async () => {
    const { wrapper, urls } = setup(() => Response.json(whip));
    const { result } = renderHook(() => useItem(4151), { wrapper });
    expect(result.current.isPending).toBe(true);
    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(result.current.data?.name).toBe("Abyssal whip");
    expect(urls).toEqual(["/items/4151"]);
  });

  it("shares one request between components asking for the same id", async () => {
    const { wrapper, urls } = setup(() => Response.json(whip));
    const { result } = renderHook(() => [useItem(4151), useItem(4151)] as const, { wrapper });
    await waitFor(() => expect(result.current[1].isSuccess).toBe(true));
    expect(urls).toEqual(["/items/4151"]);
  });

  it("waits while the id is unknown and fetches once it is known", async () => {
    const { wrapper, urls } = setup(() => Response.json(whip));
    const { result, rerender } = renderHook(({ id }: { id: number | undefined }) => useItem(id), { wrapper, initialProps: { id: undefined as number | undefined } });
    expect(result.current.fetchStatus).toBe("idle");
    expect(urls).toEqual([]);
    rerender({ id: 4151 });
    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(urls).toEqual(["/items/4151"]);
  });

  it("hands back an OsrsApiError the caller can inspect", async () => {
    const { wrapper } = setup(() => Response.json({ error: "No item with id 1" }, { status: 404 }));
    const { result } = renderHook(() => useItem(1), { wrapper });
    await waitFor(() => expect(result.current.isError).toBe(true));
    expect(result.current.error).toBeInstanceOf(OsrsApiError);
    expect(result.current.error).toMatchObject({ status: 404, message: "No item with id 1" });
  });

  it("covers NPCs, objects and the revision", async () => {
    const { wrapper, urls } = setup(() => Response.json({ id: 1 }));
    const { result } = renderHook(() => [useNpc(8061), useObject(2), useRevision()] as const, { wrapper });
    await waitFor(() => expect(result.current.every((query) => query.isSuccess)).toBe(true));
    expect([...urls].sort()).toEqual(["/npcs/8061", "/objects/2", "/revision"]);
  });

  it("lets callers override the options these hooks set", async () => {
    const { wrapper, urls } = setup(() => Response.json(whip));
    const { result } = renderHook(() => useItem(4151, { enabled: false }), { wrapper });
    expect(result.current.fetchStatus).toBe("idle");
    expect(urls).toEqual([]);
  });
});

describe("table hooks", () => {
  it("fetch an enum, struct, param definition and sprite by id", async () => {
    const { wrapper, urls } = setup(() => Response.json({ id: 1 }));
    const { result } = renderHook(() => [useEnum(55), useStruct(10), useParamDefinition(2), useSprite(299)] as const, { wrapper });
    await waitFor(() => expect(result.current.every((query) => query.isSuccess)).toBe(true));
    expect([...urls].sort()).toEqual(["/enums/55", "/params/2", "/sprites/299", "/structs/10"]);
  });

  it("pass each collection's own filters to its list route", async () => {
    const { wrapper, urls } = setup(() => Response.json({ data: [], total: 0, limit: 50, offset: 0 }));
    const { result } = renderHook(
      () => [useEnums({ keyType: "int" }), useStructs({ param: 506 }), useParamDefinitions({ type: "string" }), useSprites({ q: "cross" })] as const,
      { wrapper },
    );
    await waitFor(() => expect(result.current.every((query) => query.isSuccess)).toBe(true));
    expect([...urls].sort()).toEqual(["/enums?keyType=int", "/params?type=string", "/sprites?q=cross", "/structs?param=506"]);
  });

  it("reach the database table and row routes", async () => {
    const { wrapper, urls } = setup(() => Response.json({ data: [], total: 0, limit: 50, offset: 0 }));
    const { result } = renderHook(() => [useDbTable(0), useDbRow(200), useDbTables({ name: "quest" }), useDbRows({ table: 0 })] as const, { wrapper });
    await waitFor(() => expect(result.current.every((query) => query.isSuccess)).toBe(true));
    expect([...urls].sort()).toEqual(["/dbrows/200", "/dbrows?table=0", "/dbtables/0", "/dbtables?name=quest"]);
  });

  it("reach the friendly routes", async () => {
    const { wrapper, urls } = setup(() => Response.json({ data: [], total: 0, limit: 50, offset: 0 }));
    const { result } = renderHook(
      () => [useQuest(1), useSkill(8), useSlayerMaster(1), useSpells({ spellbook: "lunar" }), usePrayers(), useSlayerTasks(), useSlayerUnlocks()] as const,
      { wrapper },
    );
    await waitFor(() => expect(result.current.every((query) => query.isSuccess)).toBe(true));
    expect([...urls].sort()).toEqual(["/prayers", "/quests/1", "/skills/8", "/slayer/masters/1", "/slayer/tasks", "/slayer/unlocks", "/spells?spellbook=lunar"]);
  });

  it("wait while an id is unknown", () => {
    const { wrapper, urls } = setup();
    const { result } = renderHook(() => [useEnum(undefined), useSprite(undefined)] as const, { wrapper });
    expect(result.current.map((query) => query.fetchStatus)).toEqual(["idle", "idle"]);
    expect(urls).toEqual([]);
  });
});

describe("list hooks", () => {
  const page = (offset: number) => ({ data: [{ id: offset }], total: 100, limit: 1, offset });

  it("passes the filters to the server", async () => {
    const { wrapper, urls } = setup(() => Response.json(page(0)));
    const { result } = renderHook(() => useItems({ name: "Abyssal whip", kind: "all", limit: 1 }), { wrapper });
    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(urls).toEqual(["/items?name=Abyssal%20whip&kind=all&limit=1"]);
  });

  it("keeps showing the previous page while the next one loads", async () => {
    let release: () => void = () => {};
    const { wrapper } = setup(async (url) => {
      const offset = Number(url.searchParams.get("offset"));
      if (offset === 1) await new Promise<void>((resolve) => (release = resolve));
      return Response.json(page(offset));
    });
    const { result, rerender } = renderHook(({ offset }: { offset: number }) => useItems({ limit: 1, offset }), { wrapper, initialProps: { offset: 0 } });
    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    rerender({ offset: 1 });
    await waitFor(() => expect(result.current.isPlaceholderData).toBe(true));
    expect(result.current.data?.offset).toBe(0);
    release();
    await waitFor(() => expect(result.current.isPlaceholderData).toBe(false));
    expect(result.current.data?.offset).toBe(1);
  });

  it("treats the same filters in a different key order as the same query", async () => {
    const { wrapper, urls } = setup(() => Response.json(page(0)));
    const { result } = renderHook(() => [useItems({ name: "a", limit: 1 }), useItems({ limit: 1, name: "a" })] as const, { wrapper });
    await waitFor(() => expect(result.current[1].isSuccess).toBe(true));
    expect(urls).toHaveLength(1);
  });
});

describe("provider", () => {
  it("explains what is missing when there is no provider", () => {
    const queryClient = new QueryClient();
    const wrapper = ({ children }: { children: ReactNode }) => <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>;
    expect(() => renderHook(() => useItem(1), { wrapper })).toThrow(/OsrsApiProvider/);
  });
});
