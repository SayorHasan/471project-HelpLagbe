const DEFAULT_BATCH_SIZE = 100;

const scanBatches = async (createCursor, batchSize, visitBatch) => {
  const cursor = createCursor();
  let batch = [];

  try {
    for await (const candidate of cursor) {
      batch.push(candidate);
      if (batch.length === batchSize) {
        await visitBatch(batch);
        batch = [];
      }
    }

    if (batch.length) await visitBatch(batch);
  } finally {
    await cursor.close?.();
  }
};

export const collectPaginatedCandidates = async ({
  createCursor,
  filterBatch,
  score,
  skip,
  limit,
  batchSize = DEFAULT_BATCH_SIZE,
}) => {
  const end = Math.min(Number.MAX_SAFE_INTEGER, skip + limit);

  if (!score) {
    const items = [];
    let total = 0;

    await scanBatches(createCursor, batchSize, async (batch) => {
      const eligible = await filterBatch(batch);
      const batchEnd = total + eligible.length;
      const firstIndex = Math.max(skip, total);
      const lastIndex = Math.min(end, batchEnd);

      for (let index = firstIndex; index < lastIndex; index += 1) {
        items.push(eligible[index - total]);
      }
      total = batchEnd;
    });

    return { items, total };
  }

  const scoreCounts = new Map();
  let total = 0;

  await scanBatches(createCursor, batchSize, async (batch) => {
    const eligible = await filterBatch(batch);
    for (const item of eligible) {
      const itemScore = score(item);
      if (itemScore > 0) {
        scoreCounts.set(itemScore, (scoreCounts.get(itemScore) || 0) + 1);
        total += 1;
      }
    }
  });

  const targetRanges = new Map();
  let scoreOffset = 0;
  for (const [itemScore, count] of [...scoreCounts].sort(
    ([first], [second]) => second - first
  )) {
    const rangeStart = Math.max(skip, scoreOffset);
    const rangeEnd = Math.min(end, scoreOffset + count);
    if (rangeStart < rangeEnd) {
      targetRanges.set(itemScore, {
        start: rangeStart - scoreOffset,
        end: rangeEnd - scoreOffset,
      });
    }
    scoreOffset += count;
  }

  const selectedByScore = new Map();
  const scorePositions = new Map();
  if (targetRanges.size) {
    await scanBatches(createCursor, batchSize, async (batch) => {
      const eligible = await filterBatch(batch);
      for (const item of eligible) {
        const itemScore = score(item);
        if (itemScore <= 0) continue;

        const position = scorePositions.get(itemScore) || 0;
        scorePositions.set(itemScore, position + 1);

        const target = targetRanges.get(itemScore);
        if (target && position >= target.start && position < target.end) {
          const selected = selectedByScore.get(itemScore) || [];
          selected.push(item);
          selectedByScore.set(itemScore, selected);
        }
      }
    });
  }

  const items = [];
  for (const itemScore of [...targetRanges.keys()].sort((a, b) => b - a)) {
    items.push(...(selectedByScore.get(itemScore) || []));
  }
  return { items, total };
};
