import type { InjectionKey } from 'vue'

// Lets a container set the default size of every Input* inside it, so a
// whole area can be compact without passing `size` to each field.
// `<CrmFilterBar>` provides 'sm' (32px, the height of the status pills).
// A `size` passed to the input itself still wins.
export const INPUT_SIZE_KEY: InjectionKey<string> = Symbol('input-size')

export const useInputSize = (explicit: () => string | undefined) => {
  const inherited = inject(INPUT_SIZE_KEY, 'md')
  return computed(() => explicit() || inherited)
}
