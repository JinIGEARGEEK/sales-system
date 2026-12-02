import { describe, it, expect, vi, beforeEach } from 'vitest'
import { mountSuspended } from '@nuxt/test-utils/runtime'
import { nextTick } from 'vue'
import MentionTextarea from '~/components/Crm/MentionTextarea.vue'

// mountSuspended doesn't install the i18n plugin; same stub as
// tests/Crm/RelatedList.nuxt.spec.ts.
vi.mock('vue-i18n', async importOriginal => ({
  ...await importOriginal<typeof import('vue-i18n')>(),
  useI18n: () => ({ t: (key: string) => key }),
}))

const members: TeamMember[] = [
  { id: 1, name: 'Me Myself', email: 'me@example.com', role: 'Sales Rep' },
  { id: 2, name: 'Ann Lee', email: 'ann@example.com', role: 'Sales Manager' },
  { id: 3, name: 'Bob Stone', email: 'bob@example.com', role: 'Sales Rep' },
]

const mountWith = async (modelValue: string) => {
  const wrapper = await mountSuspended(MentionTextarea, {
    props: { 'modelValue': modelValue, 'name': 'notes', 'onUpdate:modelValue': (value: string) => wrapper.setProps({ modelValue: value }) },
    attachTo: document.body,
  })
  return wrapper
}

// Types into the textarea the way a user would: value, caret, input event.
const typeInto = async (wrapper: Awaited<ReturnType<typeof mountWith>>, value: string) => {
  const textarea = wrapper.find('textarea')
  const el = textarea.element as HTMLTextAreaElement
  el.focus()
  await textarea.setValue(value)
  el.setSelectionRange(value.length, value.length)
  await textarea.trigger('input')
  await nextTick()
  return textarea
}

describe('CrmMentionTextarea', () => {
  beforeEach(() => {
    useTeamMembersStore().items = members
    useUserStore().id = 1
  })

  it('offers matching teammates after "@", never the author', async () => {
    const wrapper = await mountWith('')
    await typeInto(wrapper, 'ask @')

    const options = wrapper.findAll('[data-cy="mention-option"]').map(o => o.find('[data-cy="mention-option-name"]').text())
    expect(options).toEqual(['Ann Lee', 'Bob Stone'])

    await typeInto(wrapper, 'ask @bo')
    expect(wrapper.findAll('[data-cy="mention-option"]').map(o => o.find('[data-cy="mention-option-name"]').text())).toEqual(['Bob Stone'])
    wrapper.unmount()
  })

  it('picks the highlighted teammate with Enter, writing "@Name " into the note', async () => {
    const wrapper = await mountWith('')
    const textarea = await typeInto(wrapper, 'ask @an')

    await textarea.trigger('keydown', { key: 'Enter' })
    await nextTick()

    expect(wrapper.props('modelValue')).toBe('ask @Ann Lee ')
    expect(wrapper.find('[data-cy="mention-suggestions"]').exists()).toBe(false)
    expect(wrapper.find('[data-cy="mention-hint"]').text()).toBe('crm.components.mentionTextarea.mentioned')
    wrapper.unmount()
  })

  it('does not open for an email address', async () => {
    const wrapper = await mountWith('')
    await typeInto(wrapper, 'mail ann@')

    expect(wrapper.find('[data-cy="mention-suggestions"]').exists()).toBe(false)
    expect(wrapper.find('[data-cy="mention-hint"]').text()).toBe('crm.components.mentionTextarea.hint')
    wrapper.unmount()
  })
})
