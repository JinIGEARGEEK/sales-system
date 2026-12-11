import { describe, it, expect } from 'vitest'
import { defineComponent, h } from 'vue'
import { mountSuspended } from '@nuxt/test-utils/runtime'
import FormSaveBar from '~/components/FormSaveBar.vue'

// Real i18n (the Nuxt app boots with it): expected text comes from the same
// messages instead of being hard-coded in one language.
const t = (key: string) => useNuxtApp().$i18n.t(key)

describe('FormSaveBar', () => {
  it('shows only Save while nothing has changed', async () => {
    const bar = await mountSuspended(FormSaveBar, { props: { dirty: false, saveLabel: 'Save lead', saveDataCy: 'lead-save' } })

    expect(bar.find('[data-cy="form-save-bar-dirty"]').exists()).toBe(false)
    expect(bar.find('[data-cy="form-save-bar-discard"]').exists()).toBe(false)
    const save = bar.find('[data-cy="lead-save"]')
    expect(save.text()).toBe('Save lead')
    expect(save.attributes('type')).toBe('submit')
  })

  it('says there are unsaved changes and emits discard from Discard', async () => {
    const bar = await mountSuspended(FormSaveBar, { props: { dirty: true, saveLabel: 'Save' } })

    expect(bar.find('[data-cy="form-save-bar-dirty"]').text()).toBe(t('global.unsavedChanges'))
    const discard = bar.find('[data-cy="form-save-bar-discard"]')
    expect(discard.text()).toBe(t('global.discardChanges'))
    expect(discard.attributes('type')).toBe('button')
    await discard.trigger('click')
    expect(bar.emitted('discard')).toHaveLength(1)
  })

  it('submits the form it sits in from Save, and Discard does not', async () => {
    let submits = 0
    const Host = defineComponent({
      setup: () => () => h('form', { onSubmit: (event: Event) => { event.preventDefault(); submits++ } }, [
        h(FormSaveBar, { dirty: true, saveLabel: 'Save', saveDataCy: 'save' }),
      ]),
    })
    // In the document, so a click's default action submits the form.
    const host = await mountSuspended(Host, { attachTo: document.body })

    // A real click (element.click()), not a synthetic event: only that runs
    // the button's default action, submitting its form.
    ;(host.find('[data-cy="form-save-bar-discard"]').element as HTMLButtonElement).click()
    expect(submits).toBe(0)
    ;(host.find('[data-cy="save"]').element as HTMLButtonElement).click()
    expect(submits).toBe(1)
    host.unmount()
  })
})
