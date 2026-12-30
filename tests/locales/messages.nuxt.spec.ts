import { describe, expect, it } from 'vitest'
import en from '~/locales/en'
import th from '~/locales/th'

// vue-i18n reads `@` as the start of a linked message (`@:key`). A bare one
// fails to compile in the production build only, and the component using it
// silently renders nothing (the Potential Customer create form vanished over
// a LINE ID placeholder "@somchai"). Write a literal @ as {'@'}.
const strings = (node: unknown, path: string[] = []): Array<[string, string]> => {
  if (typeof node === 'string') return [[path.join('.'), node]]
  if (node && typeof node === 'object') return Object.entries(node).flatMap(([key, value]) => strings(value, [...path, key]))
  return []
}

describe('locale messages', () => {
  it.each([['en', en], ['th', th]])('%s has no bare @ (escape it as {\'@\'})', (_locale, messages) => {
    const bare = strings(messages).filter(([, text]) => text.replaceAll('{\'@\'}', '').includes('@'))
    expect(bare).toEqual([])
  })

  // A key missing in one language shows its raw path on screen; a parameter
  // missing in one silently drops the number.
  it('Marketing mode has the same keys and parameters in both languages', () => {
    const shape = (messages: unknown) => Object.fromEntries(strings(messages).map(([key, text]) => [key, [...new Set(text.match(/\{\w+\}/g) ?? [])].sort()]))
    expect(shape(th.marketing)).toEqual(shape(en.marketing))
  })
})
