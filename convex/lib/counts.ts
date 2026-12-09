import { TableAggregate } from "@convex-dev/aggregate";
import { components } from "../_generated/api";
import type { DataModel, Doc } from "../_generated/dataModel";

// Counts memories per org, keyed [active, type, repo], so the dashboard pills
// are a prefix lookup: [1, type] for the whole team, [1, type, repo] for one
// repo. Every insert, patch and delete on `memories` must update this in the
// same mutation, or the counts drift.
export const memoryCounts = new TableAggregate<{
  Namespace: string;
  Key: [number, string, string];
  DataModel: DataModel;
  TableName: "memories";
}>(components.aggregate, {
  namespace: (doc) => doc.orgId,
  sortKey: (doc) => countKey(doc),
});

function countKey(doc: Doc<"memories">): [number, string, string] {
  return [doc.supersededBy === undefined ? 1 : 0, doc.type, doc.repo ?? ""];
}
