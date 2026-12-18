import { expect, test } from 'vitest'
import { colorOfPart } from './partColor'
import { partColor } from '../features/bay/parts'

test('a part from a save takes its catalog colour by name', () => {
  expect(colorOfPart({ catalogId: 'powerblock', name: 'PowerBloc' })).toBe(partColor('powerbloc'))
  expect(colorOfPart({ catalogId: 'custom-thing', name: 'Not in the catalog' })).toBe(partColor('custom-thing'))
})
