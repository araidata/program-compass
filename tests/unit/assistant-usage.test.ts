import assert from "node:assert/strict";
import test from "node:test";
import {
  gatewayBilling,
  completeGatewayCost,
} from "../../src/lib/domain/assistant-usage";
test("Gateway billing retains only documented identity and explicit amounts", () => {
  assert.deepEqual(
    gatewayBilling({
      gateway: {
        generationId: "gen_test",
        totalCost: "0.012345",
        secret: "never retain",
      },
      other: { token: "private" },
    }),
    {
      gatewayGenerationId: "gen_test",
      chargedCost: { amount: 0.012345, currency: "USD" },
    },
  );
  assert.deepEqual(gatewayBilling({ gateway: { generationId: "gen_test" } }), {
    gatewayGenerationId: "gen_test",
  });
  assert.deepEqual(gatewayBilling({ gateway: { cost: -1 } }), {});
});

test("a request total requires a priced Gateway generation for every completed step", () => {
  const evidence = [
    {
      gatewayGenerationId: "gen_1",
      chargedCost: { amount: 0.12, currency: "USD" as const },
    },
  ];
  assert.equal(completeGatewayCost(evidence, 2), undefined);
  assert.deepEqual(completeGatewayCost(evidence, 1), {
    amount: 0.12,
    currency: "USD",
  });
  assert.equal(
    completeGatewayCost([...evidence, { gatewayGenerationId: "gen_2" }], 2),
    undefined,
  );
});
