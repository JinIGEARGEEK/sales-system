// Admin-defined custom field definitions for Deals, Companies and Contacts
// (FR-CRM-081) — /admin/custom-fields. List is open to every role (the record
// forms render the active ones); writes are Admin only. Delete is a *soft*
// delete like the other config lists: DELETE answers 204 and flips is_active
// server-side, so it's patched locally instead of spliced out — a retired
// definition still labels the values records keep for it.
const parseDates = (def: CustomFieldDefinition): CustomFieldDefinition => ({
  ...def,
  options: def.options ?? null,
  created_at: new Date(def.created_at),
})

const bySortOrder = (a: CustomFieldDefinition, b: CustomFieldDefinition) => a.sort_order - b.sort_order || a.id - b.id

export const useCustomFieldsStore = defineStore('customFields', {
  state: () => ({
    items: [] as CustomFieldDefinition[],
    loaded: false,
  }),
  getters: {
    // Every definition of one entity (active and inactive), in display order.
    forEntity: state => (entity: CustomFieldEntity): CustomFieldDefinition[] =>
      state.items.filter(d => d.entity === entity).sort(bySortOrder),
    // What a create/edit form renders.
    activeFor: state => (entity: CustomFieldEntity): CustomFieldDefinition[] =>
      state.items.filter(d => d.entity === entity && d.is_active).sort(bySortOrder),
    byKey: state => (entity: CustomFieldEntity, key: string): CustomFieldDefinition | undefined =>
      state.items.find(d => d.entity === entity && d.key === key),
  },
  actions: {
    async fetchAll () {
      const { $api } = useNuxtApp()
      const response = await $api.get<ApiResponse<CustomFieldDefinition[]>>('/admin/custom-fields')
      this.items = response.data.data.map(parseDates)
      this.loaded = true
      return this.items
    },
    // For the record forms: one fetch per session unless the Admin page
    // changed something (its writes patch `items` directly).
    async ensureLoaded () {
      if (!this.loaded) await this.fetchAll()
      return this.items
    },
    async add (def: CustomFieldDefinitionCreatePayload): Promise<CustomFieldDefinition> {
      const { $api } = useNuxtApp()
      const response = await $api.post<ApiResponse<CustomFieldDefinition>>('/admin/custom-fields', def)
      const created = parseDates(response.data.data)
      this.items.push(created)
      return created
    },
    async update (id: number, changes: CustomFieldDefinitionUpdatePayload): Promise<CustomFieldDefinition> {
      const { $api } = useNuxtApp()
      const response = await $api.patch<ApiResponse<CustomFieldDefinition>>(`/admin/custom-fields/${id}`, changes)
      const updated = parseDates(response.data.data)
      const index = this.items.findIndex(d => d.id === id)
      if (index !== -1) this.items[index] = updated
      return updated
    },
    async remove (id: number) {
      const { $api } = useNuxtApp()
      await $api.delete(`/admin/custom-fields/${id}`)
      const def = this.items.find(d => d.id === id)
      if (def) def.is_active = false
    },
  },
})
