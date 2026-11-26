export interface PrerequisiteEdge {
  courseId: string;
  prerequisiteId: string;
}

/**
 * Checks whether adding edges `courseId -> prereqId` for `targetCourseId`
 * introduces a direct self-dependency or transitive cycle in the prerequisite DAG.
 */
export function createsPrerequisiteCycle(
  targetCourseId: string,
  newPrerequisiteIds: string[],
  existingEdges: PrerequisiteEdge[]
): boolean {
  if (newPrerequisiteIds.includes(targetCourseId)) {
    return true;
  }

  // Build adjacency list: course -> list of its prerequisites
  const adj = new Map<string, Set<string>>();
  for (const edge of existingEdges) {
    if (edge.courseId === targetCourseId) continue; // replaced by newPrerequisiteIds
    if (!adj.has(edge.courseId)) adj.set(edge.courseId, new Set());
    adj.get(edge.courseId)!.add(edge.prerequisiteId);
  }
  adj.set(targetCourseId, new Set(newPrerequisiteIds));

  // Walk from newPrerequisiteIds to see if targetCourseId is reachable
  const visited = new Set<string>();
  const stack = [...newPrerequisiteIds];
  while (stack.length > 0) {
    const current = stack.pop()!;
    if (current === targetCourseId) return true;
    if (visited.has(current)) continue;
    visited.add(current);
    const next = adj.get(current);
    if (next) {
      for (const n of next) {
        if (!visited.has(n)) stack.push(n);
      }
    }
  }
  return false;
}
