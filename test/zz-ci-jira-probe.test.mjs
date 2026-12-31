// Temporary: forces a CI failure to test the Jira-on-failure step. Reverted right after.
import { test } from "node:test";
import assert from "node:assert";
test("ci jira probe (intentional failure)", () => assert.fail("intentional failure to test CI -> Jira"));
