import test from "node:test";
import assert from "node:assert/strict";
import { createQueryClient } from "../../src/lib/query-client.ts";
import { queryKeys } from "../../src/lib/query-keys.ts";

test("Mutation Invalidation: targeted invalidation only refetches affected queries", async () => {
  const queryClient = createQueryClient();

  // Seed cache with queries for two distinct instructors
  queryClient.setQueryData(queryKeys.courses.instructor("inst_A"), [
    { id: "crs_A", title: "Course A" },
  ]);
  queryClient.setQueryData(queryKeys.courses.instructor("inst_B"), [
    { id: "crs_B", title: "Course B" },
  ]);
  queryClient.setQueryData(queryKeys.courses.catalog(), [
    { id: "crs_pub", title: "Published Course" },
  ]);

  // Mark all queries as fresh
  const queryA = queryClient.getQueryCache().find({ queryKey: queryKeys.courses.instructor("inst_A") });
  const queryB = queryClient.getQueryCache().find({ queryKey: queryKeys.courses.instructor("inst_B") });
  const queryCatalog = queryClient.getQueryCache().find({ queryKey: queryKeys.courses.catalog() });

  assert.ok(queryA);
  assert.ok(queryB);
  assert.ok(queryCatalog);

  // Invalidate only instructor A's courses
  await queryClient.invalidateQueries({
    queryKey: queryKeys.courses.instructor("inst_A"),
  });

  // Query A should be invalidated (stale)
  assert.equal(queryA.isStale(), true);

  // Query B and Catalog must NOT be invalidated
  assert.equal(queryB.isStale(), false);
  assert.equal(queryCatalog.isStale(), false);

  queryClient.clear();
});

test("Mutation Invalidation: enrollment invalidation isolates learner caches", async () => {
  const queryClient = createQueryClient();

  // Seed cache for two distinct learners
  queryClient.setQueryData(queryKeys.enrollments.learner("learner_1"), [
    { id: "enr_1", course_id: "crs_1" },
  ]);
  queryClient.setQueryData(queryKeys.enrollments.learner("learner_2"), [
    { id: "enr_2", course_id: "crs_2" },
  ]);

  const queryL1 = queryClient.getQueryCache().find({ queryKey: queryKeys.enrollments.learner("learner_1") });
  const queryL2 = queryClient.getQueryCache().find({ queryKey: queryKeys.enrollments.learner("learner_2") });

  assert.ok(queryL1);
  assert.ok(queryL2);

  // Invalidate learner 1's enrollments after a new enrollment
  await queryClient.invalidateQueries({
    queryKey: queryKeys.enrollments.learner("learner_1"),
  });

  assert.equal(queryL1.isStale(), true);
  assert.equal(queryL2.isStale(), false);

  queryClient.clear();
});
