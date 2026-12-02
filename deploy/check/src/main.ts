import { Effect } from "effect";
import { FetchHttpClient } from "effect/http";
import { NodeRuntime } from "@effect/platform-node";
import { check } from "./check.ts";

NodeRuntime.runMain(Effect.provide(check, FetchHttpClient.layer));
