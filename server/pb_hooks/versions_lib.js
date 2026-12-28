/* S223: how much room the versions of one account take. Counted in characters,
   the worksheets and the notes together. The whole library is under one million. */
const MOST = 25 * 1000 * 1000;
const FULL = 'The versions of this account take as much room as they can have. Delete one on My versions, or take worksheets out of one, to make room.';

const held = (app, owner, but) => {
  const sum = new DynamicModel({ n: 0 });
  app.db().newQuery('SELECT COALESCE(SUM(LENGTH(bundle) + LENGTH(notes)), 0) AS n FROM versions WHERE owner = {:o} AND id != {:i}')
    .bind({ o: owner, i: but || '' }).one(sum);
  return sum.n;
};
const sizeOf = (record) => toString(record.get('bundle')).length + record.getString('notes').length;

module.exports = { MOST, FULL, held, sizeOf };
