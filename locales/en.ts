import global from './global/en'
import layout from './layout/en'
import adminActivityLog from './admin/activity-log/en'
import adminUsers from './admin/users/en'
import adminProducts from './admin/products/en'
import adminTrash from './admin/trash/en'
import adminGuideline from './admin/guideline/en'
import adminPipelineConfig from './admin/pipeline-config/en'
import adminApiKeys from './admin/api-keys/en'
import crmDashboard from './crm/dashboard/en'
import crmLeads from './crm/leads/en'
import crmProspects from './crm/prospects/en'
import crmDeals from './crm/deals/en'
import crmOverviewPipeline from './crm/overviewPipeline/en'
import crmTeamBoard from './crm/teamBoard/en'
import crmContacts from './crm/contacts/en'
import crmCompanies from './crm/companies/en'
import crmTags from './crm/tags/en'
import crmTasks from './crm/tasks/en'
import crmCampaigns from './crm/campaigns/en'
import crmAdCampaigns from './crm/adCampaigns/en'
import crmProjects from './crm/projects/en'
import crmComponents from './crm/components/en'
import crmReports from './crm/reports/en'
import crmContracts from './crm/contracts/en'
import crmQuotes from './crm/quotes/en'
import crmActivities from './crm/activities/en'
import crmOutcome from './crm/outcome/en'
import leadScoring from './leadScoring/en'
import marketing from './marketing/en'
import scoping from './scoping/en'

const components = {
}

export default {
  global,
  components,
  layout,
  leadScoring,
  marketing,
  scoping,
  admin: {
    activityLog: adminActivityLog,
    users: adminUsers,
    products: adminProducts,
    trash: adminTrash,
    guideline: adminGuideline,
    pipelineConfig: adminPipelineConfig,
    apiKeys: adminApiKeys,
  },
  crm: {
    dashboard: crmDashboard,
    leads: crmLeads,
    outcome: crmOutcome,
    prospects: crmProspects,
    deals: crmDeals,
    overviewPipeline: crmOverviewPipeline,
    teamBoard: crmTeamBoard,
    contacts: crmContacts,
    companies: crmCompanies,
    tags: crmTags,
    tasks: crmTasks,
    campaigns: crmCampaigns,
    adCampaigns: crmAdCampaigns,
    projects: crmProjects,
    components: crmComponents,
    reports: crmReports,
    contracts: crmContracts,
    quotes: crmQuotes,
    activities: crmActivities,
  },
}
