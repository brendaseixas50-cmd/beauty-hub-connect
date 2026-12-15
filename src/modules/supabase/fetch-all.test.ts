import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { fetchAllRows } from "./fetch-all.ts";

function fakeTable(total: number) {
  const rows = Array.from({ length: total }, (_, index) => index);
  return (from: number, to: number) =>
    Promise.resolve({ data: rows.slice(from, to + 1), error: null });
}

describe("fetchAllRows", () => {
  it("traz os 1527 atendimentos da agenda, e não só os primeiros 1000", async () => {
    const result = await fetchAllRows(fakeTable(1527));
    assert.equal(result.error, null);
    assert.equal(result.data.length, 1527);
    assert.equal(result.data.at(-1), 1526);
  });

  it("faz uma única consulta quando há menos de 1000 registros", async () => {
    let calls = 0;
    const table = fakeTable(827);
    const result = await fetchAllRows((from, to) => {
      calls += 1;
      return table(from, to);
    });
    assert.equal(result.data.length, 827);
    assert.equal(calls, 1);
  });

  it("devolve o erro do banco em vez de uma lista incompleta silenciosa", async () => {
    const result = await fetchAllRows<number>(() =>
      Promise.resolve({ data: null, error: { message: "falhou" } }),
    );
    assert.equal(result.error?.message, "falhou");
  });
});
