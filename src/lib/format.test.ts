import { expect, test } from 'vitest'
import { noBreak } from './format'

test('ranges and units stay on one line', () => {
  expect(noBreak('Charges adjacent cells 1-4 kJ')).toBe('Charges adjacent cells 1\u20114\u00a0kJ')
  expect(noBreak('45–50 °C')).toBe('45\u201150\u00a0°C')
  expect(noBreak('Day 4 then')).toBe('Day 4\u00a0then')
})
