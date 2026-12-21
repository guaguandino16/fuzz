// Pruebas del motor de comisiones: cd server && npm test
import assert from 'node:assert/strict';
import { FEES_AR, priceForNet, quoteFees, quoteShipping } from '../src/lib/fees.ts';

const sum = (q: ReturnType<typeof quoteFees>, k: string) => q.lines.filter((l) => l.kind === k).reduce((a, l) => a + l.amount, 0);

// 1. Venta simple de $1.000.000 sin envío
const a = quoteFees({ price: 1_000_000 });
assert.equal(sum(a, 'selling'), 50_000);
assert.equal(sum(a, 'processing'), 62_900);
assert.equal(sum(a, 'tax'), Math.round((50_000 + 62_900) * 0.21));
assert.equal(a.sellerNet, 1_000_000 - 50_000 - 62_900 - Math.round(112_900 * 0.21));
assert.equal(a.buyerTotal, 1_000_000);

// 2. Mínimo y tope
assert.equal(sum(quoteFees({ price: 10_000 }), 'selling'), FEES_AR.selling.min);
assert.equal(sum(quoteFees({ price: 50_000_000 }), 'selling'), FEES_AR.selling.max);
// la comisión nunca supera el precio
assert.ok(sum(quoteFees({ price: 800 }), 'selling') <= 800);

// 3. Envío pagado por el comprador: suma al total y a la base de la comisión
const b = quoteFees({ price: 1_000_000, shipping: 20_000, shippingPaidBy: 'buyer' });
assert.equal(b.buyerTotal, 1_020_000);
assert.equal(sum(b, 'selling'), 51_000);
// pagado por el vendedor: se descuenta de su neto
const c = quoteFees({ price: 1_000_000, shipping: 20_000, shippingPaidBy: 'seller' });
assert.equal(c.buyerTotal, 1_000_000);
assert.ok(c.sellerNet < b.sellerNet);

// 4. Destacado: solo en ventas protegidas, con tope
assert.equal(sum(quoteFees({ price: 1_000_000, boostRate: 0.04 }), 'boost'), 40_000);
assert.equal(sum(quoteFees({ price: 1_000_000, boostRate: 0.5 }), 'boost'), 150_000); // tope de 15 %
assert.equal(sum(quoteFees({ price: 1_000_000, boostRate: 0.04, channel: 'direct' }), 'boost'), 0);

// 5. Venta directa: FUZZ no cobra nada
const d = quoteFees({ price: 1_000_000, channel: 'direct' });
assert.equal(d.sellerNet, 1_000_000);
assert.equal(d.platformRevenue, 0);

// 6. Protección con mínimo
assert.equal(sum(quoteFees({ price: 20_000, protection: true }), 'protection'), FEES_AR.protection.min);

// 7. Precio para un neto deseado
const p = priceForNet(900_000);
assert.ok(quoteFees({ price: p }).sellerNet >= 900_000);
assert.ok(quoteFees({ price: p - 1 }).sellerNet < 900_000);

// 8. Determinista y sin decimales
const q1 = quoteFees({ price: 1_234_567, shipping: 13_500, protection: true, boostRate: 0.02 });
assert.deepEqual(q1, quoteFees({ price: 1_234_567, shipping: 13_500, protection: true, boostRate: 0.02 }));
for (const l of q1.lines) assert.ok(Number.isInteger(l.amount), l.label);

// 9. Envíos
assert.equal(quoteShipping('pedal', 'Palermo, CABA', 'San Telmo, CABA').zone, 'local');
assert.equal(quoteShipping('guitarra', 'Palermo, CABA', 'La Plata').zone, 'region');
assert.equal(quoteShipping('ampli', 'Rosario', 'Salta').amount, 48_000);

console.log('fees: 9 grupos de pruebas OK');
