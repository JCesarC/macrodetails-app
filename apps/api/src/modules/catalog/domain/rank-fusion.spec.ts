import { reciprocalRankFusion, RRF_K } from './rank-fusion.js';

const byId = (id: string) => id;

describe('reciprocalRankFusion', () => {
  it('keeps the order of a single ranking', () => {
    expect(reciprocalRankFusion([['a', 'b', 'c']], byId)).toEqual(['a', 'b', 'c']);
  });

  it('puts first an item that both rankings found', () => {
    const byMeaning = ['rosas', 'girasoles', 'globos'];
    const byText = ['tulipanes', 'globos'];

    expect(reciprocalRankFusion([byMeaning, byText], byId)[0]).toBe('globos');
  });

  it('returns every item once', () => {
    const fused = reciprocalRankFusion(
      [
        ['a', 'b'],
        ['b', 'c'],
      ],
      byId,
    );

    expect(fused).toHaveLength(3);
    expect(new Set(fused).size).toBe(3);
  });

  it('breaks ties by the order in which items were first seen', () => {
    expect(reciprocalRankFusion([['a'], ['b']], byId)).toEqual(['a', 'b']);
  });

  it('scores each appearance as 1 / (k + rank)', () => {
    // b: 1/(60+2) + 1/(60+1) beats a: 1/(60+1) + 1/(60+3) by a hair.
    const fused = reciprocalRankFusion(
      [
        ['a', 'b'],
        ['b', 'x', 'a'],
      ],
      byId,
    );

    expect(RRF_K).toBe(60);
    expect(fused.slice(0, 2)).toEqual(['b', 'a']);
  });

  it('identifies items by key, not by reference', () => {
    const fused = reciprocalRankFusion(
      [[{ id: '1', from: 'vector' }], [{ id: '1', from: 'text' }]],
      (item) => item.id,
    );

    expect(fused).toEqual([{ id: '1', from: 'vector' }]);
  });

  it('returns an empty list when there is nothing to fuse', () => {
    expect(reciprocalRankFusion([[], []], byId)).toEqual([]);
  });
});
