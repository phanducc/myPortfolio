import assert from 'node:assert/strict';
import test from 'node:test';
import {
  calcLedResistor,
  calcResistor,
  calcVoltageDivider,
  formatOhms,
  nearestE12,
} from '../app/lib/electronics.js';

test('formatOhms định dạng đúng Ω / kΩ / MΩ / GΩ', () => {
  assert.equal(formatOhms(4.7), '4,7 Ω');
  assert.equal(formatOhms(220), '220 Ω');
  assert.equal(formatOhms(4700), '4,7 kΩ');
  assert.equal(formatOhms(1000000), '1 MΩ');
  assert.equal(formatOhms(2200000000), '2,2 GΩ');
  assert.equal(formatOhms(-1), '—');
});

test('nearestE12 chọn đúng chuẩn E12 ở cả 2 chế độ nearest và ceil', () => {
  assert.equal(nearestE12(225, 'nearest'), 220);
  assert.equal(nearestE12(225, 'ceil'), 270);
  assert.equal(nearestE12(150, 'ceil'), 150);
  assert.equal(nearestE12(4800, 'nearest'), 4700);
  assert.equal(nearestE12(0), 0);
});

test('calcResistor tính đúng mã màu 4 vạch và 5 vạch', () => {
  const r220 = calcResistor({ bands: 4, d1: 'red', d2: 'red', mult: 'brown', tol: 'gold' });
  assert.ok(r220);
  assert.equal(r220.ohms, 220);
  assert.equal(r220.formatted, '220 Ω');
  assert.equal(r220.tolPct, 5);

  const r1k = calcResistor({ bands: 4, d1: 'brown', d2: 'black', mult: 'red', tol: 'gold' });
  assert.ok(r1k);
  assert.equal(r1k.ohms, 1000);
  assert.equal(r1k.nearestE12, 1000);

  const r4k7 = calcResistor({
    bands: 5,
    d1: 'yellow',
    d2: 'violet',
    d3: 'black',
    mult: 'brown',
    tol: 'brown',
  });
  assert.ok(r4k7);
  assert.equal(r4k7.ohms, 4700);
  assert.equal(r4k7.tolPct, 1);

  const r1m = calcResistor({ bands: 4, d1: 'brown', d2: 'black', mult: 'green', tol: 'silver' });
  assert.ok(r1m);
  assert.equal(r1m.ohms, 1000000);
  assert.equal(r1m.tolPct, 10);

  const rSmall = calcResistor({ bands: 4, d1: 'red', d2: 'red', mult: 'gold', tol: 'gold' });
  assert.ok(rSmall);
  assert.equal(rSmall.ohms, 2.2);

  const rSilverMult = calcResistor({ bands: 4, d1: 'brown', d2: 'red', mult: 'silver', tol: 'gold' });
  assert.ok(rSilverMult);
  assert.equal(rSilverMult.ohms, 0.12);

  assert.equal(calcResistor({ bands: 4, d1: 'gold', d2: 'red', mult: 'brown', tol: 'gold' }), null);
  assert.equal(
    calcResistor({ bands: 5, d1: 'brown', d2: 'black', d3: 'silver', mult: 'red', tol: 'brown' }),
    null,
  );
  assert.equal(calcResistor({ bands: 4, d1: 'brown', d2: 'black', mult: 'red', tol: 'black' }), null);
});

test('calcLedResistor tính đúng trở hạn dòng, công suất và cảnh báo', () => {
  const red5v = calcLedResistor({ vcc: 5, vf: 2, ifMa: 20, count: 1 });
  assert.equal(red5v.ok, true);
  assert.equal(red5v.exactOhms, 150);
  assert.equal(red5v.e12Ohms, 150);
  assert.equal(red5v.recommendedWattage, '1/4 W (0,25 W)');
  assert.equal(red5v.warning, '');

  const white3v3 = calcLedResistor({ vcc: 3.3, vf: 3.2, ifMa: 10, count: 1 });
  assert.equal(white3v3.ok, true);
  assert.equal(white3v3.e12Ohms, 10);

  const notEnough = calcLedResistor({ vcc: 5, vf: 3.2, ifMa: 20, count: 2 });
  assert.equal(notEnough.ok, false);
  assert.match(notEnough.error, /không đủ cấp/);

  const halfWatt = calcLedResistor({ vcc: 12, vf: 2, ifMa: 30, count: 1 });
  assert.equal(halfWatt.ok, true);
  assert.equal(halfWatt.recommendedWattage, '1/2 W (0,5 W)');
  assert.ok(halfWatt.warning.length > 0);

  const oneWatt = calcLedResistor({ vcc: 12, vf: 2, ifMa: 60, count: 1 });
  assert.equal(oneWatt.ok, true);
  assert.equal(oneWatt.recommendedWattage, '1 W trở lên');
  assert.ok(oneWatt.warning.length > 0);

  assert.equal(calcLedResistor({ vcc: 0, vf: 2, ifMa: 20 }).ok, false);
});

test('calcVoltageDivider tính đúng điện áp ngõ ra và kiểm tra đầu vào', () => {
  const div = calcVoltageDivider({ vin: 5, r1Ohms: 1000, r2Ohms: 2000 });
  assert.equal(div.ok, true);
  assert.ok(Math.abs(div.vout - 3.333333) < 0.001);
  assert.equal(div.voutFormatted, '3,333 V');

  assert.equal(calcVoltageDivider({ vin: 5, r1Ohms: 0, r2Ohms: 2000 }).ok, false);
  assert.equal(calcVoltageDivider({ vin: -5, r1Ohms: 1000, r2Ohms: 2000 }).ok, false);
});
