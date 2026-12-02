// Only supply a restricted learning-gateway connection. Identity is server verified.
export function createRecallPostgresStore(sql) {
  if (typeof sql !== 'function') throw new TypeError('restricted database connection required');
  return Object.freeze({
    async read({actor,cardId,reviewId}) {
      const rows=await sql`select private.recall_read(${actor.learnerId}::uuid,${actor.sessionId}::uuid,${cardId}::uuid,${reviewId}::uuid) as result`;
      return rows[0].result;
    },
    async commit({actor,expectedRevision,card,receipt}) {
      const rows=await sql`select private.recall_commit(${actor.learnerId}::uuid,${actor.sessionId}::uuid,${expectedRevision}::integer,${JSON.stringify(card)}::text::jsonb,${JSON.stringify(receipt)}::text::jsonb) as result`;
      return rows[0].result;
    }
  });
}
