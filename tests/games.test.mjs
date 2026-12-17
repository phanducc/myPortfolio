import assert from 'node:assert/strict';
import test from 'node:test';
import { LINE_REWARD, rotateCW, SHAPES } from '../app/games/blocks.js';
import { CATALOG, findGameByHash, fmtPoints, isBetterMetric } from '../app/games/catalog.js';
import { createMatrix, mergeLeft, rotateMatrixCW } from '../app/games/g2048.js';

test('danh mục trò chơi hợp lệ và tra cứu hash chính xác', () => {
  assert.equal(CATALOG.length, 8);
  const ids = CATALOG.map((g) => g.id);
  assert.equal(new Set(ids).size, 8);

  for (const game of CATALOG) {
    assert.ok(
      game.id && game.hash && game.title && game.icon && typeof game.formatMetric === 'function',
      `Thiếu thông tin ở game ${game.id}`,
    );
    assert.equal(findGameByHash(game.hash)?.id, game.id);
    assert.equal(findGameByHash('#' + game.id)?.id, game.id);
    assert.equal(findGameByHash(game.id)?.id, game.id);
  }
  assert.equal(findGameByHash('#khong-ton-tai'), null);

  assert.equal(fmtPoints(1250), '1.250');

  assert.equal(isBetterMetric(10, 5), true);
  assert.equal(isBetterMetric(5, 10), false);
  assert.equal(isBetterMetric(1, 0), true);
  assert.equal(isBetterMetric(null, 0), false);
  assert.equal(isBetterMetric(NaN, 0), false);
});

test('2048: tạo ma trận, xoay 90 độ và gộp hàng đúng quy tắc', () => {
  const m = createMatrix();
  assert.equal(m.length, 4);
  assert.ok(m.every((r) => r.length === 4 && r.every((v) => v === 0)));

  const r1 = mergeLeft([
    [2, 2, 2, 0],
    [2, 2, 4, 4],
    [2, 4, 8, 16],
    [0, 0, 0, 0],
  ]);
  assert.deepEqual(r1.matrix, [
    [4, 2, 0, 0], // Chỉ gộp mỗi cặp một lần trong cùng nước đi
    [4, 8, 0, 0],
    [2, 4, 8, 16],
    [0, 0, 0, 0],
  ]);
  assert.equal(r1.gained, 16);
  assert.equal(r1.changed, true);

  // Không thay đổi khi không có nước đi sang trái hợp lệ
  const r2 = mergeLeft([
    [2, 4, 8, 16],
    [4, 2, 4, 8],
    [8, 4, 2, 4],
    [16, 8, 4, 2],
  ]);
  assert.equal(r2.gained, 0);
  assert.equal(r2.changed, false);

  const m4 = [
    [1, 2, 3, 4],
    [5, 6, 7, 8],
    [9, 10, 11, 12],
    [13, 14, 15, 16],
  ];
  assert.deepEqual(rotateMatrixCW(m4), [
    [13, 9, 5, 1],
    [14, 10, 6, 2],
    [15, 11, 7, 3],
    [16, 12, 8, 4],
  ]);
});

test('xếp gạch (blocks): có 7 khối Tetromino, thang điểm và xoay 4 lần về ban đầu', () => {
  assert.equal(SHAPES.length, 7);
  assert.deepEqual(LINE_REWARD, [0, 100, 300, 500, 800]);

  for (const shape of SHAPES) {
    let mat = shape.mat;
    for (let i = 0; i < 4; i++) {
      mat = rotateCW(mat);
      assert.equal(mat.length, shape.mat.length);
    }
    assert.deepEqual(mat, shape.mat);
  }
});
