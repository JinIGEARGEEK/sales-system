import global from './global/th'
import layout from './layout/th'
import adminActivityLog from './admin/activity-log/th'
import adminUsers from './admin/users/th'
import adminProducts from './admin/products/th'
import adminTrash from './admin/trash/th'
import adminGuideline from './admin/guideline/th'
import adminPipelineConfig from './admin/pipeline-config/th'
import adminApiKeys from './admin/api-keys/th'
import crmDashboard from './crm/dashboard/th'
import crmLeads from './crm/leads/th'
import crmProspects from './crm/prospects/th'
import crmDeals from './crm/deals/th'
import crmOverviewPipeline from './crm/overviewPipeline/th'
import crmTeamBoard from './crm/teamBoard/th'
import crmContacts from './crm/contacts/th'
import crmCompanies from './crm/companies/th'
import crmTags from './crm/tags/th'
import crmTasks from './crm/tasks/th'
import crmCampaigns from './crm/campaigns/th'
import crmAdCampaigns from './crm/adCampaigns/th'
import crmProjects from './crm/projects/th'
import crmComponents from './crm/components/th'
import crmReports from './crm/reports/th'
import crmContracts from './crm/contracts/th'
import crmQuotes from './crm/quotes/th'
import crmActivities from './crm/activities/th'
import crmOutcome from './crm/outcome/th'
import leadScoring from './leadScoring/th'
import marketing from './marketing/th'
import scoping from './scoping/th'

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
